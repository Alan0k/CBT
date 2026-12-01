import React, { useState } from 'react';
import { Award, CheckSquare, FileSpreadsheet, Printer } from 'lucide-react';
import { api } from '../../lib/api';
import { exportScoresToExcel } from '../../lib/excel';
import type {
  Classroom,
  Exam,
  ExamSession,
  Question,
  SchoolSettings,
  Student,
} from '../../types';

interface AdminScoresProps {
  settings: SchoolSettings;
  classrooms: Classroom[];
  students: Student[];
  exams: Exam[];
  questions: Question[];
  sessions: ExamSession[];
  onRefresh: () => Promise<void>;
}

export const AdminScores: React.FC<AdminScoresProps> = ({
  settings,
  classrooms,
  students,
  exams,
  questions,
  sessions,
  onRefresh,
}) => {
  const [examFilter, setExamFilter] = useState<string>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'highest' | 'lowest' | 'violations'>('highest');
  const [violationOnly, setViolationOnly] = useState(false);

  // Essay / Manual Grading Modal
  const [inspectSession, setInspectSession] = useState<ExamSession | null>(null);
  const [manualScoresDraft, setManualScoresDraft] = useState<Record<string, number>>({});
  const [savingGrade, setSavingGrade] = useState(false);

  // Print Official Report view
  const [showPrintReport, setShowPrintReport] = useState(false);

  const enrichedRows = sessions
    .map((sess) => {
      const stu = students.find((s) => s.id === sess.studentId);
      const cls = classrooms.find((c) => c.id === stu?.classId);
      const ex = exams.find((e) => e.id === sess.examId);
      return {
        session: sess,
        student: stu,
        classroom: cls,
        exam: ex,
      };
    })
    .filter((row) => {
      if (!row.student || !row.exam) return false;
      if (examFilter !== 'all' && row.exam.id !== examFilter) return false;
      if (classFilter !== 'all' && row.student.classId !== classFilter) return false;
      if (violationOnly && row.session.violationCount === 0) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'highest') return b.session.percentage - a.session.percentage;
      if (sortBy === 'lowest') return a.session.percentage - b.session.percentage;
      return b.session.violationCount - a.session.violationCount;
    });

  const highestScore =
    enrichedRows.length > 0
      ? Math.max(...enrichedRows.map((r) => r.session.percentage))
      : 0;
  const totalWithViolations = enrichedRows.filter((r) => r.session.violationCount > 0).length;

  const openInspect = (sess: ExamSession) => {
    setInspectSession(sess);
    setManualScoresDraft(sess.manualScores || {});
  };

  const handleSaveManualGrades = async () => {
    if (!inspectSession) return;
    setSavingGrade(true);
    try {
      await api.gradeSession(inspectSession.id, manualScoresDraft);
      setInspectSession(null);
      await onRefresh();
    } finally {
      setSavingGrade(false);
    }
  };

  const handleExportExcel = () => {
    const classLabel =
      classFilter === 'all'
        ? 'Semua Kelas'
        : `Kelas ${classrooms.find((c) => c.id === classFilter)?.name ?? ''}`;
    exportScoresToExcel(
      enrichedRows.map((r) => ({
        nisn: r.student!.nisn,
        nama: r.student!.nama,
        kelas: r.classroom?.name ?? '-',
        ujian: r.exam!.title,
        skor: r.session.score,
        skorMaks: r.session.maxScore,
        nilaiAkhir: r.session.percentage,
        pelanggaran: r.session.violationCount,
        status:
          r.session.status === 'submitted'
            ? 'Selesai'
            : r.session.status === 'locked'
              ? 'Terkunci'
              : 'Berlangsung',
      })),
      settings,
      classLabel
    );
  };

  if (showPrintReport) {
    return (
      <div className="space-y-6">
        <div className="no-print flex items-center justify-between bg-white border border-slate-200 shadow-xs rounded-2xl p-4">
          <div className="text-sm font-semibold text-slate-900">
            Pratinjau Laporan Resmi Nilai Ujian ({enrichedRows.length} Baris)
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
              <span>Cetak Laporan</span>
            </button>
          </div>
        </div>

        {/* White paper print area */}
        <div className="bg-white text-slate-900 border border-slate-300 rounded-2xl p-8 print-only-area space-y-6">
          <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
            <h2 className="text-xl font-bold uppercase text-slate-900">{settings.schoolName}</h2>
            <div className="text-xs font-mono text-slate-700">
              NPSN: {settings.npsn} · {settings.address}
            </div>
            <div className="text-sm font-semibold text-slate-900 pt-2">
              REKAPITULASI NILAI UJIAN BERBASIS KOMPUTER (CBT) — TAHUN AJARAN {settings.academicYear}
            </div>
          </div>

          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 text-left">
                <th className="border border-slate-300 py-2 px-3">No</th>
                <th className="border border-slate-300 py-2 px-3">NISN</th>
                <th className="border border-slate-300 py-2 px-3">Nama Siswa</th>
                <th className="border border-slate-300 py-2 px-3">Kelas</th>
                <th className="border border-slate-300 py-2 px-3">Ujian</th>
                <th className="border border-slate-300 py-2 px-3 text-right">Pelanggaran</th>
                <th className="border border-slate-300 py-2 px-3 text-right">Nilai</th>
              </tr>
            </thead>
            <tbody>
              {enrichedRows.map((r, i) => (
                <tr key={r.session.id}>
                  <td className="border border-slate-300 py-2 px-3 font-mono">{i + 1}</td>
                  <td className="border border-slate-300 py-2 px-3 font-mono">{r.student!.nisn}</td>
                  <td className="border border-slate-300 py-2 px-3">{r.student!.nama}</td>
                  <td className="border border-slate-300 py-2 px-3">{r.classroom?.name}</td>
                  <td className="border border-slate-300 py-2 px-3">{r.exam!.title}</td>
                  <td className="border border-slate-300 py-2 px-3 text-right font-mono">
                    {r.session.violationCount}x
                  </td>
                  <td className="border border-slate-300 py-2 px-3 text-right font-mono font-bold">
                    {r.session.percentage}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex justify-end pt-6">
            <div className="text-xs text-slate-800 w-64">
              <div>Waibakul, {new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}</div>
              <div>Mengetahui, Kepala Sekolah</div>
              <div className="mt-14 font-bold underline">{settings.principalName}</div>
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
          <h1 className="text-2xl font-bold text-slate-900">Nilai Ujian & Rekapitulasi</h1>
          <p className="mt-1 text-sm text-slate-600">
            Saring berdasarkan kelas, urutkan nilai tertinggi, tinjau pelanggaran, dan koreksi esai.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPrintReport(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Laporan</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export Nilai (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Filters & Summary Strip */}
      <div className="bg-white border border-slate-200 shadow-xs rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
          >
            <option value="all">Semua Paket Ujian</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
          >
            <option value="all">Semua Kelas</option>
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                Kelas {c.name}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'highest' | 'lowest' | 'violations')}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
          >
            <option value="highest">Urutkan: Nilai Tertinggi</option>
            <option value="lowest">Urutkan: Nilai Terendah</option>
            <option value="violations">Urutkan: Pelanggaran Terbanyak</option>
          </select>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={violationOnly}
              onChange={(e) => setViolationOnly(e.target.checked)}
              className="accent-[#007BFF]"
            />
            <span>Hanya yang Memiliki Pelanggaran</span>
          </label>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-600">
          <span className="flex items-center gap-1.5 font-semibold text-[#31679B]">
            <Award className="w-4 h-4 text-amber-500" />
            Tertinggi: {highestScore}
          </span>
          <span aria-hidden="true">·</span>
          <span>Pelanggaran: {totalWithViolations} peserta</span>
        </div>
      </div>

      {/* Scores Table */}
      <div className="bg-white border border-slate-200 shadow-xs rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#31679B] text-left text-xs font-semibold text-white">
              <tr>
                <th className="py-3.5 px-5">Peserta</th>
                <th className="py-3.5 px-5">Kelas</th>
                <th className="py-3.5 px-5">Ujian</th>
                <th className="py-3.5 px-5">Status</th>
                <th className="py-3.5 px-5 text-right">Pelanggaran</th>
                <th className="py-3.5 px-5 text-right">Nilai (0-100)</th>
                <th className="py-3.5 px-5 text-right">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {enrichedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    Tidak ada data nilai ujian sesuai filter yang dipilih.
                  </td>
                </tr>
              ) : (
                enrichedRows.map((row) => (
                  <tr key={row.session.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-slate-900">{row.student!.nama}</div>
                      <div className="text-xs font-mono text-slate-500">{row.student!.nisn}</div>
                    </td>
                    <td className="py-3.5 px-5 text-slate-700">{row.classroom?.name ?? '-'}</td>
                    <td className="py-3.5 px-5 text-slate-700 max-w-xs truncate">
                      {row.exam!.title}
                    </td>
                    <td className="py-3.5 px-5 text-xs font-medium">
                      {row.session.status === 'submitted' ? (
                        <span className="text-emerald-700 font-semibold">Selesai</span>
                      ) : row.session.status === 'locked' ? (
                        <span className="text-rose-600 font-semibold">Terkunci</span>
                      ) : (
                        <span className="text-amber-700 font-semibold">Mengerjakan</span>
                      )}
                    </td>
                    <td
                      className={`py-3.5 px-5 text-right font-mono tabular-nums ${
                        row.session.violationCount > 0
                          ? 'text-rose-600 font-bold'
                          : 'text-slate-500'
                      }`}
                    >
                      {row.session.violationCount}x
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-bold tabular-nums text-[#007BFF]">
                      {row.session.percentage}
                      <span className="ml-1.5 text-xs font-normal text-slate-500">
                        ({row.session.score}/{row.session.maxScore})
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => openInspect(row.session)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>Koreksi</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Answer Inspection & Manual Essay Grading Modal */}
      {inspectSession && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="bg-white border border-slate-200 shadow-2xl rounded-2xl max-w-2xl w-full p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Detail Jawaban & Koreksi Skor</h3>
                <p className="text-xs text-slate-600">
                  {students.find((s) => s.id === inspectSession.studentId)?.nama} · Nilai saat ini:{' '}
                  <span className="text-[#007BFF] font-mono font-bold">
                    {inspectSession.percentage}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectSession(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Tutup
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto space-y-3 pr-1">
              {inspectSession.questionOrder.map((qId, idx) => {
                const q = questions.find((item) => item.id === qId);
                if (!q) return null;
                const given = inspectSession.answers[qId];
                const manualVal = manualScoresDraft[qId];
                return (
                  <div
                    key={qId}
                    className="border border-slate-200 bg-slate-50 rounded-xl p-4 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>
                        No. {idx + 1} · {q.type} (Maks {q.points} poin)
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="text-slate-600 font-normal">Skor Manual:</label>
                        <input
                          type="number"
                          min={0}
                          max={q.points}
                          value={manualVal ?? ''}
                          placeholder="Auto"
                          onChange={(e) => {
                            const val = e.target.value;
                            setManualScoresDraft((prev) => {
                              const next = { ...prev };
                              if (val === '') delete next[qId];
                              else next[qId] = Number(val);
                              return next;
                            });
                          }}
                          className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-[#007BFF] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="text-slate-700">{q.prompt}</div>
                    <div className="bg-white border border-slate-200 rounded-lg p-2.5 font-mono text-[#31679B] break-words">
                      Jawaban Siswa: {given !== undefined ? JSON.stringify(given) : '(Kosong)'}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setInspectSession(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingGrade}
                onClick={handleSaveManualGrades}
                className="px-5 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta disabled:opacity-50"
              >
                {savingGrade ? 'Menghitung Ulang...' : 'Simpan Koreksi & Hitung Ulang Nilai'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
