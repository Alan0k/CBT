import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  FileCode2,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Printer,
  RotateCcw,
  Settings,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { api, type AdminBootstrapResponse } from '../../lib/api';
import { AdminDashboard, type AdminSection } from './AdminDashboard';
import { AdminExamDocs } from './AdminExamDocs';
import { AdminExcelTools } from './AdminExcelTools';
import { AdminGasExport } from './AdminGasExport';
import { AdminItemAnalysis } from './AdminItemAnalysis';
import { AdminQuestionsExams } from './AdminQuestionsExams';
import { AdminResetData } from './AdminResetData';
import { AdminScores } from './AdminScores';
import { AdminSettings } from './AdminSettings';
import { AdminStudentsClasses } from './AdminStudentsClasses';
import { AdminViolations } from './AdminViolations';

interface AdminLayoutProps {
  onLogout: () => void;
}

const MENU_ITEMS: Array<{ id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'students', label: 'Data Siswa & Kelas', icon: Users },
  { id: 'questions', label: 'Kelola Soal', icon: BookOpen },
  { id: 'excel', label: 'Import / Export Excel', icon: FileSpreadsheet },
  { id: 'documents', label: 'Kartu & Berita Acara', icon: Printer },
  { id: 'scores', label: 'Nilai Ujian', icon: Award },
  { id: 'analysis', label: 'Analisis Butir Soal', icon: BarChart3 },
  { id: 'violations', label: 'Pelanggaran', icon: ShieldAlert },
  { id: 'reset', label: 'Reset / Hapus Data', icon: RotateCcw },
  { id: 'gas', label: 'Export Apps Script', icon: FileCode2 },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({ onLogout }) => {
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [data, setData] = useState<AdminBootstrapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await api.getAdminBootstrap();
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data admin.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const lockedCount = data?.sessions.filter((s) => s.status === 'locked').length ?? 0;

  return (
    <div className="min-h-screen bg-[#F1F4F8] text-slate-800 flex">
      {/* Sidebar Desktop (256px) */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#31679B] border-r border-[#24527E] justify-between text-white">
        <div>
          <div className="h-16 px-6 flex items-center border-b border-[#24527E] bg-[#295A8A]">
            <span className="font-display font-bold text-base text-white truncate">
              {data?.settings.schoolName ?? 'SMP Kristen Waibakul'}
            </span>
          </div>

          <nav className="p-4 space-y-1">
            {MENU_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#235280] font-semibold shadow-xs border border-white'
                      : 'text-blue-100 hover:bg-white/10 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'violations' && lockedCount > 0 && (
                    <span
                      className={`font-mono text-xs font-bold px-1.5 py-0.5 rounded ${
                        active ? 'bg-rose-100 text-rose-700' : 'bg-rose-500 text-white'
                      }`}
                    >
                      {lockedCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#24527E]">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-100 hover:bg-rose-600/80 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-[#31679B] border-r border-[#24527E] h-full flex flex-col justify-between p-4 z-10 text-white">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[#24527E]">
                <span className="font-display font-bold text-sm text-white">
                  Panel Admin CBT
                </span>
                <button type="button" onClick={() => setMobileMenuOpen(false)}>
                  <X className="w-5 h-5 text-blue-100 hover:text-white" />
                </button>
              </div>
              <nav className="mt-4 space-y-1">
                {MENU_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                        active
                          ? 'bg-white text-[#235280] font-semibold shadow-xs'
                          : 'text-blue-100 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-100 hover:bg-rose-600/80 hover:text-white"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm text-slate-500">
              Panel Admin <span className="mx-1.5">/</span>
              <span className="font-semibold text-slate-900">
                {MENU_ITEMS.find((m) => m.id === section)?.label}
              </span>
            </div>
          </div>

          <div className="text-xs font-mono font-semibold text-[#31679B] hidden sm:block">
            NPSN {data?.settings.npsn ?? '50304109'}
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="bg-white border border-slate-200 shadow-xs rounded-2xl p-10 text-center text-sm text-slate-500">
              Memuat panel administrator...
            </div>
          ) : error || !data ? (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-8 text-center text-sm text-rose-700">
              {error || 'Data tidak tersedia.'}
            </div>
          ) : (
            <>
              {section === 'dashboard' && <AdminDashboard data={data} onNavigate={setSection} />}
              {section === 'students' && (
                <AdminStudentsClasses
                  settings={data.settings}
                  classrooms={data.classrooms}
                  students={data.students}
                  onRefresh={loadBootstrap}
                />
              )}
              {section === 'questions' && (
                <AdminQuestionsExams
                  classrooms={data.classrooms}
                  questions={data.questions}
                  exams={data.exams}
                  onRefresh={loadBootstrap}
                />
              )}
              {section === 'excel' && (
                <AdminExcelTools questions={data.questions} onRefresh={loadBootstrap} />
              )}
              {section === 'documents' && (
                <AdminExamDocs
                  settings={data.settings}
                  classrooms={data.classrooms}
                  students={data.students}
                  exams={data.exams}
                  sessions={data.sessions}
                />
              )}
              {section === 'scores' && (
                <AdminScores
                  settings={data.settings}
                  classrooms={data.classrooms}
                  students={data.students}
                  exams={data.exams}
                  questions={data.questions}
                  sessions={data.sessions}
                  onRefresh={loadBootstrap}
                />
              )}
              {section === 'analysis' && (
                <AdminItemAnalysis
                  settings={data.settings}
                  classrooms={data.classrooms}
                  students={data.students}
                  exams={data.exams}
                  questions={data.questions}
                  sessions={data.sessions}
                />
              )}
              {section === 'violations' && (
                <AdminViolations
                  classrooms={data.classrooms}
                  students={data.students}
                  exams={data.exams}
                  sessions={data.sessions}
                  violations={data.violations}
                  onRefresh={loadBootstrap}
                />
              )}
              {section === 'reset' && (
                <AdminResetData data={data} onRefresh={loadBootstrap} />
              )}
              {section === 'gas' && <AdminGasExport settings={data.settings} />}
              {section === 'settings' && (
                <AdminSettings
                  settings={data.settings}
                  admins={data.admins}
                  usingEnvPasscode={data.usingEnvPasscode}
                  onRefresh={loadBootstrap}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};
