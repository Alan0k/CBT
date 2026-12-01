import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw, Trash2 } from 'lucide-react';
import { api, type AdminBootstrapResponse } from '../../lib/api';

interface AdminResetDataProps {
  data: AdminBootstrapResponse;
  onRefresh: () => Promise<void>;
}

type ResetTarget =
  | 'sessions'
  | 'violations'
  | 'exams'
  | 'questions'
  | 'students'
  | 'classrooms';

export const AdminResetData: React.FC<AdminResetDataProps> = ({ data, onRefresh }) => {
  const [selected, setSelected] = useState<ResetTarget[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const items: Array<{
    key: ResetTarget;
    label: string;
    description: string;
    count: number;
    unit: string;
  }> = [
    {
      key: 'sessions',
      label: 'Data Sesi & Nilai Ujian',
      description: 'Menghapus seluruh hasil pengerjaan ujian dan rekap nilai siswa.',
      count: data.sessions.length,
      unit: 'sesi',
    },
    {
      key: 'violations',
      label: 'Riwayat Pelanggaran Ujian',
      description:
        'Menghapus seluruh catatan pelanggaran dan membuka kunci sesi siswa yang masih aktif.',
      count: data.violations.length,
      unit: 'catatan',
    },
    {
      key: 'exams',
      label: 'Paket & Jadwal Ujian',
      description:
        'Menghapus seluruh jadwal/paket ujian yang dibuat (otomatis menghapus sesi & pelanggaran terkait).',
      count: data.exams.length,
      unit: 'paket',
    },
    {
      key: 'questions',
      label: 'Bank Soal',
      description: 'Menghapus seluruh butir soal dari semua mata pelajaran dan tipe soal.',
      count: data.questions.length,
      unit: 'soal',
    },
    {
      key: 'students',
      label: 'Data Siswa',
      description:
        'Menghapus seluruh akun siswa beserta sesi nilai dan pelanggaran yang terhubung.',
      count: data.students.length,
      unit: 'siswa',
    },
    {
      key: 'classrooms',
      label: 'Data Kelas / Rombongan Belajar',
      description:
        'Menghapus seluruh data kelas (otomatis ikut mencentang Data Siswa agar tidak ada siswa tanpa kelas).',
      count: data.classrooms.length,
      unit: 'kelas',
    },
  ];

  const toggleTarget = (key: ResetTarget) => {
    setError(null);
    setSuccessMsg(null);
    setSelected((prev) => {
      const exists = prev.includes(key);
      if (exists) {
        // If unchecking students while classrooms is checked, also uncheck classrooms
        if (key === 'students') {
          return prev.filter((item) => item !== 'students' && item !== 'classrooms');
        }
        return prev.filter((item) => item !== key);
      }
      // If checking classrooms, automatically include students
      if (key === 'classrooms' && !prev.includes('students')) {
        return [...prev, 'classrooms', 'students'];
      }
      return [...prev, key];
    });
  };

  const allSelected = selected.length === items.length;

  const toggleAll = () => {
    setError(null);
    setSuccessMsg(null);
    if (allSelected) {
      setSelected([]);
    } else {
      setSelected(items.map((i) => i.key));
    }
  };

  const handleOpenConfirm = () => {
    if (selected.length === 0) {
      setError('Centang minimal satu kategori data yang ingin dihapus.');
      return;
    }
    setError(null);
    setConfirmText('');
    setConfirmOpen(true);
  };

  const handleExecuteReset = async () => {
    if (confirmText.trim().toUpperCase() !== 'HAPUS') {
      setError('Ketik kata HAPUS untuk mengonfirmasi penghapusan permanen.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.resetData(selected);
      const totalDeleted = Object.values(res.deletedSummary).reduce((a, b) => a + b, 0);
      setConfirmOpen(false);
      setSelected([]);
      setSuccessMsg(
        `Berhasil membersihkan ${selected.length} kategori data terpilih (${totalDeleted} entri dihapus permanen).`
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreSample = async () => {
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await api.restoreSampleData();
      setSelected([]);
      setSuccessMsg('Data contoh sekolah (kelas, siswa, soal, dan jadwal ujian) berhasil dipulihkan.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulihkan data contoh.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reset & Hapus Data</h1>
          <p className="mt-1 text-sm text-slate-600">
            Centang kategori data yang ingin dikosongkan atau direset. Identitas sekolah dan akun
            administrator tetap aman.
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleRestoreSample}
          className="flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#007BFF] hover:bg-blue-50/40 text-xs font-semibold text-slate-700 self-start shadow-xs disabled:opacity-50"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#007BFF]" />
          <span>Muat Ulang Data Contoh</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <section className="bg-white border border-slate-200 shadow-xs rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="text-sm font-bold text-slate-900">
            Pilih Data yang Ingin Dihapus ({selected.length}/{items.length} terpilih)
          </div>
          <button
            type="button"
            onClick={toggleAll}
            className="text-xs font-semibold text-[#007BFF] hover:underline"
          >
            {allSelected ? 'Batal Pilih Semua' : 'Centang Semua Data'}
          </button>
        </div>

        <div className="space-y-3">
          {items.map((item) => {
            const checked = selected.includes(item.key);
            return (
              <label
                key={item.key}
                className={`flex items-start justify-between gap-4 p-4 rounded-xl border cursor-pointer transition-colors ${
                  checked
                    ? 'border-rose-300 bg-rose-50'
                    : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleTarget(item.key)}
                    className="mt-1 h-4 w-4 accent-rose-600 rounded"
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{item.label}</div>
                    <div className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                      {item.description}
                    </div>
                  </div>
                </div>
                <div className="font-mono text-xs font-semibold text-[#31679B] tabular-nums shrink-0 pt-0.5">
                  {item.count} {item.unit}
                </div>
              </label>
            );
          })}
        </div>

        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-amber-700">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Tindakan penghapusan bersifat permanen dan tidak dapat dibatalkan.</span>
          </div>

          <button
            type="button"
            disabled={busy || selected.length === 0}
            onClick={handleOpenConfirm}
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold transition-colors disabled:opacity-40"
          >
            <Trash2 className="w-4 h-4" />
            <span>Hapus Data Terpilih</span>
          </button>
        </div>
      </section>

      {/* Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-6">
          <div className="bg-white border border-rose-200 shadow-2xl rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-lg font-bold text-slate-900">Konfirmasi Hapus Data</h3>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Anda akan menghapus secara permanen:{' '}
              <span className="font-semibold text-slate-900">
                {items
                  .filter((i) => selected.includes(i.key))
                  .map((i) => i.label)
                  .join(', ')}
              </span>
              .
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Ketik <span className="font-mono font-bold text-rose-600">HAPUS</span> untuk
                melanjutkan:
              </label>
              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="HAPUS"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono uppercase text-slate-900 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleExecuteReset}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {busy ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
