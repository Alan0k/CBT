import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  Classroom,
  Exam,
  ExamSession,
  Question,
  SchoolSettings,
  Student,
  ViolationLog,
} from '../src/types';

export interface StoredStudent extends Omit<Student, 'hasPin'> {
  pinHash: string | null;
}

export interface DatabaseState {
  adminAuth: {
    passcodeHash: string | null;
  };
  settings: SchoolSettings;
  classrooms: Classroom[];
  students: StoredStudent[];
  questions: Question[];
  exams: Exam[];
  sessions: ExamSession[];
  violations: ViolationLog[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'cbt-db.json');

// Ephemeral HMAC signing key fallback (never persisted to disk)
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : EPHEMERAL_SESSION_SECRET;
}

export function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(plain: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export function verifyPlaintextConstantTime(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export interface TokenPayload {
  role: 'admin' | 'student';
  sub: string;
  iat: number;
  exp: number;
}

export function signAuthToken(role: 'admin' | 'student', sub: string): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    role,
    sub,
    iat: now,
    exp: now + 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.sub || !payload.role || !payload.exp) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function createInitialSeed(): DatabaseState {
  const now = new Date().toISOString();
  const classrooms: Classroom[] = [
    { id: 'cls-7a', name: 'VII-A', jenjang: 7, waliKelas: 'Yuliana Kadek, S.Pd.' },
    { id: 'cls-7b', name: 'VII-B', jenjang: 7, waliKelas: 'Matius Umbu, S.Pd.' },
    { id: 'cls-8a', name: 'VIII-A', jenjang: 8, waliKelas: 'Debora Rambu, S.Pd.' },
    { id: 'cls-8b', name: 'VIII-B', jenjang: 8, waliKelas: 'Petrus Lalo, S.Pd.' },
    { id: 'cls-9a', name: 'IX-A', jenjang: 9, waliKelas: 'Esther Ina, S.Pd., Gr.' },
    { id: 'cls-9b', name: 'IX-B', jenjang: 9, waliKelas: 'Daniel Ndara, S.Pd.' },
  ];

  // Seeded students start with pinHash: null so first-time sign-in lets them claim their PIN cleanly
  const students: StoredStudent[] = [
    { id: 'stu-01', nisn: '0091234001', nama: 'Aristo Umbu Nggiku', classId: 'cls-7a', jenisKelamin: 'L', pinHash: null },
    { id: 'stu-02', nisn: '0091234002', nama: 'Beatrix Rambu Kareri', classId: 'cls-7a', jenisKelamin: 'P', pinHash: null },
    { id: 'stu-03', nisn: '0091234003', nama: 'Christian Dapa Ole', classId: 'cls-7b', jenisKelamin: 'L', pinHash: null },
    { id: 'stu-04', nisn: '0091234004', nama: 'Damaris Ina Peda', classId: 'cls-7b', jenisKelamin: 'P', pinHash: null },
    { id: 'stu-05', nisn: '0081234005', nama: 'Emanuel Bora', classId: 'cls-8a', jenisKelamin: 'L', pinHash: null },
    { id: 'stu-06', nisn: '0081234006', nama: 'Febriani Rambu Lika', classId: 'cls-8a', jenisKelamin: 'P', pinHash: null },
    { id: 'stu-07', nisn: '0081234007', nama: 'Gabriel Tari Watu', classId: 'cls-8b', jenisKelamin: 'L', pinHash: null },
    { id: 'stu-08', nisn: '0081234008', nama: 'Helena Nona Kaka', classId: 'cls-8b', jenisKelamin: 'P', pinHash: null },
    { id: 'stu-09', nisn: '0071234009', nama: 'Imanuel Lende', classId: 'cls-9a', jenisKelamin: 'L', pinHash: null },
    { id: 'stu-10', nisn: '0071234010', nama: 'Jessica Rambu Podu', classId: 'cls-9a', jenisKelamin: 'P', pinHash: null },
    { id: 'stu-11', nisn: '0071234011', nama: 'Kristoforus Woli', classId: 'cls-9b', jenisKelamin: 'L', pinHash: null },
    { id: 'stu-12', nisn: '0071234012', nama: 'Lidia Moto Kadi', classId: 'cls-9b', jenisKelamin: 'P', pinHash: null },
  ];

  const questions: Question[] = [
    {
      id: 'q-mat-1',
      subject: 'Matematika',
      type: 'pilihan_ganda',
      prompt: 'Hasil dari (-18) + 24 : (-4) × 3 adalah ...',
      options: [
        { key: 'A', text: '-36' },
        { key: 'B', text: '-24' },
        { key: 'C', text: '-12' },
        { key: 'D', text: '0' },
      ],
      correctOption: 'A',
      points: 10,
      difficulty: 'Sedang',
      explanation: 'Operasi pembagian dan perkalian didahulukan: 24 : (-4) = -6, lalu (-6) × 3 = -18. Maka (-18) + (-18) = -36.',
      createdAt: now,
    },
    {
      id: 'q-mat-2',
      subject: 'Matematika',
      type: 'pilihan_ganda_kompleks',
      prompt: 'Manakah di antara bilangan berikut yang merupakan bilangan prima? (Pilih semua yang benar)',
      options: [
        { key: 'A', text: '13' },
        { key: 'B', text: '21' },
        { key: 'C', text: '29' },
        { key: 'D', text: '33' },
      ],
      correctOptions: ['A', 'C'],
      points: 15,
      difficulty: 'Mudah',
      explanation: '13 dan 29 hanya habis dibagi 1 dan dirinya sendiri. 21 = 3×7 dan 33 = 3×11.',
      createdAt: now,
    },
    {
      id: 'q-mat-3',
      subject: 'Matematika',
      type: 'benar_salah',
      prompt: 'Tentukan nilai kebenaran dari setiap pernyataan mengenai bangun datar segitiga dan persegi panjang berikut:',
      statements: [
        { id: 'st-1', text: 'Jumlah ketiga sudut dalam segitiga selalu 180 derajat.', answer: 'Benar' },
        { id: 'st-2', text: 'Semua segitiga sama kaki memiliki tiga sisi yang sama panjang.', answer: 'Salah' },
        { id: 'st-3', text: 'Keliling persegi dengan sisi 8 cm adalah 32 cm.', answer: 'Benar' },
      ],
      points: 15,
      difficulty: 'Mudah',
      explanation: 'Segitiga sama kaki hanya memiliki dua sisi yang sama panjang, sedangkan yang ketiga sisinya sama adalah segitiga sama sisi.',
      createdAt: now,
    },
    {
      id: 'q-mat-4',
      subject: 'Matematika',
      type: 'menjodohkan',
      prompt: 'Pasangkan bentuk aljabar atau operasi hitung di sebelah kiri dengan hasil yang tepat di sebelah kanan:',
      pairs: [
        { id: 'pr-1', left: '3x + 5x', right: '8x' },
        { id: 'pr-2', left: '2(x + 4)', right: '2x + 8' },
        { id: 'pr-3', left: '15² - 5²', right: '200' },
      ],
      points: 15,
      difficulty: 'Sedang',
      explanation: '15² - 5² = 225 - 25 = 200.',
      createdAt: now,
    },
    {
      id: 'q-mat-5',
      subject: 'Matematika',
      type: 'isian_singkat',
      prompt: 'Sebuah taman berbentuk persegi panjang memiliki panjang 14 meter dan lebar 9 meter. Berapakah luas taman tersebut dalam meter persegi? (Tulis angkanya saja)',
      correctAnswer: '126',
      points: 15,
      difficulty: 'Mudah',
      explanation: 'Luas = panjang × lebar = 14 × 9 = 126 m².',
      createdAt: now,
    },
    {
      id: 'q-ipa-1',
      subject: 'IPA',
      type: 'pilihan_ganda',
      prompt: 'Besaran pokok dalam Sistem Internasional (SI) yang memiliki satuan Kelvin adalah ...',
      options: [
        { key: 'A', text: 'Massa' },
        { key: 'B', text: 'Suhu' },
        { key: 'C', text: 'Kuat Arus Listrik' },
        { key: 'D', text: 'Intensitas Cahaya' },
      ],
      correctOption: 'B',
      points: 10,
      difficulty: 'Mudah',
      explanation: 'Kelvin (K) merupakan satuan SI untuk besaran pokok suhu.',
      createdAt: now,
    },
    {
      id: 'q-ipa-2',
      subject: 'IPA',
      type: 'benar_salah',
      prompt: 'Tentukan Benar atau Salah pernyataan mengenai sel tumbuhan dan sel hewan berikut:',
      statements: [
        { id: 'st-ipa-1', text: 'Sel tumbuhan memiliki dinding sel dan kloroplas.', answer: 'Benar' },
        { id: 'st-ipa-2', text: 'Mitokondria berfungsi sebagai tempat respirasi sel untuk menghasilkan energi.', answer: 'Benar' },
      ],
      points: 10,
      difficulty: 'Sedang',
      explanation: 'Dinding sel dan kloroplas hanya dimiliki oleh sel tumbuhan.',
      createdAt: now,
    },
    {
      id: 'q-bind-1',
      subject: 'Bahasa Indonesia',
      type: 'pilihan_ganda',
      prompt: 'Paragraf yang kalimat utamanya terletak di awal paragraf disebut paragraf ...',
      options: [
        { key: 'A', text: 'Induktif' },
        { key: 'B', text: 'Deduktif' },
        { key: 'C', text: 'Campuran' },
        { key: 'D', text: 'Naratif' },
      ],
      correctOption: 'B',
      points: 10,
      difficulty: 'Mudah',
      explanation: 'Paragraf deduktif diawali kalimat utama (umum) lalu diikuti kalimat penjelas (khusus).',
      createdAt: now,
    },
    {
      id: 'q-pak-1',
      subject: 'Pendidikan Agama Kristen',
      type: 'pilihan_ganda',
      prompt: 'Buah Roh menurut surat Galatia 5:22-23 diawali dengan sifat utama yaitu ...',
      options: [
        { key: 'A', text: 'Kasih' },
        { key: 'B', text: 'Keadilan' },
        { key: 'C', text: 'Keberanian' },
        { key: 'D', text: 'Pengetahuan' },
      ],
      correctOption: 'A',
      points: 10,
      difficulty: 'Mudah',
      explanation: 'Galatia 5:22 menuliskan: Tetapi buah Roh ialah kasih, sukacita, damai sejahtera, kesabaran, kemurahan, kebaikan, kesetiaan.',
      createdAt: now,
    },
  ];

  const exams: Exam[] = [
    {
      id: 'exam-pts-mat-7',
      title: 'Penilaian Tengah Semester Ganjil — Matematika Kelas VII',
      subject: 'Matematika',
      description: 'Ujian CBT resmi SMP Kristen Waibakul Tahun Ajaran 2026/2027. Terdiri dari 5 tipe soal AKM (Pilihan Ganda, Kompleks, Benar/Salah, Menjodohkan, dan Isian Singkat).',
      classIds: ['cls-7a', 'cls-7b'],
      questionIds: ['q-mat-1', 'q-mat-2', 'q-mat-3', 'q-mat-4', 'q-mat-5'],
      durationMinutes: 60,
      token: 'WKB701',
      requireToken: true,
      shuffleQuestions: false,
      shuffleOptions: false,
      lockBrowser: true,
      maxViolations: 2,
      status: 'aktif',
      createdAt: now,
    },
    {
      id: 'exam-uh-ipa-all',
      title: 'Ujian Harian Terpadu — IPA & Bahasa Indonesia',
      subject: 'IPA',
      description: 'Evaluasi pemahaman konsep dasar IPA dan Bahasa Indonesia.',
      classIds: ['cls-7a', 'cls-7b', 'cls-8a', 'cls-8b', 'cls-9a', 'cls-9b'],
      questionIds: ['q-ipa-1', 'q-ipa-2', 'q-bind-1', 'q-pak-1'],
      durationMinutes: 45,
      token: 'WKB802',
      requireToken: false,
      shuffleQuestions: false,
      shuffleOptions: false,
      lockBrowser: true,
      maxViolations: 3,
      status: 'selesai',
      createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    },
  ];

  // Seed completed sessions for exam-uh-ipa-all with realistic differentiated answers
  // so Nilai Ujian, Papan Peringkat, & Analisis Butir Soal work accurately out-of-the-box.
  const sampleAttempts: Array<{
    studentId: string;
    answers: Record<string, unknown>;
    score: number;
    violations: number;
  }> = [
    {
      studentId: 'stu-02', // 40/40
      answers: {
        'q-ipa-1': 'B',
        'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Benar' },
        'q-bind-1': 'B',
        'q-pak-1': 'A',
      },
      score: 40,
      violations: 0,
    },
    {
      studentId: 'stu-06', // 40/40
      answers: {
        'q-ipa-1': 'B',
        'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Benar' },
        'q-bind-1': 'B',
        'q-pak-1': 'A',
      },
      score: 40,
      violations: 0,
    },
    {
      studentId: 'stu-09', // 35/40
      answers: {
        'q-ipa-1': 'B',
        'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Salah' },
        'q-bind-1': 'B',
        'q-pak-1': 'A',
      },
      score: 35,
      violations: 0,
    },
    {
      studentId: 'stu-01', // 30/40
      answers: {
        'q-ipa-1': 'B',
        'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Benar' },
        'q-bind-1': 'B',
        'q-pak-1': 'B',
      },
      score: 30,
      violations: 0,
    },
    {
      studentId: 'stu-10', // 30/40
      answers: {
        'q-ipa-1': 'B',
        'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Benar' },
        'q-bind-1': 'B',
        'q-pak-1': 'C',
      },
      score: 30,
      violations: 0,
    },
    {
      studentId: 'stu-05', // 25/40
      answers: {
        'q-ipa-1': 'B',
        'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Salah' },
        'q-bind-1': 'B',
        'q-pak-1': 'B',
      },
      score: 25,
      violations: 0,
    },
    {
      studentId: 'stu-12', // 25/40
      answers: {
        'q-ipa-1': 'B',
        'q-ipa-2': { 'st-ipa-1': 'Salah', 'st-ipa-2': 'Benar' },
        'q-bind-1': 'A',
        'q-pak-1': 'A',
      },
      score: 25,
      violations: 0,
    },
    {
      studentId: 'stu-04', // 25/40
      answers: {
        'q-ipa-1': 'B',
        'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Salah' },
        'q-bind-1': 'C',
        'q-pak-1': 'A',
      },
      score: 25,
      violations: 0,
    },
    {
      studentId: 'stu-08', // 20/40
      answers: {
        'q-ipa-1': 'B',
        'q-ipa-2': { 'st-ipa-1': 'Salah', 'st-ipa-2': 'Salah' },
        'q-bind-1': 'A',
        'q-pak-1': 'A',
      },
      score: 20,
      violations: 0,
    },
    {
      studentId: 'stu-03', // 15/40
      answers: {
        'q-ipa-1': 'A',
        'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Salah' },
        'q-bind-1': 'C',
        'q-pak-1': 'A',
      },
      score: 15,
      violations: 1,
    },
    {
      studentId: 'stu-11', // 10/40
      answers: {
        'q-ipa-1': 'C',
        'q-ipa-2': { 'st-ipa-1': 'Salah', 'st-ipa-2': 'Salah' },
        'q-bind-1': 'D',
        'q-pak-1': 'A',
      },
      score: 10,
      violations: 1,
    },
    {
      studentId: 'stu-07', // 10/40
      answers: {
        'q-ipa-1': 'B',
        'q-ipa-2': { 'st-ipa-1': 'Salah', 'st-ipa-2': 'Salah' },
        'q-bind-1': 'A',
        'q-pak-1': 'D',
      },
      score: 10,
      violations: 2,
    },
  ];

  const sessions: ExamSession[] = sampleAttempts.map((item, idx) => ({
    id: `sess-seed-${idx + 1}`,
    examId: 'exam-uh-ipa-all',
    studentId: item.studentId,
    startedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    submittedAt: new Date(Date.now() - 86400000 * 3 + 1800000).toISOString(),
    status: 'submitted',
    answers: item.answers,
    flaggedIds: [],
    questionOrder: ['q-ipa-1', 'q-ipa-2', 'q-bind-1', 'q-pak-1'],
    violationCount: item.violations,
    score: item.score,
    maxScore: 40,
    percentage: Math.round((item.score / 40) * 100),
    manualScores: {},
  }));

  const violations: ViolationLog[] = [
    {
      id: 'viol-seed-1',
      sessionId: 'sess-seed-7',
      examId: 'exam-uh-ipa-all',
      studentId: 'stu-07',
      type: 'tab_switch',
      description: 'Siswa berpindah tab atau meminimalkan jendela browser saat ujian berlangsung.',
      timestamp: new Date(Date.now() - 86400000 * 3 + 600000).toISOString(),
      resolved: true,
    },
    {
      id: 'viol-seed-2',
      sessionId: 'sess-seed-3',
      examId: 'exam-uh-ipa-all',
      studentId: 'stu-03',
      type: 'fullscreen_exit',
      description: 'Siswa keluar dari mode layar penuh (Fullscreen) sebelum ujian selesai.',
      timestamp: new Date(Date.now() - 86400000 * 3 + 900000).toISOString(),
      resolved: true,
    },
  ];

  return {
    adminAuth: {
      passcodeHash: null,
    },
    settings: {
      schoolName: 'SMP Kristen Waibakul',
      npsn: '50304109',
      principalName: 'Rosaline Rambu Awa, S.Pd., Gr.',
      principalNip: '19761008 200312 2 006',
      address: 'Waibakul, Kab. Sumba Tengah, Nusa Tenggara Timur',
      academicYear: '2026/2027',
      defaultLockBrowser: true,
      defaultMaxViolations: 2,
      showScoreToStudent: true,
      showLeaderboardToStudent: true,
    },
    classrooms,
    students,
    questions,
    exams,
    sessions,
    violations,
  };
}

let cachedDb: DatabaseState | null = null;

export function loadDb(): DatabaseState {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    cachedDb = createInitialSeed();
    saveDb(cachedDb);
    return cachedDb;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    cachedDb = JSON.parse(raw) as DatabaseState;
    return cachedDb;
  } catch {
    cachedDb = createInitialSeed();
    saveDb(cachedDb);
    return cachedDb;
  }
}

export function saveDb(state: DatabaseState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp.${process.pid}`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
  cachedDb = state;
}

export function isAdminConfigured(): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) return true;
  const db = loadDb();
  return Boolean(db.adminAuth.passcodeHash);
}

export function verifyAdminPasscode(input: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) {
    return verifyPlaintextConstantTime(input, envPass);
  }
  const db = loadDb();
  return verifySecret(input, db.adminAuth.passcodeHash);
}

export function toPublicStudent(s: StoredStudent): Student {
  return {
    id: s.id,
    nisn: s.nisn,
    nama: s.nama,
    classId: s.classId,
    jenisKelamin: s.jenisKelamin,
    hasPin: Boolean(s.pinHash),
  };
}
