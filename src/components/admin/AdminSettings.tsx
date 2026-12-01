import React, { useState } from 'react';
import { CheckCircle2, Database, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { api, type AdminUserRecord } from '../../lib/api';
import { auth } from '../../lib/firebase';
import type { SchoolSettings } from '../../types';

interface AdminSettingsProps {
  settings: SchoolSettings;
  admins?: AdminUserRecord[];
  usingEnvPasscode?: boolean;
  onRefresh: () => Promise<void>;
}

export const AdminSettings: React.FC<AdminSettingsProps> = ({
  settings,
  admins = [],
  onRefresh,
}) => {
  const [form, setForm] = useState<SchoolSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Admin UID management
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminMsg, setAdminMsg] = useState<string | null>(null);

  const projectInfo = api.getFirebaseProjectInfo();

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      await api.updateSettings(form);
      setSavedMsg('Pengaturan sekolah dan kebijakan ujian berhasil disimpan ke Firebase Firestore.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminMsg(null);
    setError(null);
    setAdminBusy(true);
    try {
      await api.addAdminUser({
        uid: newAdminUid,
        email: newAdminEmail,
        displayName: newAdminName || newAdminEmail,
      });
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminName('');
      setAdminMsg('Akun Administrator / Proktor berhasil ditambahkan.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan admin.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleRemoveAdmin = async (uid: string) => {
    setError(null);
    setAdminMsg(null);
    try {
      await api.removeAdminUser(uid);
      setAdminMsg('Akses admin berhasil dicabut.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus admin.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pengaturan Sistem CBT</h1>
        <p className="mt-1 text-sm text-slate-600">
          Kelola identitas resmi sekolah, kebijakan penguncian aplikasi ujian, dan hak akses
          administrator Firebase.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {savedMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-slate-200 shadow-xs rounded-2xl p-6 space-y-6"
      >
        <div>
          <h2 className="text-base font-bold text-slate-900">Identitas Resmi Sekolah</h2>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">Nama Sekolah</label>
              <input
                type="text"
                value={form.schoolName}
                onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">NPSN</label>
              <input
                type="text"
                value={form.npsn}
                onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Kepala Sekolah</label>
              <input
                type="text"
                value={form.principalName}
                onChange={(e) => setForm({ ...form, principalName: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">NIP Kepala Sekolah</label>
              <input
                type="text"
                value={form.principalNip}
                onChange={(e) => setForm({ ...form, principalNip: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Tahun Ajaran</label>
              <input
                type="text"
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Alamat Sekolah</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Kebijakan Keamanan & Tampilan Siswa</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={form.defaultLockBrowser}
                onChange={(e) => setForm({ ...form, defaultLockBrowser: e.target.checked })}
                className="mt-0.5 accent-[#007BFF]"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Kunci Aplikasi Ujian (Default)
                </div>
                <div className="text-xs text-slate-600">
                  Wajib layar penuh dan mengunci sesi bila siswa keluar aplikasi.
                </div>
              </div>
            </label>

            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
              <label className="block text-xs font-semibold text-slate-900">
                Batas Maksimal Pelanggaran Default
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={form.defaultMaxViolations}
                onChange={(e) =>
                  setForm({ ...form, defaultMaxViolations: Number(e.target.value) || 2 })
                }
                className="mt-1.5 w-28 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={form.showScoreToStudent}
                onChange={(e) => setForm({ ...form, showScoreToStudent: e.target.checked })}
                className="mt-0.5 accent-[#007BFF]"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Tampilkan Nilai ke Siswa
                </div>
                <div className="text-xs text-slate-600">
                  Siswa dapat melihat skor langsung di menu Nilai Saya setelah selesai ujian.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={form.showLeaderboardToStudent}
                onChange={(e) => setForm({ ...form, showLeaderboardToStudent: e.target.checked })}
                className="mt-0.5 accent-[#007BFF]"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Aktifkan Papan Peringkat Siswa
                </div>
                <div className="text-xs text-slate-600">
                  Siswa dapat membandingkan peringkat antar kelas dan antar jenjang.
                </div>
              </div>
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-sm font-bold neon-cta disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </form>

      {/* Firebase Database & Admin Access Management */}
      <div className="bg-white border border-slate-200 shadow-xs rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#31679B]" />
            <h2 className="text-base font-bold text-slate-900">
              Autentikasi Google & Daftar Admin / Proktor
            </h2>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-mono text-[#31679B] bg-blue-50 border border-blue-200 px-3 py-1 rounded-lg">
            <Database className="w-3.5 h-3.5" />
            <span>Project: {projectInfo.projectId}</span>
          </div>
        </div>

        {adminMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {adminMsg}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1">
          <div>
            Akun Google saat ini:{' '}
            <strong className="font-mono text-slate-900">{auth.currentUser?.email || '-'}</strong>
          </div>
          <div>
            Firebase UID Anda:{' '}
            <strong className="font-mono text-[#31679B]">{auth.currentUser?.uid || '-'}</strong>
          </div>
        </div>

        {admins.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs">
              <thead className="bg-[#31679B] text-white text-left">
                <tr>
                  <th className="py-2.5 px-4">Nama</th>
                  <th className="py-2.5 px-4">Email Google</th>
                  <th className="py-2.5 px-4">Firebase UID</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {admins.map((adm) => {
                  const isMe = adm.uid === auth.currentUser?.uid;
                  return (
                    <tr key={adm.uid} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-slate-800">
                        {adm.displayName} {isMe ? '(Anda)' : ''}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{adm.email}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-500">{adm.uid}</td>
                      <td className="py-2.5 px-4 text-right">
                        {!isMe && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveAdmin(adm.uid)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <form onSubmit={handleAddAdmin} className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">Firebase UID Guru/Proktor</label>
            <input
              type="text"
              required
              value={newAdminUid}
              onChange={(e) => setNewAdminUid(e.target.value)}
              placeholder="Contoh: xYz123AbC..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-[#007BFF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Email Google</label>
            <input
              type="email"
              required
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              placeholder="guru@sekolah.sch.id"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#007BFF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Nama Tampilan</label>
            <input
              type="text"
              value={newAdminName}
              onChange={(e) => setNewAdminName(e.target.value)}
              placeholder="Proktor Ruang 1"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#007BFF] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={adminBusy}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{adminBusy ? 'Menambahkan...' : 'Tambah Admin / Proktor'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
