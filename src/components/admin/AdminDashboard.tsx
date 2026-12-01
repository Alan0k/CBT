import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileSpreadsheet,
  KeyRound,
  Printer,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { AdminBootstrapResponse } from '../../lib/api';

export type AdminSection =
  | 'dashboard'
  | 'students'
  | 'questions'
  | 'excel'
  | 'documents'
  | 'scores'
  | 'analysis'
  | 'violations'
  | 'reset'
  | 'gas'
  | 'settings';

interface AdminDashboardProps {
  data: AdminBootstrapResponse;
  onNavigate: (section: AdminSection) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ data, onNavigate }) => {
  const { settings, classrooms, students, questions, exams, sessions, violations } = data;
  const activeExams = exams.filter((e) => e.status === 'aktif');
  const lockedSessions = sessions.filter((s) => s.status === 'locked');
  const unresolvedViolations = violations.filter((v) => !v.resolved);
  const submittedSessions = sessions.filter((s) => s.status === 'submitted');

  const avgScore =
    submittedSessions.length > 0
      ? Math.round(
          (submittedSessions.reduce((acc, s) => acc + s.percentage, 0) / submittedSessions.length) *
            10
        ) / 10
      : 0;

  return (
    <div className="space-y-8">
      {/* Official School Identity Banner */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 neon-card-accent">
        <div>
          <div className="text-xs font-mono font-semibold text-[#31679B]">
            NPSN {settings.npsn} · Tahun Ajaran {settings.academicYear}
          </div>
          <h1 className="mt-1.5 text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
            {settings.schoolName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{settings.address}</p>
        </div>
        <div className="lg:text-right border-t lg:border-t-0 lg:border-l border-slate-200 pt-4 lg:pt-0 lg:pl-8 shrink-0">
          <div className="text-xs text-slate-500">Kepala Sekolah</div>
          <div className="mt-0.5 text-base font-semibold text-slate-900">
            {settings.principalName}
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            NIP. {settings.principalNip}
          </div>
        </div>
      </section>

      {/* Key Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('students')}
          className="text-left bg-white border border-slate-200 shadow-xs rounded-2xl p-5 hover:border-[#007BFF] transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Siswa & Kelas</span>
            <Users className="w-4 h-4 text-[#007BFF]" />
          </div>
          <div className="mt-3 text-3xl font-bold font-mono tabular-nums text-slate-900">
            {students.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Tersebar di {classrooms.length} rombongan belajar
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('questions')}
          className="text-left bg-white border border-slate-200 shadow-xs rounded-2xl p-5 hover:border-[#007BFF] transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Bank Soal & Ujian Aktif</span>
            <BookOpen className="w-4 h-4 text-[#007BFF]" />
          </div>
          <div className="mt-3 text-3xl font-bold font-mono tabular-nums text-slate-900">
            {questions.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {activeExams.length} paket ujian sedang aktif
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('scores')}
          className="text-left bg-white border border-slate-200 shadow-xs rounded-2xl p-5 hover:border-[#007BFF] transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Rata-Rata Nilai Ujian</span>
            <ClipboardCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-3 text-3xl font-bold font-mono tabular-nums text-slate-900">
            {avgScore}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Dari {submittedSessions.length} pengumpulan selesai
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('violations')}
          className="text-left bg-white border border-slate-200 shadow-xs rounded-2xl p-5 hover:border-[#007BFF] transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pelanggaran & Kunci Sesi</span>
            <ShieldAlert
              className={`w-4 h-4 ${
                lockedSessions.length > 0 ? 'text-rose-600' : 'text-slate-400'
              }`}
            />
          </div>
          <div
            className={`mt-3 text-3xl font-bold font-mono tabular-nums ${
              lockedSessions.length > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {unresolvedViolations.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {lockedSessions.length} sesi siswa sedang terkunci
          </div>
        </button>
      </section>

      {/* Active Exams & Recent Violations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 shadow-xs rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Jadwal Ujian Aktif & Token</h2>
            <button
              type="button"
              onClick={() => onNavigate('questions')}
              className="text-xs font-semibold text-[#007BFF] hover:underline"
            >
              Kelola Ujian
            </button>
          </div>

          {activeExams.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Belum ada ujian berstatus aktif. Buat atau aktifkan ujian di menu Kelola Soal.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {activeExams.map((exam) => {
                const targetClassNames = exam.classIds
                  .map((cId) => classrooms.find((c) => c.id === cId)?.name)
                  .filter(Boolean)
                  .join(', ');
                const inProg = sessions.filter(
                  (s) => s.examId === exam.id && s.status === 'in_progress'
                ).length;
                const locked = sessions.filter(
                  (s) => s.examId === exam.id && s.status === 'locked'
                ).length;
                const done = sessions.filter(
                  (s) => s.examId === exam.id && s.status === 'submitted'
                ).length;

                return (
                  <div key={exam.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="font-semibold text-slate-900">{exam.title}</div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {exam.subject} · Kelas: {targetClassNames} · {exam.durationMinutes} menit
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 font-mono text-xs font-bold text-[#235280] shrink-0">
                        <KeyRound className="w-3.5 h-3.5 text-[#007BFF]" />
                        <span>{exam.requireToken ? exam.token : 'TANPA TOKEN'}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-500">
                      <span>Mengerjakan: {inProg}</span>
                      <span>Terkunci: {locked}</span>
                      <span>Selesai: {done}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 shadow-xs rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Aksi Cepat Proktor</h2>
            <div className="mt-3 grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => onNavigate('excel')}
                className="flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:border-[#007BFF] hover:bg-blue-50/40 text-sm font-medium text-slate-800 transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>Import / Export Soal Template Excel</span>
                </span>
                <span className="text-xs font-semibold text-[#007BFF]">Buka</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:border-[#007BFF] hover:bg-blue-50/40 text-sm font-medium text-slate-800 transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Printer className="w-4 h-4 text-[#007BFF]" />
                  <span>Cetak Kartu, Daftar Hadir & Berita Acara</span>
                </span>
                <span className="text-xs font-semibold text-[#007BFF]">Buka</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('analysis')}
                className="flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:border-[#007BFF] hover:bg-blue-50/40 text-sm font-medium text-slate-800 transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <BarChart3 className="w-4 h-4 text-emerald-600" />
                  <span>Analisis Kualitas & Daya Pembeda Soal</span>
                </span>
                <span className="text-xs font-semibold text-[#007BFF]">Buka</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('violations')}
                className="flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:border-[#007BFF] hover:bg-blue-50/40 text-sm font-medium text-slate-800 transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Pantau Pelanggaran & Buka Kunci Siswa</span>
                </span>
                <span className="text-xs font-semibold text-[#007BFF]">Buka</span>
              </button>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-sm font-bold text-slate-900">Pelanggaran Terbaru</h3>
            {violations.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">Belum ada catatan pelanggaran.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {violations.slice(0, 4).map((v) => {
                  const stu = students.find((s) => s.id === v.studentId);
                  return (
                    <li
                      key={v.id}
                      className="text-xs border border-slate-200 rounded-xl p-3 bg-slate-50"
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-900">
                        <span>{stu?.nama ?? 'Siswa'}</span>
                        <span className="font-mono text-slate-500">
                          {new Date(v.timestamp).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="mt-1 text-slate-600">{v.description}</div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
