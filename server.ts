import crypto from 'crypto';
import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  createInitialSeed,
  hashSecret,
  isAdminConfigured,
  loadDb,
  saveDb,
  signAuthToken,
  toPublicStudent,
  verifyAdminPasscode,
  verifyAuthToken,
  verifySecret,
  type TokenPayload,
} from './server/db';
import type {
  Exam,
  ExamSession,
  LeaderboardEntry,
  MediaAttachment,
  Question,
  QuestionOption,
  StudentQuestion,
  ViolationLog,
  ViolationType,
} from './src/types';

interface AuthedRequest extends Request {
  auth?: TokenPayload;
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Sesi tidak valid. Silakan login kembali.' });
    return;
  }
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesi berakhir atau tidak valid.' });
    return;
  }
  req.auth = payload;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.auth?.role !== 'admin') {
      res.status(403).json({ error: 'Akses khusus Administrator.' });
      return;
    }
    next();
  });
}

interface FirebaseConfigJson {
  projectId: string;
}

let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

function getFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as FirebaseConfigJson;
    return parsed.projectId || '';
  } catch {
    return '';
  }
}

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedFirebaseCerts && cachedFirebaseCerts.expiresAt > now) {
    return cachedFirebaseCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Gagal memuat sertifikat verifikasi Firebase.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const match = cc.match(/max-age=(\d+)/);
  const maxAgeSec = match ? Number(match[1]) : 3600;
  cachedFirebaseCerts = { certs, expiresAt: now + maxAgeSec * 1000 };
  return certs;
}

async function verifyFirebaseIdToken(token: string): Promise<{ uid: string; email?: string } | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      email?: string;
      email_verified?: boolean;
    };

    const projectId = getFirebaseProjectId();
    if (!projectId || header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.sub || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (!payload.email_verified) return null;

    const certs = await getFirebasePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(certPem, sigBuf)) return null;

    return { uid: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}

async function requireFirebaseAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
    return;
  }
  const fbUser = await verifyFirebaseIdToken(token);
  if (fbUser) {
    next();
    return;
  }
  const legacy = verifyAuthToken(token);
  if (legacy?.role === 'admin') {
    next();
    return;
  }
  res.status(401).json({ error: 'Token autentikasi Firebase tidak valid.' });
}

function requireStudent(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.auth?.role !== 'student') {
      res.status(403).json({ error: 'Akses khusus Siswa.' });
      return;
    }
    next();
  });
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');

const ALLOWED_MEDIA_MIME: Record<string, { ext: string; kind: 'image' | 'video' }> = {
  'image/png': { ext: '.png', kind: 'image' },
  'image/jpeg': { ext: '.jpg', kind: 'image' },
  'image/webp': { ext: '.webp', kind: 'image' },
  'image/gif': { ext: '.gif', kind: 'image' },
  'video/mp4': { ext: '.mp4', kind: 'video' },
  'video/webm': { ext: '.webm', kind: 'video' },
  'video/quicktime': { ext: '.mov', kind: 'video' },
};

const MAX_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MB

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

function sanitizeMediaAttachment(raw: unknown): MediaAttachment | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const kind = obj.kind === 'video' ? 'video' : obj.kind === 'image' ? 'image' : null;
  const url = typeof obj.url === 'string' ? obj.url.trim() : '';
  if (!kind || !isSafeMediaUrl(url)) return undefined;
  const caption =
    typeof obj.caption === 'string' && obj.caption.trim()
      ? obj.caption.trim().slice(0, 200)
      : undefined;
  return caption ? { kind, url, caption } : { kind, url };
}

function sanitizeQuestionOptions(raw: unknown): QuestionOption[] | undefined {
  if (!Array.isArray(raw)) return undefined;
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
  if (q.media) {
    base.media = q.media;
  }
  if (q.options) {
    base.options = shuffleOptions ? shuffleArray(q.options) : q.options;
  }
  if (q.statements) {
    base.statements = q.statements.map((st) => ({ id: st.id, text: st.text }));
  }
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
        // Partial credit proportional minus wrong guesses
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

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

async function startServer(): Promise<void> {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  const app = express();
  app.use(express.json({ limit: '35mb' }));
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  // Public school info & auth bootstrap status
  app.get('/api/public/info', (_req, res) => {
    const db = loadDb();
    res.json({
      settings: db.settings,
      adminConfigured: isAdminConfigured(),
      sampleStudents: db.students.slice(0, 6).map((s) => {
        const cls = db.classrooms.find((c) => c.id === s.classId);
        return {
          nisn: s.nisn,
          nama: s.nama,
          className: cls?.name ?? '',
          hasPin: Boolean(s.pinHash),
        };
      }),
    });
  });

  // Admin first-run setup (claim password when ADMIN_PASSCODE env is unset and no hash exists)
  app.post('/api/auth/admin/claim', (req, res) => {
    if (isAdminConfigured()) {
      res.status(409).json({ error: 'Password admin sudah dikonfigurasi.' });
      return;
    }
    const { passcode } = req.body as { passcode?: unknown };
    if (typeof passcode !== 'string' || passcode.trim().length < 6) {
      res.status(400).json({ error: 'Password admin minimal 6 karakter.' });
      return;
    }
    const db = loadDb();
    db.adminAuth.passcodeHash = hashSecret(passcode.trim());
    saveDb(db);
    const token = signAuthToken('admin', 'admin-root');
    res.json({
      token,
      user: {
        role: 'admin',
        id: 'admin-root',
        nama: 'Administrator CBT',
      },
    });
  });

  // Admin login
  app.post('/api/auth/admin/login', (req, res) => {
    if (!isAdminConfigured()) {
      res.status(400).json({ error: 'Password admin belum diatur. Silakan buat password pertama kali.' });
      return;
    }
    const { passcode } = req.body as { passcode?: unknown };
    if (typeof passcode !== 'string' || !verifyAdminPasscode(passcode.trim())) {
      res.status(401).json({ error: 'Password admin salah.' });
      return;
    }
    const token = signAuthToken('admin', 'admin-root');
    res.json({
      token,
      user: {
        role: 'admin',
        id: 'admin-root',
        nama: 'Administrator CBT',
      },
    });
  });

  // Check student NISN before PIN login / first-time PIN setup
  app.post('/api/auth/student/check', (req, res) => {
    const { nisn } = req.body as { nisn?: unknown };
    if (typeof nisn !== 'string' || !nisn.trim()) {
      res.status(400).json({ error: 'NISN wajib diisi.' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.nisn === nisn.trim());
    if (!student) {
      res.status(404).json({ error: 'NISN tidak terdaftar. Hubungi Operator/Admin sekolah.' });
      return;
    }
    const cls = db.classrooms.find((c) => c.id === student.classId);
    res.json({
      nisn: student.nisn,
      nama: student.nama,
      className: cls?.name ?? '-',
      needsPinSetup: !student.pinHash,
    });
  });

  // Student first-time PIN claim
  app.post('/api/auth/student/claim-pin', (req, res) => {
    const { nisn, pin } = req.body as { nisn?: unknown; pin?: unknown };
    if (typeof nisn !== 'string' || typeof pin !== 'string' || pin.trim().length < 4) {
      res.status(400).json({ error: 'NISN dan PIN minimal 4 karakter wajib diisi.' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.nisn === nisn.trim());
    if (!student) {
      res.status(404).json({ error: 'Siswa tidak ditemukan.' });
      return;
    }
    if (student.pinHash) {
      res.status(409).json({ error: 'Akun siswa sudah memiliki PIN. Gunakan login dengan PIN.' });
      return;
    }
    student.pinHash = hashSecret(pin.trim());
    saveDb(db);
    const cls = db.classrooms.find((c) => c.id === student.classId);
    const token = signAuthToken('student', student.id);
    res.json({
      token,
      user: {
        role: 'student',
        id: student.id,
        nama: student.nama,
        nisn: student.nisn,
        classId: student.classId,
        className: cls?.name,
        jenjang: cls?.jenjang,
      },
    });
  });

  // Student login with NISN + PIN
  app.post('/api/auth/student/login', (req, res) => {
    const { nisn, pin } = req.body as { nisn?: unknown; pin?: unknown };
    if (typeof nisn !== 'string' || typeof pin !== 'string') {
      res.status(400).json({ error: 'NISN dan PIN wajib diisi.' });
      return;
    }
    const db = loadDb();
    const student = db.students.find((s) => s.nisn === nisn.trim());
    if (!student) {
      res.status(401).json({ error: 'NISN tidak terdaftar.' });
      return;
    }
    if (!student.pinHash) {
      res.status(400).json({ error: 'Akun belum diaktivasi. Buat PIN terlebih dahulu.', needsPinSetup: true });
      return;
    }
    if (!verifySecret(pin.trim(), student.pinHash)) {
      res.status(401).json({ error: 'PIN salah.' });
      return;
    }
    const cls = db.classrooms.find((c) => c.id === student.classId);
    const token = signAuthToken('student', student.id);
    res.json({
      token,
      user: {
        role: 'student',
        id: student.id,
        nama: student.nama,
        nisn: student.nisn,
        classId: student.classId,
        className: cls?.name,
        jenjang: cls?.jenjang,
      },
    });
  });

  // Current user profile
  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    if (req.auth!.role === 'admin') {
      res.json({
        user: { role: 'admin', id: 'admin-root', nama: 'Administrator CBT' },
        settings: db.settings,
      });
      return;
    }
    const student = db.students.find((s) => s.id === req.auth!.sub);
    if (!student) {
      res.status(404).json({ error: 'Siswa tidak ditemukan.' });
      return;
    }
    const cls = db.classrooms.find((c) => c.id === student.classId);
    res.json({
      user: {
        role: 'student',
        id: student.id,
        nama: student.nama,
        nisn: student.nisn,
        classId: student.classId,
        className: cls?.name,
        jenjang: cls?.jenjang,
      },
      settings: db.settings,
    });
  });

  // ================= ADMIN ROUTES =================

  app.get('/api/admin/bootstrap', requireAdmin, (_req, res) => {
    const db = loadDb();
    res.json({
      settings: db.settings,
      classrooms: db.classrooms,
      students: db.students.map(toPublicStudent),
      questions: db.questions,
      exams: db.exams,
      sessions: db.sessions,
      violations: db.violations,
      usingEnvPasscode: Boolean(process.env.ADMIN_PASSCODE?.trim()),
    });
  });

  // Settings
  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const db = loadDb();
    const body = req.body as Partial<typeof db.settings>;
    db.settings = {
      ...db.settings,
      schoolName: typeof body.schoolName === 'string' && body.schoolName.trim() ? body.schoolName.trim() : db.settings.schoolName,
      npsn: typeof body.npsn === 'string' && body.npsn.trim() ? body.npsn.trim() : db.settings.npsn,
      principalName: typeof body.principalName === 'string' && body.principalName.trim() ? body.principalName.trim() : db.settings.principalName,
      principalNip: typeof body.principalNip === 'string' && body.principalNip.trim() ? body.principalNip.trim() : db.settings.principalNip,
      address: typeof body.address === 'string' ? body.address.trim() : db.settings.address,
      academicYear: typeof body.academicYear === 'string' && body.academicYear.trim() ? body.academicYear.trim() : db.settings.academicYear,
      defaultLockBrowser: typeof body.defaultLockBrowser === 'boolean' ? body.defaultLockBrowser : db.settings.defaultLockBrowser,
      defaultMaxViolations: typeof body.defaultMaxViolations === 'number' ? Math.max(1, Math.min(10, body.defaultMaxViolations)) : db.settings.defaultMaxViolations,
      showScoreToStudent: typeof body.showScoreToStudent === 'boolean' ? body.showScoreToStudent : db.settings.showScoreToStudent,
      showLeaderboardToStudent: typeof body.showLeaderboardToStudent === 'boolean' ? body.showLeaderboardToStudent : db.settings.showLeaderboardToStudent,
    };
    saveDb(db);
    res.json({ settings: db.settings });
  });

  app.post('/api/admin/change-password', requireAdmin, (req, res) => {
    if (process.env.ADMIN_PASSCODE?.trim()) {
      res.status(400).json({ error: 'Password admin dikelola melalui variabel lingkungan ADMIN_PASSCODE.' });
      return;
    }
    const { currentPasscode, newPasscode } = req.body as { currentPasscode?: unknown; newPasscode?: unknown };
    if (typeof currentPasscode !== 'string' || !verifyAdminPasscode(currentPasscode.trim())) {
      res.status(401).json({ error: 'Password saat ini salah.' });
      return;
    }
    if (typeof newPasscode !== 'string' || newPasscode.trim().length < 6) {
      res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
      return;
    }
    const db = loadDb();
    db.adminAuth.passcodeHash = hashSecret(newPasscode.trim());
    saveDb(db);
    res.json({ ok: true });
  });

  // Classrooms CRUD
  app.post('/api/admin/classrooms', requireAdmin, (req, res) => {
    const { name, jenjang, waliKelas } = req.body as { name?: unknown; jenjang?: unknown; waliKelas?: unknown };
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Nama kelas wajib diisi.' });
      return;
    }
    const jenjangNum = Number(jenjang);
    if (![7, 8, 9].includes(jenjangNum)) {
      res.status(400).json({ error: 'Jenjang harus 7, 8, atau 9.' });
      return;
    }
    const db = loadDb();
    const cls = {
      id: generateId('cls'),
      name: name.trim(),
      jenjang: jenjangNum as 7 | 8 | 9,
      waliKelas: typeof waliKelas === 'string' ? waliKelas.trim() : '-',
    };
    db.classrooms.push(cls);
    saveDb(db);
    res.json({ classroom: cls });
  });

  app.put('/api/admin/classrooms/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    const cls = db.classrooms.find((c) => c.id === req.params.id);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const { name, jenjang, waliKelas } = req.body as { name?: unknown; jenjang?: unknown; waliKelas?: unknown };
    if (typeof name === 'string' && name.trim()) cls.name = name.trim();
    if ([7, 8, 9].includes(Number(jenjang))) cls.jenjang = Number(jenjang) as 7 | 8 | 9;
    if (typeof waliKelas === 'string') cls.waliKelas = waliKelas.trim();
    saveDb(db);
    res.json({ classroom: cls });
  });

  app.delete('/api/admin/classrooms/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    const hasStudents = db.students.some((s) => s.classId === req.params.id);
    if (hasStudents) {
      res.status(400).json({ error: 'Kelas masih memiliki siswa. Pindahkan atau hapus siswa terlebih dahulu.' });
      return;
    }
    db.classrooms = db.classrooms.filter((c) => c.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // Students CRUD
  app.post('/api/admin/students', requireAdmin, (req, res) => {
    const { nisn, nama, classId, jenisKelamin, pin } = req.body as {
      nisn?: unknown;
      nama?: unknown;
      classId?: unknown;
      jenisKelamin?: unknown;
      pin?: unknown;
    };
    if (typeof nisn !== 'string' || !nisn.trim() || typeof nama !== 'string' || !nama.trim() || typeof classId !== 'string') {
      res.status(400).json({ error: 'NISN, Nama, dan Kelas wajib diisi.' });
      return;
    }
    const db = loadDb();
    if (db.students.some((s) => s.nisn === nisn.trim())) {
      res.status(409).json({ error: 'NISN sudah terdaftar.' });
      return;
    }
    if (!db.classrooms.some((c) => c.id === classId)) {
      res.status(400).json({ error: 'Kelas tidak valid.' });
      return;
    }
    const newStu = {
      id: generateId('stu'),
      nisn: nisn.trim(),
      nama: nama.trim(),
      classId,
      jenisKelamin: jenisKelamin === 'P' ? ('P' as const) : ('L' as const),
      pinHash: typeof pin === 'string' && pin.trim().length >= 4 ? hashSecret(pin.trim()) : null,
    };
    db.students.push(newStu);
    saveDb(db);
    res.json({ student: toPublicStudent(newStu) });
  });

  app.put('/api/admin/students/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    const stu = db.students.find((s) => s.id === req.params.id);
    if (!stu) {
      res.status(404).json({ error: 'Siswa tidak ditemukan.' });
      return;
    }
    const { nisn, nama, classId, jenisKelamin, resetPin, newPin } = req.body as {
      nisn?: unknown;
      nama?: unknown;
      classId?: unknown;
      jenisKelamin?: unknown;
      resetPin?: unknown;
      newPin?: unknown;
    };
    if (typeof nisn === 'string' && nisn.trim()) {
      if (db.students.some((s) => s.nisn === nisn.trim() && s.id !== stu.id)) {
        res.status(409).json({ error: 'NISN sudah dipakai siswa lain.' });
        return;
      }
      stu.nisn = nisn.trim();
    }
    if (typeof nama === 'string' && nama.trim()) stu.nama = nama.trim();
    if (typeof classId === 'string' && db.classrooms.some((c) => c.id === classId)) stu.classId = classId;
    if (jenisKelamin === 'L' || jenisKelamin === 'P') stu.jenisKelamin = jenisKelamin;
    if (resetPin === true) stu.pinHash = null;
    if (typeof newPin === 'string' && newPin.trim().length >= 4) {
      stu.pinHash = hashSecret(newPin.trim());
    }
    saveDb(db);
    res.json({ student: toPublicStudent(stu) });
  });

  app.delete('/api/admin/students/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    db.students = db.students.filter((s) => s.id !== req.params.id);
    db.sessions = db.sessions.filter((sess) => sess.studentId !== req.params.id);
    db.violations = db.violations.filter((v) => v.studentId !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // Media Upload (Image / Video for Questions and Options)
  app.post('/api/admin/media/upload', requireFirebaseAuth, (req, res) => {
    const { mimeType, base64Data } = req.body as {
      filename?: unknown;
      mimeType?: unknown;
      base64Data?: unknown;
    };

    if (typeof mimeType !== 'string' || !(mimeType in ALLOWED_MEDIA_MIME)) {
      res.status(400).json({
        error: 'Format media tidak didukung. Gunakan gambar (PNG/JPG/WEBP/GIF) atau video (MP4/WEBM/MOV).',
      });
      return;
    }

    if (typeof base64Data !== 'string' || !base64Data.trim()) {
      res.status(400).json({ error: 'Data file media kosong.' });
      return;
    }

    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',').pop() || '' : base64Data;
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.length === 0) {
      res.status(400).json({ error: 'File media tidak valid atau kosong.' });
      return;
    }

    if (buffer.length > MAX_MEDIA_BYTES) {
      res.status(413).json({ error: 'Ukuran file melebihi batas maksimal 25 MB.' });
      return;
    }

    const meta = ALLOWED_MEDIA_MIME[mimeType];
    const safeFilename = `${crypto.randomUUID()}${meta.ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, safeFilename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Lokasi penyimpanan tidak valid.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.json({
      kind: meta.kind,
      url: `/uploads/${safeFilename}`,
    });
  });

  // Questions CRUD & Batch Excel Import
  app.post('/api/admin/questions', requireAdmin, (req, res) => {
    const q = req.body as Partial<Question>;
    if (!q.prompt || !q.subject || !q.type) {
      res.status(400).json({ error: 'Mata pelajaran, tipe soal, dan pertanyaan wajib diisi.' });
      return;
    }
    const db = loadDb();
    const created: Question = {
      id: generateId('q'),
      subject: String(q.subject).trim(),
      type: q.type,
      prompt: String(q.prompt).trim(),
      media: sanitizeMediaAttachment(q.media),
      options: sanitizeQuestionOptions(q.options),
      correctOption: q.correctOption,
      correctOptions: q.correctOptions,
      statements: q.statements,
      pairs: q.pairs,
      correctAnswer: q.correctAnswer,
      points: typeof q.points === 'number' && q.points > 0 ? q.points : 10,
      difficulty: q.difficulty || 'Sedang',
      explanation: q.explanation || '',
      createdAt: new Date().toISOString(),
    };
    db.questions.push(created);
    saveDb(db);
    res.json({ question: created });
  });

  app.post('/api/admin/questions/bulk', requireAdmin, (req, res) => {
    const { questions } = req.body as { questions?: Array<Partial<Question>> };
    if (!Array.isArray(questions) || questions.length === 0) {
      res.status(400).json({ error: 'Daftar soal tidak boleh kosong.' });
      return;
    }
    const db = loadDb();
    const added: Question[] = [];
    for (const q of questions) {
      if (!q.prompt || !q.subject || !q.type) continue;
      const created: Question = {
        id: generateId('q'),
        subject: String(q.subject).trim(),
        type: q.type,
        prompt: String(q.prompt).trim(),
        media: sanitizeMediaAttachment(q.media),
        options: sanitizeQuestionOptions(q.options),
        correctOption: q.correctOption,
        correctOptions: q.correctOptions,
        statements: q.statements,
        pairs: q.pairs,
        correctAnswer: q.correctAnswer,
        points: typeof q.points === 'number' && q.points > 0 ? q.points : 10,
        difficulty: q.difficulty || 'Sedang',
        explanation: q.explanation || '',
        createdAt: new Date().toISOString(),
      };
      db.questions.push(created);
      added.push(created);
    }
    saveDb(db);
    res.json({ importedCount: added.length, questions: added });
  });

  app.put('/api/admin/questions/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    const idx = db.questions.findIndex((item) => item.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Soal tidak ditemukan.' });
      return;
    }
    const existing = db.questions[idx];
    const body = req.body as Partial<Question>;
    const hasMediaField = Object.prototype.hasOwnProperty.call(body, 'media');
    const hasOptionsField = Object.prototype.hasOwnProperty.call(body, 'options');
    db.questions[idx] = {
      ...existing,
      ...body,
      media: hasMediaField ? sanitizeMediaAttachment(body.media) : existing.media,
      options: hasOptionsField ? sanitizeQuestionOptions(body.options) : existing.options,
      id: existing.id,
      createdAt: existing.createdAt,
    };
    saveDb(db);
    res.json({ question: db.questions[idx] });
  });

  app.delete('/api/admin/questions/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    db.questions = db.questions.filter((q) => q.id !== req.params.id);
    for (const exam of db.exams) {
      exam.questionIds = exam.questionIds.filter((qId) => qId !== req.params.id);
    }
    saveDb(db);
    res.json({ ok: true });
  });

  // Exams CRUD
  app.post('/api/admin/exams', requireAdmin, (req, res) => {
    const body = req.body as Partial<Exam>;
    if (!body.title || !body.subject || !Array.isArray(body.classIds) || body.classIds.length === 0) {
      res.status(400).json({ error: 'Judul ujian, mata pelajaran, dan minimal satu kelas target wajib diisi.' });
      return;
    }
    const db = loadDb();
    const exam: Exam = {
      id: generateId('exam'),
      title: String(body.title).trim(),
      subject: String(body.subject).trim(),
      description: String(body.description ?? '').trim(),
      classIds: body.classIds,
      questionIds: Array.isArray(body.questionIds) ? body.questionIds : [],
      durationMinutes: typeof body.durationMinutes === 'number' && body.durationMinutes > 0 ? body.durationMinutes : 60,
      token:
        typeof body.token === 'string' && body.token.trim()
          ? body.token.trim().toUpperCase()
          : Math.random().toString(36).substring(2, 8).toUpperCase(),
      requireToken: typeof body.requireToken === 'boolean' ? body.requireToken : true,
      shuffleQuestions: Boolean(body.shuffleQuestions),
      shuffleOptions: Boolean(body.shuffleOptions),
      lockBrowser: typeof body.lockBrowser === 'boolean' ? body.lockBrowser : db.settings.defaultLockBrowser,
      maxViolations: typeof body.maxViolations === 'number' ? Math.max(1, body.maxViolations) : db.settings.defaultMaxViolations,
      status: body.status || 'aktif',
      createdAt: new Date().toISOString(),
    };
    db.exams.push(exam);
    saveDb(db);
    res.json({ exam });
  });

  app.put('/api/admin/exams/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    const idx = db.exams.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Ujian tidak ditemukan.' });
      return;
    }
    const existing = db.exams[idx];
    const body = req.body as Partial<Exam>;
    db.exams[idx] = {
      ...existing,
      ...body,
      id: existing.id,
      createdAt: existing.createdAt,
    };
    saveDb(db);
    res.json({ exam: db.exams[idx] });
  });

  app.delete('/api/admin/exams/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    db.exams = db.exams.filter((e) => e.id !== req.params.id);
    db.sessions = db.sessions.filter((s) => s.examId !== req.params.id);
    db.violations = db.violations.filter((v) => v.examId !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // Admin: Unlock student session, force-submit, or manual essay grading
  app.post('/api/admin/sessions/:id/unlock', requireAdmin, (req, res) => {
    const db = loadDb();
    const sess = db.sessions.find((s) => s.id === req.params.id);
    if (!sess) {
      res.status(404).json({ error: 'Sesi ujian tidak ditemukan.' });
      return;
    }
    const { resetViolations } = req.body as { resetViolations?: boolean };
    if (sess.status === 'locked') {
      sess.status = 'in_progress';
      sess.lockReason = undefined;
    }
    if (resetViolations) {
      sess.violationCount = 0;
    }
    for (const v of db.violations) {
      if (v.sessionId === sess.id) v.resolved = true;
    }
    saveDb(db);
    res.json({ session: sess });
  });

  app.post('/api/admin/sessions/:id/force-submit', requireAdmin, (req, res) => {
    const db = loadDb();
    const sess = db.sessions.find((s) => s.id === req.params.id);
    if (!sess) {
      res.status(404).json({ error: 'Sesi ujian tidak ditemukan.' });
      return;
    }
    const exam = db.exams.find((e) => e.id === sess.examId);
    if (exam) {
      const result = evaluateSessionScore(exam, db.questions, sess.answers, sess.manualScores);
      sess.score = result.score;
      sess.maxScore = result.maxScore;
      sess.percentage = result.percentage;
    }
    sess.status = 'submitted';
    sess.submittedAt = new Date().toISOString();
    sess.lockReason = undefined;
    for (const v of db.violations) {
      if (v.sessionId === sess.id) v.resolved = true;
    }
    saveDb(db);
    res.json({ session: sess });
  });

  app.post('/api/admin/sessions/:id/grade', requireAdmin, (req, res) => {
    const db = loadDb();
    const sess = db.sessions.find((s) => s.id === req.params.id);
    if (!sess) {
      res.status(404).json({ error: 'Sesi tidak ditemukan.' });
      return;
    }
    const exam = db.exams.find((e) => e.id === sess.examId);
    if (!exam) {
      res.status(404).json({ error: 'Ujian tidak ditemukan.' });
      return;
    }
    const { manualScores } = req.body as { manualScores?: Record<string, number> };
    if (manualScores && typeof manualScores === 'object') {
      sess.manualScores = { ...sess.manualScores, ...manualScores };
    }
    const result = evaluateSessionScore(exam, db.questions, sess.answers, sess.manualScores);
    sess.score = result.score;
    sess.maxScore = result.maxScore;
    sess.percentage = result.percentage;
    saveDb(db);
    res.json({ session: sess });
  });

  // Admin: Selective Reset / Delete Data
  app.post('/api/admin/reset-data', requireAdmin, (req, res) => {
    const { targets } = req.body as { targets?: unknown };
    const validTargets = new Set([
      'sessions',
      'violations',
      'exams',
      'questions',
      'students',
      'classrooms',
    ]);
    const selected = Array.isArray(targets)
      ? targets.filter((t): t is string => typeof t === 'string' && validTargets.has(t))
      : [];

    if (selected.length === 0) {
      res.status(400).json({ error: 'Pilih minimal satu jenis data untuk dihapus.' });
      return;
    }

    const db = loadDb();
    const selSet = new Set(selected);

    if (selSet.has('classrooms') && !selSet.has('students') && db.students.length > 0) {
      res.status(400).json({
        error: 'Untuk menghapus Data Kelas, centang juga Data Siswa agar tidak ada siswa tanpa kelas.',
      });
      return;
    }

    const deletedSummary: Record<string, number> = {};

    if (selSet.has('violations')) {
      deletedSummary.violations = db.violations.length;
      db.violations = [];
      for (const sess of db.sessions) {
        sess.violationCount = 0;
        if (sess.status === 'locked') {
          sess.status = 'in_progress';
          sess.lockReason = undefined;
        }
      }
    }

    if (selSet.has('sessions')) {
      deletedSummary.sessions = db.sessions.length;
      deletedSummary.violations = (deletedSummary.violations ?? 0) || db.violations.length;
      db.sessions = [];
      db.violations = [];
    }

    if (selSet.has('exams')) {
      deletedSummary.exams = db.exams.length;
      if (!selSet.has('sessions')) {
        deletedSummary.sessions = db.sessions.length;
      }
      db.exams = [];
      db.sessions = [];
      db.violations = [];
    }

    if (selSet.has('questions')) {
      deletedSummary.questions = db.questions.length;
      db.questions = [];
      for (const exam of db.exams) {
        exam.questionIds = [];
      }
    }

    if (selSet.has('students')) {
      deletedSummary.students = db.students.length;
      db.students = [];
      db.sessions = [];
      db.violations = [];
    }

    if (selSet.has('classrooms')) {
      deletedSummary.classrooms = db.classrooms.length;
      db.classrooms = [];
      for (const exam of db.exams) {
        exam.classIds = [];
      }
    }

    saveDb(db);
    res.json({ ok: true, deletedSummary });
  });

  // Admin: Restore initial sample dataset (keeps adminAuth & settings intact)
  app.post('/api/admin/restore-sample', requireAdmin, (_req, res) => {
    const db = loadDb();
    const seed = createInitialSeed();
    db.classrooms = seed.classrooms;
    db.students = seed.students;
    db.questions = seed.questions;
    db.exams = seed.exams;
    db.sessions = seed.sessions;
    db.violations = seed.violations;
    saveDb(db);
    res.json({ ok: true });
  });

  // ================= STUDENT ROUTES =================

  // Student Home: check active assigned exams that aren't submitted yet
  app.get('/api/student/home', requireStudent, (req: AuthedRequest, res) => {
    const db = loadDb();
    const student = db.students.find((s) => s.id === req.auth!.sub);
    if (!student) {
      res.status(404).json({ error: 'Siswa tidak ditemukan.' });
      return;
    }

    // Active exams assigned to student's class that are NOT submitted yet
    const assignedExams = db.exams
      .filter((exam) => exam.status === 'aktif' && exam.classIds.includes(student.classId))
      .map((exam) => {
        const sess = db.sessions.find((s) => s.examId === exam.id && s.studentId === student.id);
        return {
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
        };
      })
      .filter((item) => item.sessionStatus !== 'submitted');

    res.json({
      settings: db.settings,
      activeExams: assignedExams,
    });
  });

  // Start or Resume Exam
  app.post('/api/student/exams/:examId/start', requireStudent, (req: AuthedRequest, res) => {
    const db = loadDb();
    const student = db.students.find((s) => s.id === req.auth!.sub);
    if (!student) {
      res.status(404).json({ error: 'Siswa tidak ditemukan.' });
      return;
    }
    const exam = db.exams.find((e) => e.id === req.params.examId);
    if (!exam || exam.status !== 'aktif' || !exam.classIds.includes(student.classId)) {
      res.status(404).json({ error: 'Ujian tidak tersedia untuk kelas Anda.' });
      return;
    }

    let session = db.sessions.find((s) => s.examId === exam.id && s.studentId === student.id);
    if (session && session.status === 'submitted') {
      res.status(400).json({ error: 'Anda sudah menyelesaikan ujian ini.' });
      return;
    }

    if (!session) {
      if (exam.requireToken) {
        const { token } = req.body as { token?: unknown };
        if (typeof token !== 'string' || token.trim().toUpperCase() !== exam.token.toUpperCase()) {
          res.status(403).json({ error: 'Token ujian tidak valid.' });
          return;
        }
      }
      const order = exam.shuffleQuestions ? shuffleArray(exam.questionIds) : [...exam.questionIds];
      session = {
        id: generateId('sess'),
        examId: exam.id,
        studentId: student.id,
        startedAt: new Date().toISOString(),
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
      db.sessions.push(session);
      saveDb(db);
    }

    const qMap = new Map(db.questions.map((q) => [q.id, q]));
    const orderedQuestions: StudentQuestion[] = session.questionOrder
      .map((qId) => qMap.get(qId))
      .filter((q): q is Question => Boolean(q))
      .map((q) => toStudentQuestion(q, exam.shuffleOptions));

    const elapsedSeconds = Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 1000);
    const remainingSeconds = Math.max(0, exam.durationMinutes * 60 - elapsedSeconds);

    res.json({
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
    });
  });

  // Poll session status (to see if Admin unlocked or force-submitted!)
  app.get('/api/student/sessions/:sessionId/status', requireStudent, (req: AuthedRequest, res) => {
    const db = loadDb();
    const sess = db.sessions.find((s) => s.id === req.params.sessionId && s.studentId === req.auth!.sub);
    if (!sess) {
      res.status(404).json({ error: 'Sesi tidak ditemukan.' });
      return;
    }
    const exam = db.exams.find((e) => e.id === sess.examId);
    const elapsedSeconds = Math.floor((Date.now() - new Date(sess.startedAt).getTime()) / 1000);
    const remainingSeconds = exam ? Math.max(0, exam.durationMinutes * 60 - elapsedSeconds) : 0;
    res.json({
      status: sess.status,
      violationCount: sess.violationCount,
      lockReason: sess.lockReason,
      remainingSeconds,
      examStatus: exam?.status ?? 'selesai',
    });
  });

  // Auto-save answer & flags
  app.post('/api/student/sessions/:sessionId/save', requireStudent, (req: AuthedRequest, res) => {
    const db = loadDb();
    const sess = db.sessions.find((s) => s.id === req.params.sessionId && s.studentId === req.auth!.sub);
    if (!sess) {
      res.status(404).json({ error: 'Sesi tidak ditemukan.' });
      return;
    }
    if (sess.status !== 'in_progress') {
      res.status(403).json({ error: 'Sesi sedang terkunci atau sudah selesai.', status: sess.status });
      return;
    }
    const { answers, flaggedIds } = req.body as {
      answers?: Record<string, unknown>;
      flaggedIds?: string[];
    };
    if (answers && typeof answers === 'object') {
      sess.answers = { ...sess.answers, ...answers };
    }
    if (Array.isArray(flaggedIds)) {
      sess.flaggedIds = flaggedIds.filter((x): x is string => typeof x === 'string');
    }
    saveDb(db);
    res.json({ ok: true });
  });

  // Report violation & auto-lock if configured
  app.post('/api/student/sessions/:sessionId/violation', requireStudent, (req: AuthedRequest, res) => {
    const db = loadDb();
    const sess = db.sessions.find((s) => s.id === req.params.sessionId && s.studentId === req.auth!.sub);
    if (!sess) {
      res.status(404).json({ error: 'Sesi tidak ditemukan.' });
      return;
    }
    if (sess.status === 'submitted') {
      res.json({ status: sess.status, violationCount: sess.violationCount });
      return;
    }
    const exam = db.exams.find((e) => e.id === sess.examId);
    const { type, description } = req.body as { type?: ViolationType; description?: string };
    const validType: ViolationType =
      type && ['fullscreen_exit', 'tab_switch', 'window_blur', 'exit_attempt', 'restricted_key'].includes(type)
        ? type
        : 'exit_attempt';

    sess.violationCount += 1;
    const log: ViolationLog = {
      id: generateId('viol'),
      sessionId: sess.id,
      examId: sess.examId,
      studentId: sess.studentId,
      type: validType,
      description: description || 'Siswa terdeteksi keluar dari layar ujian.',
      timestamp: new Date().toISOString(),
      resolved: false,
    };
    db.violations.unshift(log);

    const maxViol = exam?.maxViolations ?? db.settings.defaultMaxViolations;
    if (exam?.lockBrowser && sess.violationCount >= maxViol) {
      sess.status = 'locked';
      sess.lockReason = `Ujian dikunci otomatis karena pelanggaran (${sess.violationCount}/${maxViol}): ${log.description}`;
    }

    saveDb(db);
    res.json({
      status: sess.status,
      violationCount: sess.violationCount,
      maxViolations: maxViol,
      lockReason: sess.lockReason,
    });
  });

  // Submit exam
  app.post('/api/student/sessions/:sessionId/submit', requireStudent, (req: AuthedRequest, res) => {
    const db = loadDb();
    const sess = db.sessions.find((s) => s.id === req.params.sessionId && s.studentId === req.auth!.sub);
    if (!sess) {
      res.status(404).json({ error: 'Sesi tidak ditemukan.' });
      return;
    }
    if (sess.status === 'locked') {
      res.status(403).json({ error: 'Ujian terkunci karena pelanggaran. Hubungi pengawas untuk membuka kunci atau menyelesaikan ujian.' });
      return;
    }
    if (sess.status === 'submitted') {
      res.json({ session: sess });
      return;
    }
    const { answers } = req.body as { answers?: Record<string, unknown> };
    if (answers && typeof answers === 'object') {
      sess.answers = { ...sess.answers, ...answers };
    }
    const exam = db.exams.find((e) => e.id === sess.examId);
    if (exam) {
      const result = evaluateSessionScore(exam, db.questions, sess.answers, sess.manualScores);
      sess.score = result.score;
      sess.maxScore = result.maxScore;
      sess.percentage = result.percentage;
    }
    sess.status = 'submitted';
    sess.submittedAt = new Date().toISOString();
    saveDb(db);
    res.json({
      session: sess,
      showScore: db.settings.showScoreToStudent,
    });
  });

  // Student: Nilai Saya
  app.get('/api/student/scores', requireStudent, (req: AuthedRequest, res) => {
    const db = loadDb();
    const mySessions = db.sessions
      .filter((s) => s.studentId === req.auth!.sub)
      .map((s) => {
        const exam = db.exams.find((e) => e.id === s.examId);
        return {
          sessionId: s.id,
          examId: s.examId,
          examTitle: exam?.title ?? 'Ujian',
          subject: exam?.subject ?? '-',
          startedAt: s.startedAt,
          submittedAt: s.submittedAt,
          status: s.status,
          score: db.settings.showScoreToStudent ? s.score : 0,
          maxScore: s.maxScore,
          percentage: db.settings.showScoreToStudent ? s.percentage : 0,
          violationCount: s.violationCount,
        };
      })
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

    res.json({
      showScoreToStudent: db.settings.showScoreToStudent,
      scores: mySessions,
    });
  });

  // Student: Papan Peringkat (filter antar kelas or antar jenjang + optional examId)
  app.get('/api/student/leaderboard', requireStudent, (req: AuthedRequest, res) => {
    const db = loadDb();
    if (!db.settings.showLeaderboardToStudent) {
      res.json({ enabled: false, entries: [], classrooms: db.classrooms, exams: [] });
      return;
    }

    const scope = req.query.scope === 'jenjang' ? 'jenjang' : 'kelas';
    const classId = typeof req.query.classId === 'string' ? req.query.classId : 'all';
    const jenjang = req.query.jenjang ? Number(req.query.jenjang) : 0;
    const examId = typeof req.query.examId === 'string' ? req.query.examId : 'all';

    const classMap = new Map(db.classrooms.map((c) => [c.id, c]));

    const entriesRaw: LeaderboardEntry[] = [];
    for (const stu of db.students) {
      const cls = classMap.get(stu.classId);
      if (!cls) continue;
      if (scope === 'kelas' && classId !== 'all' && stu.classId !== classId) continue;
      if (scope === 'jenjang' && jenjang > 0 && cls.jenjang !== jenjang) continue;

      const stuSessions = db.sessions.filter(
        (s) => s.studentId === stu.id && s.status === 'submitted' && (examId === 'all' || s.examId === examId)
      );
      if (stuSessions.length === 0) continue;

      const avg =
        stuSessions.reduce((acc, item) => acc + item.percentage, 0) / stuSessions.length;
      const totalViol = stuSessions.reduce((acc, item) => acc + item.violationCount, 0);

      entriesRaw.push({
        rank: 0,
        studentId: stu.id,
        nisn: stu.nisn,
        nama: stu.nama,
        classId: stu.classId,
        className: cls.name,
        jenjang: cls.jenjang,
        averageScore: Math.round(avg * 10) / 10,
        examsCompleted: stuSessions.length,
        totalViolations: totalViol,
      });
    }

    entriesRaw.sort((a, b) => {
      if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
      return a.totalViolations - b.totalViolations;
    });

    const ranked = entriesRaw.map((item, idx) => ({ ...item, rank: idx + 1 }));

    res.json({
      enabled: true,
      entries: ranked,
      classrooms: db.classrooms,
      exams: db.exams.map((e) => ({ id: e.id, title: e.title, subject: e.subject })),
    });
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware or static production build
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const PORT = 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CBT SMP Kristen Waibakul server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
