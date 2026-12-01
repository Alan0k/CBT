import type { User as FirebaseUser } from 'firebase/auth';
import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  LogOut,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import { api, type PublicInfoResponse } from '../lib/api';
import type { AuthUser } from '../types';

interface LoginPortalProps {
  publicInfo: PublicInfoResponse;
  firebaseUser: FirebaseUser | null;
  onFirebaseUserChange: (user: FirebaseUser | null) => void;
  onLoginSuccess: (user: AuthUser) => void;
  onRefreshPublicInfo: () => void;
}

const QUICK_SAMPLE_NISN = [
  { nisn: '0091234001', label: '0091234001 (VII-A)' },
  { nisn: '0091234002', label: '0091234002 (VII-A)' },
  { nisn: '0091234003', label: '0091234003 (VII-B)' },
  { nisn: '0081234005', label: '0081234005 (VIII-A)' },
  { nisn: '0071234009', label: '0071234009 (IX-A)' },
];

export const LoginPortal: React.FC<LoginPortalProps> = ({
  publicInfo,
  firebaseUser,
  onFirebaseUserChange,
  onLoginSuccess,
  onRefreshPublicInfo,
}) => {
  const [roleTab, setRoleTab] = useState<'student' | 'admin'>('student');

  // Student login state
  const [nisn, setNisn] = useState('');
  const [studentChecked, setStudentChecked] = useState<{
    nisn: string;
    nama: string;
    className: string;
    needsPinSetup: boolean;
  } | null>(null);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignInForStudent = async () => {
    setError(null);
    setLoading(true);
    try {
      const fbUser = await api.signInGooglePopup();
      onFirebaseUserChange(fbUser);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchGoogleAccount = async () => {
    setError(null);
    setLoading(true);
    try {
      await api.signOutUser();
      onFirebaseUserChange(null);
      setStudentChecked(null);
      setPin('');
      setConfirmPin('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal keluar dari akun Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckNisn = async (targetNisn?: string) => {
    const val = (targetNisn ?? nisn).trim();
    if (!val) {
      setError('Masukkan NISN terlebih dahulu.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await api.checkStudentNisn(val);
      setNisn(res.nisn);
      setStudentChecked(res);
      setPin('');
      setConfirmPin('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memeriksa NISN.');
    } finally {
      setLoading(false);
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      await handleGoogleSignInForStudent();
      return;
    }
    if (!studentChecked) {
      await handleCheckNisn();
      return;
    }
    setError(null);
    if (studentChecked.needsPinSetup) {
      if (pin.trim().length < 4) {
        setError('PIN baru minimal 4 digit/karakter.');
        return;
      }
      if (pin !== confirmPin) {
        setError('Konfirmasi PIN tidak cocok.');
        return;
      }
      setLoading(true);
      try {
        const res = await api.claimStudentPin(studentChecked.nisn, pin.trim());
        onLoginSuccess(res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal membuat PIN.');
      } finally {
        setLoading(false);
      }
    } else {
      if (!pin.trim()) {
        setError('Masukkan PIN Anda.');
        return;
      }
      setLoading(true);
      try {
        const res = await api.loginStudent(studentChecked.nisn, pin.trim());
        onLoginSuccess(res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal masuk.');
      } finally {
        setLoading(false);
      }
    }
  };

  const handleAdminGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.loginAdminWithGoogle();
      onRefreshPublicInfo();
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk sebagai Administrator.');
    } finally {
      setLoading(false);
    }
  };

  const { settings } = publicInfo;

  return (
    <div className="min-h-screen bg-[#EBECEF] text-slate-800 flex flex-col">
      {/* Top ANBK Puspendik-style Geometric Blue Header Banner */}
      <div className="relative h-60 sm:h-64 bg-[#31679B] overflow-hidden shrink-0">
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
        >
          <polygon points="0,0 520,0 240,320 0,320" fill="#2372B4" opacity="0.65" />
          <polygon points="0,0 310,0 85,220 0,160" fill="#1A82CE" opacity="0.55" />
          <polygon points="180,320 620,0 860,0 440,320" fill="#2A5B8A" opacity="0.35" />
        </svg>

        <div className="relative z-10 h-full flex flex-col items-center justify-start pt-8 sm:pt-10 px-6 text-center">
          <div className="flex items-center gap-3.5 text-white">
            <div className="w-12 h-12 rounded-full border-2 border-white/75 bg-white/10 flex items-center justify-center shrink-0">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <div className="text-left">
              <div className="font-display text-xl sm:text-2xl font-extrabold tracking-wide uppercase leading-tight">
                {settings.schoolName}
              </div>
              <div className="text-xs sm:text-sm text-blue-100 tracking-wider font-medium">
                CBT Application · NPSN {settings.npsn}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Overlapping White ANBK Card */}
      <main className="relative z-20 flex-1 flex flex-col items-center px-4 sm:px-6 -mt-28 pb-12">
        <div className="w-full max-w-[460px] bg-white rounded-xl shadow-[0_10px_35px_rgba(15,23,42,0.12)] border border-slate-200/80 overflow-hidden">
          {/* Role Switcher */}
          <div className="flex border-b border-slate-200 bg-slate-50/70">
            <button
              type="button"
              onClick={() => {
                setRoleTab('student');
                setError(null);
              }}
              className={`flex-1 flex items-center justify-center gap-2 py-3.5 px-4 text-xs font-bold transition-colors border-b-2 whitespace-nowrap ${
                roleTab === 'student'
                  ? 'border-[#007BFF] text-[#007BFF] bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Panel Siswa</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleTab('admin');
                setError(null);
              }}
              className={`flex-1 flex items-center justify-center gap-2 py-3.5 px-4 text-xs font-bold transition-colors border-b-2 whitespace-nowrap ${
                roleTab === 'admin'
                  ? 'border-[#007BFF] text-[#007BFF] bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Panel Admin / Proktor</span>
            </button>
          </div>

          <div className="p-7 sm:p-8">
            <h1 className="text-xl font-bold text-slate-700">Selamat Datang</h1>
            <p className="mt-1 text-sm text-slate-500 leading-snug">
              {roleTab === 'student'
                ? firebaseUser
                  ? 'Silahkan verifikasi NISN dan PIN ujian yang anda miliki'
                  : 'Masuk terlebih dahulu menggunakan akun Google, lalu verifikasi NISN dan PIN'
                : 'Masuk dengan akun Google Administrator/Proktor yang terdaftar di Firebase'}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {error}
              </div>
            )}

            {roleTab === 'student' ? (
              !firebaseUser ? (
                <div className="mt-6 space-y-4">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleGoogleSignInForStudent()}
                    className="w-full py-3 px-6 rounded-full bg-[#007BFF] hover:bg-[#0069D9] text-white text-sm font-bold transition-all neon-cta disabled:opacity-50 flex items-center justify-center gap-2.5"
                  >
                    <svg className="w-4 h-4 bg-white rounded-full p-0.5" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span>{loading ? 'Menghubungkan...' : 'Masuk dengan Google (Siswa)'}</span>
                  </button>
                  <p className="text-[11px] text-slate-500 text-center">
                    Autentikasi Google mengamankan sesi ujian Anda di Firebase Cloud Firestore.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleStudentSubmit} className="mt-5 space-y-5">
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50/80 border border-emerald-200 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="text-emerald-900 font-medium truncate">
                        {firebaseUser.email}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSwitchGoogleAccount()}
                      className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-rose-600 shrink-0"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>Ganti Akun</span>
                    </button>
                  </div>

                  {/* NISN Input (ANBK underline style) */}
                  <div>
                    <div className="flex items-center gap-3 border-b border-slate-300 focus-within:border-[#007BFF] pb-2 transition-colors">
                      <div className="w-7 h-7 rounded-full bg-slate-300 text-white flex items-center justify-center shrink-0">
                        <User className="w-4 h-4" />
                      </div>
                      <input
                        id="nisn-input"
                        type="text"
                        value={nisn}
                        onChange={(e) => {
                          setNisn(e.target.value);
                          if (studentChecked && e.target.value !== studentChecked.nisn) {
                            setStudentChecked(null);
                          }
                        }}
                        placeholder="NISN / Username"
                        className="flex-1 bg-transparent text-sm font-mono text-slate-800 placeholder:font-sans placeholder:text-slate-400 focus:outline-none"
                      />
                      {!studentChecked && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => void handleCheckNisn()}
                          className="text-xs font-bold text-[#007BFF] hover:text-[#0069D9] whitespace-nowrap"
                        >
                          {loading ? 'Memeriksa...' : 'Cek NISN'}
                        </button>
                      )}
                    </div>
                  </div>

                  {studentChecked && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3 rounded-lg bg-blue-50/70 border border-blue-200 px-3.5 py-2.5">
                        <div>
                          <div className="text-xs font-bold text-slate-800">
                            {studentChecked.nama}
                          </div>
                          <div className="text-[11px] font-mono text-slate-600">
                            NISN {studentChecked.nisn} · Kelas {studentChecked.className}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setStudentChecked(null);
                            setPin('');
                            setConfirmPin('');
                          }}
                          className="text-xs font-semibold text-[#007BFF] hover:underline whitespace-nowrap"
                        >
                          Ganti
                        </button>
                      </div>

                      {studentChecked.needsPinSetup ? (
                        <div className="space-y-4">
                          <p className="text-xs text-slate-500">
                            Akun Anda belum memiliki PIN. Buat PIN pribadi (minimal 4 karakter):
                          </p>
                          <div className="flex items-center gap-3 border-b border-slate-300 focus-within:border-[#007BFF] pb-2">
                            <div className="w-7 h-7 rounded-full bg-slate-300 text-white flex items-center justify-center shrink-0">
                              <Lock className="w-3.5 h-3.5" />
                            </div>
                            <input
                              type={showPin ? 'text' : 'password'}
                              value={pin}
                              onChange={(e) => setPin(e.target.value)}
                              placeholder="Buat PIN Baru (min. 4 karakter)"
                              className="flex-1 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPin((p) => !p)}
                              className="text-slate-500 hover:text-slate-700"
                              aria-label="Tampilkan PIN"
                            >
                              {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                          <div className="flex items-center gap-3 border-b border-slate-300 focus-within:border-[#007BFF] pb-2">
                            <div className="w-7 h-7 rounded-full bg-slate-300 text-white flex items-center justify-center shrink-0">
                              <Lock className="w-3.5 h-3.5" />
                            </div>
                            <input
                              type={showPin ? 'text' : 'password'}
                              value={confirmPin}
                              onChange={(e) => setConfirmPin(e.target.value)}
                              placeholder="Ulangi PIN Baru"
                              className="flex-1 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3 border-b border-slate-300 focus-within:border-[#007BFF] pb-2">
                          <div className="w-7 h-7 rounded-full bg-slate-300 text-white flex items-center justify-center shrink-0">
                            <Lock className="w-3.5 h-3.5" />
                          </div>
                          <input
                            type={showPin ? 'text' : 'password'}
                            value={pin}
                            onChange={(e) => setPin(e.target.value)}
                            placeholder="Password / PIN Siswa"
                            className="flex-1 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPin((p) => !p)}
                            className="text-slate-500 hover:text-slate-700"
                            aria-label="Tampilkan PIN"
                          >
                            {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 px-6 rounded-full bg-[#007BFF] hover:bg-[#0069D9] text-white text-sm font-bold transition-all neon-cta disabled:opacity-50"
                  >
                    {loading
                      ? 'Memproses...'
                      : !studentChecked
                        ? 'Lanjutkan'
                        : studentChecked.needsPinSetup
                          ? 'Simpan PIN & Login'
                          : 'Login'}
                  </button>

                  <div className="pt-3 border-t border-slate-100">
                    <div className="text-[11px] font-semibold text-slate-500 mb-2">
                      Akses Cepat NISN Contoh:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_SAMPLE_NISN.map((s) => (
                        <button
                          key={s.nisn}
                          type="button"
                          onClick={() => void handleCheckNisn(s.nisn)}
                          className="px-2 py-1 text-[11px] font-mono bg-slate-100 border border-slate-200 hover:border-[#007BFF] hover:text-[#007BFF] text-slate-700 rounded transition-colors"
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </form>
              )
            ) : (
              <div className="mt-6 space-y-4">
                {firebaseUser && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                    <span className="text-slate-700 truncate">
                      Akun aktif: <strong className="font-mono">{firebaseUser.email}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSwitchGoogleAccount()}
                      className="text-[11px] font-semibold text-[#007BFF] hover:underline shrink-0"
                    >
                      Ganti Akun
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleAdminGoogleLogin()}
                  className="w-full py-3 px-6 rounded-full bg-[#007BFF] hover:bg-[#0069D9] text-white text-sm font-bold transition-all neon-cta disabled:opacity-50 flex items-center justify-center gap-2.5"
                >
                  <svg className="w-4 h-4 bg-white rounded-full p-0.5" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>
                    {loading
                      ? 'Memverifikasi Akses Admin...'
                      : firebaseUser
                        ? 'Masuk Panel Admin dengan Akun Ini'
                        : 'Masuk dengan Google (Admin)'}
                  </span>
                </button>

                <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                  Hanya akun Google Admin/Proktor yang terdaftar di Firebase yang diizinkan mengelola bank soal, peserta, dan nilai.
                </p>
              </div>
            )}
          </div>

          <div className="bg-[#F6F7F9] border-t border-slate-100 px-7 py-3.5 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>TA {settings.academicYear}</span>
            <span className="font-medium text-slate-600">
              Kepsek: {settings.principalName}
            </span>
          </div>
        </div>
      </main>
    </div>
  );
};
