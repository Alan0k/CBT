import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Eye,
  Printer,
  XCircle,
} from 'lucide-react';
import type {
  Classroom,
  Exam,
  ExamSession,
  Question,
  QuestionType,
  SchoolSettings,
  Student,
} from '../../types';

interface AdminItemAnalysisProps {
  settings: SchoolSettings;
  classrooms: Classroom[];
  students: Student[];
  exams: Exam[];
  questions: Question[];
  sessions: ExamSession[];
}

type QualityDecision =
  | 'Layak Digunakan'
  | 'Perlu Revisi'
  | 'Tidak Dapat Digunakan'
  | 'Belum Cukup Data';

interface OptionDistItem {
  key: string;
  text: string;
  count: number;
  pct: number;
  isCorrect: boolean;
}

interface ItemAnalysisRow {
  number: number;
  question: Question;
  sampleSize: number;
  meanScore: number;
  difficultyIndex: number; // P: 0.00 - 1.00
  difficultyLabel: 'Sukar' | 'Sedang' | 'Mudah';
  discriminationIndex: number; // D: -1.00 - +1.00
  discriminationLabel:
    | 'Sangat Baik'
    | 'Baik'
    | 'Cukup'
    | 'Jelek'
    | 'Sangat Jelek'
    | 'Belum Cukup';
  upperMean: number;
  lowerMean: number;
  validityR: number; // Point-biserial / Pearson r with total score
  decision: QualityDecision;
  recommendation: string;
  optionDistribution: OptionDistItem[];
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  pilihan_ganda: 'Pilihan Ganda',
  pilihan_ganda_kompleks: 'PG Kompleks',
  benar_salah: 'Benar / Salah',
  menjodohkan: 'Menjodohkan',
  isian_singkat: 'Isian Singkat',
};

function computeQuestionRatio(q: Question, session: ExamSession): number {
  if (q.points <= 0) return 0;
  if (typeof session.manualScores?.[q.id] === 'number') {
    const clamped = Math.max(0, Math.min(q.points, session.manualScores[q.id]));
    return clamped / q.points;
  }

  const ans = session.answers?.[q.id];
  if (ans === undefined || ans === null) return 0;

  if (q.type === 'pilihan_ganda') {
    return typeof ans === 'string' && ans === q.correctOption ? 1 : 0;
  }

  if (q.type === 'pilihan_ganda_kompleks') {
    const expected = new Set(q.correctOptions ?? []);
    const given = Array.isArray(ans) ? ans.filter((x): x is string => typeof x === 'string') : [];
    if (expected.size === 0) return 0;
    if (given.length === expected.size && given.every((x) => expected.has(x))) {
      return 1;
    }
    let correctHits = 0;
    let wrongHits = 0;
    for (const g of given) {
      if (expected.has(g)) correctHits++;
      else wrongHits++;
    }
    return Math.max(0, correctHits - wrongHits) / expected.size;
  }

  if (q.type === 'benar_salah' && q.statements && q.statements.length > 0) {
    const ansObj = typeof ans === 'object' && ans !== null ? (ans as Record<string, string>) : {};
    let correctCount = 0;
    for (const st of q.statements) {
      if (ansObj[st.id] === st.answer) correctCount++;
    }
    return correctCount / q.statements.length;
  }

  if (q.type === 'menjodohkan' && q.pairs && q.pairs.length > 0) {
    const ansObj = typeof ans === 'object' && ans !== null ? (ans as Record<string, string>) : {};
    let correctCount = 0;
    for (const pair of q.pairs) {
      if (ansObj[pair.id] === pair.right) correctCount++;
    }
    return correctCount / q.pairs.length;
  }

  if (q.type === 'isian_singkat' && q.correctAnswer) {
    if (typeof ans === 'string') {
      const a = ans.trim().toLowerCase();
      const b = q.correctAnswer.trim().toLowerCase();
      return a.length > 0 && a === b ? 1 : 0;
    }
  }

  return 0;
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 3) return 0;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den === 0) return 0;
  return num / den;
}

export const AdminItemAnalysis: React.FC<AdminItemAnalysisProps> = ({
  settings,
  classrooms,
  students,
  exams,
  questions,
  sessions,
}) => {
  const defaultExamId =
    exams.find((ex) => sessions.some((s) => s.examId === ex.id && s.status === 'submitted'))?.id ??
    exams[0]?.id ??
    '';

  const [selectedExamId, setSelectedExamId] = useState<string>(defaultExamId);
  const [classFilter, setClassFilter] = useState<string>('all');
  const [includeLocked, setIncludeLocked] = useState<boolean>(false);
  const [decisionFilter, setDecisionFilter] = useState<'all' | QualityDecision>('all');
  const [inspectRow, setInspectRow] = useState<ItemAnalysisRow | null>(null);
  const [showPrintReport, setShowPrintReport] = useState<boolean>(false);
  const [teacherName, setTeacherName] = useState<string>('Guru Mata Pelajaran');

  const selectedExam = useMemo(
    () => exams.find((e) => e.id === selectedExamId) ?? null,
    [exams, selectedExamId]
  );

  const analyzedSessions = useMemo(() => {
    if (!selectedExam) return [];
    const stuClassMap = new Map(students.map((s) => [s.id, s.classId]));
    return sessions
      .filter((s) => {
        if (s.examId !== selectedExam.id) return false;
        if (s.status === 'submitted') {
          // ok
        } else if (includeLocked && s.status === 'locked') {
          // ok
        } else {
          return false;
        }
        if (classFilter !== 'all') {
          const cid = stuClassMap.get(s.studentId);
          if (cid !== classFilter) return false;
        }
        return true;
      })
      .sort((a, b) => b.percentage - a.percentage);
  }, [selectedExam, sessions, students, classFilter, includeLocked]);

  const analysisRows = useMemo<ItemAnalysisRow[]>(() => {
    if (!selectedExam) return [];
    const qMap = new Map(questions.map((q) => [q.id, q]));
    const n = analyzedSessions.length;
    const totalScores = analyzedSessions.map((s) => s.percentage);

    // Kelley 27% rule for N >= 4, or 1 top vs 1 bottom for N >= 2
    const groupSize = n >= 4 ? Math.max(1, Math.round(n * 0.27)) : n >= 2 ? 1 : 0;
    const upperGroup = groupSize > 0 ? analyzedSessions.slice(0, groupSize) : [];
    const lowerGroup = groupSize > 0 ? analyzedSessions.slice(n - groupSize) : [];

    return selectedExam.questionIds
      .map((qId, idx) => {
        const q = qMap.get(qId);
        if (!q) return null;

        const ratios = analyzedSessions.map((sess) => computeQuestionRatio(q, sess));
        const p = n > 0 ? ratios.reduce((a, b) => a + b, 0) / n : 0;
        const meanScore = p * q.points;

        const difficultyLabel: ItemAnalysisRow['difficultyLabel'] =
          p > 0.7 ? 'Mudah' : p >= 0.3 ? 'Sedang' : 'Sukar';

        const upperMean =
          upperGroup.length > 0
            ? upperGroup.reduce((sum, s) => sum + computeQuestionRatio(q, s), 0) /
              upperGroup.length
            : 0;
        const lowerMean =
          lowerGroup.length > 0
            ? lowerGroup.reduce((sum, s) => sum + computeQuestionRatio(q, s), 0) /
              lowerGroup.length
            : 0;
        const d = groupSize > 0 ? upperMean - lowerMean : 0;

        let discriminationLabel: ItemAnalysisRow['discriminationLabel'] = 'Belum Cukup';
        if (groupSize > 0) {
          if (d >= 0.4) discriminationLabel = 'Sangat Baik';
          else if (d >= 0.3) discriminationLabel = 'Baik';
          else if (d >= 0.2) discriminationLabel = 'Cukup';
          else if (d >= 0) discriminationLabel = 'Jelek';
          else discriminationLabel = 'Sangat Jelek';
        }

        const validityR = pearsonCorrelation(ratios, totalScores);

        let decision: QualityDecision = 'Belum Cukup Data';
        let recommendation =
          'Minimal dibutuhkan 2 peserta selesai ujian untuk menghitung daya pembeda soal.';

        if (groupSize > 0) {
          if (d < 0.2) {
            decision = 'Tidak Dapat Digunakan';
            recommendation =
              d < 0
                ? 'Daya pembeda negatif: siswa berkemampuan rendah lebih sering menjawab benar daripada siswa berkemampuan tinggi. Periksa kunci jawaban atau ganti butir soal.'
                : 'Daya pembeda terlalu rendah (D < 0,20): soal tidak mampu membedakan siswa yang menguasai materi dan yang belum. Disarankan dibuang atau diganti.';
          } else if (d < 0.3 || p > 0.85 || p < 0.15) {
            decision = 'Perlu Revisi';
            if (p > 0.85) {
              recommendation =
                'Soal terlalu mudah (P > 0,85) meskipun cukup membedakan. Pertajam pengecoh agar tingkat kesukaran seimbang.';
            } else if (p < 0.15) {
              recommendation =
                'Soal terlalu sukar (P < 0,15). Periksa kejelasan redaksi pertanyaan atau tingkat kesulitan materi.';
            } else {
              recommendation =
                'Daya pembeda kategori cukup (0,20 - 0,29). Soal masih dapat dipakai setelah merevisi pengecoh atau redaksi kalimat.';
            }
          } else {
            decision = 'Layak Digunakan';
            recommendation =
              'Soal memiliki daya pembeda baik hingga sangat baik serta tingkat kesukaran proporsional. Layak disimpan di bank soal.';
          }
        }

        // Distractor distribution for pilihan_ganda / pilihan_ganda_kompleks
        const optionDistribution: OptionDistItem[] =
          (q.type === 'pilihan_ganda' || q.type === 'pilihan_ganda_kompleks') && q.options
            ? q.options.map((opt) => {
                let count = 0;
                for (const sess of analyzedSessions) {
                  const ans = sess.answers?.[q.id];
                  if (q.type === 'pilihan_ganda' && ans === opt.key) count++;
                  if (
                    q.type === 'pilihan_ganda_kompleks' &&
                    Array.isArray(ans) &&
                    ans.includes(opt.key)
                  ) {
                    count++;
                  }
                }
                const isCorrect =
                  q.type === 'pilihan_ganda'
                    ? opt.key === q.correctOption
                    : Boolean(q.correctOptions?.includes(opt.key));
                return {
                  key: opt.key,
                  text: opt.text || `[Media ${opt.key}]`,
                  count,
                  pct: n > 0 ? Math.round((count / n) * 100) : 0,
                  isCorrect,
                };
              })
            : [];

        return {
          number: idx + 1,
          question: q,
          sampleSize: n,
          meanScore,
          difficultyIndex: p,
          difficultyLabel,
          discriminationIndex: d,
          discriminationLabel,
          upperMean,
          lowerMean,
          validityR,
          decision,
          recommendation,
          optionDistribution,
        };
      })
      .filter((row): row is ItemAnalysisRow => row !== null);
  }, [selectedExam, questions, analyzedSessions]);

  const summary = useMemo(() => {
    return {
      total: analysisRows.length,
      usable: analysisRows.filter((r) => r.decision === 'Layak Digunakan').length,
      revise: analysisRows.filter((r) => r.decision === 'Perlu Revisi').length,
      unusable: analysisRows.filter((r) => r.decision === 'Tidak Dapat Digunakan').length,
    };
  }, [analysisRows]);

  const filteredRows = useMemo(() => {
    if (decisionFilter === 'all') return analysisRows;
    return analysisRows.filter((r) => r.decision === decisionFilter);
  }, [analysisRows, decisionFilter]);

  const classLabel =
    classFilter === 'all'
      ? 'Semua Kelas Peserta'
      : `Kelas ${classrooms.find((c) => c.id === classFilter)?.name ?? '-'}`;

  if (showPrintReport) {
    return (
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 shadow-xs rounded-2xl p-4">
          <div className="text-sm font-semibold text-slate-900">
            Pratinjau Laporan Analisis Kualitas Butir Soal ({analysisRows.length} Butir)
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowPrintReport(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Laporan Sekarang</span>
            </button>
          </div>
        </div>

        {/* Official A4 Printable Report */}
        <div className="bg-white text-slate-900 border border-slate-200 rounded-2xl p-8 print-only-area space-y-6">
          <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
            <h2 className="text-xl font-bold uppercase text-slate-900">{settings.schoolName}</h2>
            <div className="text-xs font-mono text-slate-700">
              NPSN: {settings.npsn} · {settings.address}
            </div>
            <div className="text-sm font-bold uppercase text-slate-900 pt-2">
              LAPORAN ANALISIS KUALITAS BUTIR SOAL (TINGKAT KESUKARAN & DAYA PEMBEDA)
            </div>
            <div className="text-xs text-slate-700">
              TAHUN AJARAN {settings.academicYear}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs border border-slate-300 rounded-lg p-3 bg-slate-50">
            <div>
              <span className="text-slate-600">Paket Ujian:</span>{' '}
              <span className="font-bold">{selectedExam?.title ?? '-'}</span>
            </div>
            <div>
              <span className="text-slate-600">Mata Pelajaran:</span>{' '}
              <span className="font-bold">{selectedExam?.subject ?? '-'}</span>
            </div>
            <div>
              <span className="text-slate-600">Kelompok Kelas:</span>{' '}
              <span className="font-semibold">{classLabel}</span>
            </div>
            <div>
              <span className="text-slate-600">Jumlah Peserta Dianalisis:</span>{' '}
              <span className="font-mono font-bold">{analyzedSessions.length} siswa</span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 text-xs text-center">
            <div className="border border-slate-300 rounded-lg p-2.5">
              <div className="text-slate-600">Total Soal</div>
              <div className="text-lg font-mono font-bold text-slate-900">{summary.total}</div>
            </div>
            <div className="border border-emerald-300 bg-emerald-50 rounded-lg p-2.5">
              <div className="text-emerald-800">Layak Digunakan</div>
              <div className="text-lg font-mono font-bold text-emerald-700">{summary.usable}</div>
            </div>
            <div className="border border-amber-300 bg-amber-50 rounded-lg p-2.5">
              <div className="text-amber-800">Perlu Revisi</div>
              <div className="text-lg font-mono font-bold text-amber-700">{summary.revise}</div>
            </div>
            <div className="border border-rose-300 bg-rose-50 rounded-lg p-2.5">
              <div className="text-rose-800">Tidak Dapat Digunakan</div>
              <div className="text-lg font-mono font-bold text-rose-700">{summary.unusable}</div>
            </div>
          </div>

          <table className="w-full text-xs border-collapse border border-slate-400">
            <thead>
              <tr className="bg-slate-100 text-left text-slate-900">
                <th className="border border-slate-400 py-2 px-2.5 w-10 text-center">No</th>
                <th className="border border-slate-400 py-2 px-2.5">Ringkasan Butir Soal</th>
                <th className="border border-slate-400 py-2 px-2.5 w-24">Tipe</th>
                <th className="border border-slate-400 py-2 px-2.5 text-right w-20">Kesukaran (P)</th>
                <th className="border border-slate-400 py-2 px-2.5 text-right w-24">Daya Pembeda (D)</th>
                <th className="border border-slate-400 py-2 px-2.5 text-right w-16">Validitas (r)</th>
                <th className="border border-slate-400 py-2 px-2.5 w-36">Keputusan Kualitas</th>
              </tr>
            </thead>
            <tbody>
              {analysisRows.map((row) => (
                <tr key={row.question.id}>
                  <td className="border border-slate-400 py-2 px-2.5 text-center font-mono">
                    {row.number}
                  </td>
                  <td className="border border-slate-400 py-2 px-2.5 max-w-xs">
                    <div className="line-clamp-2">{row.question.prompt}</div>
                  </td>
                  <td className="border border-slate-400 py-2 px-2.5">
                    {QUESTION_TYPE_LABELS[row.question.type]}
                  </td>
                  <td className="border border-slate-400 py-2 px-2.5 text-right font-mono">
                    {row.difficultyIndex.toFixed(2)} ({row.difficultyLabel})
                  </td>
                  <td className="border border-slate-400 py-2 px-2.5 text-right font-mono">
                    {row.discriminationIndex >= 0 ? '+' : ''}
                    {row.discriminationIndex.toFixed(2)} ({row.discriminationLabel})
                  </td>
                  <td className="border border-slate-400 py-2 px-2.5 text-right font-mono">
                    {row.validityR.toFixed(2)}
                  </td>
                  <td className="border border-slate-400 py-2 px-2.5 font-semibold">
                    {row.decision}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="text-[11px] text-slate-700 border border-slate-300 rounded-lg p-3 space-y-1">
            <div className="font-bold text-slate-900">Keterangan Kriteria Evaluasi Butir Soal:</div>
            <div>
              • Tingkat Kesukaran (P): &lt; 0,30 Sukar | 0,30 - 0,70 Sedang (Ideal) | &gt; 0,70 Mudah.
            </div>
            <div>
              • Daya Pembeda (D Kelompok Atas vs Bawah): ≥ 0,40 Sangat Baik | 0,30 - 0,39 Baik |
              0,20 - 0,29 Cukup (Revisi) | &lt; 0,20 Jelek / Negatif (Tidak Dapat Digunakan).
            </div>
          </div>

          <div className="flex flex-col sm:flex-row justify-between gap-8 pt-6 text-xs">
            <div>
              <div>Guru Mata Pelajaran,</div>
              <div className="mt-14 font-bold underline">{teacherName}</div>
              <div className="font-mono">NIP. -</div>
            </div>
            <div>
              <div>Waibakul, {new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}</div>
              <div>Mengetahui, Kepala Sekolah</div>
              <div className="mt-11 font-bold underline">{settings.principalName}</div>
              <div className="font-mono">NIP. {settings.principalNip}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Analisis Kualitas Butir Soal</h1>
          <p className="mt-1 text-sm text-slate-600">
            Evaluasi tingkat kesukaran, daya pembeda kelompok atas-bawah, dan validitas untuk
            menentukan soal yang layak digunakan atau harus diganti.
          </p>
        </div>

        <button
          type="button"
          disabled={!selectedExam || analysisRows.length === 0}
          onClick={() => setShowPrintReport(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta self-start disabled:opacity-50 whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          <span>Pratinjau & Cetak Laporan</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 shadow-xs rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Paket Ujian</label>
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
          >
            {exams.length === 0 ? (
              <option value="">Belum ada paket ujian</option>
            ) : (
              exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Filter Kelas</label>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
          >
            <option value="all">Semua Kelas ({analyzedSessions.length} sesi)</option>
            {classrooms
              .filter((c) => !selectedExam || selectedExam.classIds.includes(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.name}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Filter Kelayakan Soal
          </label>
          <select
            value={decisionFilter}
            onChange={(e) => setDecisionFilter(e.target.value as 'all' | QualityDecision)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
          >
            <option value="all">Semua Status ({analysisRows.length})</option>
            <option value="Layak Digunakan">Layak Digunakan ({summary.usable})</option>
            <option value="Perlu Revisi">Perlu Revisi ({summary.revise})</option>
            <option value="Tidak Dapat Digunakan">
              Tidak Dapat Digunakan ({summary.unusable})
            </option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-700">
            Nama Guru Mapel (Untuk Cetak)
          </label>
          <input
            type="text"
            value={teacherName}
            onChange={(e) => setTeacherName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeLocked}
              onChange={(e) => setIncludeLocked(e.target.checked)}
              className="accent-[#007BFF]"
            />
            <span>Sertakan sesi yang sedang terkunci dalam perhitungan</span>
          </label>
          <div className="text-xs font-mono text-slate-500">
            Sampel Dianalisis: <span className="font-bold text-[#31679B]">{analyzedSessions.length}</span> peserta selesai
          </div>
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 shadow-xs rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Soal Dianalisis</span>
            <BarChart3 className="w-4 h-4 text-[#007BFF]" />
          </div>
          <div className="mt-2.5 text-3xl font-bold font-mono tabular-nums text-slate-900">
            {summary.total}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono">
            Dari {analyzedSessions.length} peserta ujian
          </div>
        </div>

        <div className="bg-white border border-emerald-200 shadow-xs rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-700">
            <span>Layak Digunakan</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2.5 text-3xl font-bold font-mono tabular-nums text-emerald-700">
            {summary.usable}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            Daya pembeda baik (D ≥ 0,30) & proporsional
          </div>
        </div>

        <div className="bg-white border border-amber-200 shadow-xs rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-amber-700">
            <span>Perlu Revisi</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2.5 text-3xl font-bold font-mono tabular-nums text-amber-700">
            {summary.revise}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            D cukup (0,20 - 0,29) atau terlalu mudah/sukar
          </div>
        </div>

        <div className="bg-white border border-rose-200 shadow-xs rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-rose-700">
            <span>Tidak Dapat Digunakan</span>
            <XCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2.5 text-3xl font-bold font-mono tabular-nums text-rose-700">
            {summary.unusable}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            D &lt; 0,20 atau negatif — sebaiknya diganti
          </div>
        </div>
      </div>

      {/* Main Psychometric Table */}
      <div className="bg-white border border-slate-200 shadow-xs rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#31679B] text-left text-xs font-semibold text-white">
              <tr>
                <th className="py-3.5 px-4 w-12 text-center">No</th>
                <th className="py-3.5 px-4">Butir Soal & Tipe</th>
                <th className="py-3.5 px-4 text-right">Rata² Skor</th>
                <th className="py-3.5 px-4 text-right">Kesukaran (P)</th>
                <th className="py-3.5 px-4 text-right">Daya Pembeda (D)</th>
                <th className="py-3.5 px-4 text-right">Validitas (r)</th>
                <th className="py-3.5 px-4">Keputusan Kualitas</th>
                <th className="py-3.5 px-4 text-right">Rincian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    Tidak ada butir soal pada paket ujian atau filter yang dipilih.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const decisionStyles =
                    row.decision === 'Layak Digunakan'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : row.decision === 'Perlu Revisi'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : row.decision === 'Tidak Dapat Digunakan'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200';

                  return (
                    <tr key={row.question.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4 text-center font-mono font-bold text-[#31679B]">
                        {row.number}
                      </td>
                      <td className="py-3.5 px-4 max-w-sm">
                        <div className="text-xs font-semibold text-[#31679B]">
                          {QUESTION_TYPE_LABELS[row.question.type]} · {row.question.subject}
                        </div>
                        <div className="text-sm text-slate-900 line-clamp-2 mt-0.5">
                          {row.question.prompt}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">
                        {row.meanScore.toFixed(1)}
                        <span className="text-xs text-slate-400">/{row.question.points}</span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900">
                          {row.difficultyIndex.toFixed(2)}
                        </div>
                        <div className="text-xs text-slate-500">{row.difficultyLabel}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        <div
                          className={`font-bold ${
                            row.discriminationIndex >= 0.3
                              ? 'text-emerald-700'
                              : row.discriminationIndex >= 0.2
                                ? 'text-amber-700'
                                : 'text-rose-600'
                          }`}
                        >
                          {row.discriminationIndex >= 0 ? '+' : ''}
                          {row.discriminationIndex.toFixed(2)}
                        </div>
                        <div className="text-xs text-slate-500">{row.discriminationLabel}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.validityR.toFixed(2)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap ${decisionStyles}`}
                        >
                          {row.decision}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectRow(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Detail</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Item Detail & Distractor Analysis Modal */}
      {inspectRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="bg-white border border-slate-200 shadow-2xl rounded-2xl max-w-2xl w-full p-6 space-y-4 my-8">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <div className="text-xs font-mono font-semibold text-[#31679B]">
                  Soal No. {inspectRow.number} · {QUESTION_TYPE_LABELS[inspectRow.question.type]}
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  Rincian Analisis & Rekomendasi Butir Soal
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Tutup
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-900 whitespace-pre-line">
              {inspectRow.question.prompt}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="border border-slate-200 rounded-xl p-3">
                <div className="text-slate-500">Kelompok Atas</div>
                <div className="mt-1 text-base font-mono font-bold text-[#007BFF]">
                  {Math.round(inspectRow.upperMean * 100)}%
                </div>
              </div>
              <div className="border border-slate-200 rounded-xl p-3">
                <div className="text-slate-500">Kelompok Bawah</div>
                <div className="mt-1 text-base font-mono font-bold text-slate-700">
                  {Math.round(inspectRow.lowerMean * 100)}%
                </div>
              </div>
              <div className="border border-slate-200 rounded-xl p-3">
                <div className="text-slate-500">Daya Pembeda (D)</div>
                <div className="mt-1 text-base font-mono font-bold text-slate-900">
                  {inspectRow.discriminationIndex >= 0 ? '+' : ''}
                  {inspectRow.discriminationIndex.toFixed(2)}
                </div>
              </div>
              <div className="border border-slate-200 rounded-xl p-3">
                <div className="text-slate-500">Validitas (r)</div>
                <div className="mt-1 text-base font-mono font-bold text-slate-900">
                  {inspectRow.validityR.toFixed(2)}
                </div>
              </div>
            </div>

            {inspectRow.optionDistribution.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-800">
                  Distribusi Jawaban & Efektivitas Pengecoh:
                </div>
                <div className="space-y-2">
                  {inspectRow.optionDistribution.map((opt) => (
                    <div
                      key={opt.key}
                      className={`rounded-xl border p-3 text-xs ${
                        opt.isCorrect
                          ? 'border-emerald-200 bg-emerald-50/70'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-semibold text-slate-900">
                          {opt.key}. {opt.text}{' '}
                          {opt.isCorrect && (
                            <span className="text-emerald-700 font-bold">(Kunci Jawaban)</span>
                          )}
                        </span>
                        <span className="font-mono font-bold text-slate-700 shrink-0">
                          {opt.count} siswa ({opt.pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            opt.isCorrect ? 'bg-emerald-600' : 'bg-[#31679B]'
                          }`}
                          style={{ width: `${opt.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div
              className={`rounded-xl border p-4 text-xs leading-relaxed ${
                inspectRow.decision === 'Layak Digunakan'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : inspectRow.decision === 'Perlu Revisi'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : inspectRow.decision === 'Tidak Dapat Digunakan'
                      ? 'border-rose-200 bg-rose-50 text-rose-900'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <div className="font-bold mb-1">Kesimpulan: {inspectRow.decision}</div>
              <div>{inspectRow.recommendation}</div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="px-5 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
