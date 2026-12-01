import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { FirestoreErrorInfo } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  firestoreInfo: FirestoreErrorInfo | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      firestoreInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let firestoreInfo: FirestoreErrorInfo | null = null;
    try {
      const parsed = JSON.parse(error.message) as FirestoreErrorInfo;
      if (parsed && typeof parsed === 'object' && 'operationType' in parsed) {
        firestoreInfo = parsed;
      }
    } catch {
      // Non-JSON standard error
    }

    return {
      hasError: true,
      errorMessage: firestoreInfo ? firestoreInfo.error : error.message || 'Terjadi kesalahan tidak terduga.',
      firestoreInfo,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { errorMessage, firestoreInfo } = this.state;

    return (
      <div className="min-h-screen bg-[#EBECEF] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="bg-[#31679B] px-6 py-4 text-white flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <div className="text-sm font-bold">Gangguan Koneksi / Akses Data CBT</div>
              <div className="text-xs text-blue-100">SMP Kristen Waibakul · Firebase Firestore</div>
            </div>
          </div>

          <div className="p-6 space-y-4">
            <p className="text-sm text-slate-700 leading-relaxed">
              Aplikasi mengalami kendala saat memproses data. Silakan muat ulang halaman atau pastikan akun Google yang digunakan memiliki hak akses yang sesuai.
            </p>

            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 space-y-1 font-mono break-words">
              <div className="font-semibold text-rose-900">Detail Pesan:</div>
              <div>{errorMessage}</div>
              {firestoreInfo && (
                <div className="pt-1 text-[11px] text-rose-700">
                  Operasi: {firestoreInfo.operationType} · Path: {firestoreInfo.path || '-'}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Muat Ulang Halaman</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
