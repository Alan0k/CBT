import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import type { Classroom, Exam, Question, SchoolSettings, Student } from '../types';
import {
  db,
  DEFAULT_SCHOOL_CODE,
  handleFirestoreError,
  OperationType,
  stripUndefined,
} from './firebase';

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolName: 'SMP Kristen Waibakul',
  npsn: DEFAULT_SCHOOL_CODE,
  principalName: 'Rosaline Rambu Awa, S.Pd., Gr.',
  principalNip: '19761008 200312 2 006',
  address: 'Waibakul, Kab. Sumba Tengah, Nusa Tenggara Timur',
  academicYear: '2026/2027',
  defaultLockBrowser: true,
  defaultMaxViolations: 2,
  showScoreToStudent: true,
  showLeaderboardToStudent: true,
};

interface SeedOperation {
  type: 'set' | 'delete';
  ref: ReturnType<typeof doc>;
  data?: Record<string, unknown>;
}

async function commitSeedOperations(ops: SeedOperation[], pathContext: string): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch: WriteBatch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'set' && op.data) {
        batch.set(op.ref, stripUndefined(op.data));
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

export function buildSeedOperations(includeSettings: boolean): SeedOperation[] {
  const now = new Date().toISOString();
  const threeDaysAgo = new Date(Date.now() - 86400000 * 3).toISOString();
  const threeDaysAgoEnd = new Date(Date.now() - 86400000 * 3 + 1800000).toISOString();

  const classrooms: Array<Classroom & { schoolCode: string }> = [
    { id: 'cls-7a', name: 'VII-A', jenjang: 7, waliKelas: 'Yuliana Kadek, S.Pd.', schoolCode: DEFAULT_SCHOOL_CODE },
    { id: 'cls-7b', name: 'VII-B', jenjang: 7, waliKelas: 'Matius Umbu, S.Pd.', schoolCode: DEFAULT_SCHOOL_CODE },
    { id: 'cls-8a', name: 'VIII-A', jenjang: 8, waliKelas: 'Debora Rambu, S.Pd.', schoolCode: DEFAULT_SCHOOL_CODE },
    { id: 'cls-8b', name: 'VIII-B', jenjang: 8, waliKelas: 'Petrus Lalo, S.Pd.', schoolCode: DEFAULT_SCHOOL_CODE },
    { id: 'cls-9a', name: 'IX-A', jenjang: 9, waliKelas: 'Esther Ina, S.Pd., Gr.', schoolCode: DEFAULT_SCHOOL_CODE },
    { id: 'cls-9b', name: 'IX-B', jenjang: 9, waliKelas: 'Daniel Ndara, S.Pd.', schoolCode: DEFAULT_SCHOOL_CODE },
  ];

  const classMap = new Map(classrooms.map((c) => [c.id, c]));

  const students: Student[] = [
    { id: 'stu-01', nisn: '0091234001', nama: 'Aristo Umbu Nggiku', classId: 'cls-7a', jenisKelamin: 'L', hasPin: false },
    { id: 'stu-02', nisn: '0091234002', nama: 'Beatrix Rambu Kareri', classId: 'cls-7a', jenisKelamin: 'P', hasPin: false },
    { id: 'stu-03', nisn: '0091234003', nama: 'Christian Dapa Ole', classId: 'cls-7b', jenisKelamin: 'L', hasPin: false },
    { id: 'stu-04', nisn: '0091234004', nama: 'Damaris Ina Peda', classId: 'cls-7b', jenisKelamin: 'P', hasPin: false },
    { id: 'stu-05', nisn: '0081234005', nama: 'Emanuel Bora', classId: 'cls-8a', jenisKelamin: 'L', hasPin: false },
    { id: 'stu-06', nisn: '0081234006', nama: 'Febriani Rambu Lika', classId: 'cls-8a', jenisKelamin: 'P', hasPin: false },
    { id: 'stu-07', nisn: '0081234007', nama: 'Gabriel Tari Watu', classId: 'cls-8b', jenisKelamin: 'L', hasPin: false },
    { id: 'stu-08', nisn: '0081234008', nama: 'Helena Nona Kaka', classId: 'cls-8b', jenisKelamin: 'P', hasPin: false },
    { id: 'stu-09', nisn: '0071234009', nama: 'Imanuel Lende', classId: 'cls-9a', jenisKelamin: 'L', hasPin: false },
    { id: 'stu-10', nisn: '0071234010', nama: 'Jessica Rambu Podu', classId: 'cls-9a', jenisKelamin: 'P', hasPin: false },
    { id: 'stu-11', nisn: '0071234011', nama: 'Kristoforus Woli', classId: 'cls-9b', jenisKelamin: 'L', hasPin: false },
    { id: 'stu-12', nisn: '0071234012', nama: 'Lidia Moto Kadi', classId: 'cls-9b', jenisKelamin: 'P', hasPin: false },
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
      description:
        'Ujian CBT resmi SMP Kristen Waibakul Tahun Ajaran 2026/2027. Terdiri dari 5 tipe soal AKM (Pilihan Ganda, Kompleks, Benar/Salah, Menjodohkan, dan Isian Singkat).',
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
      createdAt: threeDaysAgo,
    },
  ];

  const sampleAttempts: Array<{
    studentId: string;
    answers: Record<string, unknown>;
    score: number;
    violations: number;
  }> = [
    { studentId: 'stu-02', answers: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Benar' }, 'q-bind-1': 'B', 'q-pak-1': 'A' }, score: 40, violations: 0 },
    { studentId: 'stu-06', answers: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Benar' }, 'q-bind-1': 'B', 'q-pak-1': 'A' }, score: 40, violations: 0 },
    { studentId: 'stu-09', answers: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'B', 'q-pak-1': 'A' }, score: 35, violations: 0 },
    { studentId: 'stu-01', answers: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Benar' }, 'q-bind-1': 'B', 'q-pak-1': 'B' }, score: 30, violations: 0 },
    { studentId: 'stu-10', answers: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Benar' }, 'q-bind-1': 'B', 'q-pak-1': 'C' }, score: 30, violations: 0 },
    { studentId: 'stu-05', answers: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'B', 'q-pak-1': 'B' }, score: 25, violations: 0 },
    { studentId: 'stu-12', answers: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Salah', 'st-ipa-2': 'Benar' }, 'q-bind-1': 'A', 'q-pak-1': 'A' }, score: 25, violations: 0 },
    { studentId: 'stu-04', answers: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'C', 'q-pak-1': 'A' }, score: 25, violations: 0 },
    { studentId: 'stu-08', answers: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Salah', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'A', 'q-pak-1': 'A' }, score: 20, violations: 0 },
    { studentId: 'stu-03', answers: { 'q-ipa-1': 'A', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'C', 'q-pak-1': 'A' }, score: 15, violations: 1 },
    { studentId: 'stu-11', answers: { 'q-ipa-1': 'C', 'q-ipa-2': { 'st-ipa-1': 'Salah', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'D', 'q-pak-1': 'A' }, score: 10, violations: 1 },
    { studentId: 'stu-07', answers: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Salah', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'A', 'q-pak-1': 'D' }, score: 10, violations: 2 },
  ];

  const ops: SeedOperation[] = [];

  if (includeSettings) {
    ops.push({
      type: 'set',
      ref: doc(db, 'settings', 'school'),
      data: {
        ...DEFAULT_SCHOOL_SETTINGS,
        seeded: true,
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const cls of classrooms) {
    ops.push({
      type: 'set',
      ref: doc(db, 'classrooms', cls.id),
      data: {
        ...cls,
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const stu of students) {
    const cls = classMap.get(stu.classId);
    ops.push({
      type: 'set',
      ref: doc(db, 'students', stu.id),
      data: {
        id: stu.id,
        nisn: stu.nisn,
        nama: stu.nama,
        classId: stu.classId,
        jenisKelamin: stu.jenisKelamin,
        hasPin: false,
        authUid: null,
        updatedAt: serverTimestamp(),
      },
    });
    ops.push({
      type: 'set',
      ref: doc(db, 'studentClaims', stu.nisn),
      data: {
        studentId: stu.id,
        nisn: stu.nisn,
        nama: stu.nama,
        classId: stu.classId,
        className: cls?.name ?? '-',
        jenjang: cls?.jenjang ?? 7,
        pinHash: null,
        claimedUid: null,
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const q of questions) {
    ops.push({
      type: 'set',
      ref: doc(db, 'questions', q.id),
      data: q as unknown as Record<string, unknown>,
    });
  }

  for (const ex of exams) {
    ops.push({
      type: 'set',
      ref: doc(db, 'exams', ex.id),
      data: ex as unknown as Record<string, unknown>,
    });
  }

  const studentMap = new Map(students.map((s) => [s.id, s]));

  sampleAttempts.forEach((item, idx) => {
    const sessId = `sess-seed-${idx + 1}`;
    const percentage = Math.round((item.score / 40) * 100);
    ops.push({
      type: 'set',
      ref: doc(db, 'sessions', sessId),
      data: {
        id: sessId,
        examId: 'exam-uh-ipa-all',
        studentId: item.studentId,
        studentUid: 'seed-student',
        startedAt: threeDaysAgo,
        submittedAt: threeDaysAgoEnd,
        status: 'submitted',
        answers: item.answers,
        flaggedIds: [],
        questionOrder: ['q-ipa-1', 'q-ipa-2', 'q-bind-1', 'q-pak-1'],
        violationCount: item.violations,
        lockReason: null,
        score: item.score,
        maxScore: 40,
        percentage,
        manualScores: {},
        updatedAt: serverTimestamp(),
      },
    });

    const stu = studentMap.get(item.studentId);
    const cls = stu ? classMap.get(stu.classId) : undefined;
    if (stu && cls) {
      ops.push({
        type: 'set',
        ref: doc(db, 'leaderboard', stu.id),
        data: {
          studentId: stu.id,
          authUid: null,
          nama: stu.nama,
          classId: stu.classId,
          className: cls.name,
          jenjang: cls.jenjang,
          schoolCode: DEFAULT_SCHOOL_CODE,
          averageScore: percentage,
          examsCompleted: 1,
          totalViolations: item.violations,
          examPercentages: {
            'exam-uh-ipa-all': percentage,
          },
          updatedAt: serverTimestamp(),
        },
      });
    }
  });

  const violations = [
    {
      id: 'viol-seed-1',
      sessionId: 'sess-seed-12',
      examId: 'exam-uh-ipa-all',
      studentId: 'stu-07',
      studentUid: 'seed-student',
      type: 'tab_switch',
      description: 'Siswa berpindah tab atau meminimalkan jendela browser saat ujian berlangsung.',
      timestamp: new Date(Date.now() - 86400000 * 3 + 600000).toISOString(),
      resolved: true,
      createdAt: serverTimestamp(),
    },
    {
      id: 'viol-seed-2',
      sessionId: 'sess-seed-10',
      examId: 'exam-uh-ipa-all',
      studentId: 'stu-03',
      studentUid: 'seed-student',
      type: 'fullscreen_exit',
      description: 'Siswa keluar dari mode layar penuh (Fullscreen) sebelum ujian selesai.',
      timestamp: new Date(Date.now() - 86400000 * 3 + 900000).toISOString(),
      resolved: true,
      createdAt: serverTimestamp(),
    },
  ];

  for (const v of violations) {
    ops.push({
      type: 'set',
      ref: doc(db, 'violations', v.id),
      data: v,
    });
  }

  return ops;
}

export async function ensureInitialSeed(): Promise<void> {
  let settingsSnap;
  try {
    settingsSnap = await getDoc(doc(db, 'settings', 'school'));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/school');
  }

  if (settingsSnap.exists() && settingsSnap.data()?.seeded === true) {
    return;
  }

  const ops = buildSeedOperations(true);
  await commitSeedOperations(ops, 'seed/initial');
}

export async function restoreSampleDataInFirestore(): Promise<void> {
  const collectionsToClear = [
    'classrooms',
    'students',
    'studentClaims',
    'questions',
    'exams',
    'sessions',
    'violations',
    'leaderboard',
  ];

  const deleteOps: SeedOperation[] = [];
  for (const colName of collectionsToClear) {
    try {
      const snap = await getDocs(collection(db, colName));
      snap.forEach((d) => {
        deleteOps.push({ type: 'delete', ref: d.ref });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  }

  if (deleteOps.length > 0) {
    await commitSeedOperations(deleteOps, 'seed/clear');
  }

  const seedOps = buildSeedOperations(false);
  await commitSeedOperations(seedOps, 'seed/restore');
}
