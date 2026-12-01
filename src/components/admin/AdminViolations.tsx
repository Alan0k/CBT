import React, { useEffect, useState } from 'react';
import { CheckCircle2, LockOpen, RefreshCw, ShieldAlert } from 'lucide-react';
import { api } from '../../lib/api';
import type { Classroom, Exam, ExamSession, Student, ViolationLog } from '../../types';

interface AdminViolationsProps {
  classrooms: Classroom[];
  students: Student[];
  exams: Exam[];
  sessions: ExamSession[];
  violations: ViolationLog[];
  onRefresh: () => Promise<void>;
}

const VIOLATION_TYPE_LABEL: Record<string, string> = {
  fullscreen_exit: 'Keluar Layar Penuh',
  tab_switch: 'Pindah Tab / Minimize',
  window_blur: 'Keluar Fokus Jendela',
  exit_attempt: 'Percobaan Keluar Aplikasi',
  restricted_key: 'Tombol Terlarang / Copy-Paste',
};

export const AdminViolations: React.FC<AdminViolationsProps> = ({
  classrooms,
  students,
  exams,
  sessions,
  violations,
  onRefresh,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void onRefresh();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [onRefresh]);

  const lockedSessions = sessions.filter((s) => s.status === 'locked');

  const handleUnlock = async (sessionId: string, resetViolations: boolean) => {
    setBusyId(sessionId);
    try {
      await api.unlockSession(sessionId, resetViolations);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleForceSubmit = async (sessionId: string) => {
    setBusyId(sessionId);
    try {
      await api.forceSubmitSession(sessionId);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pengawasan & Pelanggaran Ujian</h1>
          <p className="mt-1 text-sm text-slate-600">
            Siswa yang keluar dari layar ujian otomatis terkunci. Buka kunci atau paksa selesai dari
            halaman ini.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onRefresh()}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 self-start shadow-xs"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#007BFF]" />
          <span>Segarkan Data</span>
        </button>
      </div>

      {/* Locked Student Sessions */}
      <section className="bg-white border border-slate-200 shadow-xs rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-600" />
            <span>Sesi Siswa Sedang Terkunci ({lockedSessions.length})</span>
          </h2>
        </div>

        {lockedSessions.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500">
            Tidak ada siswa yang sedang terkunci saat ini.
          </div>
        ) : (
          <div className="space-y-3">
            {lockedSessions.map((sess) => {
              const stu = students.find((s) => s.id === sess.studentId);
              const cls = classrooms.find((c) => c.id === stu?.classId);
              const ex = exams.find((e) => e.id === sess.examId);
              return (
                <div
                  key={sess.id}
                  className="border border-rose-200 bg-rose-50 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="font-bold text-slate-900">
                      {stu?.nama ?? 'Siswa'} ({cls?.name ?? '-'})
                    </div>
                    <div className="text-xs text-slate-700">
                      Ujian: {ex?.title ?? '-'} · Pelanggaran:{' '}
                      <span className="font-mono font-bold text-rose-600">
                        {sess.violationCount}x
                      </span>
                    </div>
                    {sess.lockReason && (
                      <div className="text-xs text-rose-700">{sess.lockReason}</div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === sess.id}
                      onClick={() => handleUnlock(sess.id, true)}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta disabled:opacity-50"
                    >
                      <LockOpen className="w-3.5 h-3.5" />
                      <span>Buka Kunci & Reset Hitungan</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === sess.id}
                      onClick={() => handleForceSubmit(sess.id)}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Paksa Selesai & Nilai</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Complete Violation Log Table */}
      <section className="bg-white border border-slate-200 shadow-xs rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">
            Riwayat Log Pelanggaran ({violations.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#31679B] text-left text-xs font-semibold text-white">
              <tr>
                <th className="py-3.5 px-5">Waktu</th>
                <th className="py-3.5 px-5">Siswa & Kelas</th>
                <th className="py-3.5 px-5">Ujian</th>
                <th className="py-3.5 px-5">Jenis Pelanggaran</th>
                <th className="py-3.5 px-5">Keterangan</th>
                <th className="py-3.5 px-5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {violations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    Belum ada pelanggaran yang tercatat.
                  </td>
                </tr>
              ) : (
                violations.map((v) => {
                  const stu = students.find((s) => s.id === v.studentId);
                  const cls = classrooms.find((c) => c.id === stu?.classId);
                  const ex = exams.find((e) => e.id === v.examId);
                  return (
                    <tr key={v.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {new Date(v.timestamp).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-slate-900">{stu?.nama ?? '-'}</div>
                        <div className="text-xs text-slate-500">{cls?.name ?? '-'}</div>
                      </td>
                      <td className="py-3.5 px-5 text-xs text-slate-700 max-w-xs truncate">
                        {ex?.title ?? '-'}
                      </td>
                      <td className="py-3.5 px-5 text-xs font-semibold text-slate-800">
                        {VIOLATION_TYPE_LABEL[v.type] ?? v.type}
                      </td>
                      <td className="py-3.5 px-5 text-xs text-slate-600">{v.description}</td>
                      <td className="py-3.5 px-5 text-xs font-medium">
                        {v.resolved ? (
                          <span className="text-emerald-700 font-semibold">Selesai Ditangani</span>
                        ) : (
                          <span className="text-rose-600 font-semibold">Aktif</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
