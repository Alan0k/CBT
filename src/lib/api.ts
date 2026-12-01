import { signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AuthUser,
  Classroom,
  Exam,
  ExamSession,
  LeaderboardEntry,
  MediaAttachment,
  Question,
  QuestionOption,
  SchoolSettings,
  Student,
  StudentQuestion,
  StudentScoreRecord,
  ViolationLog,
  ViolationType,
} from '../types';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  DEFAULT_SCHOOL_CODE,
  generateId,
  googleProvider,
  handleFirestoreError,
  hashPinWithSalt,
  OperationType,
  stripUndefined,
  timestampToIso,
  verifyPinHash,
} from './firebase';
import {
  DEFAULT_SCHOOL_SETTINGS,
  ensureInitialSeed,
  restoreSampleDataInFirestore,
} from './seedData';

// Kept for backward compatibility across callers; Firebase Auth manages tokens automatically
export function setAuthToken(_token: string | null): void {}
export function getAuthToken(): string | null {
  return auth.currentUser?.uid ?? null;
}

export interface PublicInfoResponse {
  settings: SchoolSettings;
  adminConfigured: boolean;
  sampleStudents: Array<{
    nisn: string;
    nama: string;
    className: string;
    hasPin: boolean;
  }>;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export interface AdminBootstrapResponse {
  settings: SchoolSettings;
  classrooms: Classroom[];
  students: Student[];
  questions: Question[];
  exams: Exam[];
  sessions: ExamSession[];
  violations: ViolationLog[];
  admins: AdminUserRecord[];
  usingEnvPasscode: boolean;
}

export interface StudentHomeExamItem {
  exam: {
    id: string;
    title: string;
    subject: string;
    description: string;
    durationMinutes: number;
    questionCount: number;
    requireToken: boolean;
    lockBrowser: boolean;
    maxViolations: number;
  };
  sessionStatus: 'not_started' | 'in_progress' | 'locked' | 'submitted';
  sessionId?: string;
  violationCount: number;
  lockReason?: string;
}

export interface StartExamResponse {
  exam: {
    id: string;
    title: string;
    subject: string;
    durationMinutes: number;
    lockBrowser: boolean;
    maxViolations: number;
  };
  session: {
    id: string;
    status: 'in_progress' | 'locked' | 'submitted';
    answers: Record<string, unknown>;
    flaggedIds: string[];
    violationCount: number;
    lockReason?: string;
    remainingSeconds: number;
  };
  questions: StudentQuestion[];
}

function validateNisnFormat(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleaned)) {
    throw new Error('NISN harus berupa huruf/angka tanpa spasi.');
  }
  return cleaned;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function isSafeMediaUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(trimmed) && !trimmed.includes('..')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeMediaAttachment(raw: unknown): MediaAttachment | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const kind = obj.kind === 'video' ? 'video' : obj.kind === 'image' ? 'image' : null;
  const url = typeof obj.url === 'string' ? obj.url.trim() : '';
  if (!kind || !isSafeMediaUrl(url)) return null;
  const caption =
    typeof obj.caption === 'string' && obj.caption.trim()
      ? obj.caption.trim().slice(0, 200)
      : undefined;
  return caption ? { kind, url, caption } : { kind, url };
}

function sanitizeQuestionOptions(raw: unknown): QuestionOption[] | null {
  if (!Array.isArray(raw)) return null;
  const cleaned: QuestionOption[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const key = typeof obj.key === 'string' ? obj.key.trim().slice(0, 4) : '';
    const text = typeof obj.text === 'string' ? obj.text : '';
    const media = sanitizeMediaAttachment(obj.media);
    if (!key) continue;
    if (!text.trim() && !media) continue;
    cleaned.push(media ? { key, text, media } : { key, text });
  }
  return cleaned;
}

function toStudentQuestion(q: Question, shuffleOptions: boolean): StudentQuestion {
  const base: StudentQuestion = {
    id: q.id,
    subject: q.subject,
    type: q.type,
    prompt: q.prompt,
    points: q.points,
  };
  if (q.media) base.media = q.media;
  if (q.options) base.options = shuffleOptions ? shuffleArray(q.options) : q.options;
  if (q.statements) base.statements = q.statements.map((st) => ({ id: st.id, text: st.text }));
  if (q.pairs) {
    base.matchingLeft = q.pairs.map((p) => ({ id: p.id, text: p.left }));
    base.matchingRightOptions = shuffleArray(q.pairs.map((p) => p.right));
  }
  return base;
}

function evaluateSessionScore(
  exam: Exam,
  questions: Question[],
  answers: Record<string, unknown>,
  manualScores: Record<string, number>
): { score: number; maxScore: number; percentage: number } {
  const qMap = new Map(questions.map((q) => [q.id, q]));
  let totalScore = 0;
  let maxScore = 0;

  for (const qId of exam.questionIds) {
    const q = qMap.get(qId);
    if (!q) continue;
    maxScore += q.points;

    if (typeof manualScores[qId] === 'number') {
      totalScore += Math.max(0, Math.min(q.points, manualScores[qId]));
      continue;
    }

    const ans = answers[qId];
    if (ans === undefined || ans === null) continue;

    if (q.type === 'pilihan_ganda') {
      if (typeof ans === 'string' && ans === q.correctOption) {
        totalScore += q.points;
      }
    } else if (q.type === 'pilihan_ganda_kompleks') {
      const expected = new Set(q.correctOptions ?? []);
      const given = Array.isArray(ans) ? ans.filter((x): x is string => typeof x === 'string') : [];
      if (expected.size > 0 && given.length === expected.size && given.every((x) => expected.has(x))) {
        totalScore += q.points;
      } else if (expected.size > 0 && given.length > 0) {
        let correctHits = 0;
        let wrongHits = 0;
        for (const g of given) {
          if (expected.has(g)) correctHits++;
          else wrongHits++;
        }
        const net = Math.max(0, correctHits - wrongHits);
        totalScore += Math.round((net / expected.size) * q.points);
      }
    } else if (q.type === 'benar_salah' && q.statements && q.statements.length > 0) {
      const ansObj = typeof ans === 'object' && ans !== null ? (ans as Record<string, string>) : {};
      let correctCount = 0;
      for (const st of q.statements) {
        if (ansObj[st.id] === st.answer) correctCount++;
      }
      totalScore += Math.round((correctCount / q.statements.length) * q.points);
    } else if (q.type === 'menjodohkan' && q.pairs && q.pairs.length > 0) {
      const ansObj = typeof ans === 'object' && ans !== null ? (ans as Record<string, string>) : {};
      let correctCount = 0;
      for (const pair of q.pairs) {
        if (ansObj[pair.id] === pair.right) correctCount++;
      }
      totalScore += Math.round((correctCount / q.pairs.length) * q.points);
    } else if (q.type === 'isian_singkat') {
      if (typeof ans === 'string' && q.correctAnswer) {
        const normalizedAns = ans.trim().toLowerCase();
        const normalizedExpected = q.correctAnswer.trim().toLowerCase();
        if (normalizedAns.length > 0 && normalizedAns === normalizedExpected) {
          totalScore += q.points;
        }
      }
    }
  }

  const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
  return { score: totalScore, maxScore, percentage };
}

function mapDocToSettings(data: Record<string, unknown> | undefined): SchoolSettings {
  if (!data) return DEFAULT_SCHOOL_SETTINGS;
  return {
    schoolName: typeof data.schoolName === 'string' ? data.schoolName : DEFAULT_SCHOOL_SETTINGS.schoolName,
    npsn: typeof data.npsn === 'string' ? data.npsn : DEFAULT_SCHOOL_SETTINGS.npsn,
    principalName: typeof data.principalName === 'string' ? data.principalName : DEFAULT_SCHOOL_SETTINGS.principalName,
    principalNip: typeof data.principalNip === 'string' ? data.principalNip : DEFAULT_SCHOOL_SETTINGS.principalNip,
    address: typeof data.address === 'string' ? data.address : DEFAULT_SCHOOL_SETTINGS.address,
    academicYear: typeof data.academicYear === 'string' ? data.academicYear : DEFAULT_SCHOOL_SETTINGS.academicYear,
    defaultLockBrowser:
      typeof data.defaultLockBrowser === 'boolean'
        ? data.defaultLockBrowser
        : DEFAULT_SCHOOL_SETTINGS.defaultLockBrowser,
    defaultMaxViolations:
      typeof data.defaultMaxViolations === 'number'
        ? data.defaultMaxViolations
        : DEFAULT_SCHOOL_SETTINGS.defaultMaxViolations,
    showScoreToStudent:
      typeof data.showScoreToStudent === 'boolean'
        ? data.showScoreToStudent
        : DEFAULT_SCHOOL_SETTINGS.showScoreToStudent,
    showLeaderboardToStudent:
      typeof data.showLeaderboardToStudent === 'boolean'
        ? data.showLeaderboardToStudent
        : DEFAULT_SCHOOL_SETTINGS.showLeaderboardToStudent,
  };
}

function mapDocToClassroom(data: Record<string, unknown>, id: string): Classroom {
  return {
    id,
    name: String(data.name || ''),
    jenjang: ([7, 8, 9].includes(Number(data.jenjang)) ? Number(data.jenjang) : 7) as 7 | 8 | 9,
    waliKelas: String(data.waliKelas || '-'),
  };
}

function mapDocToStudent(data: Record<string, unknown>, id: string): Student {
  return {
    id,
    nisn: String(data.nisn || ''),
    nama: String(data.nama || ''),
    classId: String(data.classId || ''),
    jenisKelamin: data.jenisKelamin === 'P' ? 'P' : 'L',
    hasPin: Boolean(data.hasPin),
  };
}

function mapDocToQuestion(data: Record<string, unknown>, id: string): Question {
  return {
    id,
    subject: String(data.subject || ''),
    type: (data.type as Question['type']) || 'pilihan_ganda',
    prompt: String(data.prompt || ''),
    media: (data.media as MediaAttachment | null) || undefined,
    options: Array.isArray(data.options) ? (data.options as QuestionOption[]) : undefined,
    correctOption: typeof data.correctOption === 'string' ? data.correctOption : undefined,
    correctOptions: Array.isArray(data.correctOptions) ? (data.correctOptions as string[]) : undefined,
    statements: Array.isArray(data.statements) ? (data.statements as Question['statements']) : undefined,
    pairs: Array.isArray(data.pairs) ? (data.pairs as Question['pairs']) : undefined,
    correctAnswer: typeof data.correctAnswer === 'string' ? data.correctAnswer : undefined,
    points: typeof data.points === 'number' ? data.points : 10,
    difficulty: (data.difficulty as Question['difficulty']) || 'Sedang',
    explanation: typeof data.explanation === 'string' ? data.explanation : undefined,
    createdAt: timestampToIso(data.createdAt),
  };
}

function mapDocToExam(data: Record<string, unknown>, id: string): Exam {
  return {
    id,
    title: String(data.title || ''),
    subject: String(data.subject || ''),
    description: String(data.description || ''),
    classIds: Array.isArray(data.classIds) ? (data.classIds as string[]) : [],
    questionIds: Array.isArray(data.questionIds) ? (data.questionIds as string[]) : [],
    durationMinutes: typeof data.durationMinutes === 'number' ? data.durationMinutes : 60,
    token: String(data.token || ''),
    requireToken: Boolean(data.requireToken),
    shuffleQuestions: Boolean(data.shuffleQuestions),
    shuffleOptions: Boolean(data.shuffleOptions),
    lockBrowser: Boolean(data.lockBrowser),
    maxViolations: typeof data.maxViolations === 'number' ? data.maxViolations : 2,
    status: (data.status as Exam['status']) || 'draft',
    createdAt: timestampToIso(data.createdAt),
  };
}

function mapDocToSession(data: Record<string, unknown>, id: string): ExamSession {
  return {
    id,
    examId: String(data.examId || ''),
    studentId: String(data.studentId || ''),
    startedAt: timestampToIso(data.startedAt),
    submittedAt: data.submittedAt ? timestampToIso(data.submittedAt) : undefined,
    status: (data.status as ExamSession['status']) || 'in_progress',
    answers: (data.answers as Record<string, unknown>) || {},
    flaggedIds: Array.isArray(data.flaggedIds) ? (data.flaggedIds as string[]) : [],
    questionOrder: Array.isArray(data.questionOrder) ? (data.questionOrder as string[]) : [],
    violationCount: typeof data.violationCount === 'number' ? data.violationCount : 0,
    lockReason: typeof data.lockReason === 'string' ? data.lockReason : undefined,
    score: typeof data.score === 'number' ? data.score : 0,
    maxScore: typeof data.maxScore === 'number' ? data.maxScore : 0,
    percentage: typeof data.percentage === 'number' ? data.percentage : 0,
    manualScores: (data.manualScores as Record<string, number>) || {},
  };
}

function mapDocToViolation(data: Record<string, unknown>, id: string): ViolationLog {
  return {
    id,
    sessionId: String(data.sessionId || ''),
    examId: String(data.examId || ''),
    studentId: String(data.studentId || ''),
    type: (data.type as ViolationType) || 'exit_attempt',
    description: String(data.description || ''),
    timestamp: timestampToIso(data.timestamp),
    resolved: Boolean(data.resolved),
  };
}

async function commitBatchOps(
  ops: Array<{ type: 'set' | 'update' | 'delete'; ref: ReturnType<typeof doc>; data?: Record<string, unknown> }>,
  pathContext: string
): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch: WriteBatch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'set' && op.data) {
        batch.set(op.ref, stripUndefined(op.data));
      } else if (op.type === 'update' && op.data) {
        batch.update(op.ref, stripUndefined(op.data));
      } else if (op.type === 'delete') {
        batch.delete(op.ref);
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, pathContext);
    }
  }
}

async function requireSignedInUser(): Promise<FirebaseUser> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Silakan login dengan akun Google terlebih dahulu.');
  }
  if (!user.emailVerified) {
    throw new Error('Akun Google Anda belum terverifikasi.');
  }
  return user;
}

async function checkIsAdminUser(uid: string, email: string | null): Promise<boolean> {
  if (email === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function getCurrentStudentContext(): Promise<{
  uid: string;
  studentId: string;
  nisn: string;
  nama: string;
  classId: string;
  className: string;
  jenjang: 7 | 8 | 9;
}> {
  const user = await requireSignedInUser();
  let userSnap;
  try {
    userSnap = await getDoc(doc(db, 'users', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
  }
  const data = userSnap.data();
  if (!userSnap.exists() || !data || data.role !== 'student' || !data.studentId) {
    throw new Error('Akun siswa belum tertaut dengan NISN. Silakan login ulang dengan NISN & PIN.');
  }
  return {
    uid: user.uid,
    studentId: String(data.studentId),
    nisn: String(data.nisn || ''),
    nama: String(data.nama || ''),
    classId: String(data.classId || ''),
    className: String(data.className || '-'),
    jenjang: ([7, 8, 9].includes(Number(data.jenjang)) ? Number(data.jenjang) : 7) as 7 | 8 | 9,
  };
}

async function fetchPublishedExams(): Promise<Exam[]> {
  try {
    const [activeSnap, doneSnap] = await Promise.all([
      getDocs(query(collection(db, 'exams'), where('status', '==', 'aktif'))),
      getDocs(query(collection(db, 'exams'), where('status', '==', 'selesai'))),
    ]);
    const list: Exam[] = [];
    activeSnap.forEach((d) => list.push(mapDocToExam(d.data(), d.id)));
    doneSnap.forEach((d) => list.push(mapDocToExam(d.data(), d.id)));
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'exams');
  }
}

async function upsertLeaderboardForStudent(params: {
  studentId: string;
  authUid: string | null;
  nama: string;
  classId: string;
  className: string;
  jenjang: 7 | 8 | 9;
  sessions: ExamSession[];
  mergeExistingExamPercentages?: boolean;
}): Promise<void> {
  const submitted = params.sessions.filter((s) => s.status === 'submitted');
  let existingPercentages: Record<string, number> = {};
  let totalViolations = submitted.reduce((acc, s) => acc + s.violationCount, 0);

  if (params.mergeExistingExamPercentages) {
    try {
      const lbSnap = await getDoc(doc(db, 'leaderboard', params.studentId));
      if (lbSnap.exists()) {
        const d = lbSnap.data();
        if (d.examPercentages && typeof d.examPercentages === 'object') {
          existingPercentages = { ...(d.examPercentages as Record<string, number>) };
        }
      }
    } catch {
      // Ignore if leaderboard doesn't exist yet
    }
  }

  for (const s of submitted) {
    existingPercentages[s.examId] = s.percentage;
  }

  const values = Object.values(existingPercentages);
  const examsCompleted = values.length;
  const averageScore =
    examsCompleted > 0 ? Math.round((values.reduce((a, b) => a + b, 0) / examsCompleted) * 10) / 10 : 0;

  if (examsCompleted === 0) {
    return;
  }

  try {
    await setDoc(
      doc(db, 'leaderboard', params.studentId),
      stripUndefined({
        studentId: params.studentId,
        authUid: params.authUid,
        nama: params.nama.slice(0, 150),
        classId: params.classId,
        className: params.className.slice(0, 64),
        jenjang: params.jenjang,
        schoolCode: DEFAULT_SCHOOL_CODE,
        averageScore,
        examsCompleted,
        totalViolations,
        examPercentages: existingPercentages,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leaderboard/${params.studentId}`);
  }
}

export const api = {
  getPublicInfo: async (): Promise<PublicInfoResponse> => {
    let settings = DEFAULT_SCHOOL_SETTINGS;
    try {
      const snap = await getDoc(doc(db, 'settings', 'school'));
      if (snap.exists()) {
        settings = mapDocToSettings(snap.data());
      }
    } catch (error) {
      // If offline or connection error, surface cleanly only if unexpected
      console.warn('Could not fetch public settings, using defaults:', error);
    }
    return {
      settings,
      adminConfigured: true,
      sampleStudents: [],
    };
  },

  signInGooglePopup: async (): Promise<FirebaseUser> => {
    const result = await signInWithPopup(auth, googleProvider);
    if (!result.user.emailVerified) {
      await signOut(auth);
      throw new Error('Email Google Anda belum terverifikasi.');
    }
    return result.user;
  },

  signOutUser: async (): Promise<void> => {
    await signOut(auth);
  },

  restoreSessionFromAuth: async (firebaseUser: FirebaseUser | null): Promise<AuthUser | null> => {
    if (!firebaseUser || !firebaseUser.emailVerified) return null;

    let userSnap;
    try {
      userSnap = await getDoc(doc(db, 'users', firebaseUser.uid));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
    }

    if (userSnap.exists()) {
      const data = userSnap.data();
      if (data.role === 'student' && data.studentId) {
        return {
          role: 'student',
          id: String(data.studentId),
          nama: String(data.nama || firebaseUser.displayName || 'Siswa'),
          nisn: String(data.nisn || ''),
          classId: String(data.classId || ''),
          className: String(data.className || '-'),
          jenjang: ([7, 8, 9].includes(Number(data.jenjang)) ? Number(data.jenjang) : 7) as 7 | 8 | 9,
        };
      }
    }

    const isAdmin = await checkIsAdminUser(firebaseUser.uid, firebaseUser.email);
    if (isAdmin) {
      // Ensure admin document & initial school seed exist
      try {
        const adminRef = doc(db, 'admins', firebaseUser.uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid: firebaseUser.uid,
            email: firebaseUser.email || BOOTSTRAPPED_ADMIN_EMAIL,
            displayName: (firebaseUser.displayName || 'Administrator CBT').slice(0, 150),
            createdAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `admins/${firebaseUser.uid}`);
      }
      await ensureInitialSeed();
      return {
        role: 'admin',
        id: firebaseUser.uid,
        nama: firebaseUser.displayName || 'Administrator CBT',
      };
    }

    // Signed in via Google on Student tab before linking NISN
    return null;
  },

  loginAdminWithGoogle: async (): Promise<{ user: AuthUser }> => {
    let current = auth.currentUser;
    if (!current) {
      current = await api.signInGooglePopup();
    }
    const isAdmin = await checkIsAdminUser(current.uid, current.email);
    if (!isAdmin) {
      throw new Error(
        `Akun Google (${current.email || 'tidak diketahui'}) tidak terdaftar sebagai Administrator/Proktor sekolah.`
      );
    }

    try {
      const adminRef = doc(db, 'admins', current.uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid: current.uid,
          email: (current.email || BOOTSTRAPPED_ADMIN_EMAIL).slice(0, 200),
          displayName: (current.displayName || 'Administrator CBT').slice(0, 150),
          createdAt: serverTimestamp(),
        });
      }
      await setDoc(doc(db, 'users', current.uid), {
        uid: current.uid,
        role: 'admin',
        studentId: null,
        nisn: null,
        nama: (current.displayName || 'Administrator CBT').slice(0, 150),
        classId: null,
        className: null,
        jenjang: null,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admins/${current.uid}`);
    }

    await ensureInitialSeed();

    return {
      user: {
        role: 'admin',
        id: current.uid,
        nama: current.displayName || 'Administrator CBT',
      },
    };
  },

  checkStudentNisn: async (
    rawNisn: string
  ): Promise<{ nisn: string; nama: string; className: string; needsPinSetup: boolean }> => {
    const current = await requireSignedInUser();
    const nisn = validateNisnFormat(rawNisn);

    let snap;
    try {
      snap = await getDoc(doc(db, 'studentClaims', nisn));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `studentClaims/${nisn}`);
    }

    if (!snap.exists()) {
      throw new Error('NISN tidak terdaftar. Hubungi Operator/Admin sekolah.');
    }

    const data = snap.data();
    if (data.claimedUid && data.claimedUid !== current.uid) {
      throw new Error(
        'NISN ini sudah tertaut ke akun Google lain. Hubungi Admin/Proktor untuk Reset PIN jika Anda berganti akun Google.'
      );
    }

    return {
      nisn: String(data.nisn),
      nama: String(data.nama),
      className: String(data.className || '-'),
      needsPinSetup: !data.pinHash,
    };
  },

  claimStudentPin: async (rawNisn: string, rawPin: string): Promise<{ token: string; user: AuthUser }> => {
    const current = await requireSignedInUser();
    const nisn = validateNisnFormat(rawNisn);
    const pin = rawPin.trim();
    if (pin.length < 4) {
      throw new Error('PIN baru minimal 4 digit/karakter.');
    }

    let claimSnap;
    try {
      claimSnap = await getDoc(doc(db, 'studentClaims', nisn));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `studentClaims/${nisn}`);
    }

    if (!claimSnap.exists()) {
      throw new Error('Siswa tidak ditemukan.');
    }
    const claim = claimSnap.data();
    if (claim.pinHash) {
      throw new Error('Akun siswa sudah memiliki PIN. Gunakan login dengan PIN.');
    }
    if (claim.claimedUid && claim.claimedUid !== current.uid) {
      throw new Error('NISN ini sudah tertaut ke akun Google lain.');
    }

    const pinHash = await hashPinWithSalt(pin);
    const studentId = String(claim.studentId);

    try {
      await updateDoc(doc(db, 'studentClaims', nisn), {
        pinHash,
        claimedUid: current.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studentClaims/${nisn}`);
    }

    try {
      await updateDoc(doc(db, 'students', studentId), {
        authUid: current.uid,
        hasPin: true,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `students/${studentId}`);
    }

    const userProfile: AuthUser = {
      role: 'student',
      id: studentId,
      nama: String(claim.nama),
      nisn,
      classId: String(claim.classId),
      className: String(claim.className || '-'),
      jenjang: ([7, 8, 9].includes(Number(claim.jenjang)) ? Number(claim.jenjang) : 7) as 7 | 8 | 9,
    };

    try {
      await setDoc(doc(db, 'users', current.uid), {
        uid: current.uid,
        role: 'student',
        studentId,
        nisn,
        nama: userProfile.nama.slice(0, 150),
        classId: userProfile.classId,
        className: (userProfile.className || '-').slice(0, 64),
        jenjang: userProfile.jenjang,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${current.uid}`);
    }

    return { token: current.uid, user: userProfile };
  },

  loginStudent: async (rawNisn: string, rawPin: string): Promise<{ token: string; user: AuthUser }> => {
    const current = await requireSignedInUser();
    const nisn = validateNisnFormat(rawNisn);
    const pin = rawPin.trim();
    if (!pin) {
      throw new Error('PIN wajib diisi.');
    }

    let claimSnap;
    try {
      claimSnap = await getDoc(doc(db, 'studentClaims', nisn));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `studentClaims/${nisn}`);
    }

    if (!claimSnap.exists()) {
      throw new Error('NISN tidak terdaftar.');
    }
    const claim = claimSnap.data();
    if (!claim.pinHash) {
      throw new Error('Akun belum diaktivasi. Buat PIN terlebih dahulu.');
    }
    if (claim.claimedUid && claim.claimedUid !== current.uid) {
      throw new Error(
        'NISN ini sudah tertaut ke akun Google lain. Hubungi Admin/Proktor untuk Reset PIN jika berganti akun.'
      );
    }

    const valid = await verifyPinHash(pin, String(claim.pinHash));
    if (!valid) {
      throw new Error('PIN salah.');
    }

    const studentId = String(claim.studentId);

    if (claim.claimedUid !== current.uid) {
      try {
        await updateDoc(doc(db, 'studentClaims', nisn), {
          pinHash: String(claim.pinHash),
          claimedUid: current.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `studentClaims/${nisn}`);
      }

      try {
        await updateDoc(doc(db, 'students', studentId), {
          authUid: current.uid,
          hasPin: true,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `students/${studentId}`);
      }
    }

    const userProfile: AuthUser = {
      role: 'student',
      id: studentId,
      nama: String(claim.nama),
      nisn,
      classId: String(claim.classId),
      className: String(claim.className || '-'),
      jenjang: ([7, 8, 9].includes(Number(claim.jenjang)) ? Number(claim.jenjang) : 7) as 7 | 8 | 9,
    };

    try {
      await setDoc(doc(db, 'users', current.uid), {
        uid: current.uid,
        role: 'student',
        studentId,
        nisn,
        nama: userProfile.nama.slice(0, 150),
        classId: userProfile.classId,
        className: (userProfile.className || '-').slice(0, 64),
        jenjang: userProfile.jenjang,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${current.uid}`);
    }

    return { token: current.uid, user: userProfile };
  },

  // ================= ADMIN ENDPOINTS =================

  getAdminBootstrap: async (): Promise<AdminBootstrapResponse> => {
    await requireSignedInUser();
    await ensureInitialSeed();

    const [
      settingsSnap,
      classroomsSnap,
      studentsSnap,
      questionsSnap,
      examsSnap,
      sessionsSnap,
      violationsSnap,
      adminsSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'settings', 'school')).catch((e) =>
        handleFirestoreError(e, OperationType.GET, 'settings/school')
      ),
      getDocs(collection(db, 'classrooms')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'classrooms')
      ),
      getDocs(collection(db, 'students')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'students')
      ),
      getDocs(collection(db, 'questions')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'questions')
      ),
      getDocs(collection(db, 'exams')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'exams')
      ),
      getDocs(collection(db, 'sessions')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'sessions')
      ),
      getDocs(collection(db, 'violations')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'violations')
      ),
      getDocs(collection(db, 'admins')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'admins')
      ),
    ]);

    const classrooms: Classroom[] = [];
    classroomsSnap.forEach((d) => classrooms.push(mapDocToClassroom(d.data(), d.id)));
    classrooms.sort((a, b) => a.jenjang - b.jenjang || a.name.localeCompare(b.name));

    const students: Student[] = [];
    studentsSnap.forEach((d) => students.push(mapDocToStudent(d.data(), d.id)));
    students.sort((a, b) => a.nama.localeCompare(b.nama));

    const questions: Question[] = [];
    questionsSnap.forEach((d) => questions.push(mapDocToQuestion(d.data(), d.id)));
    questions.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const exams: Exam[] = [];
    examsSnap.forEach((d) => exams.push(mapDocToExam(d.data(), d.id)));
    exams.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const sessions: ExamSession[] = [];
    sessionsSnap.forEach((d) => sessions.push(mapDocToSession(d.data(), d.id)));
    sessions.sort((a, b) => b.startedAt.localeCompare(a.startedAt));

    const violations: ViolationLog[] = [];
    violationsSnap.forEach((d) => violations.push(mapDocToViolation(d.data(), d.id)));
    violations.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    const admins: AdminUserRecord[] = [];
    adminsSnap.forEach((d) => {
      const data = d.data();
      admins.push({
        uid: String(data.uid || d.id),
        email: String(data.email || ''),
        displayName: String(data.displayName || 'Administrator'),
        createdAt: timestampToIso(data.createdAt),
      });
    });

    return {
      settings: mapDocToSettings(settingsSnap.data()),
      classrooms,
      students,
      questions,
      exams,
      sessions,
      violations,
      admins,
      usingEnvPasscode: true,
    };
  },

  updateSettings: async (settings: Partial<SchoolSettings>): Promise<{ settings: SchoolSettings }> => {
    let current = DEFAULT_SCHOOL_SETTINGS;
    try {
      const snap = await getDoc(doc(db, 'settings', 'school'));
      if (snap.exists()) current = mapDocToSettings(snap.data());
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'settings/school');
    }

    const updated: SchoolSettings = {
      schoolName: (settings.schoolName?.trim() || current.schoolName).slice(0, 150),
      npsn: (settings.npsn?.trim() || current.npsn).slice(0, 32),
      principalName: (settings.principalName?.trim() || current.principalName).slice(0, 150),
      principalNip: (settings.principalNip?.trim() || current.principalNip).slice(0, 64),
      address: (settings.address ?? current.address).trim().slice(0, 250),
      academicYear: (settings.academicYear?.trim() || current.academicYear).slice(0, 32),
      defaultLockBrowser:
        typeof settings.defaultLockBrowser === 'boolean'
          ? settings.defaultLockBrowser
          : current.defaultLockBrowser,
      defaultMaxViolations:
        typeof settings.defaultMaxViolations === 'number'
          ? Math.max(1, Math.min(10, Math.round(settings.defaultMaxViolations)))
          : current.defaultMaxViolations,
      showScoreToStudent:
        typeof settings.showScoreToStudent === 'boolean'
          ? settings.showScoreToStudent
          : current.showScoreToStudent,
      showLeaderboardToStudent:
        typeof settings.showLeaderboardToStudent === 'boolean'
          ? settings.showLeaderboardToStudent
          : current.showLeaderboardToStudent,
    };

    try {
      await setDoc(doc(db, 'settings', 'school'), {
        ...updated,
        seeded: true,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/school');
    }

    return { settings: updated };
  },

  addAdminUser: async (payload: { uid: string; email: string; displayName: string }): Promise<void> => {
    const uid = payload.uid.trim();
    if (!uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
      throw new Error('Firebase UID tidak valid.');
    }
    const email = payload.email.trim().slice(0, 200);
    if (!email) throw new Error('Email Google admin wajib diisi.');
    const displayName = (payload.displayName.trim() || email).slice(0, 150);

    try {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email,
        displayName,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `admins/${uid}`);
    }
  },

  removeAdminUser: async (uid: string): Promise<void> => {
    if (auth.currentUser?.uid === uid) {
      throw new Error('Anda tidak dapat menghapus akun admin yang sedang digunakan.');
    }
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'admins', uid));
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `admins/${uid}`);
    }
  },

  createClassroom: async (payload: Omit<Classroom, 'id'>): Promise<{ classroom: Classroom }> => {
    const name = payload.name.trim().slice(0, 64);
    if (!name) throw new Error('Nama kelas wajib diisi.');
    const jenjang = ([7, 8, 9].includes(Number(payload.jenjang)) ? Number(payload.jenjang) : 7) as 7 | 8 | 9;
    const waliKelas = (payload.waliKelas?.trim() || '-').slice(0, 150);
    const id = generateId('cls');

    const cls: Classroom = { id, name, jenjang, waliKelas };
    try {
      await setDoc(doc(db, 'classrooms', id), {
        ...cls,
        schoolCode: DEFAULT_SCHOOL_CODE,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `classrooms/${id}`);
    }
    return { classroom: cls };
  },

  updateClassroom: async (
    id: string,
    payload: Partial<Omit<Classroom, 'id'>>
  ): Promise<{ classroom: Classroom }> => {
    let existingSnap;
    try {
      existingSnap = await getDoc(doc(db, 'classrooms', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `classrooms/${id}`);
    }
    if (!existingSnap.exists()) throw new Error('Kelas tidak ditemukan.');

    const existing = mapDocToClassroom(existingSnap.data(), id);
    const updated: Classroom = {
      id,
      name: (payload.name?.trim() || existing.name).slice(0, 64),
      jenjang: ([7, 8, 9].includes(Number(payload.jenjang))
        ? Number(payload.jenjang)
        : existing.jenjang) as 7 | 8 | 9,
      waliKelas: (payload.waliKelas !== undefined ? payload.waliKelas.trim() : existing.waliKelas).slice(0, 150),
    };

    try {
      await setDoc(doc(db, 'classrooms', id), {
        ...updated,
        schoolCode: DEFAULT_SCHOOL_CODE,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `classrooms/${id}`);
    }

    return { classroom: updated };
  },

  deleteClassroom: async (id: string): Promise<{ ok: boolean }> => {
    let stuSnap;
    try {
      stuSnap = await getDocs(query(collection(db, 'students'), where('classId', '==', id)));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'students');
    }
    if (!stuSnap.empty) {
      throw new Error('Kelas masih memiliki siswa. Pindahkan atau hapus siswa terlebih dahulu.');
    }
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'classrooms', id));
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `classrooms/${id}`);
    }
    return { ok: true };
  },

  createStudent: async (payload: {
    nisn: string;
    nama: string;
    classId: string;
    jenisKelamin: 'L' | 'P';
    pin?: string;
  }): Promise<{ student: Student }> => {
    const nisn = validateNisnFormat(payload.nisn);
    const nama = payload.nama.trim().slice(0, 150);
    if (!nama) throw new Error('Nama siswa wajib diisi.');

    const [existingClaim, clsSnap] = await Promise.all([
      getDoc(doc(db, 'studentClaims', nisn)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `studentClaims/${nisn}`)
      ),
      getDoc(doc(db, 'classrooms', payload.classId)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `classrooms/${payload.classId}`)
      ),
    ]);

    if (existingClaim.exists()) {
      throw new Error('NISN sudah terdaftar.');
    }
    if (!clsSnap.exists()) {
      throw new Error('Kelas tidak valid.');
    }

    const cls = mapDocToClassroom(clsSnap.data(), clsSnap.id);
    const id = generateId('stu');
    const jenisKelamin: 'L' | 'P' = payload.jenisKelamin === 'P' ? 'P' : 'L';
    const rawPin = payload.pin?.trim();
    const pinHash = rawPin && rawPin.length >= 4 ? await hashPinWithSalt(rawPin) : null;

    const student: Student = {
      id,
      nisn,
      nama,
      classId: cls.id,
      jenisKelamin,
      hasPin: Boolean(pinHash),
    };

    await commitBatchOps(
      [
        {
          type: 'set',
          ref: doc(db, 'students', id),
          data: {
            ...student,
            authUid: null,
            updatedAt: serverTimestamp(),
          },
        },
        {
          type: 'set',
          ref: doc(db, 'studentClaims', nisn),
          data: {
            studentId: id,
            nisn,
            nama,
            classId: cls.id,
            className: cls.name.slice(0, 64),
            jenjang: cls.jenjang,
            pinHash,
            claimedUid: null,
            updatedAt: serverTimestamp(),
          },
        },
      ],
      `students/${id}`
    );

    return { student };
  },

  updateStudent: async (
    id: string,
    payload: Partial<{
      nisn: string;
      nama: string;
      classId: string;
      jenisKelamin: 'L' | 'P';
      resetPin: boolean;
      newPin: string;
    }>
  ): Promise<{ student: Student }> => {
    let stuSnap;
    try {
      stuSnap = await getDoc(doc(db, 'students', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `students/${id}`);
    }
    if (!stuSnap.exists()) throw new Error('Siswa tidak ditemukan.');

    const rawStu = stuSnap.data();
    const oldNisn = String(rawStu.nisn);
    const nextNisn = payload.nisn ? validateNisnFormat(payload.nisn) : oldNisn;

    if (nextNisn !== oldNisn) {
      const dupClaim = await getDoc(doc(db, 'studentClaims', nextNisn)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `studentClaims/${nextNisn}`)
      );
      if (dupClaim.exists() && dupClaim.data()?.studentId !== id) {
        throw new Error('NISN sudah dipakai siswa lain.');
      }
    }

    const nextClassId = payload.classId || String(rawStu.classId);
    const clsSnap = await getDoc(doc(db, 'classrooms', nextClassId)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `classrooms/${nextClassId}`)
    );
    if (!clsSnap.exists()) throw new Error('Kelas tidak valid.');
    const cls = mapDocToClassroom(clsSnap.data(), clsSnap.id);

    const oldClaimSnap = await getDoc(doc(db, 'studentClaims', oldNisn)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `studentClaims/${oldNisn}`)
    );
    const oldClaim = oldClaimSnap.exists() ? oldClaimSnap.data() : {};

    let nextPinHash: string | null = typeof oldClaim.pinHash === 'string' ? oldClaim.pinHash : null;
    let nextClaimedUid: string | null = typeof oldClaim.claimedUid === 'string' ? oldClaim.claimedUid : null;
    let nextAuthUid: string | null = typeof rawStu.authUid === 'string' ? rawStu.authUid : null;

    if (payload.resetPin === true) {
      nextPinHash = null;
      nextClaimedUid = null;
      nextAuthUid = null;
    }
    if (typeof payload.newPin === 'string' && payload.newPin.trim().length >= 4) {
      nextPinHash = await hashPinWithSalt(payload.newPin.trim());
    }

    const nextNama = (payload.nama?.trim() || String(rawStu.nama)).slice(0, 150);
    const nextGender: 'L' | 'P' =
      payload.jenisKelamin === 'L' || payload.jenisKelamin === 'P'
        ? payload.jenisKelamin
        : rawStu.jenisKelamin === 'P'
          ? 'P'
          : 'L';

    const updatedStudent: Student = {
      id,
      nisn: nextNisn,
      nama: nextNama,
      classId: cls.id,
      jenisKelamin: nextGender,
      hasPin: Boolean(nextPinHash),
    };

    const ops: Array<{
      type: 'set' | 'update' | 'delete';
      ref: ReturnType<typeof doc>;
      data?: Record<string, unknown>;
    }> = [
      {
        type: 'set',
        ref: doc(db, 'students', id),
        data: {
          ...updatedStudent,
          authUid: nextAuthUid,
          updatedAt: serverTimestamp(),
        },
      },
      {
        type: 'set',
        ref: doc(db, 'studentClaims', nextNisn),
        data: {
          studentId: id,
          nisn: nextNisn,
          nama: nextNama,
          classId: cls.id,
          className: cls.name.slice(0, 64),
          jenjang: cls.jenjang,
          pinHash: nextPinHash,
          claimedUid: nextClaimedUid,
          updatedAt: serverTimestamp(),
        },
      },
    ];

    if (nextNisn !== oldNisn) {
      ops.push({ type: 'delete', ref: doc(db, 'studentClaims', oldNisn) });
    }

    await commitBatchOps(ops, `students/${id}`);
    return { student: updatedStudent };
  },

  deleteStudent: async (id: string): Promise<{ ok: boolean }> => {
    const stuSnap = await getDoc(doc(db, 'students', id)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `students/${id}`)
    );
    const nisn = stuSnap.exists() ? String(stuSnap.data().nisn || '') : '';

    const [sessSnap, violSnap] = await Promise.all([
      getDocs(query(collection(db, 'sessions'), where('studentId', '==', id))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'sessions')
      ),
      getDocs(query(collection(db, 'violations'), where('studentId', '==', id))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'violations')
      ),
    ]);

    const ops: Array<{ type: 'delete'; ref: ReturnType<typeof doc> }> = [
      { type: 'delete', ref: doc(db, 'students', id) },
      { type: 'delete', ref: doc(db, 'leaderboard', id) },
    ];
    if (nisn) ops.push({ type: 'delete', ref: doc(db, 'studentClaims', nisn) });
    sessSnap.forEach((d) => ops.push({ type: 'delete', ref: d.ref }));
    violSnap.forEach((d) => ops.push({ type: 'delete', ref: d.ref }));

    await commitBatchOps(ops, `students/${id}`);
    return { ok: true };
  },

  uploadMedia: async (payload: {
    filename: string;
    mimeType: string;
    base64Data: string;
  }): Promise<{ kind: 'image' | 'video'; url: string }> => {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    const res = await fetch('/api/admin/media/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      kind?: 'image' | 'video';
      url?: string;
      error?: string;
    };
    if (!res.ok || !data.kind || !data.url) {
      throw new Error(
        data.error ||
          'Unggah file lokal tidak tersedia pada mode hosting statis. Silakan gunakan tab "Tempel URL / YouTube".'
      );
    }
    return { kind: data.kind, url: data.url };
  },

  createQuestion: async (
    payload: Omit<Question, 'id' | 'createdAt'>
  ): Promise<{ question: Question }> => {
    if (!payload.prompt?.trim() || !payload.subject?.trim() || !payload.type) {
      throw new Error('Mata pelajaran, tipe soal, dan pertanyaan wajib diisi.');
    }
    const id = generateId('q');
    const createdAt = new Date().toISOString();
    const media = sanitizeMediaAttachment(payload.media);
    const options = sanitizeQuestionOptions(payload.options);

    const question: Question = stripUndefined({
      id,
      subject: payload.subject.trim().slice(0, 120),
      type: payload.type,
      prompt: payload.prompt.trim().slice(0, 10000),
      media: media ?? undefined,
      options: options ?? undefined,
      correctOption: payload.correctOption ?? undefined,
      correctOptions: payload.correctOptions ?? undefined,
      statements: payload.statements ?? undefined,
      pairs: payload.pairs ?? undefined,
      correctAnswer: payload.correctAnswer ?? undefined,
      points: typeof payload.points === 'number' && payload.points >= 1 ? Math.min(1000, payload.points) : 10,
      difficulty: payload.difficulty || 'Sedang',
      explanation: (payload.explanation || '').slice(0, 5000),
      createdAt,
    });

    try {
      await setDoc(doc(db, 'questions', id), question);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `questions/${id}`);
    }
    return { question };
  },

  bulkImportQuestions: async (
    questions: Array<Omit<Question, 'id' | 'createdAt'>>
  ): Promise<{ importedCount: number; questions: Question[] }> => {
    if (!Array.isArray(questions) || questions.length === 0) {
      throw new Error('Daftar soal tidak boleh kosong.');
    }
    const added: Question[] = [];
    const ops: Array<{
      type: 'set';
      ref: ReturnType<typeof doc>;
      data: Record<string, unknown>;
    }> = [];

    for (const q of questions) {
      if (!q.prompt?.trim() || !q.subject?.trim() || !q.type) continue;
      const id = generateId('q');
      const createdAt = new Date().toISOString();
      const media = sanitizeMediaAttachment(q.media);
      const options = sanitizeQuestionOptions(q.options);
      const docObj: Question = stripUndefined({
        id,
        subject: q.subject.trim().slice(0, 120),
        type: q.type,
        prompt: q.prompt.trim().slice(0, 10000),
        media: media ?? undefined,
        options: options ?? undefined,
        correctOption: q.correctOption ?? undefined,
        correctOptions: q.correctOptions ?? undefined,
        statements: q.statements ?? undefined,
        pairs: q.pairs ?? undefined,
        correctAnswer: q.correctAnswer ?? undefined,
        points: typeof q.points === 'number' && q.points >= 1 ? Math.min(1000, q.points) : 10,
        difficulty: q.difficulty || 'Sedang',
        explanation: (q.explanation || '').slice(0, 5000),
        createdAt,
      });
      added.push(docObj);
      ops.push({
        type: 'set',
        ref: doc(db, 'questions', id),
        data: docObj as unknown as Record<string, unknown>,
      });
    }

    await commitBatchOps(ops, 'questions/bulk');
    return { importedCount: added.length, questions: added };
  },

  updateQuestion: async (id: string, payload: Partial<Question>): Promise<{ question: Question }> => {
    const snap = await getDoc(doc(db, 'questions', id)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `questions/${id}`)
    );
    if (!snap.exists()) throw new Error('Soal tidak ditemukan.');

    const existing = mapDocToQuestion(snap.data(), id);
    const hasMediaField = Object.prototype.hasOwnProperty.call(payload, 'media');
    const hasOptionsField = Object.prototype.hasOwnProperty.call(payload, 'options');

    const nextMedia = hasMediaField ? sanitizeMediaAttachment(payload.media) : existing.media ?? null;
    const nextOptions = hasOptionsField ? sanitizeQuestionOptions(payload.options) : existing.options ?? null;

    const updated: Question = stripUndefined({
      ...existing,
      ...payload,
      id: existing.id,
      subject: (payload.subject ?? existing.subject).trim().slice(0, 120),
      prompt: (payload.prompt ?? existing.prompt).trim().slice(0, 10000),
      explanation: (payload.explanation ?? existing.explanation ?? '').slice(0, 5000),
      points:
        typeof payload.points === 'number' && payload.points >= 1
          ? Math.min(1000, payload.points)
          : existing.points,
      media: nextMedia ?? undefined,
      options: nextOptions ?? undefined,
      createdAt: existing.createdAt,
    });

    try {
      await setDoc(doc(db, 'questions', id), updated);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `questions/${id}`);
    }
    return { question: updated };
  },

  deleteQuestion: async (id: string): Promise<{ ok: boolean }> => {
    const examsSnap = await getDocs(collection(db, 'exams')).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, 'exams')
    );

    const ops: Array<{
      type: 'update' | 'delete';
      ref: ReturnType<typeof doc>;
      data?: Record<string, unknown>;
    }> = [{ type: 'delete', ref: doc(db, 'questions', id) }];

    examsSnap.forEach((d) => {
      const exam = mapDocToExam(d.data(), d.id);
      if (exam.questionIds.includes(id)) {
        ops.push({
          type: 'update',
          ref: d.ref,
          data: { questionIds: exam.questionIds.filter((qId) => qId !== id) },
        });
      }
    });

    await commitBatchOps(ops, `questions/${id}`);
    return { ok: true };
  },

  createExam: async (payload: Omit<Exam, 'id' | 'createdAt'>): Promise<{ exam: Exam }> => {
    if (!payload.title?.trim() || !payload.subject?.trim() || !payload.classIds?.length) {
      throw new Error('Judul ujian, mata pelajaran, dan minimal satu kelas target wajib diisi.');
    }
    const id = generateId('exam');
    const exam: Exam = {
      id,
      title: payload.title.trim().slice(0, 200),
      subject: payload.subject.trim().slice(0, 120),
      description: (payload.description ?? '').trim().slice(0, 2000),
      classIds: payload.classIds,
      questionIds: Array.isArray(payload.questionIds) ? payload.questionIds : [],
      durationMinutes:
        typeof payload.durationMinutes === 'number' && payload.durationMinutes > 0
          ? Math.min(600, payload.durationMinutes)
          : 60,
      token:
        payload.token?.trim()
          ? payload.token.trim().toUpperCase().slice(0, 32)
          : Math.random().toString(36).substring(2, 8).toUpperCase(),
      requireToken: typeof payload.requireToken === 'boolean' ? payload.requireToken : true,
      shuffleQuestions: Boolean(payload.shuffleQuestions),
      shuffleOptions: Boolean(payload.shuffleOptions),
      lockBrowser: typeof payload.lockBrowser === 'boolean' ? payload.lockBrowser : true,
      maxViolations:
        typeof payload.maxViolations === 'number'
          ? Math.max(1, Math.min(20, payload.maxViolations))
          : 2,
      status: payload.status || 'aktif',
      createdAt: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, 'exams', id), exam);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `exams/${id}`);
    }
    return { exam };
  },

  updateExam: async (id: string, payload: Partial<Exam>): Promise<{ exam: Exam }> => {
    const snap = await getDoc(doc(db, 'exams', id)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `exams/${id}`)
    );
    if (!snap.exists()) throw new Error('Ujian tidak ditemukan.');
    const existing = mapDocToExam(snap.data(), id);
    const updated: Exam = {
      ...existing,
      ...payload,
      id: existing.id,
      title: (payload.title ?? existing.title).trim().slice(0, 200),
      subject: (payload.subject ?? existing.subject).trim().slice(0, 120),
      description: (payload.description ?? existing.description).trim().slice(0, 2000),
      token: (payload.token ?? existing.token).trim().toUpperCase().slice(0, 32),
      createdAt: existing.createdAt,
    };

    try {
      await setDoc(doc(db, 'exams', id), updated);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `exams/${id}`);
    }
    return { exam: updated };
  },

  deleteExam: async (id: string): Promise<{ ok: boolean }> => {
    const [sessSnap, violSnap] = await Promise.all([
      getDocs(query(collection(db, 'sessions'), where('examId', '==', id))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'sessions')
      ),
      getDocs(query(collection(db, 'violations'), where('examId', '==', id))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'violations')
      ),
    ]);
    const ops: Array<{ type: 'delete'; ref: ReturnType<typeof doc> }> = [
      { type: 'delete', ref: doc(db, 'exams', id) },
    ];
    sessSnap.forEach((d) => ops.push({ type: 'delete', ref: d.ref }));
    violSnap.forEach((d) => ops.push({ type: 'delete', ref: d.ref }));
    await commitBatchOps(ops, `exams/${id}`);
    return { ok: true };
  },

  unlockSession: async (
    sessionId: string,
    resetViolations = false
  ): Promise<{ session: ExamSession }> => {
    const sessSnap = await getDoc(doc(db, 'sessions', sessionId)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `sessions/${sessionId}`)
    );
    if (!sessSnap.exists()) throw new Error('Sesi ujian tidak ditemukan.');
    const existing = mapDocToSession(sessSnap.data(), sessionId);

    const nextStatus = existing.status === 'locked' ? 'in_progress' : existing.status;
    const nextViolationCount = resetViolations ? 0 : existing.violationCount;

    const violSnap = await getDocs(
      query(collection(db, 'violations'), where('sessionId', '==', sessionId))
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'violations'));

    const ops: Array<{
      type: 'update';
      ref: ReturnType<typeof doc>;
      data: Record<string, unknown>;
    }> = [
      {
        type: 'update',
        ref: doc(db, 'sessions', sessionId),
        data: {
          status: nextStatus,
          lockReason: null,
          violationCount: nextViolationCount,
          updatedAt: serverTimestamp(),
        },
      },
    ];
    violSnap.forEach((d) => {
      ops.push({ type: 'update', ref: d.ref, data: { resolved: true } });
    });

    await commitBatchOps(ops, `sessions/${sessionId}/unlock`);
    return {
      session: {
        ...existing,
        status: nextStatus,
        lockReason: undefined,
        violationCount: nextViolationCount,
      },
    };
  },

  forceSubmitSession: async (sessionId: string): Promise<{ session: ExamSession }> => {
    const sessSnap = await getDoc(doc(db, 'sessions', sessionId)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `sessions/${sessionId}`)
    );
    if (!sessSnap.exists()) throw new Error('Sesi ujian tidak ditemukan.');
    const sessData = sessSnap.data();
    const existing = mapDocToSession(sessData, sessionId);

    const [examSnap, questionsSnap, violSnap, stuSnap, allStuSessionsSnap] = await Promise.all([
      getDoc(doc(db, 'exams', existing.examId)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `exams/${existing.examId}`)
      ),
      getDocs(collection(db, 'questions')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'questions')
      ),
      getDocs(query(collection(db, 'violations'), where('sessionId', '==', sessionId))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'violations')
      ),
      getDoc(doc(db, 'students', existing.studentId)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `students/${existing.studentId}`)
      ),
      getDocs(query(collection(db, 'sessions'), where('studentId', '==', existing.studentId))).catch(
        (e) => handleFirestoreError(e, OperationType.LIST, 'sessions')
      ),
    ]);

    const questions: Question[] = [];
    questionsSnap.forEach((d) => questions.push(mapDocToQuestion(d.data(), d.id)));

    let score = existing.score;
    let maxScore = existing.maxScore;
    let percentage = existing.percentage;
    if (examSnap.exists()) {
      const exam = mapDocToExam(examSnap.data(), examSnap.id);
      const res = evaluateSessionScore(exam, questions, existing.answers, existing.manualScores);
      score = res.score;
      maxScore = res.maxScore;
      percentage = res.percentage;
    }

    const submittedAt = new Date().toISOString();
    const ops: Array<{
      type: 'update';
      ref: ReturnType<typeof doc>;
      data: Record<string, unknown>;
    }> = [
      {
        type: 'update',
        ref: doc(db, 'sessions', sessionId),
        data: {
          status: 'submitted',
          submittedAt,
          lockReason: null,
          score,
          maxScore,
          percentage,
          updatedAt: serverTimestamp(),
        },
      },
    ];
    violSnap.forEach((d) => ops.push({ type: 'update', ref: d.ref, data: { resolved: true } }));
    await commitBatchOps(ops, `sessions/${sessionId}/force-submit`);

    const updatedSession: ExamSession = {
      ...existing,
      status: 'submitted',
      submittedAt,
      lockReason: undefined,
      score,
      maxScore,
      percentage,
    };

    if (stuSnap.exists()) {
      const stuRaw = stuSnap.data();
      const clsSnap = await getDoc(doc(db, 'classrooms', String(stuRaw.classId))).catch(() => null);
      const cls = clsSnap && clsSnap.exists() ? mapDocToClassroom(clsSnap.data(), clsSnap.id) : null;
      const stuSessions: ExamSession[] = [];
      allStuSessionsSnap.forEach((d) => {
        if (d.id === sessionId) stuSessions.push(updatedSession);
        else stuSessions.push(mapDocToSession(d.data(), d.id));
      });
      await upsertLeaderboardForStudent({
        studentId: existing.studentId,
        authUid: typeof stuRaw.authUid === 'string' ? stuRaw.authUid : null,
        nama: String(stuRaw.nama || 'Siswa'),
        classId: String(stuRaw.classId),
        className: cls?.name || '-',
        jenjang: cls?.jenjang || 7,
        sessions: stuSessions,
      });
    }

    return { session: updatedSession };
  },

  gradeSession: async (
    sessionId: string,
    manualScores: Record<string, number>
  ): Promise<{ session: ExamSession }> => {
    const sessSnap = await getDoc(doc(db, 'sessions', sessionId)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `sessions/${sessionId}`)
    );
    if (!sessSnap.exists()) throw new Error('Sesi tidak ditemukan.');
    const existing = mapDocToSession(sessSnap.data(), sessionId);

    const [examSnap, questionsSnap, stuSnap, allStuSessionsSnap] = await Promise.all([
      getDoc(doc(db, 'exams', existing.examId)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `exams/${existing.examId}`)
      ),
      getDocs(collection(db, 'questions')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'questions')
      ),
      getDoc(doc(db, 'students', existing.studentId)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `students/${existing.studentId}`)
      ),
      getDocs(query(collection(db, 'sessions'), where('studentId', '==', existing.studentId))).catch(
        (e) => handleFirestoreError(e, OperationType.LIST, 'sessions')
      ),
    ]);

    if (!examSnap.exists()) throw new Error('Ujian tidak ditemukan.');
    const exam = mapDocToExam(examSnap.data(), examSnap.id);
    const questions: Question[] = [];
    questionsSnap.forEach((d) => questions.push(mapDocToQuestion(d.data(), d.id)));

    const mergedManual = { ...existing.manualScores, ...manualScores };
    const result = evaluateSessionScore(exam, questions, existing.answers, mergedManual);

    try {
      await updateDoc(doc(db, 'sessions', sessionId), {
        manualScores: mergedManual,
        score: result.score,
        maxScore: result.maxScore,
        percentage: result.percentage,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sessions/${sessionId}`);
    }

    const updatedSession: ExamSession = {
      ...existing,
      manualScores: mergedManual,
      score: result.score,
      maxScore: result.maxScore,
      percentage: result.percentage,
    };

    if (stuSnap.exists() && updatedSession.status === 'submitted') {
      const stuRaw = stuSnap.data();
      const clsSnap = await getDoc(doc(db, 'classrooms', String(stuRaw.classId))).catch(() => null);
      const cls = clsSnap && clsSnap.exists() ? mapDocToClassroom(clsSnap.data(), clsSnap.id) : null;
      const stuSessions: ExamSession[] = [];
      allStuSessionsSnap.forEach((d) => {
        if (d.id === sessionId) stuSessions.push(updatedSession);
        else stuSessions.push(mapDocToSession(d.data(), d.id));
      });
      await upsertLeaderboardForStudent({
        studentId: existing.studentId,
        authUid: typeof stuRaw.authUid === 'string' ? stuRaw.authUid : null,
        nama: String(stuRaw.nama || 'Siswa'),
        classId: String(stuRaw.classId),
        className: cls?.name || '-',
        jenjang: cls?.jenjang || 7,
        sessions: stuSessions,
      });
    }

    return { session: updatedSession };
  },

  resetData: async (
    targets: string[]
  ): Promise<{ ok: boolean; deletedSummary: Record<string, number> }> => {
    const validTargets = new Set([
      'sessions',
      'violations',
      'exams',
      'questions',
      'students',
      'classrooms',
    ]);
    const selected = targets.filter((t) => validTargets.has(t));
    if (selected.length === 0) {
      throw new Error('Pilih minimal satu jenis data untuk dihapus.');
    }
    const selSet = new Set(selected);

    if (selSet.has('classrooms') && !selSet.has('students')) {
      const stuSnap = await getDocs(collection(db, 'students')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'students')
      );
      if (!stuSnap.empty) {
        throw new Error(
          'Untuk menghapus Data Kelas, centang juga Data Siswa agar tidak ada siswa tanpa kelas.'
        );
      }
    }

    const deletedSummary: Record<string, number> = {};
    const ops: Array<{
      type: 'delete' | 'update';
      ref: ReturnType<typeof doc>;
      data?: Record<string, unknown>;
    }> = [];

    if (selSet.has('violations') || selSet.has('sessions') || selSet.has('exams') || selSet.has('students')) {
      const violSnap = await getDocs(collection(db, 'violations')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'violations')
      );
      deletedSummary.violations = violSnap.size;
      violSnap.forEach((d) => ops.push({ type: 'delete', ref: d.ref }));

      if (!selSet.has('sessions') && !selSet.has('exams') && !selSet.has('students')) {
        const sessSnap = await getDocs(collection(db, 'sessions')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'sessions')
        );
        sessSnap.forEach((d) => {
          const data = d.data();
          ops.push({
            type: 'update',
            ref: d.ref,
            data: {
              violationCount: 0,
              status: data.status === 'locked' ? 'in_progress' : data.status,
              lockReason: data.status === 'locked' ? null : (data.lockReason ?? null),
              updatedAt: serverTimestamp(),
            },
          });
        });
      }
    }

    if (selSet.has('sessions') || selSet.has('exams') || selSet.has('students')) {
      const [sessSnap, lbSnap] = await Promise.all([
        getDocs(collection(db, 'sessions')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'sessions')
        ),
        getDocs(collection(db, 'leaderboard')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'leaderboard')
        ),
      ]);
      deletedSummary.sessions = sessSnap.size;
      sessSnap.forEach((d) => ops.push({ type: 'delete', ref: d.ref }));
      lbSnap.forEach((d) => ops.push({ type: 'delete', ref: d.ref }));
    }

    if (selSet.has('exams')) {
      const examsSnap = await getDocs(collection(db, 'exams')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'exams')
      );
      deletedSummary.exams = examsSnap.size;
      examsSnap.forEach((d) => ops.push({ type: 'delete', ref: d.ref }));
    }

    if (selSet.has('questions')) {
      const qSnap = await getDocs(collection(db, 'questions')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'questions')
      );
      deletedSummary.questions = qSnap.size;
      qSnap.forEach((d) => ops.push({ type: 'delete', ref: d.ref }));

      if (!selSet.has('exams')) {
        const examsSnap = await getDocs(collection(db, 'exams')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'exams')
        );
        examsSnap.forEach((d) =>
          ops.push({ type: 'update', ref: d.ref, data: { questionIds: [] } })
        );
      }
    }

    if (selSet.has('students')) {
      const [stuSnap, claimsSnap] = await Promise.all([
        getDocs(collection(db, 'students')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'students')
        ),
        getDocs(collection(db, 'studentClaims')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'studentClaims')
        ),
      ]);
      deletedSummary.students = stuSnap.size;
      stuSnap.forEach((d) => ops.push({ type: 'delete', ref: d.ref }));
      claimsSnap.forEach((d) => ops.push({ type: 'delete', ref: d.ref }));
    }

    if (selSet.has('classrooms')) {
      const clsSnap = await getDocs(collection(db, 'classrooms')).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'classrooms')
      );
      deletedSummary.classrooms = clsSnap.size;
      clsSnap.forEach((d) => ops.push({ type: 'delete', ref: d.ref }));

      if (!selSet.has('exams')) {
        const examsSnap = await getDocs(collection(db, 'exams')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'exams')
        );
        examsSnap.forEach((d) =>
          ops.push({ type: 'update', ref: d.ref, data: { classIds: [] } })
        );
      }
    }

    await commitBatchOps(ops, 'admin/reset-data');
    return { ok: true, deletedSummary };
  },

  restoreSampleData: async (): Promise<{ ok: boolean }> => {
    await restoreSampleDataInFirestore();
    return { ok: true };
  },

  // ================= STUDENT ENDPOINTS =================

  getStudentHome: async (): Promise<{
    settings: SchoolSettings;
    activeExams: StudentHomeExamItem[];
  }> => {
    const stu = await getCurrentStudentContext();

    const [settingsSnap, activeExamsSnap, mySessionsSnap] = await Promise.all([
      getDoc(doc(db, 'settings', 'school')).catch((e) =>
        handleFirestoreError(e, OperationType.GET, 'settings/school')
      ),
      getDocs(query(collection(db, 'exams'), where('status', '==', 'aktif'))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'exams')
      ),
      getDocs(query(collection(db, 'sessions'), where('studentUid', '==', stu.uid))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'sessions')
      ),
    ]);

    const mySessions: ExamSession[] = [];
    mySessionsSnap.forEach((d) => mySessions.push(mapDocToSession(d.data(), d.id)));

    const activeExams: StudentHomeExamItem[] = [];
    activeExamsSnap.forEach((d) => {
      const exam = mapDocToExam(d.data(), d.id);
      if (!exam.classIds.includes(stu.classId)) return;
      const sess = mySessions.find((s) => s.examId === exam.id && s.studentId === stu.studentId);
      if (sess?.status === 'submitted') return;

      activeExams.push({
        exam: {
          id: exam.id,
          title: exam.title,
          subject: exam.subject,
          description: exam.description,
          durationMinutes: exam.durationMinutes,
          questionCount: exam.questionIds.length,
          requireToken: exam.requireToken,
          lockBrowser: exam.lockBrowser,
          maxViolations: exam.maxViolations,
        },
        sessionStatus: sess?.status ?? 'not_started',
        sessionId: sess?.id,
        violationCount: sess?.violationCount ?? 0,
        lockReason: sess?.lockReason,
      });
    });

    return {
      settings: mapDocToSettings(settingsSnap.data()),
      activeExams,
    };
  },

  startExam: async (examId: string, token?: string): Promise<StartExamResponse> => {
    const stu = await getCurrentStudentContext();

    const [examSnap, mySessionsSnap] = await Promise.all([
      getDoc(doc(db, 'exams', examId)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `exams/${examId}`)
      ),
      getDocs(query(collection(db, 'sessions'), where('studentUid', '==', stu.uid))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'sessions')
      ),
    ]);

    if (!examSnap.exists()) {
      throw new Error('Ujian tidak tersedia untuk kelas Anda.');
    }
    const exam = mapDocToExam(examSnap.data(), examSnap.id);
    if (exam.status !== 'aktif' || !exam.classIds.includes(stu.classId)) {
      throw new Error('Ujian tidak tersedia untuk kelas Anda.');
    }

    let session: ExamSession | undefined;
    mySessionsSnap.forEach((d) => {
      const s = mapDocToSession(d.data(), d.id);
      if (s.examId === exam.id && s.studentId === stu.studentId) {
        session = s;
      }
    });

    if (session && session.status === 'submitted') {
      throw new Error('Anda sudah menyelesaikan ujian ini.');
    }

    if (!session) {
      if (exam.requireToken) {
        if (!token || token.trim().toUpperCase() !== exam.token.toUpperCase()) {
          throw new Error('Token ujian tidak valid.');
        }
      }
      const order = exam.shuffleQuestions ? shuffleArray(exam.questionIds) : [...exam.questionIds];
      const sessId = generateId('sess');
      const startedAt = new Date().toISOString();

      session = {
        id: sessId,
        examId: exam.id,
        studentId: stu.studentId,
        startedAt,
        status: 'in_progress',
        answers: {},
        flaggedIds: [],
        questionOrder: order,
        violationCount: 0,
        score: 0,
        maxScore: 0,
        percentage: 0,
        manualScores: {},
      };

      try {
        await setDoc(doc(db, 'sessions', sessId), {
          id: sessId,
          examId: exam.id,
          studentId: stu.studentId,
          studentUid: stu.uid,
          startedAt,
          submittedAt: null,
          status: 'in_progress',
          answers: {},
          flaggedIds: [],
          questionOrder: order,
          violationCount: 0,
          lockReason: null,
          score: 0,
          maxScore: 0,
          percentage: 0,
          manualScores: {},
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `sessions/${sessId}`);
      }
    }

    const qSnaps = await Promise.all(
      session.questionOrder.map((qId) =>
        getDoc(doc(db, 'questions', qId)).catch((e) =>
          handleFirestoreError(e, OperationType.GET, `questions/${qId}`)
        )
      )
    );

    const orderedQuestions: StudentQuestion[] = qSnaps
      .filter((s) => s.exists())
      .map((s) => toStudentQuestion(mapDocToQuestion(s.data()!, s.id), exam.shuffleOptions));

    const elapsedSeconds = Math.floor(
      (Date.now() - new Date(session.startedAt).getTime()) / 1000
    );
    const remainingSeconds = Math.max(0, exam.durationMinutes * 60 - elapsedSeconds);

    return {
      exam: {
        id: exam.id,
        title: exam.title,
        subject: exam.subject,
        durationMinutes: exam.durationMinutes,
        lockBrowser: exam.lockBrowser,
        maxViolations: exam.maxViolations,
      },
      session: {
        id: session.id,
        status: session.status,
        answers: session.answers,
        flaggedIds: session.flaggedIds,
        violationCount: session.violationCount,
        lockReason: session.lockReason,
        remainingSeconds,
      },
      questions: orderedQuestions,
    };
  },

  pollSessionStatus: async (
    sessionId: string
  ): Promise<{
    status: 'in_progress' | 'locked' | 'submitted';
    violationCount: number;
    lockReason?: string;
    remainingSeconds: number;
    examStatus: string;
  }> => {
    const sessSnap = await getDoc(doc(db, 'sessions', sessionId)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `sessions/${sessionId}`)
    );
    if (!sessSnap.exists()) throw new Error('Sesi tidak ditemukan.');
    const sess = mapDocToSession(sessSnap.data(), sessionId);

    const examSnap = await getDoc(doc(db, 'exams', sess.examId)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `exams/${sess.examId}`)
    );
    const exam = examSnap.exists() ? mapDocToExam(examSnap.data(), examSnap.id) : null;
    const elapsedSeconds = Math.floor((Date.now() - new Date(sess.startedAt).getTime()) / 1000);
    const remainingSeconds = exam ? Math.max(0, exam.durationMinutes * 60 - elapsedSeconds) : 0;

    return {
      status: sess.status,
      violationCount: sess.violationCount,
      lockReason: sess.lockReason,
      remainingSeconds,
      examStatus: exam?.status ?? 'selesai',
    };
  },

  saveSessionProgress: async (
    sessionId: string,
    answers: Record<string, unknown>,
    flaggedIds: string[]
  ): Promise<{ ok: boolean }> => {
    try {
      await updateDoc(doc(db, 'sessions', sessionId), {
        answers: stripUndefined(answers),
        flaggedIds: flaggedIds.slice(0, 200),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sessions/${sessionId}`);
    }
    return { ok: true };
  },

  reportViolation: async (
    sessionId: string,
    type: ViolationType,
    description: string
  ): Promise<{
    status: 'in_progress' | 'locked' | 'submitted';
    violationCount: number;
    maxViolations: number;
    lockReason?: string;
  }> => {
    const user = await requireSignedInUser();
    const sessSnap = await getDoc(doc(db, 'sessions', sessionId)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `sessions/${sessionId}`)
    );
    if (!sessSnap.exists()) throw new Error('Sesi tidak ditemukan.');
    const sess = mapDocToSession(sessSnap.data(), sessionId);

    if (sess.status === 'submitted') {
      return { status: 'submitted', violationCount: sess.violationCount, maxViolations: 2 };
    }

    const [examSnap, settingsSnap] = await Promise.all([
      getDoc(doc(db, 'exams', sess.examId)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `exams/${sess.examId}`)
      ),
      getDoc(doc(db, 'settings', 'school')).catch((e) =>
        handleFirestoreError(e, OperationType.GET, 'settings/school')
      ),
    ]);

    const exam = examSnap.exists() ? mapDocToExam(examSnap.data(), examSnap.id) : null;
    const settings = mapDocToSettings(settingsSnap.data());
    const maxViol = exam?.maxViolations ?? settings.defaultMaxViolations;

    const nextCount = sess.violationCount + 1;
    const safeDesc = (description || 'Siswa terdeteksi keluar dari layar ujian.').slice(0, 500);
    const shouldLock = Boolean(exam?.lockBrowser && nextCount >= maxViol);
    const nextStatus: 'in_progress' | 'locked' = shouldLock ? 'locked' : 'in_progress';
    const nextLockReason = shouldLock
      ? `Ujian dikunci otomatis karena pelanggaran (${nextCount}/${maxViol}): ${safeDesc}`.slice(0, 500)
      : null;

    const violId = generateId('viol');
    const validType: ViolationType = [
      'fullscreen_exit',
      'tab_switch',
      'window_blur',
      'exit_attempt',
      'restricted_key',
    ].includes(type)
      ? type
      : 'exit_attempt';

    await commitBatchOps(
      [
        {
          type: 'update',
          ref: doc(db, 'sessions', sessionId),
          data: {
            violationCount: nextCount,
            status: nextStatus,
            lockReason: nextLockReason,
            updatedAt: serverTimestamp(),
          },
        },
        {
          type: 'set',
          ref: doc(db, 'violations', violId),
          data: {
            id: violId,
            sessionId,
            examId: sess.examId,
            studentId: sess.studentId,
            studentUid: user.uid,
            type: validType,
            description: safeDesc,
            timestamp: new Date().toISOString(),
            resolved: false,
            createdAt: serverTimestamp(),
          },
        },
      ],
      `sessions/${sessionId}/violation`
    );

    return {
      status: nextStatus,
      violationCount: nextCount,
      maxViolations: maxViol,
      lockReason: nextLockReason ?? undefined,
    };
  },

  submitExam: async (
    sessionId: string,
    answers: Record<string, unknown>
  ): Promise<{ session: ExamSession; showScore: boolean }> => {
    const stu = await getCurrentStudentContext();
    const sessSnap = await getDoc(doc(db, 'sessions', sessionId)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `sessions/${sessionId}`)
    );
    if (!sessSnap.exists()) throw new Error('Sesi tidak ditemukan.');
    const existing = mapDocToSession(sessSnap.data(), sessionId);

    const settingsSnap = await getDoc(doc(db, 'settings', 'school')).catch((e) =>
      handleFirestoreError(e, OperationType.GET, 'settings/school')
    );
    const settings = mapDocToSettings(settingsSnap.data());

    if (existing.status === 'locked') {
      throw new Error(
        'Ujian terkunci karena pelanggaran. Hubungi pengawas untuk membuka kunci atau menyelesaikan ujian.'
      );
    }
    if (existing.status === 'submitted') {
      return { session: existing, showScore: settings.showScoreToStudent };
    }

    const mergedAnswers = stripUndefined({ ...existing.answers, ...(answers || {}) });
    const examSnap = await getDoc(doc(db, 'exams', existing.examId)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `exams/${existing.examId}`)
    );

    let score = 0;
    let maxScore = 0;
    let percentage = 0;

    if (examSnap.exists()) {
      const exam = mapDocToExam(examSnap.data(), examSnap.id);
      const qSnaps = await Promise.all(
        exam.questionIds.map((qId) =>
          getDoc(doc(db, 'questions', qId)).catch((e) =>
            handleFirestoreError(e, OperationType.GET, `questions/${qId}`)
          )
        )
      );
      const questions = qSnaps
        .filter((s) => s.exists())
        .map((s) => mapDocToQuestion(s.data()!, s.id));
      const res = evaluateSessionScore(exam, questions, mergedAnswers, existing.manualScores);
      score = res.score;
      maxScore = res.maxScore;
      percentage = res.percentage;
    }

    const submittedAt = new Date().toISOString();

    try {
      await updateDoc(doc(db, 'sessions', sessionId), {
        answers: mergedAnswers,
        status: 'submitted',
        submittedAt,
        score,
        maxScore,
        percentage,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sessions/${sessionId}`);
    }

    const updatedSession: ExamSession = {
      ...existing,
      answers: mergedAnswers,
      status: 'submitted',
      submittedAt,
      score,
      maxScore,
      percentage,
    };

    const mySessionsSnap = await getDocs(
      query(collection(db, 'sessions'), where('studentUid', '==', stu.uid))
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'sessions'));

    const stuSessions: ExamSession[] = [];
    mySessionsSnap.forEach((d) => {
      if (d.id === sessionId) stuSessions.push(updatedSession);
      else stuSessions.push(mapDocToSession(d.data(), d.id));
    });

    await upsertLeaderboardForStudent({
      studentId: stu.studentId,
      authUid: stu.uid,
      nama: stu.nama,
      classId: stu.classId,
      className: stu.className,
      jenjang: stu.jenjang,
      sessions: stuSessions,
      mergeExistingExamPercentages: true,
    });

    return {
      session: updatedSession,
      showScore: settings.showScoreToStudent,
    };
  },

  getStudentScores: async (): Promise<{
    showScoreToStudent: boolean;
    scores: StudentScoreRecord[];
  }> => {
    const stu = await getCurrentStudentContext();

    const [settingsSnap, mySessionsSnap, exams] = await Promise.all([
      getDoc(doc(db, 'settings', 'school')).catch((e) =>
        handleFirestoreError(e, OperationType.GET, 'settings/school')
      ),
      getDocs(query(collection(db, 'sessions'), where('studentUid', '==', stu.uid))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'sessions')
      ),
      fetchPublishedExams(),
    ]);

    const settings = mapDocToSettings(settingsSnap.data());
    const examMap = new Map(exams.map((e) => [e.id, e]));

    const scores: StudentScoreRecord[] = [];
    mySessionsSnap.forEach((d) => {
      const s = mapDocToSession(d.data(), d.id);
      const exam = examMap.get(s.examId);
      scores.push({
        sessionId: s.id,
        examId: s.examId,
        examTitle: exam?.title ?? 'Ujian',
        subject: exam?.subject ?? '-',
        startedAt: s.startedAt,
        submittedAt: s.submittedAt,
        status: s.status,
        score: settings.showScoreToStudent ? s.score : 0,
        maxScore: s.maxScore,
        percentage: settings.showScoreToStudent ? s.percentage : 0,
        violationCount: s.violationCount,
      });
    });

    scores.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

    return {
      showScoreToStudent: settings.showScoreToStudent,
      scores,
    };
  },

  getLeaderboard: async (params: {
    scope: 'kelas' | 'jenjang';
    classId?: string;
    jenjang?: number;
    examId?: string;
  }): Promise<{
    enabled: boolean;
    entries: LeaderboardEntry[];
    classrooms: Classroom[];
    exams: Array<{ id: string; title: string; subject: string }>;
  }> => {
    await requireSignedInUser();

    const [settingsSnap, classroomsSnap, lbSnap, exams] = await Promise.all([
      getDoc(doc(db, 'settings', 'school')).catch((e) =>
        handleFirestoreError(e, OperationType.GET, 'settings/school')
      ),
      getDocs(
        query(collection(db, 'classrooms'), where('schoolCode', '==', DEFAULT_SCHOOL_CODE))
      ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'classrooms')),
      getDocs(
        query(collection(db, 'leaderboard'), where('schoolCode', '==', DEFAULT_SCHOOL_CODE))
      ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'leaderboard')),
      fetchPublishedExams(),
    ]);

    const settings = mapDocToSettings(settingsSnap.data());
    const classrooms: Classroom[] = [];
    classroomsSnap.forEach((d) => classrooms.push(mapDocToClassroom(d.data(), d.id)));
    classrooms.sort((a, b) => a.jenjang - b.jenjang || a.name.localeCompare(b.name));

    if (!settings.showLeaderboardToStudent) {
      return { enabled: false, entries: [], classrooms, exams: [] };
    }

    const scope = params.scope === 'jenjang' ? 'jenjang' : 'kelas';
    const classId = params.classId || 'all';
    const jenjang = params.jenjang || 0;
    const examId = params.examId || 'all';

    const entriesRaw: LeaderboardEntry[] = [];
    lbSnap.forEach((d) => {
      const data = d.data();
      const entryClassId = String(data.classId || '');
      const entryJenjang = ([7, 8, 9].includes(Number(data.jenjang)) ? Number(data.jenjang) : 7) as
        | 7
        | 8
        | 9;

      if (scope === 'kelas' && classId !== 'all' && entryClassId !== classId) return;
      if (scope === 'jenjang' && jenjang > 0 && entryJenjang !== jenjang) return;

      const examMap = (data.examPercentages as Record<string, number>) || {};
      let scoreVal: number | undefined;
      let countVal = Number(data.examsCompleted || 0);

      if (examId === 'all') {
        if (countVal <= 0) return;
        scoreVal = Number(data.averageScore || 0);
      } else {
        if (typeof examMap[examId] !== 'number') return;
        scoreVal = examMap[examId];
        countVal = 1;
      }

      entriesRaw.push({
        rank: 0,
        studentId: String(data.studentId || d.id),
        nisn: '',
        nama: String(data.nama || ''),
        classId: entryClassId,
        className: String(data.className || '-'),
        jenjang: entryJenjang,
        averageScore: Math.round(scoreVal * 10) / 10,
        examsCompleted: countVal,
        totalViolations: Number(data.totalViolations || 0),
      });
    });

    entriesRaw.sort((a, b) => {
      if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
      return a.totalViolations - b.totalViolations;
    });

    const ranked = entriesRaw.map((item, idx) => ({ ...item, rank: idx + 1 }));

    return {
      enabled: true,
      entries: ranked,
      classrooms,
      exams: exams.map((e) => ({ id: e.id, title: e.title, subject: e.subject })),
    };
  },

  getFirebaseProjectInfo: () => ({
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId,
  }),
};
