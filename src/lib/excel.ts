import * as XLSX from 'xlsx';
import type { Question, QuestionType, SchoolSettings } from '../types';

export interface ParsedImportResult {
  validQuestions: Array<Omit<Question, 'id' | 'createdAt'>>;
  errors: Array<{ rowNumber: number; message: string }>;
}

const TEMPLATE_HEADERS = [
  'Mata Pelajaran',
  'Tipe Soal',
  'Pertanyaan',
  'Kolom 1 (Opsi A / Pernyataan 1 / Pasangan 1)',
  'Kolom 2 (Opsi B / Pernyataan 2 / Pasangan 2)',
  'Kolom 3 (Opsi C / Pernyataan 3 / Pasangan 3)',
  'Kolom 4 (Opsi D / Pernyataan 4 / Pasangan 4)',
  'Opsi E',
  'Kunci Jawaban',
  'Bobot',
  'Kesulitan',
  'Pembahasan',
  'Media Soal (URL)',
];

export function downloadQuestionTemplate(): void {
  const wb = XLSX.utils.book_new();

  const sampleRows = [
    TEMPLATE_HEADERS,
    [
      'Matematika',
      'pilihan_ganda',
      'Berapakah hasil dari 12 × 8 + 4?',
      '96',
      '100',
      '104',
      '112',
      '',
      'B',
      10,
      'Mudah',
      '12 × 8 = 96, lalu 96 + 4 = 100.',
    ],
    [
      'IPA',
      'pilihan_ganda_kompleks',
      'Manakah organ yang termasuk sistem pernapasan manusia?',
      'Paru-paru',
      'Lambung',
      'Trakea',
      'Ginjal',
      '',
      'A,C',
      15,
      'Sedang',
      'Trakea dan paru-paru merupakan organ pernapasan.',
    ],
    [
      'Bahasa Indonesia',
      'benar_salah',
      'Tentukan Benar atau Salah pernyataan mengenai EYD berikut:',
      'Nama kota ditulis dengan huruf kapital di awal kata.',
      'Kalimat tanya diakhiri dengan tanda seru.',
      'Kata depan "di" pada "di sekolah" ditulis terpisah.',
      '',
      '',
      'Benar,Salah,Benar',
      15,
      'Mudah',
      'Kalimat tanya diakhiri tanda tanya (?).',
    ],
    [
      'Matematika',
      'menjodohkan',
      'Pasangkan bangun datar dengan rumus luasnya:',
      'Persegi=s × s',
      'Segitiga=1/2 × a × t',
      'Persegi Panjang=p × l',
      '',
      '',
      'AUTO',
      15,
      'Sedang',
      'Format menjodohkan menggunakan tanda = pada Kolom 1..4.',
    ],
    [
      'Pendidikan Agama Kristen',
      'isian_singkat',
      'Siapakah nama nabi yang membangun bahtera atas perintah Tuhan?',
      '',
      '',
      '',
      '',
      '',
      'Nuh',
      10,
      'Mudah',
      'Nabi Nuh diperintahkan membangun bahtera (Kejadian 6).',
    ],
  ];

  const wsTemplate = XLSX.utils.aoa_to_sheet(sampleRows);
  wsTemplate['!cols'] = [
    { wch: 24 },
    { wch: 24 },
    { wch: 48 },
    { wch: 28 },
    { wch: 28 },
    { wch: 28 },
    { wch: 28 },
    { wch: 18 },
    { wch: 22 },
    { wch: 10 },
    { wch: 14 },
    { wch: 40 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTemplate, 'Template_Soal');

  const guideRows = [
    ['PETUNJUK PENGISIAN TEMPLATE SOAL CBT SMP KRISTEN WAIBAKUL'],
    [''],
    ['Tipe Soal yang Didukung', 'Format Kolom 1 - 4 & Opsi E', 'Format Kunci Jawaban'],
    ['pilihan_ganda', 'Isi Opsi A, B, C, D (dan E jika ada)', 'Satu huruf: A, B, C, D, atau E'],
    ['pilihan_ganda_kompleks', 'Isi Opsi A, B, C, D (dan E jika ada)', 'Pisahkan koma, contoh: A,C'],
    ['benar_salah', 'Isi daftar pernyataan pada Kolom 1..4', 'Urutan Benar/Salah dipisah koma, contoh: Benar,Salah,Benar'],
    ['menjodohkan', 'Isi pasangan dengan tanda =, contoh: 2+3=5', 'Tulis AUTO (otomatis membaca sisi kanan tanda =)'],
    ['isian_singkat', 'Kosongkan Kolom 1..4', 'Tulis kata/angka kunci jawaban singkat'],
    [''],
    ['Tingkat Kesulitan', 'Mudah | Sedang | Sulit'],
    ['Bobot', 'Angka positif, misalnya 10 atau 15'],
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 28 }, { wch: 46 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk_Pengisian');

  XLSX.writeFile(wb, 'Template_Soal_CBT_SMP_Kristen_Waibakul.xlsx');
}

export async function parseQuestionsFromExcel(file: File): Promise<ParsedImportResult> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    return { validQuestions: [], errors: [{ rowNumber: 1, message: 'File Excel kosong.' }] };
  }
  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const validQuestions: Array<Omit<Question, 'id' | 'createdAt'>> = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  rows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const getCol = (prefixes: string[]): string => {
      for (const key of Object.keys(raw)) {
        const lower = key.toLowerCase().trim();
        if (prefixes.some((p) => lower.startsWith(p))) {
          return String(raw[key] ?? '').trim();
        }
      }
      return '';
    };

    const subject = getCol(['mata pelajaran', 'mapel', 'subject']);
    const typeRaw = getCol(['tipe soal', 'tipe', 'type']).toLowerCase() as QuestionType;
    const prompt = getCol(['pertanyaan', 'soal', 'prompt']);
    const c1 = getCol(['kolom 1', 'opsi a']);
    const c2 = getCol(['kolom 2', 'opsi b']);
    const c3 = getCol(['kolom 3', 'opsi c']);
    const c4 = getCol(['kolom 4', 'opsi d']);
    const c5 = getCol(['opsi e']);
    const answerKey = getCol(['kunci jawaban', 'kunci', 'answer']);
    const pointsNum = Number(getCol(['bobot', 'poin', 'points'])) || 10;
    const diffRaw = getCol(['kesulitan', 'difficulty']);
    const difficulty: 'Mudah' | 'Sedang' | 'Sulit' =
      diffRaw === 'Mudah' || diffRaw === 'Sulit' ? diffRaw : 'Sedang';
    const explanation = getCol(['pembahasan', 'explanation']);
    const mediaUrlRaw = getCol(['media soal', 'media']);
    const media =
      mediaUrlRaw && (/^https?:\/\//i.test(mediaUrlRaw) || mediaUrlRaw.startsWith('/uploads/'))
        ? {
            kind:
              mediaUrlRaw.toLowerCase().includes('youtube.com/') ||
              mediaUrlRaw.toLowerCase().includes('youtu.be/') ||
              /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(mediaUrlRaw)
                ? ('video' as const)
                : ('image' as const),
            url: mediaUrlRaw,
          }
        : undefined;

    if (!subject || !prompt) {
      errors.push({ rowNumber, message: 'Mata Pelajaran atau Pertanyaan kosong.' });
      return;
    }

    const validTypes: QuestionType[] = [
      'pilihan_ganda',
      'pilihan_ganda_kompleks',
      'benar_salah',
      'menjodohkan',
      'isian_singkat',
    ];
    if (!validTypes.includes(typeRaw)) {
      errors.push({
        rowNumber,
        message: `Tipe soal "${typeRaw}" tidak valid. Gunakan: ${validTypes.join(', ')}`,
      });
      return;
    }

    if (typeRaw === 'pilihan_ganda') {
      const options = [
        { key: 'A', text: c1 },
        { key: 'B', text: c2 },
        { key: 'C', text: c3 },
        { key: 'D', text: c4 },
        ...(c5 ? [{ key: 'E', text: c5 }] : []),
      ].filter((o) => o.text.length > 0);
      if (options.length < 2 || !answerKey) {
        errors.push({ rowNumber, message: 'Pilihan ganda wajib minimal 2 opsi dan Kunci Jawaban.' });
        return;
      }
      validQuestions.push({
        subject,
        type: 'pilihan_ganda',
        prompt,
        media,
        options,
        correctOption: answerKey.toUpperCase(),
        points: pointsNum,
        difficulty,
        explanation,
      });
    } else if (typeRaw === 'pilihan_ganda_kompleks') {
      const options = [
        { key: 'A', text: c1 },
        { key: 'B', text: c2 },
        { key: 'C', text: c3 },
        { key: 'D', text: c4 },
        ...(c5 ? [{ key: 'E', text: c5 }] : []),
      ].filter((o) => o.text.length > 0);
      const keys = answerKey
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      if (options.length < 2 || keys.length === 0) {
        errors.push({ rowNumber, message: 'Pilihan ganda kompleks wajib opsi dan kunci dipisah koma (mis. A,C).' });
        return;
      }
      validQuestions.push({
        subject,
        type: 'pilihan_ganda_kompleks',
        prompt,
        media,
        options,
        correctOptions: keys,
        points: pointsNum,
        difficulty,
        explanation,
      });
    } else if (typeRaw === 'benar_salah') {
      const texts = [c1, c2, c3, c4].filter(Boolean);
      const ansList = answerKey.split(',').map((s) => s.trim());
      if (texts.length === 0 || ansList.length !== texts.length) {
        errors.push({
          rowNumber,
          message: 'Jumlah pernyataan Benar/Salah harus sama dengan jumlah kunci (Benar,Salah).',
        });
        return;
      }
      validQuestions.push({
        subject,
        type: 'benar_salah',
        prompt,
        media,
        statements: texts.map((text, i) => ({
          id: `st-${Date.now()}-${idx}-${i}`,
          text,
          answer: ansList[i]?.toLowerCase() === 'salah' ? 'Salah' : 'Benar',
        })),
        points: pointsNum,
        difficulty,
        explanation,
      });
    } else if (typeRaw === 'menjodohkan') {
      const rawPairs = [c1, c2, c3, c4].filter((x) => x.includes('='));
      if (rawPairs.length < 2) {
        errors.push({ rowNumber, message: 'Menjodohkan wajib minimal 2 pasangan format Kiri=Kanan.' });
        return;
      }
      validQuestions.push({
        subject,
        type: 'menjodohkan',
        prompt,
        media,
        pairs: rawPairs.map((pairStr, i) => {
          const [left, ...rest] = pairStr.split('=');
          return {
            id: `pr-${Date.now()}-${idx}-${i}`,
            left: left.trim(),
            right: rest.join('=').trim(),
          };
        }),
        points: pointsNum,
        difficulty,
        explanation,
      });
    } else if (typeRaw === 'isian_singkat') {
      validQuestions.push({
        subject,
        type: 'isian_singkat',
        prompt,
        media,
        correctAnswer: answerKey,
        points: pointsNum,
        difficulty,
        explanation,
      });
    }
  });

  return { validQuestions, errors };
}

export function exportQuestionsToExcel(questions: Question[], subjectLabel: string): void {
  const wb = XLSX.utils.book_new();
  const rows: Array<Array<string | number>> = [TEMPLATE_HEADERS];

  for (const q of questions) {
    let c1 = '';
    let c2 = '';
    let c3 = '';
    let c4 = '';
    let c5 = '';
    let key = '';

    if (q.type === 'pilihan_ganda' || q.type === 'pilihan_ganda_kompleks') {
      const optMap = new Map((q.options ?? []).map((o) => [o.key, o.text]));
      c1 = optMap.get('A') ?? '';
      c2 = optMap.get('B') ?? '';
      c3 = optMap.get('C') ?? '';
      c4 = optMap.get('D') ?? '';
      c5 = optMap.get('E') ?? '';
      key = q.type === 'pilihan_ganda' ? q.correctOption ?? '' : (q.correctOptions ?? []).join(',');
    } else if (q.type === 'benar_salah' && q.statements) {
      c1 = q.statements[0]?.text ?? '';
      c2 = q.statements[1]?.text ?? '';
      c3 = q.statements[2]?.text ?? '';
      c4 = q.statements[3]?.text ?? '';
      key = q.statements.map((s) => s.answer).join(',');
    } else if (q.type === 'menjodohkan' && q.pairs) {
      c1 = q.pairs[0] ? `${q.pairs[0].left}=${q.pairs[0].right}` : '';
      c2 = q.pairs[1] ? `${q.pairs[1].left}=${q.pairs[1].right}` : '';
      c3 = q.pairs[2] ? `${q.pairs[2].left}=${q.pairs[2].right}` : '';
      c4 = q.pairs[3] ? `${q.pairs[3].left}=${q.pairs[3].right}` : '';
      key = 'AUTO';
    } else if (q.type === 'isian_singkat') {
      key = q.correctAnswer ?? '';
    }

    rows.push([
      q.subject,
      q.type,
      q.prompt,
      c1,
      c2,
      c3,
      c4,
      c5,
      key,
      q.points,
      q.difficulty,
      q.explanation ?? '',
      q.media?.url ?? '',
    ]);
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 22 },
    { wch: 22 },
    { wch: 46 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 18 },
    { wch: 20 },
    { wch: 10 },
    { wch: 14 },
    { wch: 36 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Bank_Soal');
  const safeName = subjectLabel.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Bank_Soal_${safeName}_SMP_Kristen_Waibakul.xlsx`);
}

export interface ScoreExportRow {
  nisn: string;
  nama: string;
  kelas: string;
  ujian: string;
  skor: number;
  skorMaks: number;
  nilaiAkhir: number;
  pelanggaran: number;
  status: string;
}

export function exportScoresToExcel(
  rows: ScoreExportRow[],
  settings: SchoolSettings,
  filterLabel: string
): void {
  const wb = XLSX.utils.book_new();
  const data: Array<Array<string | number>> = [
    [settings.schoolName.toUpperCase()],
    [`NPSN: ${settings.npsn} · Tahun Ajaran ${settings.academicYear}`],
    [`Laporan Nilai Ujian CBT — ${filterLabel}`],
    [],
    ['No', 'NISN', 'Nama Siswa', 'Kelas', 'Nama Ujian', 'Skor Mentah', 'Skor Maks', 'Nilai (0-100)', 'Pelanggaran', 'Status'],
    ...rows.map((r, i) => [
      i + 1,
      r.nisn,
      r.nama,
      r.kelas,
      r.ujian,
      r.skor,
      r.skorMaks,
      r.nilaiAkhir,
      r.pelanggaran,
      r.status,
    ]),
    [],
    ['', '', '', '', '', '', 'Mengetahui, Kepala Sekolah'],
    ['', '', '', '', '', '', settings.principalName],
    ['', '', '', '', '', '', `NIP. ${settings.principalNip}`],
  ];

  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 28 },
    { wch: 12 },
    { wch: 36 },
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Nilai_Ujian');
  XLSX.writeFile(wb, `Rekap_Nilai_CBT_${settings.schoolName.replace(/\s+/g, '_')}.xlsx`);
}
