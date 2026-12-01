import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminLayout } from './components/admin/AdminLayout';
import { LoginPortal } from './components/LoginPortal';
import { StudentPortal } from './components/student/StudentPortal';
import { api, type PublicInfoResponse } from './lib/api';
import { auth } from './lib/firebase';
import type { AuthUser } from './types';

export default function App() {
  const [publicInfo, setPublicInfo] = useState<PublicInfoResponse | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const initialRestoreDoneRef = useRef(false);

  const fetchPublicInfo = useCallback(async () => {
    try {
      const info = await api.getPublicInfo();
      setPublicInfo(info);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal menghubungi server Firebase CBT.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      setFirebaseUser(fbUser);

      // Only auto-restore portal session on initial page load / refresh
      if (!initialRestoreDoneRef.current) {
        initialRestoreDoneRef.current = true;
        try {
          await fetchPublicInfo();
          if (fbUser) {
            const restored = await api.restoreSessionFromAuth(fbUser);
            if (active && restored) {
              setUser(restored);
            }
          }
        } catch (err) {
          if (active) {
            setLoadError(
              err instanceof Error ? err.message : 'Gagal memulihkan sesi autentikasi.'
            );
          }
        } finally {
          if (active) setLoading(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [fetchPublicInfo]);

  const handleLogout = async () => {
    try {
      await api.signOutUser();
    } finally {
      setUser(null);
      setFirebaseUser(null);
      void fetchPublicInfo();
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F1F4F8] flex items-center justify-center text-sm text-slate-600">
        Memuat Sistem CBT SMP Kristen Waibakul...
      </div>
    );
  }

  if (loadError || !publicInfo) {
    return (
      <div className="min-h-screen bg-[#F1F4F8] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="text-base font-bold text-slate-900">Koneksi Firebase Terputus</div>
        <p className="text-sm text-slate-600">{loadError || 'Database tidak merespons.'}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void fetchPublicInfo().finally(() => setLoading(false));
          }}
          className="px-5 py-2.5 rounded-full bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-semibold neon-cta"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPortal
        publicInfo={publicInfo}
        firebaseUser={firebaseUser}
        onFirebaseUserChange={(fbUser) => setFirebaseUser(fbUser)}
        onLoginSuccess={(u) => {
          setUser(u);
          void fetchPublicInfo();
        }}
        onRefreshPublicInfo={() => void fetchPublicInfo()}
      />
    );
  }

  if (user.role === 'admin') {
    return <AdminLayout onLogout={() => void handleLogout()} />;
  }

  return (
    <StudentPortal
      user={user}
      initialSettings={publicInfo.settings}
      onLogout={() => void handleLogout()}
    />
  );
}
