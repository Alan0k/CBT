import React, { useMemo, useState } from 'react';
import { ClipboardList, FileText, IdCard, Printer } from 'lucide-react';
import type { Classroom, Exam, ExamSession, SchoolSettings, Student } from '../../types';

interface AdminExamDocsProps {
  settings: SchoolSettings;
  classrooms: Classroom[];
  students: Student[];
  exams: Exam[];
  sessions: ExamSession[];
}

type DocTab = 'kartu' | 'hadir' | 'berita';

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export const AdminExamDocs: React.FC<AdminExamDocsProps> = ({
  settings,
  classrooms,
  students,
  exams,
  sessions,
}) => {
  const [tab, setTab] = useState<DocTab>('kartu');
  const [selectedExamId, setSelectedExamId] = useState<string>(exams[0]?.id ?? 'all');
  const [classFilter, setClassFilter] = useState<string>('all');

  // Shared metadata for Daftar Hadir & Berita Acara
  const today = new Date();
  const [roomName, setRoomName] = useState('Ruang Lab Komputer 1');
  const [sessionLabel, setSessionLabel] = useState('Sesi 1 (07.30 - 09.30 WITA)');
  const [examDay, setExamDay] = useState(HARI_ID[today.getDay()]);
  const [examDateStr, setExamDateStr] = useState(
    today.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  );
  const [proctorName, setProctorName] = useState('Proktor CBT Sekolah');
  const [proctorNip, setProctorNip] = useState('-');
  const [supervisorName, setSupervisorName] = useState('Pengawas Ruang Ujian');
  const [supervisorNip, setSupervisorNip] = useState('-');
  const [showSystemStatusInAttendance, setShowSystemStatusInAttendance] = useState(false);

  // Berita Acara overrides & notes
  const [notes, setNotes] = useState(
    'Pelaksanaan ujian berjalan dengan tertib, aman, dan lancar sesuai tata tertib CBT.'
  );
  const [manualPresentOverride, setManualPresentOverride] = useState<string>('');

  const selectedExam = useMemo(
    () => exams.find((e) => e.id === selectedExamId) ?? null,
    [exams, selectedExamId]
  );

  // Filter eligible students based on selected exam + class filter
  const targetStudents = useMemo(() => {
    return students
      .filter((s) => {
        if (selectedExam && !selectedExam.classIds.includes(s.classId)) return false;
        if (classFilter !== 'all' && s.classId !== classFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const clsA = classrooms.find((c) => c.id === a.classId)?.name ?? '';
        const clsB = classrooms.find((c) => c.id === b.classId)?.name ?? '';
        if (clsA !== clsB) return clsA.localeCompare(clsB);
        return a.nama.localeCompare(b.nama);
      });
  }, [students, selectedExam, classFilter, classrooms]);

  const examSessionsMap = useMemo(() => {
    const map = new Map<string, ExamSession>();
    if (!selectedExam) return map;
    for (const s of sessions) {
      if (s.examId === selectedExam.id) {
        map.set(s.studentId, s);
      }
    }
    return map;
  }, [sessions, selectedExam]);

  const attendanceStats = useMemo(() => {
    const total = targetStudents.length;
    let systemPresent = 0;
    let lockedCount = 0;
    const absentNames: string[] = [];

    for (const stu of targetStudents) {
      const sess = examSessionsMap.get(stu.id);
      if (sess) {
        systemPresent++;
        if (sess.status === 'locked') lockedCount++;
      } else {
        absentNames.push(`${stu.nama} (${stu.nisn})`);
      }
    }

    const presentCount =
      manualPresentOverride.trim() !== ''
        ? Math.max(0, Math.min(total, Number(manualPresentOverride) || 0))
        : systemPresent;
    const absentCount = Math.max(0, total - presentCount);

    return {
      total,
      presentCount,
      absentCount,
      lockedCount,
      absentNames,
      systemPresent,
    };
  }, [targetStudents, examSessionsMap, manualPresentOverride]);

  const classLabel =
    classFilter === 'all'
      ? selectedExam
        ? selectedExam.classIds
            .map((id) => classrooms.find((c) => c.id === id)?.name)
            .filter(Boolean)
            .join(', ')
        : 'Semua Kelas'
      : classrooms.find((c) => c.id === classFilter)?.name ?? '-';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Screen Header & Sub-Tabs */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Cetak Kartu Ujian, Daftar Hadir & Berita Acara
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Siapkan dan cetak dokumen administrasi resmi pelaksanaan ujian CBT{' '}
            {settings.schoolName}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 shadow-xs rounded-xl self-start">
          <button
            type="button"
            onClick={() => setTab('kartu')}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              tab === 'kartu'
                ? 'bg-[#007BFF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <IdCard className="w-3.5 h-3.5" />
            <span>Kartu Ujian</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('hadir')}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              tab === 'hadir'
                ? 'bg-[#007BFF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Daftar Hadir</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('berita')}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              tab === 'berita'
                ? 'bg-[#007BFF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Berita Acara</span>
          </button>
        </div>
      </div>

      {/* Controls & Metadata Form (Hidden on print) */}
      <section className="no-print bg-white border border-slate-200 shadow-xs rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 flex-1">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Paket Ujian
              </label>
              <select
                value={selectedExamId}
                onChange={(e) => {
                  setSelectedExamId(e.target.value);
                  setManualPresentOverride('');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              >
                <option value="all">Umum (Semua Siswa Terdaftar)</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Filter Kelas
              </label>
              <select
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  setManualPresentOverride('');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              >
                <option value="all">Semua Kelas Target</option>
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
                Ruang Ujian / Lab
              </label>
              <input
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta shrink-0 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>
              {tab === 'kartu'
                ? `Cetak Kartu (${targetStudents.length})`
                : tab === 'hadir'
                  ? 'Cetak Daftar Hadir'
                  : 'Cetak Berita Acara'}
            </span>
          </button>
        </div>

        {/* Additional metadata inputs for Daftar Hadir & Berita Acara */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-200">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Hari</label>
            <input
              type="text"
              value={examDay}
              onChange={(e) => setExamDay(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Ujian</label>
            <input
              type="text"
              value={examDateStr}
              onChange={(e) => setExamDateStr(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Sesi & Waktu</label>
            <input
              type="text"
              value={sessionLabel}
              onChange={(e) => setSessionLabel(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
            />
          </div>
        </div>

        {tab !== 'kartu' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Pengawas Ruang
              </label>
              <input
                type="text"
                value={supervisorName}
                onChange={(e) => setSupervisorName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                NIP Pengawas Ruang
              </label>
              <input
                type="text"
                value={supervisorNip}
                onChange={(e) => setSupervisorNip(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Proktor CBT
              </label>
              <input
                type="text"
                value={proctorName}
                onChange={(e) => setProctorName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                NIP Proktor
              </label>
              <input
                type="text"
                value={proctorNip}
                onChange={(e) => setProctorNip(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
          </div>
        )}

        {tab === 'hadir' && (
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={showSystemStatusInAttendance}
              onChange={(e) => setShowSystemStatusInAttendance(e.target.checked)}
              className="accent-[#007BFF]"
            />
            <span>Isi otomatis kolom Keterangan dengan status login/sesi siswa dari sistem CBT</span>
          </label>
        )}

        {tab === 'berita' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Jumlah Hadir (Otomatis: {attendanceStats.systemPresent} — Ubah jika perlu)
              </label>
              <input
                type="number"
                min={0}
                max={attendanceStats.total}
                placeholder={String(attendanceStats.systemPresent)}
                value={manualPresentOverride}
                onChange={(e) => setManualPresentOverride(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Catatan Kejadian Khusus / Pelanggaran Selama Ujian
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>
          </div>
        )}
      </section>

      {/* PRINTABLE DOCUMENT AREA */}
      {tab === 'kartu' && (
        <div className="print-only-area">
          {targetStudents.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              Tidak ada siswa yang sesuai dengan filter paket ujian atau kelas.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {targetStudents.map((stu, idx) => {
                const cls = classrooms.find((c) => c.id === stu.classId);
                return (
                  <div
                    key={stu.id}
                    className="bg-white text-slate-900 border border-slate-400 rounded-xl p-4 space-y-3 break-inside-avoid shadow-xs"
                  >
                    <div className="border-b-2 border-slate-800 pb-2 text-center">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-900">
                        KARTU PESERTA UJIAN BERBASIS KOMPUTER (CBT)
                      </div>
                      <div className="text-sm font-bold text-slate-900 uppercase">
                        {settings.schoolName}
                      </div>
                      <div className="text-[10px] font-mono text-slate-600">
                        NPSN {settings.npsn} · Tahun Ajaran {settings.academicYear}
                      </div>
                    </div>

                    <div className="flex gap-3 items-start">
                      <div className="w-16 h-20 border border-slate-400 bg-slate-50 flex flex-col items-center justify-center text-[9px] text-slate-400 shrink-0">
                        <span>FOTO</span>
                        <span>3 × 4</span>
                      </div>

                      <div className="flex-1 text-xs space-y-1 text-slate-800">
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">No. Urut</span>
                          <span className="font-mono font-semibold">
                            {String(idx + 1).padStart(3, '0')}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Nama Peserta</span>
                          <span className="font-bold text-slate-900 text-right">{stu.nama}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">NISN / Username</span>
                          <span className="font-mono font-bold text-slate-900">{stu.nisn}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Kelas / JK</span>
                          <span className="font-semibold">
                            {cls?.name ?? '-'} ({stu.jenisKelamin})
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Ruang / Sesi</span>
                          <span className="font-medium text-right">
                            {roomName} · {sessionLabel.split(' ')[0]} {sessionLabel.split(' ')[1] ?? ''}
                          </span>
                        </div>
                        {selectedExam && (
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500">Ujian</span>
                            <span className="font-medium text-right truncate max-w-[170px]">
                              {selectedExam.subject}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex items-end justify-between text-[10px] text-slate-600">
                      <div className="max-w-[155px] leading-snug">
                        PIN Login: gunakan PIN pribadi siswa yang telah diaktifkan.
                      </div>
                      <div className="text-right">
                        <div>Kepala Sekolah,</div>
                        <div className="mt-5 font-bold text-slate-900">
                          {settings.principalName}
                        </div>
                        <div className="font-mono">NIP. {settings.principalNip}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'hadir' && (
        <div className="print-only-area bg-white text-slate-900 border border-slate-200 shadow-xs rounded-2xl p-6 sm:p-10 space-y-6">
          {/* Official Letterhead */}
          <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
              PANITIA PELAKSANAAN UJIAN BERBASIS KOMPUTER (CBT)
            </div>
            <h2 className="text-xl font-bold uppercase text-slate-900">{settings.schoolName}</h2>
            <div className="text-xs font-mono text-slate-700">
              NPSN: {settings.npsn} · {settings.address}
            </div>
            <div className="pt-2 text-sm font-bold uppercase underline text-slate-900">
              DAFTAR HADIR PESERTA UJIAN
            </div>
            <div className="text-xs font-semibold text-slate-700">
              TAHUN AJARAN {settings.academicYear}
            </div>
          </div>

          {/* Exam Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-xs">
            <div className="flex gap-2">
              <span className="w-32 text-slate-600">Paket / Mata Ujian</span>
              <span>:</span>
              <span className="font-semibold text-slate-900">
                {selectedExam ? `${selectedExam.title} (${selectedExam.subject})` : 'Semua Paket Ujian'}
              </span>
            </div>
            <div className="flex gap-2">
              <span className="w-32 text-slate-600">Hari / Tanggal</span>
              <span>:</span>
              <span className="font-semibold text-slate-900">
                {examDay}, {examDateStr}
              </span>
            </div>
            <div className="flex gap-2">
              <span className="w-32 text-slate-600">Kelas / Rombel</span>
              <span>:</span>
              <span className="font-semibold text-slate-900">{classLabel}</span>
            </div>
            <div className="flex gap-2">
              <span className="w-32 text-slate-600">Waktu / Sesi</span>
              <span>:</span>
              <span className="font-semibold text-slate-900">{sessionLabel}</span>
            </div>
            <div className="flex gap-2">
              <span className="w-32 text-slate-600">Ruang Ujian</span>
              <span>:</span>
              <span className="font-semibold text-slate-900">{roomName}</span>
            </div>
          </div>

          {/* Attendance Table */}
          <table className="w-full text-xs border-collapse border border-slate-800">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-800 py-2 px-2.5 text-center w-10">No</th>
                <th className="border border-slate-800 py-2 px-3 text-left w-28">NISN</th>
                <th className="border border-slate-800 py-2 px-3 text-left">Nama Peserta</th>
                <th className="border border-slate-800 py-2 px-2 text-center w-12">L/P</th>
                <th className="border border-slate-800 py-2 px-2.5 text-center w-20">Kelas</th>
                <th className="border border-slate-800 py-2 px-3 text-center w-44" colSpan={2}>
                  Tanda Tangan
                </th>
                <th className="border border-slate-800 py-2 px-2.5 text-left w-28">Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {targetStudents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="border border-slate-800 py-6 text-center text-slate-500">
                    Tidak ada peserta pada filter yang dipilih.
                  </td>
                </tr>
              ) : (
                targetStudents.map((stu, idx) => {
                  const cls = classrooms.find((c) => c.id === stu.classId);
                  const sess = examSessionsMap.get(stu.id);
                  const statusText = showSystemStatusInAttendance
                    ? sess
                      ? sess.status === 'submitted'
                        ? 'Hadir (Selesai)'
                        : sess.status === 'locked'
                          ? `Terkunci (${sess.violationCount}x)`
                          : 'Hadir (Aktif)'
                      : 'Belum Masuk'
                    : '';
                  const isOdd = idx % 2 === 0;
                  return (
                    <tr key={stu.id}>
                      <td className="border border-slate-800 py-2.5 px-2.5 text-center font-mono">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-800 py-2.5 px-3 font-mono">{stu.nisn}</td>
                      <td className="border border-slate-800 py-2.5 px-3 font-medium">
                        {stu.nama}
                      </td>
                      <td className="border border-slate-800 py-2.5 px-2 text-center">
                        {stu.jenisKelamin}
                      </td>
                      <td className="border border-slate-800 py-2.5 px-2.5 text-center">
                        {cls?.name ?? '-'}
                      </td>
                      <td className="border border-slate-800 py-2.5 px-2 font-mono text-[11px] w-22">
                        {isOdd ? `${idx + 1}.` : ''}
                      </td>
                      <td className="border border-slate-800 py-2.5 px-2 font-mono text-[11px] w-22">
                        {!isOdd ? `${idx + 1}.` : ''}
                      </td>
                      <td className="border border-slate-800 py-2.5 px-2.5 text-[11px]">
                        {statusText}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {/* Summary & Signatures */}
          <div className="border border-slate-400 rounded-lg p-3 text-xs grid grid-cols-3 gap-4 max-w-md">
            <div>
              <span className="text-slate-600">Terdaftar:</span>{' '}
              <span className="font-mono font-bold">{attendanceStats.total}</span>
            </div>
            <div>
              <span className="text-slate-600">Hadir:</span>{' '}
              <span className="font-mono font-bold">
                {showSystemStatusInAttendance ? attendanceStats.presentCount : '......'}
              </span>
            </div>
            <div>
              <span className="text-slate-600">Tidak Hadir:</span>{' '}
              <span className="font-mono font-bold">
                {showSystemStatusInAttendance ? attendanceStats.absentCount : '......'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 pt-4 text-xs">
            <div>
              <div>Proktor CBT,</div>
              <div className="mt-14 font-bold underline">{proctorName}</div>
              <div className="font-mono">NIP. {proctorNip}</div>
            </div>
            <div>
              <div>Pengawas Ruang,</div>
              <div className="mt-14 font-bold underline">{supervisorName}</div>
              <div className="font-mono">NIP. {supervisorNip}</div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div>Waibakul, {examDateStr}</div>
              <div>Mengetahui, Kepala Sekolah</div>
              <div className="mt-11 font-bold underline">{settings.principalName}</div>
              <div className="font-mono">NIP. {settings.principalNip}</div>
            </div>
          </div>
        </div>
      )}

      {tab === 'berita' && (
        <div className="print-only-area bg-white text-slate-900 border border-slate-200 shadow-xs rounded-2xl p-6 sm:p-10 space-y-6">
          {/* Official Letterhead */}
          <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
              PANITIA PELAKSANAAN UJIAN BERBASIS KOMPUTER (CBT)
            </div>
            <h2 className="text-xl font-bold uppercase text-slate-900">{settings.schoolName}</h2>
            <div className="text-xs font-mono text-slate-700">
              NPSN: {settings.npsn} · {settings.address}
            </div>
            <div className="pt-2 text-sm font-bold uppercase underline text-slate-900">
              BERITA ACARA PELAKSANAAN UJIAN CBT
            </div>
            <div className="text-xs font-semibold text-slate-700">
              TAHUN AJARAN {settings.academicYear}
            </div>
          </div>

          {/* Narrative Paragraph */}
          <div className="text-sm leading-relaxed text-slate-900 space-y-4">
            <p>
              Pada hari ini, <span className="font-semibold">{examDay}</span> tanggal{' '}
              <span className="font-semibold">{examDateStr}</span>, bertempat di{' '}
              <span className="font-semibold">{settings.schoolName}</span> ({roomName}), telah
              diselenggarakan Ujian Berbasis Komputer (CBT) untuk:
            </p>

            <table className="w-full text-xs border-collapse border border-slate-400">
              <tbody>
                <tr>
                  <td className="border border-slate-400 py-2 px-3 w-52 bg-slate-50 font-semibold">
                    Paket / Mata Pelajaran
                  </td>
                  <td className="border border-slate-400 py-2 px-3 font-semibold">
                    {selectedExam
                      ? `${selectedExam.title} — ${selectedExam.subject}`
                      : 'Ujian Berbasis Komputer (Umum)'}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-400 py-2 px-3 bg-slate-50 font-semibold">
                    Kelas / Rombongan Belajar
                  </td>
                  <td className="border border-slate-400 py-2 px-3">{classLabel}</td>
                </tr>
                <tr>
                  <td className="border border-slate-400 py-2 px-3 bg-slate-50 font-semibold">
                    Sesi & Waktu Pelaksanaan
                  </td>
                  <td className="border border-slate-400 py-2 px-3">{sessionLabel}</td>
                </tr>
                <tr>
                  <td className="border border-slate-400 py-2 px-3 bg-slate-50 font-semibold">
                    Jumlah Peserta Terdaftar
                  </td>
                  <td className="border border-slate-400 py-2 px-3 font-mono font-bold">
                    {attendanceStats.total} peserta
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-400 py-2 px-3 bg-slate-50 font-semibold">
                    Jumlah Peserta Hadir
                  </td>
                  <td className="border border-slate-400 py-2 px-3 font-mono font-bold">
                    {attendanceStats.presentCount} peserta
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-400 py-2 px-3 bg-slate-50 font-semibold">
                    Jumlah Peserta Tidak Hadir
                  </td>
                  <td className="border border-slate-400 py-2 px-3 font-mono font-bold">
                    {attendanceStats.absentCount} peserta
                    {attendanceStats.absentCount > 0 && attendanceStats.absentNames.length > 0 && (
                      <div className="mt-1 font-sans font-normal text-slate-700">
                        Daftar tidak hadir (berdasarkan sesi sistem):{' '}
                        {attendanceStats.absentNames.slice(0, 12).join(', ')}
                        {attendanceStats.absentNames.length > 12 ? ', ...' : ''}
                      </div>
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-400 py-2 px-3 bg-slate-50 font-semibold">
                    Peserta Terkunci / Pelanggaran
                  </td>
                  <td className="border border-slate-400 py-2 px-3 font-mono">
                    {attendanceStats.lockedCount} sesi terkunci
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-400 py-2 px-3 bg-slate-50 font-semibold align-top">
                    Catatan Kejadian Khusus
                  </td>
                  <td className="border border-slate-400 py-2 px-3 leading-relaxed">{notes}</td>
                </tr>
              </tbody>
            </table>

            <p className="text-xs leading-relaxed text-slate-800">
              Demikian Berita Acara pelaksanaan Ujian Berbasis Komputer (CBT) ini dibuat dengan
              sebenar-benarnya untuk dapat dipergunakan sebagaimana mestinya.
            </p>
          </div>

          {/* Official Signature Blocks */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 pt-6 text-xs">
            <div>
              <div>Proktor CBT,</div>
              <div className="mt-16 font-bold underline">{proctorName}</div>
              <div className="font-mono">NIP. {proctorNip}</div>
            </div>
            <div>
              <div>Pengawas Ruang,</div>
              <div className="mt-16 font-bold underline">{supervisorName}</div>
              <div className="font-mono">NIP. {supervisorNip}</div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div>Waibakul, {examDateStr}</div>
              <div>Mengetahui, Kepala Sekolah</div>
              <div className="mt-13 font-bold underline">{settings.principalName}</div>
              <div className="font-mono">NIP. {settings.principalNip}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
