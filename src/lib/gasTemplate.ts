import type { SchoolSettings } from '../types';

export interface GasBundleFiles {
  codeGs: string;
  indexHtml: string;
  appsscriptJson: string;
  installGuide: string;
}

const RAW_CODE_GS = String.raw`/**
 * CBT Application — __SCHOOL_NAME__ (NPSN __NPSN__)
 * Google Apps Script + Google Sheets Auto-Installer Backend
 *
 * Cara Instalasi Cepat:
 * 1. Buat Google Spreadsheet baru -> Ekstensi -> Apps Script.
 * 2. Tempel kode ini ke Code.gs, buat file HTML bernama Index (tempel Index.html),
 *    dan aktifkan appsscript.json di Project Settings.
 * 3. Jalankan fungsi setupDatabase() sekali (atau lewat menu "CBT Sekolah" di Spreadsheet).
 * 4. Klik Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 */

var SHEET_NAMES = {
  SETTINGS: 'Settings',
  CLASSROOMS: 'Classrooms',
  STUDENTS: 'Students',
  QUESTIONS: 'Questions',
  EXAMS: 'Exams',
  SESSIONS: 'Sessions',
  VIOLATIONS: 'Violations'
};

var DEFAULT_SETTINGS = {
  schoolName: '__SCHOOL_NAME__',
  npsn: '__NPSN__',
  principalName: '__PRINCIPAL_NAME__',
  principalNip: '__PRINCIPAL_NIP__',
  address: '__ADDRESS__',
  academicYear: '__ACADEMIC_YEAR__',
  defaultLockBrowser: true,
  defaultMaxViolations: 2,
  showScoreToStudent: true,
  showLeaderboardToStudent: true
};

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('CBT Sekolah')
      .addItem('1. Instal / Sinkronisasi Database', 'setupDatabase')
      .addItem('2. Pulihkan Data Contoh Awal', 'restoreSampleDataFromMenu')
      .addToUi();
  } catch (e) {}
}

function doGet() {
  var s = getSettingsObj_();
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle(s.schoolName + ' — CBT Application')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * INSTAL OTOMATIS DATABASE GOOGLE SHEETS
 * Jalankan fungsi ini satu kali dari editor Apps Script.
 */
function setupDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Buka script ini dari Google Spreadsheet (Ekstensi > Apps Script).');
  }

  var schemas = [
    { name: SHEET_NAMES.SETTINGS, headers: ['key', 'value'] },
    { name: SHEET_NAMES.CLASSROOMS, headers: ['id', 'name', 'jenjang', 'waliKelas'] },
    { name: SHEET_NAMES.STUDENTS, headers: ['id', 'nisn', 'nama', 'classId', 'jenisKelamin', 'pinHash'] },
    {
      name: SHEET_NAMES.QUESTIONS,
      headers: [
        'id', 'subject', 'type', 'prompt', 'mediaJson', 'optionsJson',
        'correctOption', 'correctOptionsJson', 'statementsJson', 'pairsJson',
        'correctAnswer', 'points', 'difficulty', 'explanation', 'createdAt'
      ]
    },
    {
      name: SHEET_NAMES.EXAMS,
      headers: [
        'id', 'title', 'subject', 'description', 'classIdsJson', 'questionIdsJson',
        'durationMinutes', 'token', 'requireToken', 'shuffleQuestions', 'shuffleOptions',
        'lockBrowser', 'maxViolations', 'status', 'createdAt'
      ]
    },
    {
      name: SHEET_NAMES.SESSIONS,
      headers: [
        'id', 'examId', 'studentId', 'startedAt', 'submittedAt', 'status',
        'answersJson', 'flaggedIdsJson', 'questionOrderJson', 'violationCount',
        'lockReason', 'score', 'maxScore', 'percentage', 'manualScoresJson'
      ]
    },
    {
      name: SHEET_NAMES.VIOLATIONS,
      headers: ['id', 'sessionId', 'examId', 'studentId', 'type', 'description', 'timestamp', 'resolved']
    }
  ];

  schemas.forEach(function (schema) {
    var sheet = ss.getSheetByName(schema.name);
    if (!sheet) {
      sheet = ss.insertSheet(schema.name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(schema.headers);
      var headerRange = sheet.getRange(1, 1, 1, schema.headers.length);
      headerRange.setBackground('#31679B').setFontColor('#FFFFFF').setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });

  // Hapus sheet default kosong jika belum terpakai
  var defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }

  var settingsSheet = ss.getSheetByName(SHEET_NAMES.SETTINGS);
  if (settingsSheet.getLastRow() <= 1) {
    saveSettingsObj_(DEFAULT_SETTINGS);
  }

  var clsSheet = ss.getSheetByName(SHEET_NAMES.CLASSROOMS);
  if (clsSheet.getLastRow() <= 1) {
    seedInitialSampleData_();
  }

  return { ok: true, message: 'Database Google Sheets CBT berhasil diinstal dan diisi data contoh.' };
}

function restoreSampleDataFromMenu() {
  seedInitialSampleData_(true);
  try {
    SpreadsheetApp.getUi().alert('Data contoh awal berhasil dipulihkan!');
  } catch (e) {}
}

function seedInitialSampleData_(forceOverwrite) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var now = new Date().toISOString();
  var threeDaysAgo = new Date(Date.now() - 86400000 * 3).toISOString();
  var threeDaysAgoEnd = new Date(Date.now() - 86400000 * 3 + 1800000).toISOString();

  if (forceOverwrite) {
    [
      SHEET_NAMES.CLASSROOMS,
      SHEET_NAMES.STUDENTS,
      SHEET_NAMES.QUESTIONS,
      SHEET_NAMES.EXAMS,
      SHEET_NAMES.SESSIONS,
      SHEET_NAMES.VIOLATIONS
    ].forEach(function (name) {
      clearSheetRows_(ss.getSheetByName(name));
    });
  }

  var classrooms = [
    ['cls-7a', 'VII-A', 7, 'Yuliana Kadek, S.Pd.'],
    ['cls-7b', 'VII-B', 7, 'Matius Umbu, S.Pd.'],
    ['cls-8a', 'VIII-A', 8, 'Debora Rambu, S.Pd.'],
    ['cls-8b', 'VIII-B', 8, 'Petrus Lalo, S.Pd.'],
    ['cls-9a', 'IX-A', 9, 'Esther Ina, S.Pd., Gr.'],
    ['cls-9b', 'IX-B', 9, 'Daniel Ndara, S.Pd.']
  ];
  appendRowsBulk_(ss.getSheetByName(SHEET_NAMES.CLASSROOMS), classrooms);

  var students = [
    ['stu-01', '0091234001', 'Aristo Umbu Nggiku', 'cls-7a', 'L', ''],
    ['stu-02', '0091234002', 'Beatrix Rambu Kareri', 'cls-7a', 'P', ''],
    ['stu-03', '0091234003', 'Christian Dapa Ole', 'cls-7b', 'L', ''],
    ['stu-04', '0091234004', 'Damaris Ina Peda', 'cls-7b', 'P', ''],
    ['stu-05', '0081234005', 'Emanuel Bora', 'cls-8a', 'L', ''],
    ['stu-06', '0081234006', 'Febriani Rambu Lika', 'cls-8a', 'P', ''],
    ['stu-07', '0081234007', 'Gabriel Tari Watu', 'cls-8b', 'L', ''],
    ['stu-08', '0081234008', 'Helena Nona Kaka', 'cls-8b', 'P', ''],
    ['stu-09', '0071234009', 'Imanuel Lende', 'cls-9a', 'L', ''],
    ['stu-10', '0071234010', 'Jessica Rambu Podu', 'cls-9a', 'P', ''],
    ['stu-11', '0071234011', 'Kristoforus Woli', 'cls-9b', 'L', ''],
    ['stu-12', '0071234012', 'Lidia Moto Kadi', 'cls-9b', 'P', '']
  ];
  appendRowsBulk_(ss.getSheetByName(SHEET_NAMES.STUDENTS), students);

  var questions = [
    [
      'q-mat-1', 'Matematika', 'pilihan_ganda', 'Hasil dari (-18) + 24 : (-4) × 3 adalah ...',
      '', JSON.stringify([{ key: 'A', text: '-36' }, { key: 'B', text: '-24' }, { key: 'C', text: '-12' }, { key: 'D', text: '0' }]),
      'A', '', '', '', '', 10, 'Sedang', 'Operasi pembagian dan perkalian didahulukan: (-18) + (-18) = -36.', now
    ],
    [
      'q-mat-2', 'Matematika', 'pilihan_ganda_kompleks', 'Manakah di antara bilangan berikut yang merupakan bilangan prima? (Pilih semua yang benar)',
      '', JSON.stringify([{ key: 'A', text: '13' }, { key: 'B', text: '21' }, { key: 'C', text: '29' }, { key: 'D', text: '33' }]),
      '', JSON.stringify(['A', 'C']), '', '', '', 15, 'Mudah', '13 dan 29 hanya habis dibagi 1 dan dirinya sendiri.', now
    ],
    [
      'q-mat-3', 'Matematika', 'benar_salah', 'Tentukan nilai kebenaran dari setiap pernyataan mengenai bangun datar berikut:',
      '', '', '', '',
      JSON.stringify([
        { id: 'st-1', text: 'Jumlah ketiga sudut dalam segitiga selalu 180 derajat.', answer: 'Benar' },
        { id: 'st-2', text: 'Semua segitiga sama kaki memiliki tiga sisi yang sama panjang.', answer: 'Salah' },
        { id: 'st-3', text: 'Keliling persegi dengan sisi 8 cm adalah 32 cm.', answer: 'Benar' }
      ]),
      '', '', 15, 'Mudah', 'Segitiga sama kaki hanya memiliki 2 sisi sama panjang.', now
    ],
    [
      'q-mat-4', 'Matematika', 'menjodohkan', 'Pasangkan bentuk aljabar atau operasi hitung di kiri dengan hasil di kanan:',
      '', '', '', '', '',
      JSON.stringify([
        { id: 'pr-1', left: '3x + 5x', right: '8x' },
        { id: 'pr-2', left: '2(x + 4)', right: '2x + 8' },
        { id: 'pr-3', left: '15² - 5²', right: '200' }
      ]),
      '', 15, 'Sedang', '15² - 5² = 225 - 25 = 200.', now
    ],
    [
      'q-mat-5', 'Matematika', 'isian_singkat', 'Sebuah taman persegi panjang memiliki panjang 14 m dan lebar 9 m. Berapa luasnya (m²)? (Angka saja)',
      '', '', '', '', '', '', '126', 15, 'Mudah', 'Luas = 14 × 9 = 126 m².', now
    ],
    [
      'q-ipa-1', 'IPA', 'pilihan_ganda', 'Besaran pokok dalam Sistem Internasional (SI) yang memiliki satuan Kelvin adalah ...',
      '', JSON.stringify([{ key: 'A', text: 'Massa' }, { key: 'B', text: 'Suhu' }, { key: 'C', text: 'Kuat Arus' }, { key: 'D', text: 'Intensitas Cahaya' }]),
      'B', '', '', '', '', 10, 'Mudah', 'Kelvin (K) adalah satuan SI untuk suhu.', now
    ],
    [
      'q-ipa-2', 'IPA', 'benar_salah', 'Tentukan Benar atau Salah pernyataan mengenai sel tumbuhan dan hewan berikut:',
      '', '', '', '',
      JSON.stringify([
        { id: 'st-ipa-1', text: 'Sel tumbuhan memiliki dinding sel dan kloroplas.', answer: 'Benar' },
        { id: 'st-ipa-2', text: 'Mitokondria berfungsi sebagai tempat respirasi sel.', answer: 'Benar' }
      ]),
      '', '', 10, 'Sedang', 'Dinding sel dan kloroplas hanya ada di sel tumbuhan.', now
    ],
    [
      'q-bind-1', 'Bahasa Indonesia', 'pilihan_ganda', 'Paragraf yang kalimat utamanya terletak di awal paragraf disebut paragraf ...',
      '', JSON.stringify([{ key: 'A', text: 'Induktif' }, { key: 'B', text: 'Deduktif' }, { key: 'C', text: 'Campuran' }, { key: 'D', text: 'Naratif' }]),
      'B', '', '', '', '', 10, 'Mudah', 'Paragraf deduktif diawali kalimat utama.', now
    ],
    [
      'q-pak-1', 'Pendidikan Agama Kristen', 'pilihan_ganda', 'Buah Roh menurut surat Galatia 5:22-23 diawali dengan sifat utama yaitu ...',
      '', JSON.stringify([{ key: 'A', text: 'Kasih' }, { key: 'B', text: 'Keadilan' }, { key: 'C', text: 'Keberanian' }, { key: 'D', text: 'Pengetahuan' }]),
      'A', '', '', '', '', 10, 'Mudah', 'Galatia 5:22 dimulai dengan kasih.', now
    ]
  ];
  appendRowsBulk_(ss.getSheetByName(SHEET_NAMES.QUESTIONS), questions);

  var exams = [
    [
      'exam-pts-mat-7',
      'Penilaian Tengah Semester Ganjil — Matematika Kelas VII',
      'Matematika',
      'Ujian CBT resmi sekolah dengan 5 tipe soal AKM (PG, Kompleks, B/S, Menjodohkan, Isian Singkat).',
      JSON.stringify(['cls-7a', 'cls-7b']),
      JSON.stringify(['q-mat-1', 'q-mat-2', 'q-mat-3', 'q-mat-4', 'q-mat-5']),
      60, 'WKB701', true, false, false, true, 2, 'aktif', now
    ],
    [
      'exam-uh-ipa-all',
      'Ujian Harian Terpadu — IPA & Bahasa Indonesia',
      'IPA',
      'Evaluasi pemahaman konsep dasar IPA, Bahasa Indonesia, dan PAK.',
      JSON.stringify(['cls-7a', 'cls-7b', 'cls-8a', 'cls-8b', 'cls-9a', 'cls-9b']),
      JSON.stringify(['q-ipa-1', 'q-ipa-2', 'q-bind-1', 'q-pak-1']),
      45, 'WKB802', false, false, false, true, 3, 'selesai', threeDaysAgo
    ]
  ];
  appendRowsBulk_(ss.getSheetByName(SHEET_NAMES.EXAMS), exams);

  var attempts = [
    { stu: 'stu-02', ans: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Benar' }, 'q-bind-1': 'B', 'q-pak-1': 'A' }, sc: 40, viol: 0 },
    { stu: 'stu-06', ans: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Benar' }, 'q-bind-1': 'B', 'q-pak-1': 'A' }, sc: 40, viol: 0 },
    { stu: 'stu-09', ans: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'B', 'q-pak-1': 'A' }, sc: 35, viol: 0 },
    { stu: 'stu-01', ans: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Benar' }, 'q-bind-1': 'B', 'q-pak-1': 'B' }, sc: 30, viol: 0 },
    { stu: 'stu-10', ans: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Benar' }, 'q-bind-1': 'B', 'q-pak-1': 'C' }, sc: 30, viol: 0 },
    { stu: 'stu-05', ans: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'B', 'q-pak-1': 'B' }, sc: 25, viol: 0 },
    { stu: 'stu-12', ans: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Salah', 'st-ipa-2': 'Benar' }, 'q-bind-1': 'A', 'q-pak-1': 'A' }, sc: 25, viol: 0 },
    { stu: 'stu-04', ans: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'C', 'q-pak-1': 'A' }, sc: 25, viol: 0 },
    { stu: 'stu-08', ans: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Salah', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'A', 'q-pak-1': 'A' }, sc: 20, viol: 0 },
    { stu: 'stu-03', ans: { 'q-ipa-1': 'A', 'q-ipa-2': { 'st-ipa-1': 'Benar', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'C', 'q-pak-1': 'A' }, sc: 15, viol: 1 },
    { stu: 'stu-11', ans: { 'q-ipa-1': 'C', 'q-ipa-2': { 'st-ipa-1': 'Salah', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'D', 'q-pak-1': 'A' }, sc: 10, viol: 1 },
    { stu: 'stu-07', ans: { 'q-ipa-1': 'B', 'q-ipa-2': { 'st-ipa-1': 'Salah', 'st-ipa-2': 'Salah' }, 'q-bind-1': 'A', 'q-pak-1': 'D' }, sc: 10, viol: 2 }
  ];
  var sessions = attempts.map(function (a, i) {
    return [
      'sess-seed-' + (i + 1),
      'exam-uh-ipa-all',
      a.stu,
      threeDaysAgo,
      threeDaysAgoEnd,
      'submitted',
      JSON.stringify(a.ans),
      '[]',
      JSON.stringify(['q-ipa-1', 'q-ipa-2', 'q-bind-1', 'q-pak-1']),
      a.viol,
      '',
      a.sc,
      40,
      Math.round((a.sc / 40) * 100),
      '{}'
    ];
  });
  appendRowsBulk_(ss.getSheetByName(SHEET_NAMES.SESSIONS), sessions);

  var violations = [
    ['viol-seed-1', 'sess-seed-12', 'exam-uh-ipa-all', 'stu-07', 'tab_switch', 'Siswa berpindah tab atau meminimalkan jendela browser.', threeDaysAgoEnd, true],
    ['viol-seed-2', 'sess-seed-10', 'exam-uh-ipa-all', 'stu-03', 'fullscreen_exit', 'Siswa keluar dari mode layar penuh sebelum ujian selesai.', threeDaysAgoEnd, true]
  ];
  appendRowsBulk_(ss.getSheetByName(SHEET_NAMES.VIOLATIONS), violations);
}

// ================= CRYPTO & SESSION HELPERS =================

function hashSecret_(plain, existingSalt) {
  var salt = existingSalt || Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + plain);
  var hex = raw.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
  return salt + ':' + hex;
}

function verifySecret_(plain, storedHash) {
  if (!storedHash || storedHash.indexOf(':') === -1) return false;
  var salt = storedHash.split(':')[0];
  return hashSecret_(plain, salt) === storedHash;
}

function createAuthToken_(role, sub) {
  var token = Utilities.getUuid().replace(/-/g, '');
  var payload = JSON.stringify({ role: role, sub: sub });
  CacheService.getScriptCache().put('AUTH_' + token, payload, 21600);
  return token;
}

function verifyToken_(token, requiredRole) {
  if (!token) throw new Error('Sesi tidak valid. Silakan login kembali.');
  var raw = CacheService.getScriptCache().get('AUTH_' + token);
  if (!raw) throw new Error('Sesi berakhir. Silakan login ulang.');
  var parsed = JSON.parse(raw);
  if (requiredRole && parsed.role !== requiredRole) {
    throw new Error('Akses ditolak.');
  }
  return parsed;
}

function genId_(prefix) {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
}

// ================= SHEET DATA HELPERS =================

function ensureDbReady_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName(SHEET_NAMES.SETTINGS) || !ss.getSheetByName(SHEET_NAMES.STUDENTS)) {
    setupDatabase();
  }
}

function parseJsonSafe_(val, fallback) {
  if (!val || typeof val !== 'string') return fallback;
  try {
    return JSON.parse(val);
  } catch (e) {
    return fallback;
  }
}

function clearSheetRows_(sheet) {
  if (!sheet) return;
  var last = sheet.getLastRow();
  if (last > 1) {
    sheet.deleteRows(2, last - 1);
  }
}

function appendRowsBulk_(sheet, rows) {
  if (!sheet || !rows || rows.length === 0) return;
  var startRow = sheet.getLastRow() + 1;
  sheet.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);
}

function getAllObjects_(sheetName) {
  ensureDbReady_();
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  var headers = values[0];
  var list = [];
  for (var i = 1; i < values.length; i++) {
    if (!values[i][0]) continue;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      obj[headers[c]] = values[i][c];
    }
    obj._rowIndex = i + 1;
    list.push(obj);
  }
  return list;
}

function findRowIndexById_(sheetName, id) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  var values = sheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(id)) return i + 1;
  }
  return -1;
}

function getSettingsObj_() {
  ensureDbReady_();
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SETTINGS);
  var values = sheet.getDataRange().getValues();
  var res = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  for (var i = 1; i < values.length; i++) {
    var k = String(values[i][0]);
    var v = values[i][1];
    if (!k) continue;
    if (k === 'defaultLockBrowser' || k === 'showScoreToStudent' || k === 'showLeaderboardToStudent') {
      res[k] = v === true || String(v).toLowerCase() === 'true';
    } else if (k === 'defaultMaxViolations') {
      res[k] = Number(v) || 2;
    } else {
      res[k] = String(v);
    }
  }
  return res;
}

function saveSettingsObj_(s) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SETTINGS);
  clearSheetRows_(sheet);
  var rows = Object.keys(s).map(function (k) { return [k, s[k]]; });
  appendRowsBulk_(sheet, rows);
}

function toClassroom_(r) {
  return { id: String(r.id), name: String(r.name), jenjang: Number(r.jenjang) || 7, waliKelas: String(r.waliKelas || '-') };
}

function toStudent_(r, includePinHash) {
  var obj = {
    id: String(r.id),
    nisn: String(r.nisn),
    nama: String(r.nama),
    classId: String(r.classId),
    jenisKelamin: r.jenisKelamin === 'P' ? 'P' : 'L',
    hasPin: Boolean(r.pinHash)
  };
  if (includePinHash) obj.pinHash = String(r.pinHash || '');
  return obj;
}

function toQuestion_(r) {
  return {
    id: String(r.id),
    subject: String(r.subject),
    type: String(r.type),
    prompt: String(r.prompt),
    media: parseJsonSafe_(r.mediaJson, undefined),
    options: parseJsonSafe_(r.optionsJson, undefined),
    correctOption: r.correctOption ? String(r.correctOption) : undefined,
    correctOptions: parseJsonSafe_(r.correctOptionsJson, undefined),
    statements: parseJsonSafe_(r.statementsJson, undefined),
    pairs: parseJsonSafe_(r.pairsJson, undefined),
    correctAnswer: r.correctAnswer !== '' && r.correctAnswer !== undefined ? String(r.correctAnswer) : undefined,
    points: Number(r.points) || 10,
    difficulty: String(r.difficulty || 'Sedang'),
    explanation: String(r.explanation || ''),
    createdAt: String(r.createdAt || new Date().toISOString())
  };
}

function toExam_(r) {
  return {
    id: String(r.id),
    title: String(r.title),
    subject: String(r.subject),
    description: String(r.description || ''),
    classIds: parseJsonSafe_(r.classIdsJson, []),
    questionIds: parseJsonSafe_(r.questionIdsJson, []),
    durationMinutes: Number(r.durationMinutes) || 60,
    token: String(r.token || ''),
    requireToken: r.requireToken === true || String(r.requireToken).toLowerCase() === 'true',
    shuffleQuestions: r.shuffleQuestions === true || String(r.shuffleQuestions).toLowerCase() === 'true',
    shuffleOptions: r.shuffleOptions === true || String(r.shuffleOptions).toLowerCase() === 'true',
    lockBrowser: r.lockBrowser === true || String(r.lockBrowser).toLowerCase() === 'true',
    maxViolations: Number(r.maxViolations) || 2,
    status: String(r.status || 'aktif'),
    createdAt: String(r.createdAt || new Date().toISOString())
  };
}

function toSession_(r) {
  return {
    id: String(r.id),
    examId: String(r.examId),
    studentId: String(r.studentId),
    startedAt: String(r.startedAt),
    submittedAt: r.submittedAt ? String(r.submittedAt) : undefined,
    status: String(r.status || 'in_progress'),
    answers: parseJsonSafe_(r.answersJson, {}),
    flaggedIds: parseJsonSafe_(r.flaggedIdsJson, []),
    questionOrder: parseJsonSafe_(r.questionOrderJson, []),
    violationCount: Number(r.violationCount) || 0,
    lockReason: r.lockReason ? String(r.lockReason) : undefined,
    score: Number(r.score) || 0,
    maxScore: Number(r.maxScore) || 0,
    percentage: Number(r.percentage) || 0,
    manualScores: parseJsonSafe_(r.manualScoresJson, {})
  };
}

function toViolation_(r) {
  return {
    id: String(r.id),
    sessionId: String(r.sessionId),
    examId: String(r.examId),
    studentId: String(r.studentId),
    type: String(r.type),
    description: String(r.description),
    timestamp: String(r.timestamp),
    resolved: r.resolved === true || String(r.resolved).toLowerCase() === 'true'
  };
}

// ================= PUBLIC & AUTH ENDPOINTS =================

function gasGetPublicInfo() {
  var settings = getSettingsObj_();
  var adminHash = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSCODE_HASH');
  var classrooms = getAllObjects_(SHEET_NAMES.CLASSROOMS).map(toClassroom_);
  var students = getAllObjects_(SHEET_NAMES.STUDENTS).slice(0, 6).map(function (s) {
    var cls = classrooms.filter(function (c) { return c.id === String(s.classId); })[0];
    return {
      nisn: String(s.nisn),
      nama: String(s.nama),
      className: cls ? cls.name : '-',
      hasPin: Boolean(s.pinHash)
    };
  });
  return {
    settings: settings,
    adminConfigured: Boolean(adminHash),
    sampleStudents: students
  };
}

function gasClaimAdminPasscode(passcode) {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('ADMIN_PASSCODE_HASH')) {
    throw new Error('Password admin sudah dikonfigurasi.');
  }
  if (!passcode || String(passcode).trim().length < 6) {
    throw new Error('Password admin minimal 6 karakter.');
  }
  props.setProperty('ADMIN_PASSCODE_HASH', hashSecret_(String(passcode).trim()));
  var token = createAuthToken_('admin', 'admin-root');
  return { token: token, user: { role: 'admin', id: 'admin-root', nama: 'Administrator CBT' } };
}

function gasLoginAdmin(passcode) {
  var stored = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSCODE_HASH');
  if (!stored) throw new Error('Password admin belum diatur.');
  if (!verifySecret_(String(passcode || '').trim(), stored)) {
    throw new Error('Password admin salah.');
  }
  var token = createAuthToken_('admin', 'admin-root');
  return { token: token, user: { role: 'admin', id: 'admin-root', nama: 'Administrator CBT' } };
}

function gasCheckStudentNisn(nisn) {
  var clean = String(nisn || '').trim();
  if (!clean) throw new Error('NISN wajib diisi.');
  var students = getAllObjects_(SHEET_NAMES.STUDENTS);
  var stu = students.filter(function (s) { return String(s.nisn) === clean; })[0];
  if (!stu) throw new Error('NISN tidak terdaftar. Hubungi Operator/Admin sekolah.');
  var classrooms = getAllObjects_(SHEET_NAMES.CLASSROOMS).map(toClassroom_);
  var cls = classrooms.filter(function (c) { return c.id === String(stu.classId); })[0];
  return {
    nisn: String(stu.nisn),
    nama: String(stu.nama),
    className: cls ? cls.name : '-',
    needsPinSetup: !stu.pinHash
  };
}

function gasClaimStudentPin(nisn, pin) {
  var cleanNisn = String(nisn || '').trim();
  var cleanPin = String(pin || '').trim();
  if (cleanPin.length < 4) throw new Error('PIN minimal 4 karakter.');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var students = getAllObjects_(SHEET_NAMES.STUDENTS);
    var stu = students.filter(function (s) { return String(s.nisn) === cleanNisn; })[0];
    if (!stu) throw new Error('Siswa tidak ditemukan.');
    if (stu.pinHash) throw new Error('Akun siswa sudah memiliki PIN.');
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.STUDENTS);
    sheet.getRange(stu._rowIndex, 6).setValue(hashSecret_(cleanPin));
    var classrooms = getAllObjects_(SHEET_NAMES.CLASSROOMS).map(toClassroom_);
    var cls = classrooms.filter(function (c) { return c.id === String(stu.classId); })[0];
    var token = createAuthToken_('student', String(stu.id));
    return {
      token: token,
      user: {
        role: 'student',
        id: String(stu.id),
        nama: String(stu.nama),
        nisn: String(stu.nisn),
        classId: String(stu.classId),
        className: cls ? cls.name : '-',
        jenjang: cls ? cls.jenjang : 7
      }
    };
  } finally {
    lock.releaseLock();
  }
}

function gasLoginStudent(nisn, pin) {
  var cleanNisn = String(nisn || '').trim();
  var cleanPin = String(pin || '').trim();
  var students = getAllObjects_(SHEET_NAMES.STUDENTS);
  var stu = students.filter(function (s) { return String(s.nisn) === cleanNisn; })[0];
  if (!stu) throw new Error('NISN tidak terdaftar.');
  if (!stu.pinHash) throw new Error('Akun belum diaktivasi. Buat PIN terlebih dahulu.');
  if (!verifySecret_(cleanPin, String(stu.pinHash))) throw new Error('PIN salah.');
  var classrooms = getAllObjects_(SHEET_NAMES.CLASSROOMS).map(toClassroom_);
  var cls = classrooms.filter(function (c) { return c.id === String(stu.classId); })[0];
  var token = createAuthToken_('student', String(stu.id));
  return {
    token: token,
    user: {
      role: 'student',
      id: String(stu.id),
      nama: String(stu.nama),
      nisn: String(stu.nisn),
      classId: String(stu.classId),
      className: cls ? cls.name : '-',
      jenjang: cls ? cls.jenjang : 7
    }
  };
}

// ================= ADMIN ENDPOINTS =================

function gasGetAdminBootstrap(token) {
  verifyToken_(token, 'admin');
  return {
    settings: getSettingsObj_(),
    classrooms: getAllObjects_(SHEET_NAMES.CLASSROOMS).map(toClassroom_),
    students: getAllObjects_(SHEET_NAMES.STUDENTS).map(function (r) { return toStudent_(r, false); }),
    questions: getAllObjects_(SHEET_NAMES.QUESTIONS).map(toQuestion_),
    exams: getAllObjects_(SHEET_NAMES.EXAMS).map(toExam_),
    sessions: getAllObjects_(SHEET_NAMES.SESSIONS).map(toSession_),
    violations: getAllObjects_(SHEET_NAMES.VIOLATIONS).map(toViolation_)
  };
}

function gasUpdateSettings(token, payload) {
  verifyToken_(token, 'admin');
  var current = getSettingsObj_();
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
    if (payload[k] !== undefined) current[k] = payload[k];
  });
  saveSettingsObj_(current);
  return { settings: current };
}

function gasChangeAdminPassword(token, currentPass, newPass) {
  verifyToken_(token, 'admin');
  var props = PropertiesService.getScriptProperties();
  var stored = props.getProperty('ADMIN_PASSCODE_HASH');
  if (!verifySecret_(String(currentPass || '').trim(), stored)) {
    throw new Error('Password saat ini salah.');
  }
  if (!newPass || String(newPass).trim().length < 6) {
    throw new Error('Password baru minimal 6 karakter.');
  }
  props.setProperty('ADMIN_PASSCODE_HASH', hashSecret_(String(newPass).trim()));
  return { ok: true };
}

function gasSaveClassroom(token, payload) {
  verifyToken_(token, 'admin');
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.CLASSROOMS);
  var id = payload.id || genId_('cls');
  var row = [id, String(payload.name || '').trim(), Number(payload.jenjang) || 7, String(payload.waliKelas || '-').trim()];
  var rowIdx = payload.id ? findRowIndexById_(SHEET_NAMES.CLASSROOMS, payload.id) : -1;
  if (rowIdx > 0) sheet.getRange(rowIdx, 1, 1, 4).setValues([row]);
  else sheet.appendRow(row);
  return { ok: true };
}

function gasDeleteClassroom(token, id) {
  verifyToken_(token, 'admin');
  var students = getAllObjects_(SHEET_NAMES.STUDENTS);
  if (students.some(function (s) { return String(s.classId) === id; })) {
    throw new Error('Kelas masih memiliki siswa. Hapus/pindahkan siswa terlebih dahulu.');
  }
  var rowIdx = findRowIndexById_(SHEET_NAMES.CLASSROOMS, id);
  if (rowIdx > 0) SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.CLASSROOMS).deleteRow(rowIdx);
  return { ok: true };
}

function gasSaveStudent(token, payload) {
  verifyToken_(token, 'admin');
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.STUDENTS);
  var students = getAllObjects_(SHEET_NAMES.STUDENTS);
  var nisn = String(payload.nisn || '').trim();
  if (!nisn || !payload.nama || !payload.classId) throw new Error('NISN, Nama, dan Kelas wajib diisi.');
  var dup = students.filter(function (s) { return String(s.nisn) === nisn && String(s.id) !== String(payload.id || ''); })[0];
  if (dup) throw new Error('NISN sudah terdaftar pada siswa lain.');

  var existing = payload.id ? students.filter(function (s) { return String(s.id) === String(payload.id); })[0] : null;
  var pinHash = existing ? String(existing.pinHash || '') : '';
  if (payload.resetPin) pinHash = '';
  if (payload.pin && String(payload.pin).trim().length >= 4) pinHash = hashSecret_(String(payload.pin).trim());

  var id = existing ? String(existing.id) : genId_('stu');
  var row = [id, nisn, String(payload.nama).trim(), String(payload.classId), payload.jenisKelamin === 'P' ? 'P' : 'L', pinHash];
  if (existing) sheet.getRange(existing._rowIndex, 1, 1, 6).setValues([row]);
  else sheet.appendRow(row);
  return { ok: true };
}

function gasDeleteStudent(token, id) {
  verifyToken_(token, 'admin');
  var rowIdx = findRowIndexById_(SHEET_NAMES.STUDENTS, id);
  if (rowIdx > 0) SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.STUDENTS).deleteRow(rowIdx);
  return { ok: true };
}

function gasUploadMediaToDrive(token, payload) {
  verifyToken_(token, 'admin');
  var folderName = 'CBT_Media_Uploads';
  var folders = DriveApp.getFoldersByName(folderName);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);
  var base64 = String(payload.base64Data || '').split(',').pop();
  var bytes = Utilities.base64Decode(base64);
  var blob = Utilities.newBlob(bytes, payload.mimeType, payload.filename || ('media_' + Date.now()));
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var isVideo = String(payload.mimeType || '').indexOf('video/') === 0;
  var url = isVideo
    ? 'https://drive.google.com/file/d/' + file.getId() + '/preview'
    : 'https://lh3.googleusercontent.com/d/' + file.getId();
  return { kind: isVideo ? 'video' : 'image', url: url };
}

function gasSaveQuestion(token, q) {
  verifyToken_(token, 'admin');
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.QUESTIONS);
  var existingIdx = q.id ? findRowIndexById_(SHEET_NAMES.QUESTIONS, q.id) : -1;
  var id = q.id || genId_('q');
  var createdAt = q.createdAt || new Date().toISOString();
  var row = [
    id,
    String(q.subject || '').trim(),
    String(q.type || 'pilihan_ganda'),
    String(q.prompt || '').trim(),
    q.media ? JSON.stringify(q.media) : '',
    q.options ? JSON.stringify(q.options) : '',
    q.correctOption || '',
    q.correctOptions ? JSON.stringify(q.correctOptions) : '',
    q.statements ? JSON.stringify(q.statements) : '',
    q.pairs ? JSON.stringify(q.pairs) : '',
    q.correctAnswer || '',
    Number(q.points) || 10,
    q.difficulty || 'Sedang',
    q.explanation || '',
    createdAt
  ];
  if (existingIdx > 0) sheet.getRange(existingIdx, 1, 1, 15).setValues([row]);
  else sheet.appendRow(row);
  return { ok: true };
}

function gasBulkImportQuestions(token, list) {
  verifyToken_(token, 'admin');
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.QUESTIONS);
  var now = new Date().toISOString();
  var rows = [];
  (list || []).forEach(function (q) {
    if (!q.prompt || !q.subject || !q.type) return;
    rows.push([
      genId_('q'), String(q.subject).trim(), q.type, String(q.prompt).trim(),
      q.media ? JSON.stringify(q.media) : '',
      q.options ? JSON.stringify(q.options) : '',
      q.correctOption || '',
      q.correctOptions ? JSON.stringify(q.correctOptions) : '',
      q.statements ? JSON.stringify(q.statements) : '',
      q.pairs ? JSON.stringify(q.pairs) : '',
      q.correctAnswer || '',
      Number(q.points) || 10,
      q.difficulty || 'Sedang',
      q.explanation || '',
      now
    ]);
  });
  appendRowsBulk_(sheet, rows);
  return { importedCount: rows.length };
}

function gasDeleteQuestion(token, id) {
  verifyToken_(token, 'admin');
  var rowIdx = findRowIndexById_(SHEET_NAMES.QUESTIONS, id);
  if (rowIdx > 0) SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.QUESTIONS).deleteRow(rowIdx);
  return { ok: true };
}

function gasSaveExam(token, ex) {
  verifyToken_(token, 'admin');
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.EXAMS);
  var existingIdx = ex.id ? findRowIndexById_(SHEET_NAMES.EXAMS, ex.id) : -1;
  var id = ex.id || genId_('exam');
  var createdAt = ex.createdAt || new Date().toISOString();
  var tokenCode = (ex.token && String(ex.token).trim()) ? String(ex.token).trim().toUpperCase() : Math.random().toString(36).slice(2, 8).toUpperCase();
  var row = [
    id,
    String(ex.title || '').trim(),
    String(ex.subject || '').trim(),
    String(ex.description || '').trim(),
    JSON.stringify(ex.classIds || []),
    JSON.stringify(ex.questionIds || []),
    Number(ex.durationMinutes) || 60,
    tokenCode,
    Boolean(ex.requireToken),
    Boolean(ex.shuffleQuestions),
    Boolean(ex.shuffleOptions),
    Boolean(ex.lockBrowser),
    Number(ex.maxViolations) || 2,
    ex.status || 'aktif',
    createdAt
  ];
  if (existingIdx > 0) sheet.getRange(existingIdx, 1, 1, 15).setValues([row]);
  else sheet.appendRow(row);
  return { ok: true };
}

function gasDeleteExam(token, id) {
  verifyToken_(token, 'admin');
  var rowIdx = findRowIndexById_(SHEET_NAMES.EXAMS, id);
  if (rowIdx > 0) SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.EXAMS).deleteRow(rowIdx);
  return { ok: true };
}

function gasUnlockSession(token, sessionId, resetViolations) {
  verifyToken_(token, 'admin');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var rowIdx = findRowIndexById_(SHEET_NAMES.SESSIONS, sessionId);
    if (rowIdx < 0) throw new Error('Sesi tidak ditemukan.');
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SESSIONS);
    if (String(sheet.getRange(rowIdx, 6).getValue()) === 'locked') {
      sheet.getRange(rowIdx, 6).setValue('in_progress');
      sheet.getRange(rowIdx, 11).setValue('');
    }
    if (resetViolations) sheet.getRange(rowIdx, 10).setValue(0);
    var viols = getAllObjects_(SHEET_NAMES.VIOLATIONS);
    var vSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.VIOLATIONS);
    viols.forEach(function (v) {
      if (String(v.sessionId) === sessionId) vSheet.getRange(v._rowIndex, 8).setValue(true);
    });
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function gasForceSubmitSession(token, sessionId) {
  verifyToken_(token, 'admin');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sessions = getAllObjects_(SHEET_NAMES.SESSIONS).map(toSession_);
    var sess = sessions.filter(function (s) { return s.id === sessionId; })[0];
    if (!sess) throw new Error('Sesi tidak ditemukan.');
    var rowIdx = findRowIndexById_(SHEET_NAMES.SESSIONS, sessionId);
    var exam = getAllObjects_(SHEET_NAMES.EXAMS).map(toExam_).filter(function (e) { return e.id === sess.examId; })[0];
    var questions = getAllObjects_(SHEET_NAMES.QUESTIONS).map(toQuestion_);
    var res = exam ? evaluateScore_(exam, questions, sess.answers, sess.manualScores) : { score: 0, maxScore: 0, percentage: 0 };
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SESSIONS);
    sheet.getRange(rowIdx, 5).setValue(new Date().toISOString());
    sheet.getRange(rowIdx, 6).setValue('submitted');
    sheet.getRange(rowIdx, 11).setValue('');
    sheet.getRange(rowIdx, 12, 1, 3).setValues([[res.score, res.maxScore, res.percentage]]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function gasGradeSession(token, sessionId, manualScores) {
  verifyToken_(token, 'admin');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sessions = getAllObjects_(SHEET_NAMES.SESSIONS).map(toSession_);
    var sess = sessions.filter(function (s) { return s.id === sessionId; })[0];
    if (!sess) throw new Error('Sesi tidak ditemukan.');
    var merged = Object.assign({}, sess.manualScores || {}, manualScores || {});
    var exam = getAllObjects_(SHEET_NAMES.EXAMS).map(toExam_).filter(function (e) { return e.id === sess.examId; })[0];
    var questions = getAllObjects_(SHEET_NAMES.QUESTIONS).map(toQuestion_);
    var res = evaluateScore_(exam, questions, sess.answers, merged);
    var rowIdx = findRowIndexById_(SHEET_NAMES.SESSIONS, sessionId);
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SESSIONS);
    sheet.getRange(rowIdx, 12, 1, 4).setValues([[res.score, res.maxScore, res.percentage, JSON.stringify(merged)]]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function gasResetSelectiveData(token, targets) {
  verifyToken_(token, 'admin');
  var set = {};
  (targets || []).forEach(function (t) { set[t] = true; });
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (set.classrooms && !set.students && getAllObjects_(SHEET_NAMES.STUDENTS).length > 0) {
    throw new Error('Untuk menghapus Data Kelas, centang juga Data Siswa.');
  }
  if (set.violations) clearSheetRows_(ss.getSheetByName(SHEET_NAMES.VIOLATIONS));
  if (set.sessions || set.exams || set.students) {
    clearSheetRows_(ss.getSheetByName(SHEET_NAMES.SESSIONS));
    clearSheetRows_(ss.getSheetByName(SHEET_NAMES.VIOLATIONS));
  }
  if (set.exams) clearSheetRows_(ss.getSheetByName(SHEET_NAMES.EXAMS));
  if (set.questions) clearSheetRows_(ss.getSheetByName(SHEET_NAMES.QUESTIONS));
  if (set.students) clearSheetRows_(ss.getSheetByName(SHEET_NAMES.STUDENTS));
  if (set.classrooms) clearSheetRows_(ss.getSheetByName(SHEET_NAMES.CLASSROOMS));
  return { ok: true };
}

function gasRestoreSampleData(token) {
  verifyToken_(token, 'admin');
  seedInitialSampleData_(true);
  return { ok: true };
}

// ================= STUDENT ENDPOINTS =================

function evaluateScore_(exam, questions, answers, manualScores) {
  var qMap = {};
  questions.forEach(function (q) { qMap[q.id] = q; });
  var total = 0;
  var max = 0;
  (exam.questionIds || []).forEach(function (qId) {
    var q = qMap[qId];
    if (!q) return;
    max += q.points;
    if (manualScores && typeof manualScores[qId] === 'number') {
      total += Math.max(0, Math.min(q.points, manualScores[qId]));
      return;
    }
    var ans = answers ? answers[qId] : undefined;
    if (ans === undefined || ans === null) return;
    if (q.type === 'pilihan_ganda') {
      if (ans === q.correctOption) total += q.points;
    } else if (q.type === 'pilihan_ganda_kompleks') {
      var exp = q.correctOptions || [];
      var giv = Array.isArray(ans) ? ans : [];
      var hits = 0, wrong = 0;
      giv.forEach(function (g) {
        if (exp.indexOf(g) !== -1) hits++; else wrong++;
      });
      if (exp.length > 0) total += Math.round((Math.max(0, hits - wrong) / exp.length) * q.points);
    } else if (q.type === 'benar_salah' && q.statements) {
      var ok = 0;
      q.statements.forEach(function (st) { if (ans[st.id] === st.answer) ok++; });
      total += Math.round((ok / q.statements.length) * q.points);
    } else if (q.type === 'menjodohkan' && q.pairs) {
      var okP = 0;
      q.pairs.forEach(function (pr) { if (ans[pr.id] === pr.right) okP++; });
      total += Math.round((okP / q.pairs.length) * q.points);
    } else if (q.type === 'isian_singkat' && q.correctAnswer) {
      if (String(ans).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase()) {
        total += q.points;
      }
    }
  });
  return { score: total, maxScore: max, percentage: max > 0 ? Math.round((total / max) * 100) : 0 };
}

function shuffleArr_(arr) {
  var copy = arr.slice();
  for (var i = copy.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
  }
  return copy;
}

function gasGetStudentHome(token) {
  var auth = verifyToken_(token, 'student');
  var stu = getAllObjects_(SHEET_NAMES.STUDENTS).filter(function (s) { return String(s.id) === auth.sub; })[0];
  if (!stu) throw new Error('Siswa tidak ditemukan.');
  var exams = getAllObjects_(SHEET_NAMES.EXAMS).map(toExam_);
  var sessions = getAllObjects_(SHEET_NAMES.SESSIONS).map(toSession_);
  var activeExams = exams.filter(function (ex) {
    return ex.status === 'aktif' && ex.classIds.indexOf(String(stu.classId)) !== -1;
  }).map(function (ex) {
    var sess = sessions.filter(function (s) { return s.examId === ex.id && s.studentId === String(stu.id); })[0];
    return {
      exam: {
        id: ex.id, title: ex.title, subject: ex.subject, description: ex.description,
        durationMinutes: ex.durationMinutes, questionCount: ex.questionIds.length,
        requireToken: ex.requireToken, lockBrowser: ex.lockBrowser, maxViolations: ex.maxViolations
      },
      sessionStatus: sess ? sess.status : 'not_started',
      sessionId: sess ? sess.id : undefined,
      violationCount: sess ? sess.violationCount : 0,
      lockReason: sess ? sess.lockReason : undefined
    };
  }).filter(function (item) { return item.sessionStatus !== 'submitted'; });
  return { settings: getSettingsObj_(), activeExams: activeExams };
}

function gasStartExam(token, examId, examToken) {
  var auth = verifyToken_(token, 'student');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var stu = getAllObjects_(SHEET_NAMES.STUDENTS).filter(function (s) { return String(s.id) === auth.sub; })[0];
    var exam = getAllObjects_(SHEET_NAMES.EXAMS).map(toExam_).filter(function (e) { return e.id === examId; })[0];
    if (!stu || !exam || exam.status !== 'aktif' || exam.classIds.indexOf(String(stu.classId)) === -1) {
      throw new Error('Ujian tidak tersedia untuk kelas Anda.');
    }
    var sessions = getAllObjects_(SHEET_NAMES.SESSIONS).map(toSession_);
    var sess = sessions.filter(function (s) { return s.examId === examId && s.studentId === String(stu.id); })[0];
    if (sess && sess.status === 'submitted') throw new Error('Anda sudah menyelesaikan ujian ini.');
    if (!sess) {
      if (exam.requireToken && String(examToken || '').trim().toUpperCase() !== exam.token.toUpperCase()) {
        throw new Error('Token ujian tidak valid.');
      }
      var order = exam.shuffleQuestions ? shuffleArr_(exam.questionIds) : exam.questionIds.slice();
      sess = {
        id: genId_('sess'), examId: exam.id, studentId: String(stu.id), startedAt: new Date().toISOString(),
        status: 'in_progress', answers: {}, flaggedIds: [], questionOrder: order,
        violationCount: 0, score: 0, maxScore: 0, percentage: 0, manualScores: {}
      };
      SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SESSIONS).appendRow([
        sess.id, sess.examId, sess.studentId, sess.startedAt, '', 'in_progress',
        '{}', '[]', JSON.stringify(order), 0, '', 0, 0, 0, '{}'
      ]);
    }
    var qList = getAllObjects_(SHEET_NAMES.QUESTIONS).map(toQuestion_);
    var qMap = {}; qList.forEach(function (q) { qMap[q.id] = q; });
    var studentQuestions = sess.questionOrder.map(function (qId) { return qMap[qId]; }).filter(Boolean).map(function (q) {
      var out = { id: q.id, subject: q.subject, type: q.type, prompt: q.prompt, points: q.points };
      if (q.media) out.media = q.media;
      if (q.options) out.options = exam.shuffleOptions ? shuffleArr_(q.options) : q.options;
      if (q.statements) out.statements = q.statements.map(function (st) { return { id: st.id, text: st.text }; });
      if (q.pairs) {
        out.matchingLeft = q.pairs.map(function (p) { return { id: p.id, text: p.left }; });
        out.matchingRightOptions = shuffleArr_(q.pairs.map(function (p) { return p.right; }));
      }
      return out;
    });
    var elapsed = Math.floor((Date.now() - new Date(sess.startedAt).getTime()) / 1000);
    return {
      exam: { id: exam.id, title: exam.title, subject: exam.subject, durationMinutes: exam.durationMinutes, lockBrowser: exam.lockBrowser, maxViolations: exam.maxViolations },
      session: { id: sess.id, status: sess.status, answers: sess.answers, flaggedIds: sess.flaggedIds, violationCount: sess.violationCount, lockReason: sess.lockReason, remainingSeconds: Math.max(0, exam.durationMinutes * 60 - elapsed) },
      questions: studentQuestions
    };
  } finally {
    lock.releaseLock();
  }
}

function gasPollSessionStatus(token, sessionId) {
  var auth = verifyToken_(token, 'student');
  var sess = getAllObjects_(SHEET_NAMES.SESSIONS).map(toSession_).filter(function (s) { return s.id === sessionId && s.studentId === auth.sub; })[0];
  if (!sess) throw new Error('Sesi tidak ditemukan.');
  return { status: sess.status, violationCount: sess.violationCount, lockReason: sess.lockReason };
}

function gasSaveProgress(token, sessionId, answers, flaggedIds) {
  var auth = verifyToken_(token, 'student');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var rowIdx = findRowIndexById_(SHEET_NAMES.SESSIONS, sessionId);
    if (rowIdx < 0) return { ok: false };
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SESSIONS);
    if (String(sheet.getRange(rowIdx, 3).getValue()) !== auth.sub) throw new Error('Akses ditolak.');
    if (String(sheet.getRange(rowIdx, 6).getValue()) !== 'in_progress') return { ok: false };
    sheet.getRange(rowIdx, 7, 1, 2).setValues([[JSON.stringify(answers || {}), JSON.stringify(flaggedIds || [])]]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function gasReportViolation(token, sessionId, type, description) {
  var auth = verifyToken_(token, 'student');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sessions = getAllObjects_(SHEET_NAMES.SESSIONS).map(toSession_);
    var sess = sessions.filter(function (s) { return s.id === sessionId && s.studentId === auth.sub; })[0];
    if (!sess) throw new Error('Sesi tidak ditemukan.');
    if (sess.status === 'submitted') return { status: 'submitted', violationCount: sess.violationCount, maxViolations: 2 };
    var exam = getAllObjects_(SHEET_NAMES.EXAMS).map(toExam_).filter(function (e) { return e.id === sess.examId; })[0];
    var maxViol = exam ? exam.maxViolations : 2;
    var nextCount = sess.violationCount + 1;
    var rowIdx = findRowIndexById_(SHEET_NAMES.SESSIONS, sessionId);
    var sSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SESSIONS);
    var nextStatus = sess.status;
    var lockReason = sess.lockReason || '';
    if (exam && exam.lockBrowser && nextCount >= maxViol) {
      nextStatus = 'locked';
      lockReason = 'Ujian dikunci otomatis karena pelanggaran (' + nextCount + '/' + maxViol + '): ' + description;
    }
    sSheet.getRange(rowIdx, 6).setValue(nextStatus);
    sSheet.getRange(rowIdx, 10, 1, 2).setValues([[nextCount, lockReason]]);
    SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.VIOLATIONS).appendRow([
      genId_('viol'), sess.id, sess.examId, sess.studentId, type || 'tab_switch', description || 'Pelanggaran terdeteksi.', new Date().toISOString(), false
    ]);
    return { status: nextStatus, violationCount: nextCount, maxViolations: maxViol, lockReason: lockReason };
  } finally {
    lock.releaseLock();
  }
}

function gasSubmitExam(token, sessionId, answers) {
  var auth = verifyToken_(token, 'student');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sess = getAllObjects_(SHEET_NAMES.SESSIONS).map(toSession_).filter(function (s) { return s.id === sessionId && s.studentId === auth.sub; })[0];
    if (!sess) throw new Error('Sesi tidak ditemukan.');
    if (sess.status === 'locked') throw new Error('Sesi terkunci karena pelanggaran.');
    var settings = getSettingsObj_();
    if (sess.status === 'submitted') return { session: sess, showScore: settings.showScoreToStudent };
    var exam = getAllObjects_(SHEET_NAMES.EXAMS).map(toExam_).filter(function (e) { return e.id === sess.examId; })[0];
    var questions = getAllObjects_(SHEET_NAMES.QUESTIONS).map(toQuestion_);
    var mergedAns = Object.assign({}, sess.answers || {}, answers || {});
    var res = exam ? evaluateScore_(exam, questions, mergedAns, sess.manualScores) : { score: 0, maxScore: 0, percentage: 0 };
    var rowIdx = findRowIndexById_(SHEET_NAMES.SESSIONS, sessionId);
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SESSIONS);
    var submittedAt = new Date().toISOString();
    sheet.getRange(rowIdx, 5, 1, 3).setValues([[submittedAt, 'submitted', JSON.stringify(mergedAns)]]);
    sheet.getRange(rowIdx, 12, 1, 3).setValues([[res.score, res.maxScore, res.percentage]]);
    sess.status = 'submitted'; sess.score = res.score; sess.maxScore = res.maxScore; sess.percentage = res.percentage;
    return { session: sess, showScore: settings.showScoreToStudent };
  } finally {
    lock.releaseLock();
  }
}

function gasGetStudentScores(token) {
  var auth = verifyToken_(token, 'student');
  var settings = getSettingsObj_();
  var exams = getAllObjects_(SHEET_NAMES.EXAMS).map(toExam_);
  var scores = getAllObjects_(SHEET_NAMES.SESSIONS).map(toSession_).filter(function (s) {
    return s.studentId === auth.sub;
  }).map(function (s) {
    var ex = exams.filter(function (e) { return e.id === s.examId; })[0];
    return {
      sessionId: s.id, examId: s.examId, examTitle: ex ? ex.title : 'Ujian', subject: ex ? ex.subject : '-',
      startedAt: s.startedAt, submittedAt: s.submittedAt, status: s.status,
      score: settings.showScoreToStudent ? s.score : 0, maxScore: s.maxScore,
      percentage: settings.showScoreToStudent ? s.percentage : 0, violationCount: s.violationCount
    };
  });
  return { showScoreToStudent: settings.showScoreToStudent, scores: scores };
}

function gasGetLeaderboard(token, params) {
  verifyToken_(token, 'student');
  var settings = getSettingsObj_();
  var classrooms = getAllObjects_(SHEET_NAMES.CLASSROOMS).map(toClassroom_);
  var exams = getAllObjects_(SHEET_NAMES.EXAMS).map(toExam_);
  if (!settings.showLeaderboardToStudent) {
    return { enabled: false, entries: [], classrooms: classrooms, exams: [] };
  }
  var students = getAllObjects_(SHEET_NAMES.STUDENTS);
  var sessions = getAllObjects_(SHEET_NAMES.SESSIONS).map(toSession_);
  var scope = (params && params.scope === 'jenjang') ? 'jenjang' : 'kelas';
  var classId = (params && params.classId) || 'all';
  var jenjang = (params && Number(params.jenjang)) || 0;
  var examId = (params && params.examId) || 'all';
  var entries = [];
  students.forEach(function (stu) {
    var cls = classrooms.filter(function (c) { return c.id === String(stu.classId); })[0];
    if (!cls) return;
    if (scope === 'kelas' && classId !== 'all' && cls.id !== classId) return;
    if (scope === 'jenjang' && jenjang > 0 && cls.jenjang !== jenjang) return;
    var stuSess = sessions.filter(function (s) {
      return s.studentId === String(stu.id) && s.status === 'submitted' && (examId === 'all' || s.examId === examId);
    });
    if (stuSess.length === 0) return;
    var avg = stuSess.reduce(function (a, b) { return a + b.percentage; }, 0) / stuSess.length;
    var viol = stuSess.reduce(function (a, b) { return a + b.violationCount; }, 0);
    entries.push({
      studentId: String(stu.id), nisn: String(stu.nisn), nama: String(stu.nama),
      classId: cls.id, className: cls.name, jenjang: cls.jenjang,
      averageScore: Math.round(avg * 10) / 10, examsCompleted: stuSess.length, totalViolations: viol
    });
  });
  entries.sort(function (a, b) { return b.averageScore - a.averageScore || a.totalViolations - b.totalViolations; });
  entries.forEach(function (e, i) { e.rank = i + 1; });
  return {
    enabled: true,
    entries: entries,
    classrooms: classrooms,
    exams: exams.map(function (e) { return { id: e.id, title: e.title, subject: e.subject }; })
  };
}
`;

const RAW_INDEX_HTML = String.raw`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>__SCHOOL_NAME__ — CBT Application</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdn.sheetjs.com/xlsx-0.20.2/package/xlsx.full.min.js"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    body { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; background: #EBECEF; color: #1E293B; }
    .font-mono { font-family: 'JetBrains Mono', monospace; }

    /* Keyframes & Micro-animations */
    @keyframes fadeSlideUp {
      from { opacity: 0; transform: translateY(10px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes pulseGlow {
      0%, 100% { box-shadow: 0 0 0 0 rgba(0,123,255,0.35); }
      50% { box-shadow: 0 0 0 6px rgba(0,123,255,0); }
    }
    @keyframes neonPulse {
      from { text-shadow: 0 0 8px rgba(14,165,233,0.4), 0 0 18px rgba(37,99,235,0.25); }
      to { text-shadow: 0 0 14px rgba(14,165,233,0.75), 0 0 32px rgba(37,99,235,0.45); }
    }
    .animate-enter { animation: fadeSlideUp 0.28s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .animate-fade { animation: fadeIn 0.22s ease-out both; }
    .pulse-badge { animation: pulseGlow 2.2s infinite; }
    .neon-sign-text {
      text-shadow: 0 0 8px rgba(14,165,233,0.45), 0 0 22px rgba(37,99,235,0.28);
      animation: neonPulse 3.2s ease-in-out infinite alternate;
    }

    /* Interactive Buttons & Cards */
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 0.45rem;
      font-weight: 700; transition: all 0.18s cubic-bezier(0.4, 0, 0.2, 1); cursor: pointer;
    }
    .btn:hover:not(:disabled) { transform: translateY(-1px); }
    .btn:active:not(:disabled) { transform: scale(0.97); }
    .btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn-primary {
      background: linear-gradient(135deg, #007BFF 0%, #0062CC 100%); color: #fff;
      box-shadow: 0 4px 14px rgba(0,123,255,0.32);
    }
    .btn-primary:hover:not(:disabled) { box-shadow: 0 6px 20px rgba(0,123,255,0.45); filter: brightness(1.05); }
    .btn-navy {
      background: linear-gradient(135deg, #31679B 0%, #234D78 100%); color: #fff;
      box-shadow: 0 3px 10px rgba(49,103,155,0.28);
    }
    .btn-navy:hover:not(:disabled) { box-shadow: 0 5px 16px rgba(49,103,155,0.4); filter: brightness(1.06); }
    .btn-success {
      background: linear-gradient(135deg, #10B981 0%, #059669 100%); color: #fff;
      box-shadow: 0 4px 12px rgba(16,185,129,0.28);
    }
    .btn-danger {
      background: linear-gradient(135deg, #EF4444 0%, #DC2626 100%); color: #fff;
      box-shadow: 0 4px 12px rgba(239,68,68,0.28);
    }
    .btn-soft {
      background: #fff; color: #334155; border: 1px solid #CBD5E1;
      box-shadow: 0 1px 2px rgba(15,23,42,0.04);
    }
    .btn-soft:hover:not(:disabled) { background: #F8FAFC; border-color: #94A3B8; }
    .neon-cta { box-shadow: 0 4px 14px rgba(0,123,255,0.35); }

    .card-hover { transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease; }
    .card-hover:hover { transform: translateY(-2px); box-shadow: 0 10px 25px -5px rgba(15,23,42,0.08); }
    .nav-btn { transition: all 0.16s ease; }
    .nav-btn:hover { transform: translateX(3px); }

    .print-only-header { display: none; }
    @media print {
      .no-print { display: none !important; }
      .print-only-header { display: block !important; }
      body { background: #FFFFFF !important; color: #000000 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .print-sheet { border: none !important; box-shadow: none !important; padding: 0 !important; margin: 0 !important; }
      .print-break-avoid { break-inside: avoid; page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div id="app" class="min-h-screen flex items-center justify-center text-sm text-slate-600">
    <div class="flex flex-col items-center gap-3">
      <div class="w-9 h-9 rounded-full border-4 border-[#31679B]/25 border-t-[#007BFF] animate-spin"></div>
      <div class="font-semibold text-slate-600">Memuat Sistem CBT __SCHOOL_NAME__...</div>
    </div>
  </div>

  <script>
    var STATE = {
      publicInfo: null,
      token: null,
      user: null,
      loginTab: 'student',
      checkedStudent: null,
      adminSection: 'dashboard',
      adminData: null,
      studentTab: 'beranda',
      studentHome: null,
      selectedExamIdx: 0,
      runningExam: null,
      currentQIdx: 0,
      answers: {},
      flaggedIds: [],
      remainingSec: 0,
      examTimer: null,
      pollTimer: null,
      justFinished: null,
      scoresData: null,
      lbData: null,
      lbFilter: { scope: 'kelas', classId: 'all', jenjang: 0, examId: 'all' },
      docTab: 'cards',
      docExamId: '',
      docClassId: 'all',
      docRoom: 'Ruang Lab Komputer 1',
      docSession: 'Sesi 1 (07.30 - 09.30 WITA)',
      docProctor: 'Proktor CBT Sekolah',
      docSupervisor: 'Pengawas Ruang Ujian',
      docNotes: 'Pelaksanaan ujian berjalan dengan tertib, aman, dan lancar sesuai tata tertib CBT.',
      analysisExamId: '',
      analysisTeacher: 'Guru Mata Pelajaran',
      scoreExamId: 'all',
      inspectSession: null,
      modalHtml: '',
      verseIdx: Math.floor(Math.random() * 12)
    };

    var BIBLE_VERSES = [
      { ref: 'Amsal 1:5', text: 'Baiklah orang bijak mendengar dan menambah ilmu dan baiklah orang yang berpengertian memperoleh bahan pertimbangan.' },
      { ref: 'Amsal 1:7', text: 'Takut akan TUHAN adalah permulaan pengetahuan, tetapi orang bodoh menghina hikmat dan didikan.' },
      { ref: 'Amsal 2:6', text: 'Karena TUHANlah yang memberikan hikmat, dari mulut-Nya datang pengetahuan dan kepandaian.' },
      { ref: 'Amsal 4:7', text: 'Permulaan hikmat ialah: perolehlah hikmat dan dengan segala yang kauperoleh itu perolehlah pengertian.' },
      { ref: 'Amsal 18:15', text: 'Hati orang berpengertian memperoleh pengetahuan, dan telinga orang bijak menuntut pengetahuan.' },
      { ref: 'Amsal 23:12', text: 'Arahkanlah hatimu kepada didikan, dan telingamu kepada kata-kata pengetahuan.' },
      { ref: 'Amsal 9:9', text: 'Berilah nasihat kepada orang bijak, maka ia akan menjadi lebih bijak, ajarilah orang benar, maka pengetahuannya akan bertambah.' },
      { ref: 'Yakobus 1:5', text: 'Tetapi apabila di antara kamu ada yang kekurangan hikmat, hendaklah ia memintakannya kepada Allah.' },
      { ref: 'Kolose 3:23', text: 'Apapun juga yang kamu perbuat, perbuatlah dengan segenap hatimu seperti untuk Tuhan dan bukan untuk manusia.' },
      { ref: '2 Timotius 2:15', text: 'Usahakanlah supaya engkau layak di hadapan Allah sebagai seorang pekerja yang tidak usah malu.' },
      { ref: 'Mazmur 119:105', text: 'Firman-Mu itu pelita bagi kakiku dan terang bagi jalanku.' },
      { ref: 'Filipi 4:13', text: 'Segala perkara dapat kutanggung di dalam Dia yang memberi kekuatan kepadaku.' }
    ];

    var ICONS = {
      grad: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
      shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
      user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
      users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
      unlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
      key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
      home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
      layout: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
      book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
      excel: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="m10 13 4 4"/><path d="m14 13-4 4"/>',
      printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
      award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
      chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
      alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
      reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
      logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
      play: '<polygon points="5 3 19 12 5 21 5 3"/>',
      clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
      flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
      send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
      check: '<polyline points="20 6 9 17 4 12"/>',
      plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
      trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
      trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
      left: '<polyline points="15 18 9 12 15 6"/>',
      right: '<polyline points="9 18 15 12 9 6"/>',
      idcard: '<rect x="2" y="4" width="20" height="16" rx="2"/><circle cx="8" cy="10" r="2"/><path d="M14 9h4"/><path d="M14 13h4"/><path d="M6 16c0-1.5 4-1.5 4 0"/>',
      filetext: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
      sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
      download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'
    };

    function svgIcon(name, cls) {
      return '<svg class="' + (cls || 'w-4 h-4') + ' shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
    }

    function schoolCrestSvg(cls) {
      return '<svg class="' + (cls || 'w-14 h-14') + ' shrink-0" viewBox="0 0 64 64" fill="none">' +
        '<path d="M32 4L56 12V30C56 45 45.5 55.8 32 60C18.5 55.8 8 45 8 30V12L32 4Z" fill="#31679B" stroke="#1E293B" stroke-width="2.5"/>' +
        '<path d="M32 9L50 15.5V30C50 42 42 50.5 32 54C22 50.5 14 42 14 30V15.5L32 9Z" fill="#FFFFFF"/>' +
        '<path d="M19 25L32 19L45 25L32 31L19 25Z" fill="#31679B"/>' +
        '<path d="M24 28V37C24 37 27.5 40 32 40C36.5 40 40 37 40 37V28" stroke="#31679B" stroke-width="2.5" stroke-linecap="round"/>' +
        '<path d="M32 43V50M28.5 46.5H35.5" stroke="#007BFF" stroke-width="2.5" stroke-linecap="round"/>' +
        '</svg>';
    }

    function renderKopSekolah(settings, docTitle, subTitle) {
      return '<div class="border-b-4 border-double border-slate-900 pb-3.5 mb-5">' +
        '<div class="flex items-center justify-between gap-4">' +
        '  <div class="w-16 flex justify-center">' + schoolCrestSvg('w-14 h-14') + '</div>' +
        '  <div class="flex-1 text-center leading-tight">' +
        '    <div class="text-[11px] font-bold uppercase tracking-widest text-slate-700">YAYASAN PENDIDIKAN &amp; PANITIA PELAKSANAAN UJIAN CBT</div>' +
        '    <h2 class="text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-slate-900 mt-0.5">' + esc(settings.schoolName) + '</h2>' +
        '    <div class="text-xs text-slate-700 mt-0.5">' + esc(settings.address) + '</div>' +
        '    <div class="text-[11px] font-mono font-semibold text-slate-700 mt-0.5">NPSN: ' + esc(settings.npsn) + ' · Tahun Ajaran ' + esc(settings.academicYear) + '</div>' +
        '  </div>' +
        '  <div class="w-16 hidden sm:flex justify-center">' +
        '    <div class="w-12 h-12 rounded-xl border-2 border-slate-800 flex flex-col items-center justify-center text-[9px] font-mono font-bold text-slate-800"><span>CBT</span><span>RESMI</span></div>' +
        '  </div>' +
        '</div>' +
        (docTitle ? '<div class="mt-3 pt-2 border-t border-slate-300 text-center"><div class="text-sm font-extrabold uppercase tracking-wide underline text-slate-900">' + esc(docTitle) + '</div>' + (subTitle ? '<div class="text-xs font-semibold text-slate-700 mt-0.5">' + esc(subTitle) + '</div>' : '') + '</div>' : '') +
      '</div>';
    }

    function esc(s) {
      return String(s === undefined || s === null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function callGas(fnName) {
      var args = Array.prototype.slice.call(arguments, 1);
      return new Promise(function (resolve, reject) {
        var runner = google.script.run.withSuccessHandler(resolve).withFailureHandler(function (err) {
          reject(new Error(err && err.message ? err.message : String(err)));
        });
        runner[fnName].apply(runner, args);
      });
    }

    function mediaHtml(media, compact) {
      if (!media || !media.url) return '';
      var url = media.url;
      if (media.kind === 'video') {
        var yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{6,})/);
        if (yt) {
          return '<div class="my-2 rounded-xl overflow-hidden border border-slate-200 max-w-lg shadow-xs"><iframe class="w-full aspect-video" src="https://www.youtube.com/embed/' + esc(yt[1]) + '" allowfullscreen></iframe></div>';
        }
        if (url.indexOf('drive.google.com') !== -1) {
          return '<div class="my-2 rounded-xl overflow-hidden border border-slate-200 max-w-lg shadow-xs"><iframe class="w-full aspect-video" src="' + esc(url) + '" allowfullscreen></iframe></div>';
        }
        return '<div class="my-2"><video controls class="rounded-xl border border-slate-200 ' + (compact ? 'max-h-36' : 'max-h-72') + ' w-auto" src="' + esc(url) + '"></video></div>';
      }
      return '<div class="my-2"><img src="' + esc(url) + '" alt="Media Soal" class="rounded-xl border border-slate-200 object-contain shadow-xs ' + (compact ? 'max-h-32' : 'max-h-72') + '" />' +
        (media.caption ? '<div class="text-xs text-slate-500 mt-1">' + esc(media.caption) + '</div>' : '') + '</div>';
    }

    function initApp() {
      callGas('gasGetPublicInfo').then(function (info) {
        STATE.publicInfo = info;
        render();
      }).catch(function (err) {
        document.getElementById('app').innerHTML = '<div class="p-8 text-rose-700 font-semibold">' + esc(err.message) + '</div>';
      });
    }

    function render() {
      var root = document.getElementById('app');
      if (!STATE.user) {
        root.className = '';
        root.innerHTML = renderLoginPortal();
        return;
      }
      if (STATE.user.role === 'admin') {
        root.className = '';
        root.innerHTML = renderAdminShell();
        return;
      }
      if (STATE.runningExam) {
        root.className = '';
        root.innerHTML = renderExamRunner();
        return;
      }
      root.className = '';
      root.innerHTML = renderStudentPortal();
    }

    // ================= LOGIN PORTAL (ANBK PUSPENDIK) =================
    function renderLoginPortal() {
      var s = STATE.publicInfo.settings;
      var samples = STATE.publicInfo.sampleStudents || [];
      var tab = STATE.loginTab;
      var bodyHtml = '';
      if (tab === 'student') {
        var checked = STATE.checkedStudent;
        bodyHtml =
          '<form onsubmit="submitStudentLogin(event)" class="mt-6 space-y-5">' +
          '  <div class="flex items-center gap-3 border-b-2 border-slate-200 focus-within:border-[#007BFF] pb-2.5 transition-colors">' +
          '    <span class="w-8 h-8 rounded-full bg-slate-100 text-[#31679B] flex items-center justify-center">' + svgIcon('user', 'w-4 h-4') + '</span>' +
          '    <input id="inp-nisn" type="text" value="' + esc(checked ? checked.nisn : '') + '" placeholder="NISN / Username Siswa" class="flex-1 bg-transparent text-sm font-mono text-slate-800 focus:outline-none" />' +
          (!checked ? '<button type="button" onclick="checkNisnAction()" class="btn px-3 py-1 rounded-lg bg-blue-50 text-xs font-bold text-[#007BFF] hover:bg-blue-100">Cek NISN</button>' : '<button type="button" onclick="resetCheckedNisn()" class="btn px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-semibold text-slate-600 hover:bg-slate-200">Ganti</button>') +
          '  </div>' +
          (checked ? (
            '<div class="animate-fade rounded-xl bg-gradient-to-r from-blue-50 to-sky-50 border border-blue-200 px-4 py-3 text-xs flex items-center gap-3">' +
            '  <div class="w-9 h-9 rounded-full bg-[#31679B] text-white flex items-center justify-center font-bold">' + esc(checked.nama.charAt(0)) + '</div>' +
            '  <div><div class="font-bold text-slate-800">' + esc(checked.nama) + '</div><div class="font-mono text-slate-600">NISN ' + esc(checked.nisn) + ' · Kelas ' + esc(checked.className) + '</div></div>' +
            '</div>' +
            '<div class="flex items-center gap-3 border-b-2 border-slate-200 focus-within:border-[#007BFF] pb-2.5"><span class="w-8 h-8 rounded-full bg-slate-100 text-[#31679B] flex items-center justify-center">' + svgIcon('lock', 'w-4 h-4') + '</span><input id="inp-pin" type="password" placeholder="' + (checked.needsPinSetup ? 'Buat PIN Baru (min. 4 karakter)' : 'Masukkan PIN Siswa') + '" class="flex-1 bg-transparent text-sm focus:outline-none" /></div>' +
            (checked.needsPinSetup ? '<div class="flex items-center gap-3 border-b-2 border-slate-200 focus-within:border-[#007BFF] pb-2.5"><span class="w-8 h-8 rounded-full bg-slate-100 text-[#31679B] flex items-center justify-center">' + svgIcon('key', 'w-4 h-4') + '</span><input id="inp-pin2" type="password" placeholder="Ulangi PIN Baru" class="flex-1 bg-transparent text-sm focus:outline-none" /></div>' : '')
          ) : '') +
          '  <button type="submit" class="btn btn-primary w-full py-3 px-6 rounded-full text-sm">' +
          (!checked ? svgIcon('right', 'w-4 h-4') + '<span>Lanjutkan</span>' : checked.needsPinSetup ? svgIcon('check', 'w-4 h-4') + '<span>Simpan PIN &amp; Login</span>' : svgIcon('play', 'w-4 h-4') + '<span>Login Siswa</span>') +
          '  </button>' +
          (samples.length ? '<div class="pt-3.5 border-t border-slate-100"><div class="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-2">' + svgIcon('sparkles', 'w-3.5 h-3.5 text-[#007BFF]') + '<span>Akses Cepat NISN Siswa:</span></div><div class="flex flex-wrap gap-1.5">' +
            samples.map(function (st) { return '<button type="button" onclick="checkNisnAction(\'' + esc(st.nisn) + '\')" class="btn px-2.5 py-1 text-[11px] font-mono bg-slate-100 border border-slate-200 hover:border-[#007BFF] hover:bg-blue-50 text-slate-700 rounded-lg">' + esc(st.nisn) + ' · ' + esc(st.className) + '</button>'; }).join('') +
          '</div></div>' : '') +
          '</form>';
      } else {
        var cfg = STATE.publicInfo.adminConfigured;
        bodyHtml =
          '<form onsubmit="submitAdminLogin(event)" class="mt-6 space-y-5">' +
          '  <div class="flex items-center gap-3 border-b-2 border-slate-200 focus-within:border-[#007BFF] pb-2.5">' +
          '    <span class="w-8 h-8 rounded-full bg-slate-100 text-[#31679B] flex items-center justify-center">' + svgIcon('shield', 'w-4 h-4') + '</span>' +
          '    <input id="inp-admin-pass" type="password" placeholder="' + (cfg ? 'Password Administrator' : 'Buat Password Admin Baru (min. 6)') + '" class="flex-1 bg-transparent text-sm focus:outline-none" />' +
          '  </div>' +
          (!cfg ? '<div class="flex items-center gap-3 border-b-2 border-slate-200 focus-within:border-[#007BFF] pb-2.5"><span class="w-8 h-8 rounded-full bg-slate-100 text-[#31679B] flex items-center justify-center">' + svgIcon('key', 'w-4 h-4') + '</span><input id="inp-admin-pass2" type="password" placeholder="Konfirmasi Password Admin" class="flex-1 bg-transparent text-sm focus:outline-none" /></div>' : '') +
          '  <button type="submit" class="btn btn-primary w-full py-3 px-6 rounded-full text-sm">' + svgIcon('shield', 'w-4 h-4') + '<span>' + (cfg ? 'Masuk Panel Admin' : 'Simpan Password &amp; Login') + '</span></button>' +
          '</form>';
      }

      return '<div class="min-h-screen bg-[#EBECEF] flex flex-col">' +
        '<div class="relative h-64 bg-[#31679B] overflow-hidden">' +
        '  <svg viewBox="0 0 1440 320" preserveAspectRatio="none" class="absolute inset-0 w-full h-full">' +
        '    <polygon points="0,0 520,0 240,320 0,320" fill="#2372B4" opacity="0.65" />' +
        '    <polygon points="0,0 310,0 85,220 0,160" fill="#1A82CE" opacity="0.55" />' +
        '    <polygon points="180,320 620,0 860,0 440,320" fill="#2A5B8A" opacity="0.35" />' +
        '  </svg>' +
        '  <div class="relative z-10 h-full flex flex-col items-center pt-8 px-6 text-white text-center animate-enter">' +
        '    <div class="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-xs flex items-center justify-center mb-2.5 shadow-md">' + svgIcon('grad', 'w-7 h-7 text-white') + '</div>' +
        '    <div class="text-2xl sm:text-3xl font-extrabold uppercase tracking-wide drop-shadow-xs">' + esc(s.schoolName) + '</div>' +
        '    <div class="text-xs text-blue-100 mt-1 font-medium">Computer-Based Test (CBT) · NPSN ' + esc(s.npsn) + '</div>' +
        '  </div>' +
        '</div>' +
        '<main class="relative z-20 flex-1 flex flex-col items-center px-4 -mt-28 pb-12 animate-enter">' +
        '  <div class="w-full max-w-[470px] bg-white rounded-2xl shadow-xl border border-slate-200/90 overflow-hidden">' +
        '    <div class="flex border-b border-slate-200 bg-slate-50">' +
        '      <button type="button" onclick="STATE.loginTab=\'student\';STATE.loginErr=\'\';render()" class="flex-1 py-3.5 text-xs font-bold border-b-2 flex items-center justify-center gap-2 transition-colors ' + (tab === 'student' ? 'border-[#007BFF] text-[#007BFF] bg-white' : 'border-transparent text-slate-500 hover:text-slate-800') + '">' + svgIcon('grad', 'w-4 h-4') + '<span>Panel Siswa</span></button>' +
        '      <button type="button" onclick="STATE.loginTab=\'admin\';STATE.loginErr=\'\';render()" class="flex-1 py-3.5 text-xs font-bold border-b-2 flex items-center justify-center gap-2 transition-colors ' + (tab === 'admin' ? 'border-[#007BFF] text-[#007BFF] bg-white' : 'border-transparent text-slate-500 hover:text-slate-800') + '">' + svgIcon('shield', 'w-4 h-4') + '<span>Panel Admin / Proktor</span></button>' +
        '    </div>' +
        '    <div class="p-7">' +
        '      <h1 class="text-xl font-extrabold text-slate-800">Selamat Datang</h1>' +
        '      <p class="mt-1 text-xs text-slate-500">' + (tab === 'student' ? 'Silakan login menggunakan NISN dan PIN pribadi Anda' : 'Masuk ke panel administrator / proktor sekolah') + '</p>' +
        (STATE.loginErr ? '<div class="animate-fade mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 flex items-center gap-2">' + svgIcon('alert', 'w-4 h-4 text-rose-600') + '<span>' + esc(STATE.loginErr) + '</span></div>' : '') +
        bodyHtml +
        '    </div>' +
        '    <div class="bg-[#F6F7F9] border-t border-slate-100 px-7 py-3 text-[11px] text-slate-500 flex justify-between"><span>TA ' + esc(s.academicYear) + '</span><span>Kepsek: ' + esc(s.principalName) + '</span></div>' +
        '  </div>' +
        '</main></div>';
    }

    function resetCheckedNisn() { STATE.checkedStudent = null; STATE.loginErr = ''; render(); }
    function checkNisnAction(val) {
      var nisn = val || (document.getElementById('inp-nisn') && document.getElementById('inp-nisn').value);
      callGas('gasCheckStudentNisn', nisn).then(function (res) {
        STATE.checkedStudent = res; STATE.loginErr = ''; render();
      }).catch(function (e) { STATE.loginErr = e.message; render(); });
    }
    function submitStudentLogin(e) {
      e.preventDefault();
      if (!STATE.checkedStudent) { checkNisnAction(); return; }
      var pin = document.getElementById('inp-pin').value;
      if (STATE.checkedStudent.needsPinSetup) {
        var pin2 = document.getElementById('inp-pin2').value;
        if (pin !== pin2) { STATE.loginErr = 'Konfirmasi PIN tidak cocok.'; render(); return; }
        callGas('gasClaimStudentPin', STATE.checkedStudent.nisn, pin).then(onStudentAuthed).catch(function (err) { STATE.loginErr = err.message; render(); });
      } else {
        callGas('gasLoginStudent', STATE.checkedStudent.nisn, pin).then(onStudentAuthed).catch(function (err) { STATE.loginErr = err.message; render(); });
      }
    }
    function onStudentAuthed(res) {
      STATE.token = res.token; STATE.user = res.user; STATE.loginErr = '';
      loadStudentHome();
    }
    function submitAdminLogin(e) {
      e.preventDefault();
      var pass = document.getElementById('inp-admin-pass').value;
      var fn = STATE.publicInfo.adminConfigured ? 'gasLoginAdmin' : 'gasClaimAdminPasscode';
      if (!STATE.publicInfo.adminConfigured && pass !== document.getElementById('inp-admin-pass2').value) {
        STATE.loginErr = 'Konfirmasi password tidak cocok.'; render(); return;
      }
      callGas(fn, pass).then(function (res) {
        STATE.token = res.token; STATE.user = res.user; STATE.loginErr = '';
        loadAdminBootstrap();
      }).catch(function (err) { STATE.loginErr = err.message; render(); });
    }
    function logoutUser() {
      if (STATE.examTimer) clearInterval(STATE.examTimer);
      if (STATE.pollTimer) clearInterval(STATE.pollTimer);
      STATE.token = null; STATE.user = null; STATE.runningExam = null; STATE.checkedStudent = null;
      initApp();
    }

    // ================= STUDENT PORTAL & EXAM RUNNER =================
    function loadStudentHome() {
      callGas('gasGetStudentHome', STATE.token).then(function (res) {
        STATE.studentHome = res; render();
      });
    }
    function switchStudentTab(tab) {
      STATE.studentTab = tab;
      if (tab === 'nilai') {
        callGas('gasGetStudentScores', STATE.token).then(function (res) { STATE.scoresData = res; render(); });
      } else if (tab === 'peringkat') {
        loadLeaderboard();
      } else {
        loadStudentHome();
      }
      render();
    }
    function loadLeaderboard() {
      callGas('gasGetLeaderboard', STATE.token, STATE.lbFilter).then(function (res) {
        STATE.lbData = res; render();
      });
    }

    function renderStudentPortal() {
      var s = (STATE.studentHome && STATE.studentHome.settings) || STATE.publicInfo.settings;
      var html = '<div class="min-h-screen bg-[#F1F4F8] flex flex-col">' +
        '<header class="h-16 bg-[#31679B] text-white px-4 sm:px-6 flex items-center justify-between shadow-md sticky top-0 z-20">' +
        '  <div class="flex items-center gap-2.5 min-w-0">' +
        '    <div class="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center">' + svgIcon('grad', 'w-5 h-5 text-white') + '</div>' +
        '    <div class="font-bold text-sm sm:text-base truncate">' + esc(s.schoolName) + '</div>' +
        '  </div>' +
        '  <nav class="flex items-center gap-1.5 text-xs sm:text-sm">' +
        '    <button onclick="switchStudentTab(\'beranda\')" class="btn px-3 py-1.5 rounded-xl ' + (STATE.studentTab === 'beranda' ? 'bg-white text-[#235280] shadow-xs' : 'text-blue-100 hover:bg-white/15') + '">' + svgIcon('home', 'w-4 h-4') + '<span class="hidden sm:inline">Beranda</span></button>' +
        '    <button onclick="switchStudentTab(\'nilai\')" class="btn px-3 py-1.5 rounded-xl ' + (STATE.studentTab === 'nilai' ? 'bg-white text-[#235280] shadow-xs' : 'text-blue-100 hover:bg-white/15') + '">' + svgIcon('award', 'w-4 h-4') + '<span class="hidden sm:inline">Nilai Saya</span></button>' +
        '    <button onclick="switchStudentTab(\'peringkat\')" class="btn px-3 py-1.5 rounded-xl ' + (STATE.studentTab === 'peringkat' ? 'bg-white text-[#235280] shadow-xs' : 'text-blue-100 hover:bg-white/15') + '">' + svgIcon('trophy', 'w-4 h-4') + '<span class="hidden sm:inline">Papan Peringkat</span></button>' +
        '  </nav>' +
        '  <div class="flex items-center gap-3">' +
        '    <div class="hidden md:block text-right text-xs"><div class="font-bold">' + esc(STATE.user.nama) + '</div><div class="text-blue-100 font-mono">Kelas ' + esc(STATE.user.className) + '</div></div>' +
        '    <button onclick="logoutUser()" class="btn px-3 py-1.5 rounded-xl border border-white/30 bg-white/10 hover:bg-rose-500/80 text-xs">' + svgIcon('logout', 'w-3.5 h-3.5') + '<span>Keluar</span></button>' +
        '  </div>' +
        '</header>';

      if (STATE.justFinished && STATE.studentTab === 'beranda') {
        var jf = STATE.justFinished;
        html += '<div class="animate-fade bg-emerald-50 border-b border-emerald-200 px-6 py-3 text-sm text-emerald-800 flex items-center justify-between gap-4">' +
          '<div class="flex items-center gap-2">' + svgIcon('check', 'w-4 h-4 text-emerald-600') + '<span><b>Ujian selesai dikumpulkan.</b> ' + (jf.showScore ? 'Nilai akhir Anda: <b class="font-mono">' + jf.percentage + '</b> (' + jf.score + '/' + jf.maxScore + ' poin).' : 'Nilai menunggu verifikasi pengawas.') + '</span></div>' +
          '<button onclick="STATE.justFinished=null;render()" class="text-xs font-bold underline">Tutup</button></div>';
      }

      if (STATE.studentTab === 'beranda') {
        var activeExams = (STATE.studentHome && STATE.studentHome.activeExams) || [];
        var item = activeExams[STATE.selectedExamIdx];
        if (!item) {
          var v = BIBLE_VERSES[STATE.verseIdx];
          html += '<main class="flex-1 bg-white flex flex-col items-center justify-center px-6 py-12 text-center animate-enter">' +
            '<div class="mb-6 h-1.5 w-40 rounded-full bg-sky-500 shadow-[0_0_16px_rgba(14,165,233,0.75)]"></div>' +
            '<h1 class="neon-sign-text text-3xl sm:text-5xl font-extrabold tracking-[0.12em] uppercase text-sky-600">' + esc(s.schoolName.toUpperCase()) + '</h1>' +
            '<div class="mt-6 h-1.5 w-56 rounded-full bg-blue-600 shadow-[0_0_16px_rgba(37,99,235,0.75)]"></div>' +
            '<blockquote class="mt-10 max-w-2xl rounded-2xl border border-sky-100 bg-sky-50/40 px-6 py-5 shadow-xs space-y-2">' +
            '  <div class="flex justify-center text-sky-600">' + svgIcon('book', 'w-5 h-5') + '</div>' +
            '  <p class="text-base sm:text-lg italic text-slate-600 leading-relaxed">“' + esc(v.text) + '”</p>' +
            '  <footer class="text-xs font-mono font-bold text-sky-700">— ' + esc(v.ref) + '</footer>' +
            '</blockquote>' +
            '<div class="mt-6 text-xs text-slate-400 flex items-center gap-1.5">' + svgIcon('clock', 'w-3.5 h-3.5') + '<span>Belum ada jadwal ujian aktif untuk kelas Anda saat ini.</span></div>' +
            '</main>';
        } else {
          html += '<main class="flex-1 p-5 sm:p-10 animate-enter"><div class="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">' +
            '<div class="flex flex-wrap items-center justify-between gap-2 text-xs font-mono font-semibold text-[#235280] border-b border-slate-200 pb-4">' +
            '  <span class="flex items-center gap-1.5">' + svgIcon('grad', 'w-4 h-4 text-[#007BFF]') + '<span>' + esc(s.schoolName) + ' · Peserta: ' + esc(STATE.user.nama) + ' (' + esc(STATE.user.className) + ')</span></span>' +
            '  <span class="px-2.5 py-1 rounded-full bg-blue-50 text-[#007BFF] font-bold">' + (item.sessionStatus === 'locked' ? 'Terkunci' : item.sessionStatus === 'in_progress' ? 'Sedang Berjalan' : 'Siap Dikerjakan') + '</span>' +
            '</div>' +
            (activeExams.length > 1 ? '<div class="flex flex-wrap gap-2">' + activeExams.map(function (ae, idx) {
              return '<button onclick="STATE.selectedExamIdx=' + idx + ';render()" class="btn px-3 py-1.5 rounded-xl text-xs ' + (idx === STATE.selectedExamIdx ? 'btn-navy' : 'btn-soft') + '">' + esc(ae.exam.subject) + '</button>';
            }).join('') + '</div>' : '') +
            '<div><div class="text-sm font-bold text-[#007BFF] flex items-center gap-1.5">' + svgIcon('book', 'w-4 h-4') + '<span>' + esc(item.exam.subject) + '</span></div><h1 class="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-900">' + esc(item.exam.title) + '</h1><p class="mt-2 text-sm text-slate-600">' + esc(item.exam.description) + '</p></div>' +
            '<div class="grid grid-cols-1 sm:grid-cols-3 gap-4">' +
            '  <div class="card-hover p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3.5"><div class="w-10 h-10 rounded-xl bg-blue-100 text-[#007BFF] flex items-center justify-center">' + svgIcon('clock', 'w-5 h-5') + '</div><div><div class="text-xs text-slate-500">Durasi Ujian</div><div class="text-xl font-extrabold font-mono text-slate-900">' + item.exam.durationMinutes + ' Menit</div></div></div>' +
            '  <div class="card-hover p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3.5"><div class="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">' + svgIcon('filetext', 'w-5 h-5') + '</div><div><div class="text-xs text-slate-500">Jumlah Soal</div><div class="text-xl font-extrabold font-mono text-slate-900">' + item.exam.questionCount + ' Soal</div></div></div>' +
            '  <div class="card-hover p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3.5"><div class="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">' + svgIcon('shield', 'w-5 h-5') + '</div><div><div class="text-xs text-slate-500">Pengawasan</div><div class="text-base font-extrabold text-slate-900">' + (item.exam.lockBrowser ? 'Maks ' + item.exam.maxViolations + 'x Pelanggaran' : 'Standar') + '</div></div></div>' +
            '</div>' +
            (STATE.startErr ? '<div class="animate-fade p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">' + svgIcon('alert', 'w-4 h-4') + '<span>' + esc(STATE.startErr) + '</span></div>' : '') +
            '<div class="flex flex-wrap items-center gap-4 pt-4 border-t border-slate-200">' +
            (item.exam.requireToken && item.sessionStatus === 'not_started' ? '<div class="flex items-center gap-2 rounded-xl border-2 border-slate-200 focus-within:border-[#007BFF] bg-white px-3.5 py-2.5">' + svgIcon('key', 'w-4 h-4 text-[#31679B]') + '<input id="inp-exam-token" type="text" placeholder="Masukkan Token Ujian" class="text-sm font-mono uppercase focus:outline-none w-44" /></div>' : '') +
            '<button onclick="startExamAction(\'' + esc(item.exam.id) + '\')" class="btn btn-primary px-8 py-3.5 rounded-full text-sm">' + svgIcon('play', 'w-4 h-4') + '<span>' + (item.sessionStatus === 'in_progress' ? 'Lanjutkan Ujian' : item.sessionStatus === 'locked' ? 'Buka Layar Kunci' : 'Mulai Ujian Sekarang') + '</span></button>' +
            '</div></div></main>';
        }
      } else if (STATE.studentTab === 'nilai') {
        var sc = (STATE.scoresData && STATE.scoresData.scores) || [];
        var showSc = STATE.scoresData ? STATE.scoresData.showScoreToStudent : true;
        html += '<main class="flex-1 p-6 animate-enter"><div class="max-w-5xl mx-auto space-y-4"><div class="flex items-center gap-2.5"><div class="w-9 h-9 rounded-xl bg-[#31679B] text-white flex items-center justify-center">' + svgIcon('award', 'w-5 h-5') + '</div><h1 class="text-2xl font-extrabold text-slate-900">Nilai Saya</h1></div>' +
          '<div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"><table class="w-full text-sm"><thead class="bg-[#31679B] text-white text-xs text-left"><tr><th class="p-3.5">Ujian</th><th class="p-3.5">Status</th><th class="p-3.5 text-right">Pelanggaran</th><th class="p-3.5 text-right">Skor</th><th class="p-3.5 text-right">Nilai</th></tr></thead><tbody class="divide-y divide-slate-200">' +
          (sc.length ? sc.map(function (r) {
            return '<tr class="hover:bg-slate-50 transition-colors"><td class="p-3.5"><b>' + esc(r.examTitle) + '</b><div class="text-xs text-slate-500">' + esc(r.subject) + '</div></td><td class="p-3.5"><span class="px-2 py-0.5 rounded-md text-xs font-semibold ' + (r.status === 'submitted' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700') + '">' + esc(r.status) + '</span></td><td class="p-3.5 text-right font-mono">' + r.violationCount + 'x</td><td class="p-3.5 text-right font-mono">' + (showSc ? r.score + '/' + r.maxScore : 'Disembunyikan') + '</td><td class="p-3.5 text-right font-mono font-extrabold text-base text-[#007BFF]">' + (showSc ? r.percentage : '-') + '</td></tr>';
          }).join('') : '<tr><td colspan="5" class="p-8 text-center text-slate-500">Belum ada riwayat ujian.</td></tr>') +
          '</tbody></table></div></div></main>';
      } else {
        var lb = STATE.lbData || { enabled: true, entries: [], classrooms: [], exams: [] };
        html += '<main class="flex-1 p-6 animate-enter"><div class="max-w-5xl mx-auto space-y-4">' +
          '<div class="flex flex-wrap justify-between items-center gap-3"><div class="flex items-center gap-2.5"><div class="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center">' + svgIcon('trophy', 'w-5 h-5') + '</div><h1 class="text-2xl font-extrabold text-slate-900">Papan Peringkat</h1></div>' +
          '<div class="flex gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs">' +
          '<button onclick="STATE.lbFilter.scope=\'kelas\';loadLeaderboard()" class="btn px-3.5 py-1.5 text-xs rounded-lg ' + (STATE.lbFilter.scope === 'kelas' ? 'btn-primary' : 'text-slate-600 hover:bg-slate-100') + '">Antar Kelas</button>' +
          '<button onclick="STATE.lbFilter.scope=\'jenjang\';loadLeaderboard()" class="btn px-3.5 py-1.5 text-xs rounded-lg ' + (STATE.lbFilter.scope === 'jenjang' ? 'btn-primary' : 'text-slate-600 hover:bg-slate-100') + '">Antar Jenjang</button>' +
          '</div></div>' +
          '<div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"><table class="w-full text-sm"><thead class="bg-[#31679B] text-white text-xs text-left"><tr><th class="p-3.5">Rank</th><th class="p-3.5">Nama</th><th class="p-3.5">Kelas</th><th class="p-3.5 text-right">Ujian</th><th class="p-3.5 text-right">Rata-rata</th></tr></thead><tbody class="divide-y divide-slate-200">' +
          (lb.enabled && lb.entries.length ? lb.entries.map(function (e) {
            return '<tr class="' + (e.studentId === STATE.user.id ? 'bg-blue-50 font-semibold' : 'hover:bg-slate-50') + ' transition-colors"><td class="p-3.5 font-mono font-extrabold text-[#007BFF]">#' + e.rank + '</td><td class="p-3.5">' + esc(e.nama) + '</td><td class="p-3.5">' + esc(e.className) + '</td><td class="p-3.5 text-right font-mono">' + e.examsCompleted + '</td><td class="p-3.5 text-right font-mono font-extrabold text-[#007BFF]">' + e.averageScore + '</td></tr>';
          }).join('') : '<tr><td colspan="5" class="p-8 text-center text-slate-500">Belum ada data peringkat.</td></tr>') +
          '</tbody></table></div></div></main>';
      }
      return html + '</div>';
    }

    function startExamAction(examId) {
      var tok = document.getElementById('inp-exam-token') ? document.getElementById('inp-exam-token').value : '';
      callGas('gasStartExam', STATE.token, examId, tok).then(function (res) {
        STATE.runningExam = res;
        STATE.answers = res.session.answers || {};
        STATE.flaggedIds = res.session.flaggedIds || [];
        STATE.remainingSec = res.session.remainingSeconds || 0;
        STATE.currentQIdx = 0;
        STATE.startErr = '';
        startExamTimers();
        render();
      }).catch(function (err) { STATE.startErr = err.message; render(); });
    }

    function startExamTimers() {
      if (STATE.examTimer) clearInterval(STATE.examTimer);
      if (STATE.pollTimer) clearInterval(STATE.pollTimer);
      STATE.examTimer = setInterval(function () {
        if (!STATE.runningExam || STATE.runningExam.session.status !== 'in_progress') return;
        STATE.remainingSec = Math.max(0, STATE.remainingSec - 1);
        var el = document.getElementById('exam-timer-label');
        if (el) {
          var m = Math.floor(STATE.remainingSec / 60), sec = STATE.remainingSec % 60;
          el.textContent = (m < 10 ? '0' : '') + m + ':' + (sec < 10 ? '0' : '') + sec;
        }
        if (STATE.remainingSec === 0) submitRunningExam(true);
      }, 1000);

      STATE.pollTimer = setInterval(function () {
        if (!STATE.runningExam || STATE.runningExam.session.status !== 'locked') return;
        callGas('gasPollSessionStatus', STATE.token, STATE.runningExam.session.id).then(function (st) {
          if (st.status === 'in_progress') {
            STATE.runningExam.session.status = 'in_progress';
            STATE.runningExam.session.violationCount = st.violationCount;
            render();
          } else if (st.status === 'submitted') {
            finishExamCleanup({ score: 0, maxScore: 0, percentage: 0, showScore: false });
          }
        });
      }, 4000);
    }

    // Simplified GAS-friendly anti-cheat: detect tab switch / window blur; 2x violation -> auto lock / logout
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && STATE.runningExam && STATE.runningExam.exam.lockBrowser && STATE.runningExam.session.status === 'in_progress') {
        triggerGasViolation('tab_switch', 'Siswa berpindah tab atau keluar dari layar ujian.');
      }
    });
    window.addEventListener('blur', function () {
      if (STATE.runningExam && STATE.runningExam.exam.lockBrowser && STATE.runningExam.session.status === 'in_progress') {
        triggerGasViolation('window_blur', 'Fokus jendela ujian hilang.');
      }
    });

    function triggerGasViolation(type, desc) {
      var sid = STATE.runningExam.session.id;
      callGas('gasReportViolation', STATE.token, sid, type, desc).then(function (res) {
        STATE.runningExam.session.violationCount = res.violationCount;
        STATE.runningExam.session.status = res.status;
        STATE.runningExam.session.lockReason = res.lockReason;
        if (res.status === 'locked' && res.violationCount >= res.maxViolations) {
          alert('Peringatan: Anda melakukan ' + res.violationCount + 'x pelanggaran. Sesi dikunci dan Anda dikeluarkan otomatis.');
          logoutUser();
          return;
        }
        render();
      });
    }

    function renderExamRunner() {
      var ex = STATE.runningExam.exam, sess = STATE.runningExam.session, qs = STATE.runningExam.questions;
      if (sess.status === 'locked') {
        return '<div class="min-h-screen bg-[#EBECEF] flex items-center justify-center p-6 animate-enter"><div class="max-w-md w-full bg-white rounded-2xl border border-rose-200 shadow-lg p-8 text-center space-y-4">' +
          '<div class="w-14 h-14 mx-auto rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">' + svgIcon('lock', 'w-7 h-7') + '</div>' +
          '<h2 class="text-xl font-extrabold text-rose-700">Sesi Ujian Terkunci</h2>' +
          '<p class="text-sm text-slate-600">' + esc(sess.lockReason || 'Pelanggaran terdeteksi.') + '</p>' +
          '<p class="text-xs text-slate-500">Hubungi Proktor/Pengawas untuk membuka kunci.</p>' +
          '<button onclick="logoutUser()" class="btn btn-danger px-6 py-2.5 rounded-full text-xs">' + svgIcon('logout', 'w-4 h-4') + '<span>Keluar ke Halaman Login</span></button></div></div>';
      }
      var q = qs[STATE.currentQIdx];
      var m = Math.floor(STATE.remainingSec / 60), sec = STATE.remainingSec % 60;
      var timeStr = (m < 10 ? '0' : '') + m + ':' + (sec < 10 ? '0' : '') + sec;
      var inputHtml = '';
      var curAns = STATE.answers[q.id];

      if (q.type === 'pilihan_ganda') {
        inputHtml = (q.options || []).map(function (opt) {
          var active = curAns === opt.key;
          return '<button type="button" onclick="setExamAns(\'' + esc(q.id) + '\',\'' + esc(opt.key) + '\')" class="w-full text-left p-4 rounded-xl border transition-all ' + (active ? 'border-[#007BFF] bg-blue-50 font-semibold shadow-xs' : 'border-slate-200 hover:bg-slate-50 hover:border-slate-300') + '">' +
            '<div class="flex items-start gap-3"><span class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ' + (active ? 'bg-[#007BFF] text-white' : 'bg-slate-200 text-slate-700') + '">' + esc(opt.key) + '</span><div class="flex-1">' + esc(opt.text) + mediaHtml(opt.media, true) + '</div></div></button>';
        }).join('');
      } else if (q.type === 'pilihan_ganda_kompleks') {
        var arr = Array.isArray(curAns) ? curAns : [];
        inputHtml = (q.options || []).map(function (opt) {
          var checked = arr.indexOf(opt.key) !== -1;
          return '<button type="button" onclick="toggleComplexAns(\'' + esc(q.id) + '\',\'' + esc(opt.key) + '\')" class="w-full text-left p-4 rounded-xl border transition-all ' + (checked ? 'border-[#007BFF] bg-blue-50 font-semibold shadow-xs' : 'border-slate-200 hover:bg-slate-50') + '">' +
            '<div class="flex items-start gap-3"><span class="w-6 h-6 rounded border flex items-center justify-center text-xs shrink-0 ' + (checked ? 'bg-[#007BFF] text-white border-[#007BFF]' : 'border-slate-300 bg-white') + '">' + (checked ? svgIcon('check', 'w-3.5 h-3.5') : '') + '</span><div class="flex-1">' + esc(opt.key) + '. ' + esc(opt.text) + mediaHtml(opt.media, true) + '</div></div></button>';
        }).join('');
      } else if (q.type === 'benar_salah') {
        var map = (curAns && typeof curAns === 'object') ? curAns : {};
        inputHtml = '<table class="w-full text-sm border border-slate-200 rounded-xl overflow-hidden"><thead class="bg-slate-100"><tr><th class="p-3 text-left">Pernyataan</th><th class="p-3 w-24">Benar</th><th class="p-3 w-24">Salah</th></tr></thead><tbody>' +
          (q.statements || []).map(function (st) {
            return '<tr class="border-t border-slate-200"><td class="p-3">' + esc(st.text) + '</td>' +
              '<td class="p-3 text-center"><input type="radio" class="accent-[#007BFF] w-4 h-4" name="tf_' + esc(st.id) + '" ' + (map[st.id] === 'Benar' ? 'checked' : '') + ' onchange="setSubAns(\'' + esc(q.id) + '\',\'' + esc(st.id) + '\',\'Benar\')" /></td>' +
              '<td class="p-3 text-center"><input type="radio" class="accent-[#007BFF] w-4 h-4" name="tf_' + esc(st.id) + '" ' + (map[st.id] === 'Salah' ? 'checked' : '') + ' onchange="setSubAns(\'' + esc(q.id) + '\',\'' + esc(st.id) + '\',\'Salah\')" /></td></tr>';
          }).join('') + '</tbody></table>';
      } else if (q.type === 'menjodohkan') {
        var mMap = (curAns && typeof curAns === 'object') ? curAns : {};
        inputHtml = (q.matchingLeft || []).map(function (left) {
          return '<div class="flex items-center justify-between gap-4 p-3 rounded-xl border border-slate-200 bg-slate-50"><span class="font-medium">' + esc(left.text) + '</span>' +
            '<select onchange="setSubAns(\'' + esc(q.id) + '\',\'' + esc(left.id) + '\',this.value)" class="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white">' +
            '<option value="">-- Pilih Pasangan --</option>' +
            (q.matchingRightOptions || []).map(function (rOpt) { return '<option value="' + esc(rOpt) + '" ' + (mMap[left.id] === rOpt ? 'selected' : '') + '>' + esc(rOpt) + '</option>'; }).join('') +
            '</select></div>';
        }).join('');
      } else {
        inputHtml = '<input type="text" value="' + esc(curAns || '') + '" oninput="setExamAns(\'' + esc(q.id) + '\',this.value,true)" placeholder="Ketik jawaban singkat Anda..." class="w-full rounded-xl border-2 border-slate-200 focus:border-[#007BFF] focus:outline-none px-4 py-3 text-sm" />';
      }

      return '<div class="min-h-screen bg-[#F1F4F8] flex flex-col">' +
        '<header class="h-16 bg-[#31679B] text-white px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20 shadow-md">' +
        '  <div class="flex items-center gap-3 min-w-0"><div class="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">' + svgIcon('book', 'w-5 h-5') + '</div><div class="truncate"><div class="font-bold text-sm truncate">' + esc(ex.title) + '</div><div class="text-xs text-blue-100">' + esc(STATE.user.nama) + ' · Pelanggaran: <span class="font-mono font-bold">' + sess.violationCount + '/' + ex.maxViolations + '</span></div></div></div>' +
        '  <div class="flex items-center gap-3"><div class="flex items-center gap-1.5 font-mono font-bold text-base sm:text-lg bg-white/15 border border-white/20 px-3 py-1.5 rounded-xl">' + svgIcon('clock', 'w-4 h-4') + '<span id="exam-timer-label">' + timeStr + '</span></div>' +
        '  <button onclick="if(confirm(\'Kumpulkan semua jawaban sekarang?\')) submitRunningExam()" class="btn btn-success px-4 sm:px-5 py-2 rounded-full text-xs">' + svgIcon('send', 'w-3.5 h-3.5') + '<span>Selesai &amp; Kumpulkan</span></button></div>' +
        '</header>' +
        '<main class="flex-1 max-w-6xl w-full mx-auto p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 animate-enter">' +
        '  <div class="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">' +
        '    <div class="flex justify-between items-center border-b border-slate-200 pb-3"><span class="text-xs font-extrabold text-[#31679B] bg-blue-50 px-3 py-1 rounded-lg">Soal No. ' + (STATE.currentQIdx + 1) + ' dari ' + qs.length + ' · ' + q.points + ' poin</span>' +
        '    <button onclick="toggleFlagQ(\'' + esc(q.id) + '\')" class="btn px-3 py-1.5 rounded-lg text-xs border ' + (STATE.flaggedIds.indexOf(q.id) !== -1 ? 'bg-amber-100 border-amber-400 text-amber-800' : 'border-slate-300 text-slate-600 hover:bg-slate-50') + '">' + svgIcon('flag', 'w-3.5 h-3.5') + '<span>Ragu-ragu</span></button></div>' +
        '    <div class="text-base text-slate-900 leading-relaxed whitespace-pre-wrap">' + esc(q.prompt) + '</div>' +
        mediaHtml(q.media, false) +
        '    <div class="space-y-2.5">' + inputHtml + '</div>' +
        '    <div class="flex justify-between pt-4 border-t border-slate-200">' +
        '      <button ' + (STATE.currentQIdx === 0 ? 'disabled' : '') + ' onclick="STATE.currentQIdx--;render()" class="btn btn-soft px-4 py-2 rounded-xl text-xs">' + svgIcon('left', 'w-4 h-4') + '<span>Sebelumnya</span></button>' +
        '      <button ' + (STATE.currentQIdx >= qs.length - 1 ? 'disabled' : '') + ' onclick="STATE.currentQIdx++;render()" class="btn btn-primary px-5 py-2 rounded-xl text-xs"><span>Berikutnya</span>' + svgIcon('right', 'w-4 h-4') + '</button>' +
        '    </div>' +
        '  </div>' +
        '  <div class="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs p-5 h-fit space-y-4">' +
        '    <div class="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">' + svgIcon('layout', 'w-4 h-4 text-[#31679B]') + '<span>Navigasi Nomor Soal</span></div>' +
        '    <div class="grid grid-cols-5 gap-2">' + qs.map(function (item, idx) {
          var answered = STATE.answers[item.id] !== undefined && STATE.answers[item.id] !== '';
          var flagged = STATE.flaggedIds.indexOf(item.id) !== -1;
          var cls = idx === STATE.currentQIdx ? 'ring-2 ring-[#007BFF] font-extrabold scale-105 ' : '';
          cls += flagged ? 'bg-amber-400 text-white' : answered ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200';
          return '<button onclick="STATE.currentQIdx=' + idx + ';render()" class="btn py-2 rounded-lg text-xs font-mono ' + cls + '">' + (idx + 1) + '</button>';
        }).join('') + '</div>' +
        '    <div class="pt-3 border-t border-slate-100 flex flex-wrap gap-3 text-[11px] text-slate-500">' +
        '      <span class="flex items-center gap-1"><span class="w-3 h-3 rounded bg-emerald-500 inline-block"></span> Terjawab</span>' +
        '      <span class="flex items-center gap-1"><span class="w-3 h-3 rounded bg-amber-400 inline-block"></span> Ragu-ragu</span>' +
        '      <span class="flex items-center gap-1"><span class="w-3 h-3 rounded bg-slate-200 inline-block"></span> Kosong</span>' +
        '    </div>' +
        '  </div>' +
        '</main></div>';
    }

    function setExamAns(qId, val, skipRender) {
      STATE.answers[qId] = val;
      callGas('gasSaveProgress', STATE.token, STATE.runningExam.session.id, STATE.answers, STATE.flaggedIds);
      if (!skipRender) render();
    }
    function toggleComplexAns(qId, key) {
      var cur = Array.isArray(STATE.answers[qId]) ? STATE.answers[qId].slice() : [];
      var i = cur.indexOf(key);
      if (i === -1) cur.push(key); else cur.splice(i, 1);
      setExamAns(qId, cur);
    }
    function setSubAns(qId, subId, val) {
      var cur = (STATE.answers[qId] && typeof STATE.answers[qId] === 'object') ? Object.assign({}, STATE.answers[qId]) : {};
      cur[subId] = val;
      setExamAns(qId, cur);
    }
    function toggleFlagQ(qId) {
      var i = STATE.flaggedIds.indexOf(qId);
      if (i === -1) STATE.flaggedIds.push(qId); else STATE.flaggedIds.splice(i, 1);
      callGas('gasSaveProgress', STATE.token, STATE.runningExam.session.id, STATE.answers, STATE.flaggedIds);
      render();
    }
    function submitRunningExam() {
      callGas('gasSubmitExam', STATE.token, STATE.runningExam.session.id, STATE.answers).then(function (res) {
        finishExamCleanup({ score: res.session.score, maxScore: res.session.maxScore, percentage: res.session.percentage, showScore: res.showScore });
      });
    }
    function finishExamCleanup(res) {
      if (STATE.examTimer) clearInterval(STATE.examTimer);
      if (STATE.pollTimer) clearInterval(STATE.pollTimer);
      STATE.runningExam = null; STATE.justFinished = res;
      loadStudentHome();
    }

    // ================= ADMIN PANEL =================
    function loadAdminBootstrap() {
      callGas('gasGetAdminBootstrap', STATE.token).then(function (data) {
        STATE.adminData = data;
        if (!STATE.docExamId && data.exams.length) STATE.docExamId = data.exams[0].id;
        if (!STATE.analysisExamId && data.exams.length) STATE.analysisExamId = data.exams[data.exams.length - 1].id;
        render();
      });
    }

    function renderAdminShell() {
      var d = STATE.adminData;
      var lockedCount = d ? d.sessions.filter(function (s) { return s.status === 'locked'; }).length : 0;
      var menus = [
        ['dashboard', 'Dashboard', 'layout'],
        ['students', 'Data Siswa & Kelas', 'users'],
        ['questions', 'Kelola Soal & Ujian', 'book'],
        ['excel', 'Import / Export Excel', 'excel'],
        ['documents', 'Kartu & Berita Acara', 'printer'],
        ['scores', 'Nilai Ujian', 'award'],
        ['analysis', 'Analisis Butir Soal', 'chart'],
        ['violations', 'Pelanggaran', 'alert'],
        ['reset', 'Reset / Hapus Data', 'reset'],
        ['settings', 'Pengaturan', 'settings']
      ];
      return '<div class="min-h-screen bg-[#F1F4F8] flex">' +
        '<aside class="no-print w-64 shrink-0 bg-[#31679B] text-white flex flex-col justify-between shadow-lg">' +
        '  <div>' +
        '    <div class="h-16 px-4 flex items-center gap-3 bg-[#265380] border-b border-white/10">' +
        '      <div class="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">' + svgIcon('grad', 'w-5 h-5 text-white') + '</div>' +
        '      <div class="min-w-0"><div class="font-extrabold text-sm truncate">' + esc(d ? d.settings.schoolName : 'CBT Admin') + '</div><div class="text-[10px] text-blue-200 font-mono">Panel Proktor</div></div>' +
        '    </div>' +
        '    <nav class="p-3 space-y-1">' + menus.map(function (m) {
          var active = STATE.adminSection === m[0];
          var badge = (m[0] === 'violations' && lockedCount > 0) ? '<span class="ml-auto px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-mono font-bold pulse-badge">' + lockedCount + '</span>' : '';
          return '<button onclick="STATE.adminSection=\'' + m[0] + '\';render()" class="nav-btn w-full text-left px-3.5 py-2.5 rounded-xl text-sm flex items-center gap-3 ' + (active ? 'bg-white text-[#235280] font-bold shadow-sm' : 'text-blue-100 hover:bg-white/10 hover:text-white') + '">' + svgIcon(m[2], 'w-4 h-4 ' + (active ? 'text-[#007BFF]' : 'text-blue-200')) + '<span class="truncate">' + m[1] + '</span>' + badge + '</button>';
        }).join('') + '</nav>' +
        '  </div>' +
        '  <div class="p-4 border-t border-[#24527E]"><button onclick="logoutUser()" class="btn w-full py-2.5 rounded-xl text-sm bg-white/10 hover:bg-rose-600 text-white">' + svgIcon('logout', 'w-4 h-4') + '<span>Logout</span></button></div>' +
        '</aside>' +
        '<div class="flex-1 flex flex-col min-w-0">' +
        '  <header class="no-print h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shadow-2xs sticky top-0 z-10">' +
        '    <div class="flex items-center gap-2.5 text-sm font-bold text-slate-800">' + svgIcon(menus.filter(function (m) { return m[0] === STATE.adminSection; })[0][2], 'w-4 h-4 text-[#007BFF]') + '<span>Panel Admin / ' + esc(menus.filter(function (m) { return m[0] === STATE.adminSection; })[0][1]) + '</span></div>' +
        '    <div class="flex items-center gap-2 text-xs font-mono bg-blue-50 text-[#31679B] px-3 py-1.5 rounded-full font-semibold">' + svgIcon('sparkles', 'w-3.5 h-3.5 text-[#007BFF]') + '<span>Google Apps Script Edition</span></div>' +
        '  </header>' +
        '  <main class="flex-1 p-5 sm:p-6 max-w-7xl w-full mx-auto">' + (d ? renderAdminSection(d) : '<div class="p-10 text-center text-slate-500">Memuat data Spreadsheet...</div>') + '</main>' +
        '</div></div>' + (STATE.modalHtml || '');
    }

    function renderAdminSection(d) {
      var sec = STATE.adminSection;
      if (sec === 'dashboard') {
        var activeEx = d.exams.filter(function (e) { return e.status === 'aktif'; });
        var subSess = d.sessions.filter(function (s) { return s.status === 'submitted'; });
        var avg = subSess.length ? Math.round((subSess.reduce(function (a, s) { return a + s.percentage; }, 0) / subSess.length) * 10) / 10 : 0;
        return '<div class="space-y-6 animate-enter">' +
          '<div class="bg-gradient-to-r from-[#31679B] to-[#235280] text-white rounded-2xl p-6 shadow-md flex flex-wrap justify-between items-center gap-4">' +
          '  <div class="flex items-center gap-4">' +
          '    <div class="w-14 h-14 rounded-2xl bg-white p-1.5 shadow-sm hidden sm:flex items-center justify-center">' + schoolCrestSvg('w-11 h-11') + '</div>' +
          '    <div><div class="text-xs font-mono text-blue-200">NPSN ' + esc(d.settings.npsn) + ' · TA ' + esc(d.settings.academicYear) + '</div><h1 class="text-2xl font-extrabold mt-0.5">' + esc(d.settings.schoolName) + '</h1><p class="text-xs text-blue-100 mt-0.5">' + esc(d.settings.address) + '</p></div>' +
          '  </div>' +
          '  <div class="text-left sm:text-right bg-white/10 rounded-xl px-4 py-2.5 border border-white/15"><div class="text-[11px] text-blue-100">Kepala Sekolah</div><div class="font-bold text-sm">' + esc(d.settings.principalName) + '</div><div class="text-[11px] font-mono text-blue-200">NIP. ' + esc(d.settings.principalNip) + '</div></div>' +
          '</div>' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">' +
          '  <div onclick="STATE.adminSection=\'students\';render()" class="cursor-pointer card-hover bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between"><div><div class="text-xs font-semibold text-slate-500">Total Siswa</div><div class="text-3xl font-extrabold font-mono text-slate-900 mt-1">' + d.students.length + '</div><div class="text-xs text-slate-500 mt-1">' + d.classrooms.length + ' Kelas</div></div><div class="w-12 h-12 rounded-2xl bg-blue-50 text-[#007BFF] flex items-center justify-center">' + svgIcon('users', 'w-6 h-6') + '</div></div>' +
          '  <div onclick="STATE.adminSection=\'questions\';render()" class="cursor-pointer card-hover bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between"><div><div class="text-xs font-semibold text-slate-500">Bank Soal</div><div class="text-3xl font-extrabold font-mono text-slate-900 mt-1">' + d.questions.length + '</div><div class="text-xs text-slate-500 mt-1">' + activeEx.length + ' Ujian Aktif</div></div><div class="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">' + svgIcon('book', 'w-6 h-6') + '</div></div>' +
          '  <div onclick="STATE.adminSection=\'scores\';render()" class="cursor-pointer card-hover bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between"><div><div class="text-xs font-semibold text-slate-500">Rata-Rata Nilai</div><div class="text-3xl font-extrabold font-mono text-emerald-600 mt-1">' + avg + '</div><div class="text-xs text-slate-500 mt-1">' + subSess.length + ' Selesai</div></div><div class="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">' + svgIcon('award', 'w-6 h-6') + '</div></div>' +
          '  <div onclick="STATE.adminSection=\'violations\';render()" class="cursor-pointer card-hover bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between"><div><div class="text-xs font-semibold text-slate-500">Pelanggaran</div><div class="text-3xl font-extrabold font-mono text-rose-600 mt-1">' + d.violations.length + '</div><div class="text-xs text-slate-500 mt-1">Log Keamanan</div></div><div class="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">' + svgIcon('alert', 'w-6 h-6') + '</div></div>' +
          '</div>' +
          '<div class="grid grid-cols-1 sm:grid-cols-3 gap-4">' +
          '  <button onclick="STATE.adminSection=\'documents\';render()" class="btn btn-soft p-4 rounded-2xl justify-start text-left"><span class="w-10 h-10 rounded-xl bg-blue-50 text-[#31679B] flex items-center justify-center">' + svgIcon('printer', 'w-5 h-5') + '</span><span><div class="text-sm font-bold text-slate-800">Cetak Kartu &amp; Berita Acara</div><div class="text-xs font-normal text-slate-500">Lengkap dengan Kop Sekolah resmi</div></span></button>' +
          '  <button onclick="STATE.adminSection=\'analysis\';render()" class="btn btn-soft p-4 rounded-2xl justify-start text-left"><span class="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">' + svgIcon('chart', 'w-5 h-5') + '</span><span><div class="text-sm font-bold text-slate-800">Analisis Butir Soal</div><div class="text-xs font-normal text-slate-500">Tingkat kesukaran &amp; daya pembeda</div></span></button>' +
          '  <button onclick="STATE.adminSection=\'excel\';render()" class="btn btn-soft p-4 rounded-2xl justify-start text-left"><span class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">' + svgIcon('excel', 'w-5 h-5') + '</span><span><div class="text-sm font-bold text-slate-800">Import / Export Excel</div><div class="text-xs font-normal text-slate-500">Kelola soal massal (.xlsx)</div></span></button>' +
          '</div></div>';
      }

      if (sec === 'students') {
        return '<div class="space-y-6 animate-enter">' +
          '<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4"><h2 class="text-lg font-extrabold flex items-center gap-2">' + svgIcon('layout', 'w-5 h-5 text-[#31679B]') + '<span>Tambah / Kelola Kelas</span></h2>' +
          '  <form onsubmit="admAddClass(event)" class="flex flex-wrap gap-2"><input id="cls-name" placeholder="Nama Kelas (cth: VII-C)" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm" required /><select id="cls-jenjang" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"><option value="7">Kelas VII</option><option value="8">Kelas VIII</option><option value="9">Kelas IX</option></select><input id="cls-wali" placeholder="Wali Kelas" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm flex-1" /><button class="btn btn-primary px-4 py-2 rounded-xl text-xs">' + svgIcon('plus', 'w-4 h-4') + '<span>Simpan Kelas</span></button></form>' +
          '  <div class="flex flex-wrap gap-2">' + d.classrooms.map(function (c) { return '<span class="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs flex items-center gap-2"><b>' + esc(c.name) + '</b> <span class="text-slate-500">(' + esc(c.waliKelas) + ')</span> <button onclick="admDelClass(\'' + esc(c.id) + '\')" class="text-rose-600 hover:text-rose-800 font-bold">×</button></span>'; }).join('') + '</div></div>' +
          '<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4"><h2 class="text-lg font-extrabold flex items-center gap-2">' + svgIcon('users', 'w-5 h-5 text-[#31679B]') + '<span>Data Siswa (' + d.students.length + ')</span></h2>' +
          '  <form onsubmit="admAddStudent(event)" class="grid grid-cols-1 sm:grid-cols-5 gap-2"><input id="stu-nisn" placeholder="NISN" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono" required /><input id="stu-nama" placeholder="Nama Lengkap" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm sm:col-span-2" required /><select id="stu-cls" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm">' + d.classrooms.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('') + '</select><button class="btn btn-primary px-4 py-2 rounded-xl text-xs">' + svgIcon('plus', 'w-4 h-4') + '<span>Tambah Siswa</span></button></form>' +
          '  <div class="overflow-x-auto rounded-xl border border-slate-200"><table class="w-full text-sm"><thead class="bg-[#31679B] text-white text-xs text-left"><tr><th class="p-3">NISN</th><th class="p-3">Nama</th><th class="p-3">Kelas</th><th class="p-3">PIN</th><th class="p-3 text-right">Aksi</th></tr></thead><tbody class="divide-y divide-slate-200">' +
          d.students.map(function (s) {
            var c = d.classrooms.filter(function (x) { return x.id === s.classId; })[0];
            return '<tr class="hover:bg-slate-50 transition-colors"><td class="p-3 font-mono">' + esc(s.nisn) + '</td><td class="p-3 font-semibold">' + esc(s.nama) + '</td><td class="p-3"><span class="px-2 py-0.5 rounded-md bg-slate-100 text-xs font-semibold">' + esc(c ? c.name : '-') + '</span></td><td class="p-3 text-xs"><span class="px-2 py-0.5 rounded-full font-semibold ' + (s.hasPin ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700') + '">' + (s.hasPin ? 'Aktif' : 'Belum') + '</span></td><td class="p-3 text-right space-x-2"><button onclick="admResetPin(\'' + esc(s.id) + '\',\'' + esc(s.nisn) + '\',\'' + esc(s.nama) + '\',\'' + esc(s.classId) + '\')" class="btn btn-soft px-2.5 py-1 rounded-lg text-xs text-[#007BFF]">' + svgIcon('key', 'w-3 h-3') + '<span>Reset PIN</span></button><button onclick="admDelStudent(\'' + esc(s.id) + '\')" class="btn btn-soft px-2.5 py-1 rounded-lg text-xs text-rose-600">' + svgIcon('trash', 'w-3 h-3') + '</button></td></tr>';
          }).join('') + '</tbody></table></div></div></div>';
      }

      if (sec === 'questions') {
        return '<div class="space-y-6 animate-enter">' +
          '<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4"><h2 class="text-lg font-extrabold flex items-center gap-2">' + svgIcon('plus', 'w-5 h-5 text-[#007BFF]') + '<span>Tambah Soal Baru (Dukungan Gambar / Video / YouTube)</span></h2>' +
          '  <form onsubmit="admAddQuestion(event)" class="space-y-3">' +
          '    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3"><input id="q-subj" value="Matematika" placeholder="Mata Pelajaran" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm" required /><select id="q-type" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"><option value="pilihan_ganda">Pilihan Ganda</option><option value="isian_singkat">Isian Singkat</option></select><input id="q-pts" type="number" value="10" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono" /></div>' +
          '    <textarea id="q-prompt" rows="2" placeholder="Pertanyaan soal..." class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" required></textarea>' +
          '    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><input id="q-media-url" placeholder="URL Gambar / MP4 / YouTube Soal (opsional)" class="rounded-xl border border-slate-300 px-3.5 py-2 text-xs" /><input id="q-opt-a" placeholder="Opsi A (atau Jawaban Isian)" class="rounded-xl border border-slate-300 px-3.5 py-2 text-xs" required /><input id="q-opt-b" placeholder="Opsi B" class="rounded-xl border border-slate-300 px-3.5 py-2 text-xs" /><input id="q-opt-c" placeholder="Opsi C" class="rounded-xl border border-slate-300 px-3.5 py-2 text-xs" /><input id="q-opt-d" placeholder="Opsi D" class="rounded-xl border border-slate-300 px-3.5 py-2 text-xs" /><select id="q-key" class="rounded-xl border border-slate-300 px-3.5 py-2 text-xs"><option value="A">Kunci: A</option><option value="B">Kunci: B</option><option value="C">Kunci: C</option><option value="D">Kunci: D</option></select></div>' +
          '    <button class="btn btn-primary px-5 py-2.5 rounded-xl text-xs">' + svgIcon('check', 'w-4 h-4') + '<span>Simpan Soal</span></button>' +
          '  </form></div>' +
          '<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-3"><h2 class="text-lg font-extrabold flex items-center gap-2">' + svgIcon('book', 'w-5 h-5 text-[#31679B]') + '<span>Daftar Bank Soal (' + d.questions.length + ')</span></h2>' +
          d.questions.map(function (q, i) {
            return '<div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white transition-colors flex justify-between gap-3"><div><div class="text-xs font-bold text-[#31679B]">#' + (i + 1) + ' · ' + esc(q.subject) + ' · ' + esc(q.type) + ' (' + q.points + ' pt)</div><div class="text-sm mt-1 text-slate-800">' + esc(q.prompt) + '</div>' + mediaHtml(q.media, true) + '</div><button onclick="admDelQ(\'' + esc(q.id) + '\')" class="btn btn-soft px-2.5 py-1.5 rounded-lg text-xs text-rose-600 h-fit">' + svgIcon('trash', 'w-3.5 h-3.5') + '</button></div>';
          }).join('') + '</div>' +
          '<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-3"><h2 class="text-lg font-extrabold flex items-center gap-2">' + svgIcon('filetext', 'w-5 h-5 text-[#31679B]') + '<span>Paket Ujian (' + d.exams.length + ')</span></h2>' +
          '  <form onsubmit="admAddExam(event)" class="grid grid-cols-1 sm:grid-cols-4 gap-2"><input id="ex-title" placeholder="Judul Ujian" class="rounded-xl border border-slate-300 px-3.5 py-2 text-xs sm:col-span-2" required /><input id="ex-subj" value="Matematika" class="rounded-xl border border-slate-300 px-3.5 py-2 text-xs" required /><button class="btn btn-primary px-4 py-2 rounded-xl text-xs">' + svgIcon('plus', 'w-4 h-4') + '<span>Buat Ujian Aktif</span></button></form>' +
          d.exams.map(function (ex) {
            return '<div class="p-4 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-3 hover:border-[#007BFF]/40 transition-colors"><div><b class="text-slate-900">' + esc(ex.title) + '</b> <span class="text-xs font-mono bg-blue-50 text-[#31679B] px-2.5 py-0.5 rounded-md font-bold">Token: ' + esc(ex.token) + '</span><div class="text-xs text-slate-500 mt-1">' + ex.questionIds.length + ' soal · Status: <b class="' + (ex.status === 'aktif' ? 'text-emerald-600' : 'text-slate-600') + '">' + esc(ex.status) + '</b></div></div><div class="flex gap-2"><button onclick="admToggleExamStatus(\'' + esc(ex.id) + '\')" class="btn btn-soft px-3 py-1.5 rounded-lg text-xs">Ubah Status</button><button onclick="admDelExam(\'' + esc(ex.id) + '\')" class="btn btn-soft px-3 py-1.5 rounded-lg text-xs text-rose-600">' + svgIcon('trash', 'w-3.5 h-3.5') + '</button></div></div>';
          }).join('') + '</div></div>';
      }

      if (sec === 'excel') {
        return '<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4 animate-enter"><h2 class="text-lg font-extrabold flex items-center gap-2">' + svgIcon('excel', 'w-5 h-5 text-emerald-600') + '<span>Import &amp; Export Soal Excel (.xlsx)</span></h2>' +
          '<p class="text-sm text-slate-600">Download template Excel atau export bank soal saat ini, lalu unggah kembali untuk import massal ke Google Sheets.</p>' +
          '<div class="flex flex-wrap items-center gap-3"><button onclick="downloadExcelTemplate()" class="btn btn-success px-5 py-2.5 rounded-xl text-xs">' + svgIcon('download', 'w-4 h-4') + '<span>Download Template &amp; Bank Soal (.xlsx)</span></button>' +
          '<input type="file" accept=".xlsx,.xls,.csv" onchange="importExcelFile(event)" class="text-xs border border-slate-300 rounded-xl p-2 bg-slate-50" /></div></div>';
      }

      if (sec === 'documents') {
        var ex = d.exams.filter(function (e) { return e.id === STATE.docExamId; })[0] || d.exams[0];
        var stus = d.students.filter(function (s) {
          if (ex && ex.classIds && ex.classIds.length && ex.classIds.indexOf(s.classId) === -1) return false;
          return STATE.docClassId === 'all' || s.classId === STATE.docClassId;
        });
        var dateLabel = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        var exSess = ex ? d.sessions.filter(function (s) { return s.examId === ex.id; }) : [];
        var presentCnt = stus.filter(function (st) { return exSess.some(function (x) { return x.studentId === st.id; }); }).length;
        var lockedCnt = exSess.filter(function (x) { return x.status === 'locked'; }).length;
        var docBody = '';

        if (STATE.docTab === 'cards') {
          docBody = '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">' + (stus.length ? stus.map(function (st, idx) {
            var c = d.classrooms.filter(function (x) { return x.id === st.classId; })[0];
            return '<div class="print-break-avoid border-2 border-slate-800 p-4 rounded-xl bg-white text-xs space-y-2.5 shadow-2xs">' +
              '<div class="flex items-center gap-2.5 border-b-2 border-double border-slate-900 pb-2">' +
              '  ' + schoolCrestSvg('w-10 h-10') +
              '  <div class="flex-1 text-center leading-tight">' +
              '    <div class="text-[10px] font-extrabold uppercase tracking-wider text-slate-700">KARTU PESERTA UJIAN CBT</div>' +
              '    <div class="text-sm font-extrabold uppercase text-slate-900">' + esc(d.settings.schoolName) + '</div>' +
              '    <div class="text-[10px] font-mono text-slate-600">NPSN ' + esc(d.settings.npsn) + ' · TA ' + esc(d.settings.academicYear) + '</div>' +
              '  </div>' +
              '</div>' +
              '<div class="flex gap-3 items-start">' +
              '  <div class="w-16 h-20 border border-slate-400 bg-slate-50 rounded flex flex-col items-center justify-center text-[9px] font-semibold text-slate-400 shrink-0"><span>FOTO</span><span>3 × 4</span></div>' +
              '  <div class="flex-1 space-y-1">' +
              '    <div class="flex justify-between"><span class="text-slate-500">No. Urut</span><span class="font-mono font-bold">' + String(idx + 1).padStart(3, '0') + '</span></div>' +
              '    <div class="flex justify-between gap-2"><span class="text-slate-500">Nama</span><span class="font-bold text-slate-900 text-right">' + esc(st.nama) + '</span></div>' +
              '    <div class="flex justify-between"><span class="text-slate-500">NISN</span><span class="font-mono font-bold text-slate-900">' + esc(st.nisn) + '</span></div>' +
              '    <div class="flex justify-between"><span class="text-slate-500">Kelas / JK</span><span class="font-semibold">' + esc(c ? c.name : '-') + ' (' + esc(st.jenisKelamin || 'L') + ')</span></div>' +
              '    <div class="flex justify-between gap-2"><span class="text-slate-500">Ruang</span><span class="font-medium text-right">' + esc(STATE.docRoom) + '</span></div>' +
              (ex ? '<div class="flex justify-between gap-2"><span class="text-slate-500">Ujian</span><span class="font-semibold text-right truncate max-w-[165px]">' + esc(ex.subject) + '</span></div>' : '') +
              '  </div>' +
              '</div>' +
              '<div class="pt-2 border-t border-slate-200 flex items-end justify-between text-[10px] text-slate-600">' +
              '  <div class="max-w-[145px] leading-snug">Gunakan NISN &amp; PIN pribadi siswa saat login CBT.</div>' +
              '  <div class="text-right"><div>Kepala Sekolah,</div><div class="mt-4 font-bold text-slate-900 underline">' + esc(d.settings.principalName) + '</div><div class="font-mono">NIP. ' + esc(d.settings.principalNip) + '</div></div>' +
              '</div>' +
            '</div>';
          }).join('') : '<div class="col-span-2 bg-white border rounded-2xl p-8 text-center text-sm text-slate-500">Tidak ada peserta pada filter kelas/ujian ini.</div>') + '</div>';
        } else if (STATE.docTab === 'attendance') {
          docBody = '<div class="print-sheet bg-white p-6 sm:p-10 rounded-2xl border border-slate-200 shadow-xs space-y-5">' +
            renderKopSekolah(d.settings, 'DAFTAR HADIR PESERTA UJIAN CBT', ex ? (ex.title + ' — ' + ex.subject) : 'Ujian Sekolah') +
            '<div class="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 text-xs">' +
            '  <div><span class="text-slate-500">Hari / Tanggal :</span> <b>' + esc(dateLabel) + '</b></div>' +
            '  <div><span class="text-slate-500">Ruang Ujian :</span> <b>' + esc(STATE.docRoom) + '</b></div>' +
            '  <div><span class="text-slate-500">Sesi / Waktu :</span> <b>' + esc(STATE.docSession) + '</b></div>' +
            '  <div><span class="text-slate-500">Jumlah Peserta :</span> <b class="font-mono">' + stus.length + ' siswa</b></div>' +
            '</div>' +
            '<table class="w-full text-xs border-collapse border border-slate-800"><thead><tr class="bg-slate-100 text-slate-900"><th class="border border-slate-800 p-2 w-10">No</th><th class="border border-slate-800 p-2 text-left">NISN</th><th class="border border-slate-800 p-2 text-left">Nama Siswa</th><th class="border border-slate-800 p-2 w-12">L/P</th><th class="border border-slate-800 p-2 w-20">Kelas</th><th class="border border-slate-800 p-2 w-40" colspan="2">Tanda Tangan</th><th class="border border-slate-800 p-2 text-left w-24">Ket</th></tr></thead><tbody>' +
            stus.map(function (st, idx) {
              var c = d.classrooms.filter(function (x) { return x.id === st.classId; })[0];
              var odd = idx % 2 === 0;
              return '<tr><td class="border border-slate-800 p-2 text-center font-mono">' + (idx + 1) + '</td><td class="border border-slate-800 p-2 font-mono">' + esc(st.nisn) + '</td><td class="border border-slate-800 p-2 font-medium">' + esc(st.nama) + '</td><td class="border border-slate-800 p-2 text-center">' + esc(st.jenisKelamin || 'L') + '</td><td class="border border-slate-800 p-2 text-center">' + esc(c ? c.name : '-') + '</td><td class="border border-slate-800 p-2 h-9 font-mono text-[10px]">' + (odd ? (idx + 1) + '.' : '') + '</td><td class="border border-slate-800 p-2 h-9 font-mono text-[10px]">' + (!odd ? (idx + 1) + '.' : '') + '</td><td class="border border-slate-800 p-2"></td></tr>';
            }).join('') + '</tbody></table>' +
            '<div class="grid grid-cols-3 gap-6 pt-6 text-xs">' +
            '  <div><div>Proktor CBT,</div><div class="mt-14 font-bold underline">' + esc(STATE.docProctor) + '</div></div>' +
            '  <div><div>Pengawas Ruang,</div><div class="mt-14 font-bold underline">' + esc(STATE.docSupervisor) + '</div></div>' +
            '  <div><div>Mengetahui, Kepala Sekolah</div><div class="mt-14 font-bold underline">' + esc(d.settings.principalName) + '</div><div class="font-mono">NIP. ' + esc(d.settings.principalNip) + '</div></div>' +
            '</div></div>';
        } else {
          docBody = '<div class="print-sheet bg-white p-6 sm:p-10 rounded-2xl border border-slate-200 shadow-xs space-y-5 text-sm">' +
            renderKopSekolah(d.settings, 'BERITA ACARA PELAKSANAAN UJIAN CBT', 'Tahun Ajaran ' + d.settings.academicYear) +
            '<p class="leading-relaxed">Pada hari ini, <b>' + esc(dateLabel) + '</b>, bertempat di <b>' + esc(d.settings.schoolName) + '</b> (' + esc(STATE.docRoom) + '), telah diselenggarakan Ujian Berbasis Komputer (CBT) dengan rincian sebagai berikut:</p>' +
            '<table class="w-full text-xs border-collapse border border-slate-700"><tbody>' +
            '  <tr><td class="border border-slate-700 p-2.5 bg-slate-50 font-semibold w-52">Paket / Mata Pelajaran</td><td class="border border-slate-700 p-2.5 font-bold">' + esc(ex ? (ex.title + ' — ' + ex.subject) : '-') + '</td></tr>' +
            '  <tr><td class="border border-slate-700 p-2.5 bg-slate-50 font-semibold">Sesi &amp; Waktu</td><td class="border border-slate-700 p-2.5">' + esc(STATE.docSession) + '</td></tr>' +
            '  <tr><td class="border border-slate-700 p-2.5 bg-slate-50 font-semibold">Peserta Terdaftar</td><td class="border border-slate-700 p-2.5 font-mono font-bold">' + stus.length + ' peserta</td></tr>' +
            '  <tr><td class="border border-slate-700 p-2.5 bg-slate-50 font-semibold">Peserta Hadir / Tidak Hadir</td><td class="border border-slate-700 p-2.5 font-mono"><b>' + presentCnt + '</b> hadir · <b>' + Math.max(0, stus.length - presentCnt) + '</b> belum login</td></tr>' +
            '  <tr><td class="border border-slate-700 p-2.5 bg-slate-50 font-semibold">Sesi Terkunci Pelanggaran</td><td class="border border-slate-700 p-2.5 font-mono">' + lockedCnt + ' sesi</td></tr>' +
            '  <tr><td class="border border-slate-700 p-2.5 bg-slate-50 font-semibold">Catatan Kejadian Khusus</td><td class="border border-slate-700 p-2.5">' + esc(STATE.docNotes) + '</td></tr>' +
            '</tbody></table>' +
            '<p class="text-xs leading-relaxed">Demikian Berita Acara ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagaimana mestinya.</p>' +
            '<div class="grid grid-cols-3 gap-6 pt-6 text-xs">' +
            '  <div><div>Proktor CBT,</div><div class="mt-14 font-bold underline">' + esc(STATE.docProctor) + '</div></div>' +
            '  <div><div>Pengawas Ruang,</div><div class="mt-14 font-bold underline">' + esc(STATE.docSupervisor) + '</div></div>' +
            '  <div><div>Mengetahui, Kepala Sekolah</div><div class="mt-14 font-bold underline">' + esc(d.settings.principalName) + '</div><div class="font-mono">NIP. ' + esc(d.settings.principalNip) + '</div></div>' +
            '</div></div>';
        }
        return '<div class="space-y-4 animate-enter">' +
          '<div class="no-print bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">' +
          '  <div class="flex flex-wrap justify-between items-center gap-3">' +
          '    <div class="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl">' +
          '      <button onclick="STATE.docTab=\'cards\';render()" class="btn px-3.5 py-2 rounded-lg text-xs ' + (STATE.docTab === 'cards' ? 'btn-primary' : 'text-slate-600') + '">' + svgIcon('idcard', 'w-3.5 h-3.5') + '<span>Kartu Ujian</span></button>' +
          '      <button onclick="STATE.docTab=\'attendance\';render()" class="btn px-3.5 py-2 rounded-lg text-xs ' + (STATE.docTab === 'attendance' ? 'btn-primary' : 'text-slate-600') + '">' + svgIcon('filetext', 'w-3.5 h-3.5') + '<span>Daftar Hadir</span></button>' +
          '      <button onclick="STATE.docTab=\'minutes\';render()" class="btn px-3.5 py-2 rounded-lg text-xs ' + (STATE.docTab === 'minutes' ? 'btn-primary' : 'text-slate-600') + '">' + svgIcon('book', 'w-3.5 h-3.5') + '<span>Berita Acara</span></button>' +
          '    </div>' +
          '    <button onclick="window.print()" class="btn btn-navy px-5 py-2.5 rounded-xl text-xs">' + svgIcon('printer', 'w-4 h-4') + '<span>Cetak Dokumen (Kop Sekolah)</span></button>' +
          '  </div>' +
          '  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-3 border-t border-slate-100 text-xs">' +
          '    <select onchange="STATE.docExamId=this.value;render()" class="rounded-xl border border-slate-300 px-3 py-2 bg-white">' + d.exams.map(function (e) { return '<option value="' + esc(e.id) + '" ' + (ex && e.id === ex.id ? 'selected' : '') + '>' + esc(e.title) + '</option>'; }).join('') + '</select>' +
          '    <select onchange="STATE.docClassId=this.value;render()" class="rounded-xl border border-slate-300 px-3 py-2 bg-white"><option value="all">Semua Kelas</option>' + d.classrooms.map(function (c) { return '<option value="' + esc(c.id) + '" ' + (STATE.docClassId === c.id ? 'selected' : '') + '>Kelas ' + esc(c.name) + '</option>'; }).join('') + '</select>' +
          '    <input value="' + esc(STATE.docRoom) + '" onchange="STATE.docRoom=this.value;render()" placeholder="Ruang Ujian" class="rounded-xl border border-slate-300 px-3 py-2" />' +
          '    <input value="' + esc(STATE.docSession) + '" onchange="STATE.docSession=this.value;render()" placeholder="Sesi &amp; Waktu" class="rounded-xl border border-slate-300 px-3 py-2" />' +
          '    <input value="' + esc(STATE.docProctor) + '" onchange="STATE.docProctor=this.value;render()" placeholder="Nama Proktor" class="rounded-xl border border-slate-300 px-3 py-2" />' +
          '    <input value="' + esc(STATE.docSupervisor) + '" onchange="STATE.docSupervisor=this.value;render()" placeholder="Nama Pengawas" class="rounded-xl border border-slate-300 px-3 py-2" />' +
          (STATE.docTab === 'minutes' ? '    <input value="' + esc(STATE.docNotes) + '" onchange="STATE.docNotes=this.value;render()" placeholder="Catatan Kejadian Khusus (Berita Acara)" class="sm:col-span-2 lg:col-span-6 rounded-xl border border-slate-300 px-3 py-2" />' : '') +
          '  </div>' +
          '</div>' + docBody + '</div>';
      }

      if (sec === 'scores') {
        var fSess = d.sessions.filter(function (s) { return STATE.scoreExamId === 'all' || s.examId === STATE.scoreExamId; });
        var scoreEx = d.exams.filter(function (e) { return e.id === STATE.scoreExamId; })[0];
        return '<div class="print-sheet bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5 animate-enter">' +
          '<div class="print-only-header">' + renderKopSekolah(d.settings, 'LAPORAN REKAPITULASI NILAI UJIAN CBT', scoreEx ? (scoreEx.title + ' — ' + scoreEx.subject) : 'Semua Paket Ujian') + '</div>' +
          '<div class="no-print flex flex-wrap justify-between items-center gap-3">' +
          '  <div class="flex flex-wrap items-center gap-3">' +
          '    <h2 class="text-lg font-extrabold flex items-center gap-2">' + svgIcon('award', 'w-5 h-5 text-[#31679B]') + '<span>Rekap Nilai Ujian (' + fSess.length + ')</span></h2>' +
          '    <select onchange="STATE.scoreExamId=this.value;render()" class="rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white"><option value="all">Semua Paket Ujian</option>' + d.exams.map(function (e) { return '<option value="' + esc(e.id) + '" ' + (STATE.scoreExamId === e.id ? 'selected' : '') + '>' + esc(e.title) + '</option>'; }).join('') + '</select>' +
          '  </div>' +
          '  <div class="flex gap-2">' +
          '    <button onclick="window.print()" class="btn btn-navy px-4 py-2 rounded-xl text-xs">' + svgIcon('printer', 'w-4 h-4') + '<span>Print Laporan Nilai</span></button>' +
          '    <button onclick="exportScoresCsv()" class="btn btn-success px-4 py-2 rounded-xl text-xs">' + svgIcon('download', 'w-4 h-4') + '<span>Export (.xlsx)</span></button>' +
          '  </div>' +
          '</div>' +
          '<div class="overflow-x-auto rounded-xl border border-slate-200"><table class="w-full text-sm"><thead class="bg-[#31679B] text-white text-xs text-left"><tr><th class="p-3 w-12 text-center">No</th><th class="p-3">Siswa</th><th class="p-3">Kelas</th><th class="p-3">Ujian</th><th class="p-3">Status</th><th class="p-3 text-right">Skor</th><th class="p-3 text-right">Nilai</th></tr></thead><tbody class="divide-y divide-slate-200">' +
          fSess.map(function (s, idx) {
            var st = d.students.filter(function (x) { return x.id === s.studentId; })[0];
            var cls = st ? d.classrooms.filter(function (c) { return c.id === st.classId; })[0] : null;
            var ex = d.exams.filter(function (x) { return x.id === s.examId; })[0];
            return '<tr class="hover:bg-slate-50 transition-colors"><td class="p-3 text-center font-mono text-xs">' + (idx + 1) + '</td><td class="p-3 font-semibold">' + esc(st ? st.nama : s.studentId) + '</td><td class="p-3 text-xs">' + esc(cls ? cls.name : '-') + '</td><td class="p-3 text-xs">' + esc(ex ? ex.title : s.examId) + '</td><td class="p-3 text-xs"><span class="px-2 py-0.5 rounded-md font-semibold ' + (s.status === 'submitted' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700') + '">' + esc(s.status) + '</span></td><td class="p-3 text-right font-mono">' + s.score + '/' + s.maxScore + '</td><td class="p-3 text-right font-mono font-extrabold text-[#007BFF]">' + s.percentage + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<div class="print-only-header pt-8 grid grid-cols-2 gap-8 text-xs">' +
          '  <div><div>Proktor / Panitia Ujian,</div><div class="mt-14 font-bold underline">' + esc(STATE.docProctor) + '</div></div>' +
          '  <div class="text-right"><div>Mengetahui, Kepala Sekolah</div><div class="mt-14 font-bold underline">' + esc(d.settings.principalName) + '</div><div class="font-mono">NIP. ' + esc(d.settings.principalNip) + '</div></div>' +
          '</div></div>';
      }

      if (sec === 'analysis') {
        var ex = d.exams.filter(function (e) { return e.id === STATE.analysisExamId; })[0] || d.exams[0];
        if (!ex) return '<div class="bg-white p-8 rounded-2xl text-center text-slate-500">Belum ada ujian.</div>';
        var sessList = d.sessions.filter(function (s) { return s.examId === ex.id && s.status === 'submitted'; }).sort(function (a, b) { return b.percentage - a.percentage; });
        var groupN = Math.max(1, Math.floor(sessList.length * 0.27));
        var upper = sessList.slice(0, groupN), lower = sessList.slice(sessList.length - groupN);
        var cGood = 0, cRev = 0, cBad = 0, sumP = 0, qCnt = 0;
        var rowsHtml = (ex.questionIds || []).map(function (qId, idx) {
          var q = d.questions.filter(function (x) { return x.id === qId; })[0];
          if (!q) return '';
          function ratio(s) {
            var ans = s.answers ? s.answers[q.id] : null;
            if (!ans) return 0;
            if (q.type === 'pilihan_ganda') return ans === q.correctOption ? 1 : 0;
            if (q.type === 'isian_singkat') return String(ans).trim().toLowerCase() === String(q.correctAnswer || '').trim().toLowerCase() ? 1 : 0;
            return s.maxScore > 0 ? Math.min(1, (s.percentage / 100)) : 0;
          }
          var P = sessList.length ? sessList.reduce(function (a, s) { return a + ratio(s); }, 0) / sessList.length : 0;
          var uMean = upper.length ? upper.reduce(function (a, s) { return a + ratio(s); }, 0) / upper.length : 0;
          var lMean = lower.length ? lower.reduce(function (a, s) { return a + ratio(s); }, 0) / lower.length : 0;
          var D = sessList.length >= 4 ? (uMean - lMean) : 0;
          var decision = sessList.length < 4 ? 'Belum Cukup Data' : (D >= 0.2 && P >= 0.15 && P <= 0.85) ? 'Layak Digunakan' : (D < 0.1) ? 'Tidak Dapat Digunakan' : 'Perlu Revisi';
          if (decision === 'Layak Digunakan') cGood++; else if (decision === 'Tidak Dapat Digunakan') cBad++; else if (decision === 'Perlu Revisi') cRev++;
          sumP += P; qCnt++;
          var badge = decision === 'Layak Digunakan' ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : decision === 'Tidak Dapat Digunakan' ? 'text-rose-700 bg-rose-50 border-rose-200' : 'text-amber-700 bg-amber-50 border-amber-200';
          return '<tr class="hover:bg-slate-50"><td class="p-3 font-mono font-bold">#' + (idx + 1) + '</td><td class="p-3 text-xs text-slate-700">' + esc(q.prompt).slice(0, 80) + '</td><td class="p-3 font-mono text-right">' + P.toFixed(2) + '</td><td class="p-3 font-mono text-right font-bold ' + (D >= 0.2 ? 'text-emerald-700' : D < 0.1 ? 'text-rose-700' : 'text-amber-700') + '">' + D.toFixed(2) + '</td><td class="p-3"><span class="px-2.5 py-0.5 rounded-full border text-xs font-bold ' + badge + '">' + decision + '</span></td></tr>';
        }).join('');
        var meanP = qCnt ? (sumP / qCnt).toFixed(2) : '0.00';
        return '<div class="print-sheet bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5 animate-enter">' +
          '<div class="print-only-header">' + renderKopSekolah(d.settings, 'LAPORAN ANALISIS BUTIR SOAL UJIAN CBT', ex.title + ' (' + ex.subject + ') · ' + sessList.length + ' Peserta Selesai') + '</div>' +
          '<div class="no-print flex flex-wrap justify-between items-center gap-3">' +
          '  <div class="flex flex-wrap items-center gap-3">' +
          '    <h2 class="text-lg font-extrabold flex items-center gap-2">' + svgIcon('chart', 'w-5 h-5 text-[#31679B]') + '<span>Analisis Butir Soal</span></h2>' +
          '    <select onchange="STATE.analysisExamId=this.value;render()" class="rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white">' + d.exams.map(function (e) { return '<option value="' + esc(e.id) + '" ' + (e.id === ex.id ? 'selected' : '') + '>' + esc(e.title) + '</option>'; }).join('') + '</select>' +
          '    <input value="' + esc(STATE.analysisTeacher) + '" onchange="STATE.analysisTeacher=this.value" placeholder="Nama Guru Mapel" class="rounded-xl border border-slate-300 px-3 py-1.5 text-xs" />' +
          '  </div>' +
          '  <button onclick="window.print()" class="btn btn-navy px-4 py-2 rounded-xl text-xs">' + svgIcon('printer', 'w-4 h-4') + '<span>Print Laporan (Kop Sekolah)</span></button>' +
          '</div>' +
          '<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">' +
          '  <div class="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50"><div class="text-emerald-700 font-semibold">Layak Digunakan</div><div class="text-2xl font-extrabold font-mono text-emerald-800 mt-0.5">' + cGood + '</div></div>' +
          '  <div class="p-3.5 rounded-xl border border-amber-200 bg-amber-50"><div class="text-amber-700 font-semibold">Perlu Revisi</div><div class="text-2xl font-extrabold font-mono text-amber-800 mt-0.5">' + cRev + '</div></div>' +
          '  <div class="p-3.5 rounded-xl border border-rose-200 bg-rose-50"><div class="text-rose-700 font-semibold">Tidak Layak</div><div class="text-2xl font-extrabold font-mono text-rose-800 mt-0.5">' + cBad + '</div></div>' +
          '  <div class="p-3.5 rounded-xl border border-blue-200 bg-blue-50"><div class="text-blue-700 font-semibold">Rata-Rata P</div><div class="text-2xl font-extrabold font-mono text-blue-800 mt-0.5">' + meanP + '</div></div>' +
          '</div>' +
          '<div class="overflow-x-auto rounded-xl border border-slate-200"><table class="w-full text-sm"><thead class="bg-[#31679B] text-white text-xs text-left"><tr><th class="p-3">No</th><th class="p-3">Butir Soal</th><th class="p-3 text-right">Kesukaran (P)</th><th class="p-3 text-right">Daya Pembeda (D)</th><th class="p-3">Kualitas</th></tr></thead><tbody class="divide-y divide-slate-200">' + rowsHtml + '</tbody></table></div>' +
          '<div class="print-only-header pt-8 grid grid-cols-2 gap-8 text-xs">' +
          '  <div><div>Mengetahui, Kepala Sekolah</div><div class="mt-14 font-bold underline">' + esc(d.settings.principalName) + '</div><div class="font-mono">NIP. ' + esc(d.settings.principalNip) + '</div></div>' +
          '  <div class="text-right"><div>Guru Mata Pelajaran,</div><div class="mt-14 font-bold underline">' + esc(STATE.analysisTeacher) + '</div></div>' +
          '</div></div>';
      }

      if (sec === 'violations') {
        var locked = d.sessions.filter(function (s) { return s.status === 'locked'; });
        return '<div class="space-y-6 animate-enter">' +
          '<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-3"><h2 class="text-lg font-extrabold flex items-center gap-2">' + svgIcon('lock', 'w-5 h-5 text-rose-600') + '<span>Sesi Siswa Terkunci (' + locked.length + ')</span></h2>' +
          (locked.length ? locked.map(function (s) {
            var st = d.students.filter(function (x) { return x.id === s.studentId; })[0];
            return '<div class="p-4 rounded-xl border border-rose-200 bg-rose-50 flex flex-wrap justify-between items-center gap-3"><div><b class="text-slate-900">' + esc(st ? st.nama : s.studentId) + '</b><div class="text-xs text-rose-700 mt-0.5">' + esc(s.lockReason || 'Terkunci') + '</div></div><div class="flex gap-2"><button onclick="admUnlock(\'' + esc(s.id) + '\',true)" class="btn btn-primary px-3.5 py-1.5 rounded-lg text-xs">' + svgIcon('unlock', 'w-3.5 h-3.5') + '<span>Reset &amp; Buka Kunci</span></button><button onclick="admForceSubmit(\'' + esc(s.id) + '\')" class="btn btn-soft px-3.5 py-1.5 rounded-lg text-xs">Paksa Selesai</button></div></div>';
          }).join('') : '<div class="text-sm text-slate-500">Tidak ada sesi terkunci saat ini.</div>') + '</div>' +
          '<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-3"><h2 class="text-lg font-extrabold flex items-center gap-2">' + svgIcon('alert', 'w-5 h-5 text-amber-600') + '<span>Riwayat Log Pelanggaran (' + d.violations.length + ')</span></h2>' +
          (d.violations.length ? d.violations.map(function (v) {
            var st = d.students.filter(function (x) { return x.id === v.studentId; })[0];
            return '<div class="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs flex justify-between items-center"><div><b>' + esc(st ? st.nama : v.studentId) + '</b> — ' + esc(v.description) + '</div><span class="font-mono px-2 py-0.5 rounded bg-white border text-slate-600">' + esc(v.type) + '</span></div>';
          }).join('') : '<div class="text-sm text-slate-500">Belum ada pelanggaran tercatat.</div>') + '</div></div>';
      }

      if (sec === 'reset') {
        return '<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5 max-w-3xl animate-enter"><h2 class="text-lg font-extrabold flex items-center gap-2">' + svgIcon('reset', 'w-5 h-5 text-rose-600') + '<span>Reset / Hapus Data Selektif</span></h2>' +
          '<p class="text-xs text-slate-500">Centang kategori data Google Sheets yang ingin dibersihkan sebelum pelaksanaan ujian baru.</p>' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">' +
          '  <label class="p-3.5 rounded-xl border border-slate-200 hover:border-rose-300 cursor-pointer flex items-center gap-2.5"><input type="checkbox" class="rst-chk accent-rose-600 w-4 h-4" value="violations" /> Log Pelanggaran</label>' +
          '  <label class="p-3.5 rounded-xl border border-slate-200 hover:border-rose-300 cursor-pointer flex items-center gap-2.5"><input type="checkbox" class="rst-chk accent-rose-600 w-4 h-4" value="sessions" /> Sesi &amp; Nilai Ujian</label>' +
          '  <label class="p-3.5 rounded-xl border border-slate-200 hover:border-rose-300 cursor-pointer flex items-center gap-2.5"><input type="checkbox" class="rst-chk accent-rose-600 w-4 h-4" value="exams" /> Paket Ujian</label>' +
          '  <label class="p-3.5 rounded-xl border border-slate-200 hover:border-rose-300 cursor-pointer flex items-center gap-2.5"><input type="checkbox" class="rst-chk accent-rose-600 w-4 h-4" value="questions" /> Bank Soal</label>' +
          '  <label class="p-3.5 rounded-xl border border-slate-200 hover:border-rose-300 cursor-pointer flex items-center gap-2.5"><input type="checkbox" class="rst-chk accent-rose-600 w-4 h-4" value="students" /> Data Siswa</label>' +
          '  <label class="p-3.5 rounded-xl border border-slate-200 hover:border-rose-300 cursor-pointer flex items-center gap-2.5"><input type="checkbox" class="rst-chk accent-rose-600 w-4 h-4" value="classrooms" /> Data Kelas</label>' +
          '</div>' +
          '<div class="flex flex-wrap gap-3 pt-2"><button onclick="admResetSelected()" class="btn btn-danger px-5 py-2.5 rounded-xl text-xs">' + svgIcon('trash', 'w-4 h-4') + '<span>Hapus Data Tercentang</span></button><button onclick="admRestoreSample()" class="btn btn-soft px-5 py-2.5 rounded-xl text-xs">' + svgIcon('reset', 'w-4 h-4') + '<span>Pulihkan Data Contoh Awal</span></button></div></div>';
      }

      var s = d.settings;
      return '<div class="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4 max-w-3xl animate-enter"><h2 class="text-lg font-extrabold flex items-center gap-2">' + svgIcon('settings', 'w-5 h-5 text-[#31679B]') + '<span>Pengaturan Sekolah &amp; Kop Surat</span></h2>' +
        '<form onsubmit="admSaveSettings(event)" class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">' +
        '  <div><label class="text-xs font-bold text-slate-600">Nama Sekolah</label><input id="set-school" value="' + esc(s.schoolName) + '" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2" /></div>' +
        '  <div><label class="text-xs font-bold text-slate-600">NPSN</label><input id="set-npsn" value="' + esc(s.npsn) + '" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono" /></div>' +
        '  <div><label class="text-xs font-bold text-slate-600">Kepala Sekolah</label><input id="set-kepsek" value="' + esc(s.principalName) + '" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2" /></div>' +
        '  <div><label class="text-xs font-bold text-slate-600">NIP Kepala Sekolah</label><input id="set-nip" value="' + esc(s.principalNip) + '" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono" /></div>' +
        '  <div><label class="text-xs font-bold text-slate-600">Tahun Ajaran</label><input id="set-ta" value="' + esc(s.academicYear) + '" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono" /></div>' +
        '  <div><label class="text-xs font-bold text-slate-600">Alamat Sekolah (Kop Surat)</label><input id="set-addr" value="' + esc(s.address) + '" class="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2" /></div>' +
        '  <label class="flex items-center gap-2 text-xs font-semibold"><input id="set-score" type="checkbox" class="accent-[#007BFF] w-4 h-4" ' + (s.showScoreToStudent ? 'checked' : '') + ' /> Tampilkan Nilai ke Siswa</label>' +
        '  <label class="flex items-center gap-2 text-xs font-semibold"><input id="set-lb" type="checkbox" class="accent-[#007BFF] w-4 h-4" ' + (s.showLeaderboardToStudent ? 'checked' : '') + ' /> Aktifkan Papan Peringkat</label>' +
        '  <div class="sm:col-span-2 flex justify-end pt-2"><button class="btn btn-primary px-6 py-2.5 rounded-xl text-xs">' + svgIcon('check', 'w-4 h-4') + '<span>Simpan Pengaturan</span></button></div>' +
        '</form></div>';
    }

    // Admin actions
    function admAddClass(e) { e.preventDefault(); callGas('gasSaveClassroom', STATE.token, { name: document.getElementById('cls-name').value, jenjang: document.getElementById('cls-jenjang').value, waliKelas: document.getElementById('cls-wali').value }).then(loadAdminBootstrap); }
    function admDelClass(id) { if (confirm('Hapus kelas ini?')) callGas('gasDeleteClassroom', STATE.token, id).then(loadAdminBootstrap).catch(function (e) { alert(e.message); }); }
    function admAddStudent(e) { e.preventDefault(); callGas('gasSaveStudent', STATE.token, { nisn: document.getElementById('stu-nisn').value, nama: document.getElementById('stu-nama').value, classId: document.getElementById('stu-cls').value, jenisKelamin: 'L' }).then(loadAdminBootstrap).catch(function (e) { alert(e.message); }); }
    function admResetPin(id, nisn, nama, classId) { callGas('gasSaveStudent', STATE.token, { id: id, nisn: nisn, nama: nama, classId: classId, resetPin: true }).then(loadAdminBootstrap); }
    function admDelStudent(id) { if (confirm('Hapus siswa ini?')) callGas('gasDeleteStudent', STATE.token, id).then(loadAdminBootstrap); }
    function admAddQuestion(e) {
      e.preventDefault();
      var mediaUrl = document.getElementById('q-media-url').value.trim();
      var media = mediaUrl ? { kind: (mediaUrl.indexOf('youtube') !== -1 || mediaUrl.indexOf('.mp4') !== -1) ? 'video' : 'image', url: mediaUrl } : null;
      var type = document.getElementById('q-type').value;
      var payload = {
        subject: document.getElementById('q-subj').value, type: type, prompt: document.getElementById('q-prompt').value,
        points: document.getElementById('q-pts').value, media: media,
        options: type === 'pilihan_ganda' ? [
          { key: 'A', text: document.getElementById('q-opt-a').value }, { key: 'B', text: document.getElementById('q-opt-b').value },
          { key: 'C', text: document.getElementById('q-opt-c').value }, { key: 'D', text: document.getElementById('q-opt-d').value }
        ] : null,
        correctOption: document.getElementById('q-key').value,
        correctAnswer: type === 'isian_singkat' ? document.getElementById('q-opt-a').value : ''
      };
      callGas('gasSaveQuestion', STATE.token, payload).then(loadAdminBootstrap);
    }
    function admDelQ(id) { if (confirm('Hapus soal?')) callGas('gasDeleteQuestion', STATE.token, id).then(loadAdminBootstrap); }
    function admAddExam(e) {
      e.preventDefault();
      var d = STATE.adminData;
      callGas('gasSaveExam', STATE.token, {
        title: document.getElementById('ex-title').value, subject: document.getElementById('ex-subj').value,
        classIds: d.classrooms.map(function (c) { return c.id; }), questionIds: d.questions.map(function (q) { return q.id; }),
        durationMinutes: 60, requireToken: true, lockBrowser: true, maxViolations: 2, status: 'aktif'
      }).then(loadAdminBootstrap);
    }
    function admToggleExamStatus(id) {
      var ex = STATE.adminData.exams.filter(function (x) { return x.id === id; })[0];
      ex.status = ex.status === 'aktif' ? 'selesai' : 'aktif';
      callGas('gasSaveExam', STATE.token, ex).then(loadAdminBootstrap);
    }
    function admDelExam(id) { if (confirm('Hapus ujian?')) callGas('gasDeleteExam', STATE.token, id).then(loadAdminBootstrap); }
    function admUnlock(id, rst) { callGas('gasUnlockSession', STATE.token, id, rst).then(loadAdminBootstrap); }
    function admForceSubmit(id) { callGas('gasForceSubmitSession', STATE.token, id).then(loadAdminBootstrap); }
    function admResetSelected() {
      var chks = Array.prototype.slice.call(document.querySelectorAll('.rst-chk:checked')).map(function (c) { return c.value; });
      if (!chks.length) { alert('Centang minimal satu jenis data.'); return; }
      if (confirm('Yakin hapus data tercentang?')) callGas('gasResetSelectiveData', STATE.token, chks).then(loadAdminBootstrap).catch(function (e) { alert(e.message); });
    }
    function admRestoreSample() { if (confirm('Pulihkan data contoh awal?')) callGas('gasRestoreSampleData', STATE.token).then(loadAdminBootstrap); }
    function admSaveSettings(e) {
      e.preventDefault();
      callGas('gasUpdateSettings', STATE.token, {
        schoolName: document.getElementById('set-school').value, npsn: document.getElementById('set-npsn').value,
        principalName: document.getElementById('set-kepsek').value, principalNip: document.getElementById('set-nip').value,
        academicYear: document.getElementById('set-ta').value, address: document.getElementById('set-addr').value,
        showScoreToStudent: document.getElementById('set-score').checked, showLeaderboardToStudent: document.getElementById('set-lb').checked
      }).then(function () { alert('Pengaturan tersimpan.'); loadAdminBootstrap(); });
    }
    function downloadExcelTemplate() {
      var rows = STATE.adminData.questions.map(function (q) {
        return { Mapel: q.subject, Tipe: q.type, Pertanyaan: q.prompt, Poin: q.points, Kunci: q.correctOption || q.correctAnswer || '' };
      });
      var ws = XLSX.utils.json_to_sheet(rows);
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'BankSoal');
      XLSX.writeFile(wb, 'BankSoal_CBT_GAS.xlsx');
    }
    function importExcelFile(e) {
      var file = e.target.files[0]; if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        var wb = XLSX.read(ev.target.result, { type: 'array' });
        var json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
        var list = json.map(function (r) {
          return {
            subject: r.Mapel || 'Umum', type: r.Tipe || 'pilihan_ganda', prompt: r.Pertanyaan || '',
            points: Number(r.Poin) || 10,
            options: [{ key: 'A', text: r.OpsiA || 'A' }, { key: 'B', text: r.OpsiB || 'B' }, { key: 'C', text: r.OpsiC || 'C' }, { key: 'D', text: r.OpsiD || 'D' }],
            correctOption: String(r.Kunci || 'A').toUpperCase(), correctAnswer: String(r.Kunci || '')
          };
        }).filter(function (x) { return x.prompt; });
        callGas('gasBulkImportQuestions', STATE.token, list).then(function (res) { alert('Berhasil import ' + res.importedCount + ' soal!'); loadAdminBootstrap(); });
      };
      reader.readAsArrayBuffer(file);
    }
    function exportScoresCsv() {
      var rows = STATE.adminData.sessions.map(function (s) {
        var st = STATE.adminData.students.filter(function (x) { return x.id === s.studentId; })[0];
        return { Siswa: st ? st.nama : s.studentId, Ujian: s.examId, Status: s.status, Skor: s.score, Nilai: s.percentage };
      });
      var ws = XLSX.utils.json_to_sheet(rows);
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'NilaiUjian');
      XLSX.writeFile(wb, 'Nilai_Ujian_CBT.xlsx');
    }

    initApp();
  </script>
</body>
</html>
`;

const RAW_APPSSCRIPT_JSON = `{
  "timeZone": "Asia/Makassar",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "webapp": {
    "executeAs": "USER_DEPLOYING",
    "access": "ANYONE_ANONYMOUS"
  }
}
`;

const RAW_INSTALL_GUIDE = `PANDUAN INSTALASI APLIKASI CBT (GOOGLE APPS SCRIPT + GOOGLE SHEETS)
================================================================================
Sekolah : __SCHOOL_NAME__ (NPSN: __NPSN__)
Tahun   : __ACADEMIC_YEAR__

LANGKAH 1 — BUAT DATABASE GOOGLE SHEETS
1. Buka Google Drive Anda (https://drive.google.com).
2. Klik Baru (+ New) -> Google Sheets (Spreadsheet kosong).
3. Beri nama file, misalnya: "Database CBT __SCHOOL_NAME__".

LANGKAH 2 — MASUKKAN KODE GOOGLE APPS SCRIPT
1. Di dalam Google Sheets, klik menu: Ekstensi -> Apps Script.
2. Pada file "Code.gs", hapus semua kode bawaan lalu tempel seluruh isi file "Code.gs" yang Anda download.
3. Klik ikon "+" di samping "Files" -> pilih "HTML". Beri nama tepat: Index (tanpa .html, Apps Script otomatis menambahkan .html).
4. Hapus isi bawaan Index.html lalu tempel seluruh isi file "Index.html".
5. (Opsional) Klik ikon Roda Gigi (Project Settings) -> centang "Show 'appsscript.json' manifest file in editor". Kembali ke Editor -> buka "appsscript.json" -> ganti isinya dengan file "appsscript.json".
6. Klik ikon Simpan (Ctrl+S).

LANGKAH 3 — INSTAL DATABASE OTOMATIS (1 KLIK)
1. Di editor Apps Script bagian atas, pilih fungsi: setupDatabase
2. Klik tombol Run (Jalankan).
3. Saat diminta otorisasi ("Authorization required"), klik Review Permissions -> pilih akun Google Anda -> klik Advanced -> Go to ... (unsafe) -> Allow.
4. Selesai! Semua sheet (Settings, Classrooms, Students, Questions, Exams, Sessions, Violations) beserta data contoh otomatis terbuat rapi di Google Sheets.

LANGKAH 4 — PUBLIKASIKAN SEBAGAI APLIKASI WEB
1. Di kanan atas editor Apps Script, klik Deploy -> New deployment.
2. Pilih tipe: Web app.
3. Execute as: Me (akun Anda).
4. Who has access: Anyone.
5. Klik Deploy -> salin Web app URL dan bagikan kepada siswa & proktor.

CATATAN KEAMANAN PENGAWASAN SISWA:
- Pada Google Apps Script, sistem pengawasan siswa mendeteksi perpindahan tab/jendela. Jika siswa melanggar sebanyak batas maksimal (default 2x), sesi otomatis dikunci dan siswa langsung dikeluarkan dari halaman ujian.
`;

export function buildGasBundle(settings: SchoolSettings): GasBundleFiles {
  const replaceRaw = (src: string, jsEscape: boolean) => {
    const fmt = (val: string) => (jsEscape ? val.replace(/\\/g, '\\\\').replace(/'/g, "\\'") : val);
    return src
      .replaceAll('__SCHOOL_NAME__', fmt(settings.schoolName))
      .replaceAll('__NPSN__', fmt(settings.npsn))
      .replaceAll('__PRINCIPAL_NAME__', fmt(settings.principalName))
      .replaceAll('__PRINCIPAL_NIP__', fmt(settings.principalNip))
      .replaceAll('__ADDRESS__', fmt(settings.address))
      .replaceAll('__ACADEMIC_YEAR__', fmt(settings.academicYear));
  };

  return {
    codeGs: replaceRaw(RAW_CODE_GS, true),
    indexHtml: replaceRaw(RAW_INDEX_HTML, false),
    appsscriptJson: RAW_APPSSCRIPT_JSON,
    installGuide: replaceRaw(RAW_INSTALL_GUIDE, false),
  };
}
