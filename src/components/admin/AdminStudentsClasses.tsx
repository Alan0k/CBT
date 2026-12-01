import React, { useState } from 'react';
import { Edit2, KeyRound, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import type { Classroom, SchoolSettings, Student } from '../../types';

interface AdminStudentsClassesProps {
  settings: SchoolSettings;
  classrooms: Classroom[];
  students: Student[];
  onRefresh: () => Promise<void>;
}

export const AdminStudentsClasses: React.FC<AdminStudentsClassesProps> = ({
  settings,
  classrooms,
  students,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'students' | 'classes'>('students');
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Student Modal
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [stuNisn, setStuNisn] = useState('');
  const [stuNama, setStuNama] = useState('');
  const [stuClassId, setStuClassId] = useState(classrooms[0]?.id ?? '');
  const [stuGender, setStuGender] = useState<'L' | 'P'>('L');
  const [stuPin, setStuPin] = useState('');

  // Class Modal
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<Classroom | null>(null);
  const [clsName, setClsName] = useState('');
  const [clsJenjang, setClsJenjang] = useState<7 | 8 | 9>(7);
  const [clsWali, setClsWali] = useState('');

  // Print Exam Cards Preview
  const [showPrintCards, setShowPrintCards] = useState(false);

  const openCreateStudent = () => {
    setEditingStudent(null);
    setStuNisn('');
    setStuNama('');
    setStuClassId(classrooms[0]?.id ?? '');
    setStuGender('L');
    setStuPin('');
    setError(null);
    setStudentModalOpen(true);
  };

  const openEditStudent = (s: Student) => {
    setEditingStudent(s);
    setStuNisn(s.nisn);
    setStuNama(s.nama);
    setStuClassId(s.classId);
    setStuGender(s.jenisKelamin);
    setStuPin('');
    setError(null);
    setStudentModalOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (editingStudent) {
        await api.updateStudent(editingStudent.id, {
          nisn: stuNisn,
          nama: stuNama,
          classId: stuClassId,
          jenisKelamin: stuGender,
          newPin: stuPin.trim().length >= 4 ? stuPin.trim() : undefined,
        });
      } else {
        await api.createStudent({
          nisn: stuNisn,
          nama: stuNama,
          classId: stuClassId,
          jenisKelamin: stuGender,
          pin: stuPin.trim().length >= 4 ? stuPin.trim() : undefined,
        });
      }
      setStudentModalOpen(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPin = async (s: Student) => {
    setBusy(true);
    try {
      await api.updateStudent(s.id, { resetPin: true });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mereset PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteStudent = async (s: Student) => {
    setBusy(true);
    try {
      await api.deleteStudent(s.id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus siswa.');
    } finally {
      setBusy(false);
    }
  };

  const openCreateClass = () => {
    setEditingClass(null);
    setClsName('');
    setClsJenjang(7);
    setClsWali('');
    setError(null);
    setClassModalOpen(true);
  };

  const openEditClass = (c: Classroom) => {
    setEditingClass(c);
    setClsName(c.name);
    setClsJenjang(c.jenjang);
    setClsWali(c.waliKelas);
    setError(null);
    setClassModalOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (editingClass) {
        await api.updateClassroom(editingClass.id, {
          name: clsName,
          jenjang: clsJenjang,
          waliKelas: clsWali,
        });
      } else {
        await api.createClassroom({
          name: clsName,
          jenjang: clsJenjang,
          waliKelas: clsWali,
        });
      }
      setClassModalOpen(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data kelas.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteClass = async (c: Classroom) => {
    setError(null);
    setBusy(true);
    try {
      await api.deleteClassroom(c.id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus kelas.');
    } finally {
      setBusy(false);
    }
  };

  const filteredStudents = students.filter((s) => {
    if (classFilter !== 'all' && s.classId !== classFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return s.nama.toLowerCase().includes(q) || s.nisn.toLowerCase().includes(q);
    }
    return true;
  });

  if (showPrintCards) {
    return (
      <div className="space-y-6">
        <div className="no-print flex items-center justify-between bg-white border border-slate-200 shadow-xs rounded-2xl p-4">
          <div className="text-sm font-semibold text-slate-900">
            Pratinjau Cetak Kartu Peserta Ujian ({filteredStudents.length} Siswa)
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowPrintCards(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#007BFF] text-white text-xs font-semibold hover:bg-[#0069D9] neon-cta"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Sekarang</span>
            </button>
          </div>
        </div>

        {/* Keep print cards clean white paper for printing */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 print-only-area">
          {filteredStudents.map((stu) => {
            const cls = classrooms.find((c) => c.id === stu.classId);
            return (
              <div
                key={stu.id}
                className="bg-white text-slate-900 border border-slate-300 rounded-xl p-5 space-y-3 break-inside-avoid"
              >
                <div className="border-b border-slate-200 pb-2 text-center">
                  <div className="text-xs font-bold uppercase text-slate-900">
                    KARTU PESERTA UJIAN CBT
                  </div>
                  <div className="text-sm font-bold text-slate-900">{settings.schoolName}</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    NPSN {settings.npsn} · Tahun Ajaran {settings.academicYear}
                  </div>
                </div>
                <div className="text-xs space-y-1.5 text-slate-800">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Nama Peserta</span>
                    <span className="font-semibold">{stu.nama}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">NISN / Username</span>
                    <span className="font-mono font-semibold">{stu.nisn}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Kelas / Jenjang</span>
                    <span className="font-semibold">
                      {cls?.name ?? '-'} (Kelas {cls?.jenjang ?? '-'})
                    </span>
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-200 text-right text-[11px] text-slate-600">
                  <div>Kepala Sekolah,</div>
                  <div className="mt-4 font-semibold text-slate-900">{settings.principalName}</div>
                  <div className="font-mono">NIP. {settings.principalNip}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Data Siswa & Kelas</h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola rombongan belajar, akun peserta ujian, reset PIN, dan cetak kartu peserta.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 shadow-xs rounded-xl self-start">
          <button
            type="button"
            onClick={() => setSubTab('students')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'students'
                ? 'bg-[#007BFF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            Data Siswa ({students.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('classes')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'classes'
                ? 'bg-[#007BFF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            Data Kelas ({classrooms.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {subTab === 'students' ? (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 shadow-xs rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama atau NISN..."
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#007BFF] focus:outline-none"
                />
              </div>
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
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPrintCards(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Kartu Peserta</span>
              </button>
              <button
                type="button"
                onClick={openCreateStudent}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Siswa</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 shadow-xs rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#31679B] text-left text-xs font-semibold text-white">
                  <tr>
                    <th className="py-3.5 px-5">NISN</th>
                    <th className="py-3.5 px-5">Nama Siswa</th>
                    <th className="py-3.5 px-5">Kelas</th>
                    <th className="py-3.5 px-5">L/P</th>
                    <th className="py-3.5 px-5">Status PIN</th>
                    <th className="py-3.5 px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredStudents.map((stu) => {
                    const cls = classrooms.find((c) => c.id === stu.classId);
                    return (
                      <tr key={stu.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-5 font-mono text-xs text-slate-600">{stu.nisn}</td>
                        <td className="py-3.5 px-5 font-semibold text-slate-900">{stu.nama}</td>
                        <td className="py-3.5 px-5 text-slate-700">{cls?.name ?? '-'}</td>
                        <td className="py-3.5 px-5 text-slate-600">{stu.jenisKelamin}</td>
                        <td className="py-3.5 px-5 text-xs">
                          {stu.hasPin ? (
                            <span className="text-emerald-700 font-semibold">Aktif</span>
                          ) : (
                            <span className="text-amber-700 font-semibold">Menunggu Aktivasi PIN</span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleResetPin(stu)}
                              title="Reset PIN ke Aktivasi Ulang"
                              className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditStudent(stu)}
                              title="Edit Siswa"
                              className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteStudent(stu)}
                              title="Hapus Siswa"
                              className="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openCreateClass}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Kelas</span>
            </button>
          </div>

          <div className="bg-white border border-slate-200 shadow-xs rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-[#31679B] text-left text-xs font-semibold text-white">
                <tr>
                  <th className="py-3.5 px-5">Nama Kelas</th>
                  <th className="py-3.5 px-5">Jenjang</th>
                  <th className="py-3.5 px-5">Wali Kelas</th>
                  <th className="py-3.5 px-5 text-right">Jumlah Siswa</th>
                  <th className="py-3.5 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {classrooms.map((cls) => {
                  const count = students.filter((s) => s.classId === cls.id).length;
                  return (
                    <tr key={cls.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-5 font-semibold text-slate-900">{cls.name}</td>
                      <td className="py-3.5 px-5 font-mono text-slate-600">Kelas {cls.jenjang}</td>
                      <td className="py-3.5 px-5 text-slate-700">{cls.waliKelas}</td>
                      <td className="py-3.5 px-5 text-right font-mono font-semibold tabular-nums text-[#007BFF]">
                        {count}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditClass(cls)}
                            className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteClass(cls)}
                            className="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Student Modal */}
      {studentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-6">
          <form
            onSubmit={handleSaveStudent}
            className="bg-white border border-slate-200 shadow-2xl rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-slate-900">
              {editingStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700">NISN</label>
              <input
                type="text"
                required
                value={stuNisn}
                onChange={(e) => setStuNisn(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Nama Lengkap</label>
              <input
                type="text"
                required
                value={stuNama}
                onChange={(e) => setStuNama(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Kelas</label>
                <select
                  value={stuClassId}
                  onChange={(e) => setStuClassId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                >
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Jenis Kelamin</label>
                <select
                  value={stuGender}
                  onChange={(e) => setStuGender(e.target.value as 'L' | 'P')}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                >
                  <option value="L">Laki-laki (L)</option>
                  <option value="P">Perempuan (P)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                {editingStudent ? 'Ganti PIN (Opsional, Min. 4 Karakter)' : 'PIN Awal (Opsional)'}
              </label>
              <input
                type="text"
                value={stuPin}
                onChange={(e) => setStuPin(e.target.value)}
                placeholder="Kosongkan agar siswa membuat PIN sendiri"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta"
              >
                {busy ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Class Modal */}
      {classModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-6">
          <form
            onSubmit={handleSaveClass}
            className="bg-white border border-slate-200 shadow-2xl rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-slate-900">
              {editingClass ? 'Edit Kelas' : 'Tambah Kelas Baru'}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Nama Kelas</label>
                <input
                  type="text"
                  required
                  value={clsName}
                  onChange={(e) => setClsName(e.target.value)}
                  placeholder="Contoh: VII-C"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Jenjang</label>
                <select
                  value={clsJenjang}
                  onChange={(e) => setClsJenjang(Number(e.target.value) as 7 | 8 | 9)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                >
                  <option value={7}>Kelas 7 (VII)</option>
                  <option value={8}>Kelas 8 (VIII)</option>
                  <option value={9}>Kelas 9 (IX)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Wali Kelas</label>
              <input
                type="text"
                value={clsWali}
                onChange={(e) => setClsWali(e.target.value)}
                placeholder="Nama lengkap & gelar wali kelas"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta"
              >
                {busy ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
