import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Clock,
  FileText,
  Home,
  KeyRound,
  Lock,
  LogOut,
  Play,
  Trophy,
} from 'lucide-react';
import {
  api,
  type StartExamResponse,
  type StudentHomeExamItem,
} from '../../lib/api';
import type {
  AuthUser,
  Classroom,
  LeaderboardEntry,
  SchoolSettings,
  StudentScoreRecord,
} from '../../types';
import { NeonSchoolDisplay } from '../NeonSchoolDisplay';
import { ExamRunner } from './ExamRunner';

interface StudentPortalProps {
  user: AuthUser;
  initialSettings: SchoolSettings;
  onLogout: () => void;
}

type StudentTab = 'beranda' | 'nilai' | 'peringkat';

export const StudentPortal: React.FC<StudentPortalProps> = ({
  user,
  initialSettings,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<StudentTab>('beranda');
  const [settings, setSettings] = useState<SchoolSettings>(initialSettings);
  const [activeExams, setActiveExams] = useState<StudentHomeExamItem[]>([]);
  const [selectedExamIndex, setSelectedExamIndex] = useState(0);
  const [tokenInput, setTokenInput] = useState('');
  const [homeLoading, setHomeLoading] = useState(true);
  const [startError, setStartError] = useState<string | null>(null);
  const [startingExam, setStartingExam] = useState(false);

  // Active locked exam session
  const [runningExam, setRunningExam] = useState<StartExamResponse | null>(null);
  const [justFinishedResult, setJustFinishedResult] = useState<{
    score: number;
    maxScore: number;
    percentage: number;
    showScore: boolean;
  } | null>(null);

  // Nilai Saya state
  const [myScores, setMyScores] = useState<StudentScoreRecord[]>([]);
  const [showScoreToStudent, setShowScoreToStudent] = useState(true);
  const [scoresLoading, setScoresLoading] = useState(false);

  // Papan Peringkat state
  const [lbScope, setLbScope] = useState<'kelas' | 'jenjang'>('kelas');
  const [lbClassId, setLbClassId] = useState<string>(user.classId || 'all');
  const [lbJenjang, setLbJenjang] = useState<number>(user.jenjang || 0);
  const [lbExamId, setLbExamId] = useState<string>('all');
  const [lbData, setLbData] = useState<{
    enabled: boolean;
    entries: LeaderboardEntry[];
    classrooms: Classroom[];
    exams: Array<{ id: string; title: string; subject: string }>;
  }>({ enabled: true, entries: [], classrooms: [], exams: [] });
  const [lbLoading, setLbLoading] = useState(false);

  const loadHome = useCallback(async () => {
    setHomeLoading(true);
    try {
      const res = await api.getStudentHome();
      setSettings(res.settings);
      setActiveExams(res.activeExams);
      setSelectedExamIndex(0);
    } finally {
      setHomeLoading(false);
    }
  }, []);

  const loadMyScores = useCallback(async () => {
    setScoresLoading(true);
    try {
      const res = await api.getStudentScores();
      setMyScores(res.scores);
      setShowScoreToStudent(res.showScoreToStudent);
    } finally {
      setScoresLoading(false);
    }
  }, []);

  const loadLeaderboard = useCallback(async () => {
    setLbLoading(true);
    try {
      const res = await api.getLeaderboard({
        scope: lbScope,
        classId: lbScope === 'kelas' ? lbClassId : undefined,
        jenjang: lbScope === 'jenjang' ? lbJenjang : undefined,
        examId: lbExamId,
      });
      setLbData(res);
    } finally {
      setLbLoading(false);
    }
  }, [lbScope, lbClassId, lbJenjang, lbExamId]);

  useEffect(() => {
    void loadHome();
  }, [loadHome]);

  useEffect(() => {
    if (activeTab === 'nilai') void loadMyScores();
    if (activeTab === 'peringkat') void loadLeaderboard();
  }, [activeTab, loadMyScores, loadLeaderboard]);

  const handleStartExam = async (item: StudentHomeExamItem) => {
    setStartError(null);
    setStartingExam(true);
    try {
      const res = await api.startExam(item.exam.id, tokenInput.trim() || undefined);
      setRunningExam(res);
      setJustFinishedResult(null);
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Gagal memulai ujian.');
    } finally {
      setStartingExam(false);
    }
  };

  if (runningExam) {
    return (
      <ExamRunner
        user={user}
        examData={runningExam}
        onFinished={(result) => {
          setRunningExam(null);
          setJustFinishedResult(result);
          setTokenInput('');
          void loadHome();
          void loadMyScores();
        }}
      />
    );
  }

  const currentExamItem = activeExams[selectedExamIndex];

  return (
    <div className="min-h-screen bg-[#F1F4F8] text-slate-800 flex flex-col">
      {/* Top Bar Contract: ANBK Puspendik Blue Header */}
      <header className="h-16 border-b border-[#24527E] bg-[#31679B] text-white px-6 flex items-center justify-between gap-8 sticky top-0 z-30 shadow-xs">
        {/* Zone 1: Brand Wordmark */}
        <div className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          {settings.schoolName}
        </div>

        {/* Zone 2: Navigation Buttons (Beranda, Nilai Saya, Papan Peringkat) */}
        <nav className="flex items-center gap-2 sm:gap-3 text-sm font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('beranda')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all whitespace-nowrap shrink-0 ${
              activeTab === 'beranda'
                ? 'bg-white text-[#235280] font-semibold shadow-xs'
                : 'text-blue-100 hover:text-white hover:bg-white/10'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Beranda</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('nilai')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all whitespace-nowrap shrink-0 ${
              activeTab === 'nilai'
                ? 'bg-white text-[#235280] font-semibold shadow-xs'
                : 'text-blue-100 hover:text-white hover:bg-white/10'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Nilai Saya</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('peringkat')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all whitespace-nowrap shrink-0 ${
              activeTab === 'peringkat'
                ? 'bg-white text-[#235280] font-semibold shadow-xs'
                : 'text-blue-100 hover:text-white hover:bg-white/10'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Papan Peringkat</span>
          </button>
        </nav>

        {/* Zone 3: Student Info + Logout Action */}
        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden md:block text-right">
            <div className="text-xs font-semibold text-white truncate max-w-[160px]">
              {user.nama}
            </div>
            <div className="text-[11px] text-blue-100 font-mono">
              Kelas {user.className}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-white/30 bg-white/10 text-xs font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      {/* Post-Exam Score Banner */}
      {justFinishedResult && activeTab === 'beranda' && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-emerald-800">
            <span className="font-semibold text-emerald-900">Ujian berhasil dikumpulkan.</span>{' '}
            {justFinishedResult.showScore
              ? `Nilai sementara Anda: ${justFinishedResult.percentage} (${justFinishedResult.score}/${justFinishedResult.maxScore} poin).`
              : 'Nilai Anda telah disimpan dan menunggu verifikasi guru/pengawas.'}
          </div>
          <button
            type="button"
            onClick={() => setJustFinishedResult(null)}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Tutup Pemberitahuan
          </button>
        </div>
      )}

      {/* TAB 1: BERANDA */}
      {activeTab === 'beranda' && (
        <main className="flex-1 flex flex-col">
          {homeLoading ? (
            <div className="flex-1 flex items-center justify-center bg-[#F1F4F8] text-sm text-slate-600">
              Memeriksa jadwal ujian aktif...
            </div>
          ) : currentExamItem ? (
            /* Full-Screen Exam Card when Student has an Active Exam */
            <div className="flex-1 min-h-[calc(100vh-4rem)] bg-[#F1F4F8] flex flex-col justify-between p-6 sm:p-10 lg:p-14">
              <div className="max-w-5xl w-full mx-auto flex-1 bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-10 flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
                    <div className="text-xs font-mono text-[#235280] font-semibold">
                      {settings.schoolName} · NPSN {settings.npsn} · Peserta: {user.nama} ({user.className})
                    </div>
                    {activeExams.length > 1 && (
                      <div className="flex items-center gap-2">
                        {activeExams.map((item, idx) => (
                          <button
                            key={item.exam.id}
                            type="button"
                            onClick={() => {
                              setSelectedExamIndex(idx);
                              setStartError(null);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              idx === selectedExamIndex
                                ? 'bg-[#007BFF] text-white neon-cta'
                                : 'bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            Ujian {idx + 1}: {item.exam.subject}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-8">
                    <div className="text-sm font-semibold text-[#007BFF]">
                      {currentExamItem.exam.subject}
                    </div>
                    <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
                      {currentExamItem.exam.title}
                    </h1>
                    {currentExamItem.exam.description && (
                      <p className="mt-4 text-base text-slate-600 max-w-3xl leading-relaxed">
                        {currentExamItem.exam.description}
                      </p>
                    )}
                  </div>

                  {/* Key Exam Specs */}
                  <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-5">
                      <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                        <Clock className="w-4 h-4 text-[#007BFF]" />
                        <span>Durasi Pengerjaan</span>
                      </div>
                      <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                        {currentExamItem.exam.durationMinutes} Menit
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-5">
                      <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                        <BookOpen className="w-4 h-4 text-[#007BFF]" />
                        <span>Jumlah Butir Soal</span>
                      </div>
                      <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                        {currentExamItem.exam.questionCount} Soal
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-5">
                      <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                        <Lock className="w-4 h-4 text-[#007BFF]" />
                        <span>Pengawasan Layar</span>
                      </div>
                      <div className="mt-2 text-2xl font-bold text-slate-900">
                        {currentExamItem.exam.lockBrowser ? 'Terkunci Penuh' : 'Standar'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action Bar: Token Input & Start Button */}
                <div className="mt-10 pt-8 border-t border-slate-200 space-y-4">
                  {startError && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                      {startError}
                    </div>
                  )}

                  {currentExamItem.sessionStatus === 'locked' && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                      Sesi ujian Anda sedang terkunci karena pelanggaran. Silakan hubungi pengawas
                      atau klik tombol di bawah untuk memantau status buka kunci.
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                    {currentExamItem.exam.requireToken &&
                      currentExamItem.sessionStatus === 'not_started' && (
                        <div className="relative sm:w-72">
                          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                          <input
                            type="text"
                            value={tokenInput}
                            onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
                            placeholder="Masukkan Token Ujian"
                            className="w-full rounded-xl bg-white border border-slate-300 pl-10 pr-4 py-3 text-sm font-mono tracking-widest uppercase text-slate-900 placeholder:text-slate-400 placeholder:tracking-normal placeholder:normal-case focus:border-[#007BFF] focus:outline-none focus:ring-2 focus:ring-[#007BFF]/20"
                          />
                        </div>
                      )}

                    <button
                      type="button"
                      disabled={startingExam}
                      onClick={() => handleStartExam(currentExamItem)}
                      className="flex-1 sm:flex-none flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-full bg-[#007BFF] hover:bg-[#0069D9] text-white text-base font-bold transition-all neon-cta disabled:opacity-50"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      <span>
                        {startingExam
                          ? 'Menyiapkan Ruang Ujian...'
                          : currentExamItem.sessionStatus === 'in_progress'
                            ? 'Lanjutkan Ujian'
                            : currentExamItem.sessionStatus === 'locked'
                              ? 'Buka Layar Kunci Ujian'
                              : 'Mulai Ujian Sekarang'}
                      </span>
                    </button>
                  </div>

                  <p className="text-xs text-slate-500">
                    Catatan: Setelah ujian dimulai, mode layar penuh akan aktif dan Anda tidak dapat
                    keluar dari aplikasi ujian hingga seluruh jawaban dikumpulkan.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            /* Pure White Canvas with Animated Neon Sign "SMP KRISTEN WAIBAKUL" */
            <NeonSchoolDisplay schoolName={settings.schoolName} />
          )}
        </main>
      )}

      {/* TAB 2: NILAI SAYA */}
      {activeTab === 'nilai' && (
        <main className="flex-1 bg-[#F1F4F8] px-6 py-8">
          <div className="max-w-5xl mx-auto space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Nilai Saya</h1>
              <p className="mt-1 text-sm text-slate-600">
                Riwayat ujian dan pencapaian nilai {user.nama} ({user.className}).
              </p>
            </div>

            {scoresLoading ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                Memuat riwayat nilai...
              </div>
            ) : myScores.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
                <Award className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-base font-semibold text-slate-900">Belum Ada Riwayat Nilai</div>
                <p className="text-sm text-slate-500">
                  Nilai ujian yang telah Anda selesaikan akan tampil di sini.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[#31679B] text-left text-xs font-semibold text-white">
                      <tr>
                        <th className="py-3.5 px-5">Ujian & Mata Pelajaran</th>
                        <th className="py-3.5 px-5">Tanggal</th>
                        <th className="py-3.5 px-5">Status</th>
                        <th className="py-3.5 px-5 text-right">Pelanggaran</th>
                        <th className="py-3.5 px-5 text-right">Skor</th>
                        <th className="py-3.5 px-5 text-right">Nilai Akhir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {myScores.map((rec) => (
                        <tr key={rec.sessionId} className="hover:bg-slate-50">
                          <td className="py-4 px-5">
                            <div className="font-semibold text-slate-900">{rec.examTitle}</div>
                            <div className="text-xs text-slate-500">{rec.subject}</div>
                          </td>
                          <td className="py-4 px-5 text-xs text-slate-500 font-mono tabular-nums">
                            {new Date(rec.submittedAt || rec.startedAt).toLocaleDateString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </td>
                          <td className="py-4 px-5 text-xs font-medium">
                            {rec.status === 'submitted' ? (
                              <span className="text-emerald-700 font-semibold">Selesai</span>
                            ) : rec.status === 'locked' ? (
                              <span className="text-rose-700 font-semibold">Terkunci</span>
                            ) : (
                              <span className="text-amber-700 font-semibold">Sedang Berlangsung</span>
                            )}
                          </td>
                          <td className="py-4 px-5 text-right font-mono tabular-nums text-slate-700">
                            {rec.violationCount}x
                          </td>
                          <td className="py-4 px-5 text-right font-mono tabular-nums text-slate-700">
                            {showScoreToStudent ? `${rec.score}/${rec.maxScore}` : 'Disembunyikan'}
                          </td>
                          <td className="py-4 px-5 text-right font-mono font-bold tabular-nums text-[#007BFF]">
                            {showScoreToStudent ? rec.percentage : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </main>
      )}

      {/* TAB 3: PAPAN PERINGKAT */}
      {activeTab === 'peringkat' && (
        <main className="flex-1 bg-[#F1F4F8] px-6 py-8">
          <div className="max-w-5xl mx-auto space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Papan Peringkat</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Bandingkan peringkat nilai antar kelas maupun antar jenjang di {settings.schoolName}.
                </p>
              </div>

              {/* Filter Scope Segmented Control */}
              <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl self-start shadow-xs">
                <button
                  type="button"
                  onClick={() => setLbScope('kelas')}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    lbScope === 'kelas'
                      ? 'bg-[#007BFF] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Filter Antar Kelas
                </button>
                <button
                  type="button"
                  onClick={() => setLbScope('jenjang')}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    lbScope === 'jenjang'
                      ? 'bg-[#007BFF] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Filter Antar Jenjang
                </button>
              </div>
            </div>

            {/* Secondary Filters */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-4 shadow-xs">
              {lbScope === 'kelas' ? (
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-600">Pilih Kelas:</label>
                  <select
                    value={lbClassId}
                    onChange={(e) => setLbClassId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                  >
                    <option value="all">Semua Kelas</option>
                    {lbData.classrooms.map((c) => (
                      <option key={c.id} value={c.id}>
                        Kelas {c.name} (Jenjang {c.jenjang})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-600">Pilih Jenjang:</label>
                  <select
                    value={lbJenjang}
                    onChange={(e) => setLbJenjang(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                  >
                    <option value={0}>Semua Jenjang (VII, VIII, IX)</option>
                    <option value={7}>Jenjang Kelas VII</option>
                    <option value={8}>Jenjang Kelas VIII</option>
                    <option value={9}>Jenjang Kelas IX</option>
                  </select>
                </div>
              )}

              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-slate-600">Paket Ujian:</label>
                <select
                  value={lbExamId}
                  onChange={(e) => setLbExamId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                >
                  <option value="all">Rata-Rata Semua Ujian</option>
                  {lbData.exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!lbData.enabled ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
                Papan peringkat saat ini dinonaktifkan oleh administrator sekolah.
              </div>
            ) : lbLoading ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                Menghitung peringkat...
              </div>
            ) : lbData.entries.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
                Belum ada data nilai untuk filter yang dipilih.
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[#31679B] text-left text-xs font-semibold text-white">
                      <tr>
                        <th className="py-3.5 px-5 w-20">Peringkat</th>
                        <th className="py-3.5 px-5">Nama Siswa</th>
                        <th className="py-3.5 px-5">Kelas</th>
                        <th className="py-3.5 px-5">Jenjang</th>
                        <th className="py-3.5 px-5 text-right">Ujian Selesai</th>
                        <th className="py-3.5 px-5 text-right">Nilai Rata-Rata</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {lbData.entries.map((entry) => {
                        const isMe = entry.studentId === user.id;
                        return (
                          <tr
                            key={entry.studentId}
                            className={isMe ? 'bg-blue-50 font-semibold' : 'hover:bg-slate-50'}
                          >
                            <td className="py-3.5 px-5 font-mono font-bold tabular-nums text-[#007BFF]">
                              #{entry.rank}
                            </td>
                            <td className="py-3.5 px-5">
                              <div className="text-slate-900">
                                {entry.nama} {isMe ? '(Anda)' : ''}
                              </div>
                              {entry.nisn && (
                                <div className="text-xs text-slate-500 font-mono">{entry.nisn}</div>
                              )}
                            </td>
                            <td className="py-3.5 px-5 text-slate-700">{entry.className}</td>
                            <td className="py-3.5 px-5 text-slate-600 font-mono">
                              Kelas {entry.jenjang}
                            </td>
                            <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-700">
                              {entry.examsCompleted}
                            </td>
                            <td className="py-3.5 px-5 text-right font-mono font-bold tabular-nums text-[#007BFF]">
                              {entry.averageScore}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </main>
      )}
    </div>
  );
};
