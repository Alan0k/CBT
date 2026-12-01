import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileCode2,
  FileText,
  FolderDown,
} from 'lucide-react';
import { buildGasBundle } from '../../lib/gasTemplate';
import type { SchoolSettings } from '../../types';

interface AdminGasExportProps {
  settings: SchoolSettings;
}

type GasFileKey = 'codeGs' | 'indexHtml' | 'appsscriptJson' | 'installGuide';

const FILE_META: Array<{
  key: GasFileKey;
  filename: string;
  mimeType: string;
  title: string;
  desc: string;
}> = [
  {
    key: 'codeGs',
    filename: 'Code.gs',
    mimeType: 'text/plain;charset=utf-8',
    title: 'Code.gs (Backend & Auto-Installer DB)',
    desc: 'Script server GAS + fungsi setupDatabase() otomatis membuat 7 sheet database & data awal.',
  },
  {
    key: 'indexHtml',
    filename: 'Index.html',
    mimeType: 'text/html;charset=utf-8',
    title: 'Index.html (UI ANBK + Ikon, Animasi & Kop Sekolah)',
    desc: 'Antarmuka ANBK dengan ikon SVG, animasi transisi, tombol modern, dan Kop Sekolah di seluruh cetakan.',
  },
  {
    key: 'appsscriptJson',
    filename: 'appsscript.json',
    mimeType: 'application/json;charset=utf-8',
    title: 'appsscript.json (Manifest Web App)',
    desc: 'Konfigurasi runtime V8, zona waktu Asia/Makassar (WITA), dan izin akses Web App.',
  },
  {
    key: 'installGuide',
    filename: 'Panduan_Instalasi.txt',
    mimeType: 'text/plain;charset=utf-8',
    title: 'Panduan_Instalasi.txt',
    desc: 'Langkah demi langkah instalasi Google Sheets, Apps Script, dan publikasi Web App.',
  },
];

function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const AdminGasExport: React.FC<AdminGasExportProps> = ({ settings }) => {
  const bundle = useMemo(() => buildGasBundle(settings), [settings]);
  const [activeFile, setActiveFile] = useState<GasFileKey>('codeGs');
  const [copiedKey, setCopiedKey] = useState<GasFileKey | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadMsg, setDownloadMsg] = useState<string | null>(null);

  const currentMeta = FILE_META.find((m) => m.key === activeFile) || FILE_META[0];
  const currentContent = bundle[activeFile];
  const lineCount = currentContent.split('\n').length;

  const handleDownloadSingle = (key: GasFileKey) => {
    const meta = FILE_META.find((m) => m.key === key);
    if (!meta) return;
    triggerFileDownload(meta.filename, bundle[key], meta.mimeType);
    setDownloadMsg(`File ${meta.filename} berhasil didownload.`);
  };

  const handleDownloadAll = () => {
    setDownloadingAll(true);
    setDownloadMsg(null);
    FILE_META.forEach((meta, idx) => {
      window.setTimeout(() => {
        triggerFileDownload(meta.filename, bundle[meta.key], meta.mimeType);
        if (idx === FILE_META.length - 1) {
          setDownloadingAll(false);
          setDownloadMsg(
            'Keempat file (Code.gs, Index.html, appsscript.json, Panduan_Instalasi.txt) selesai didownload.'
          );
        }
      }, idx * 280);
    });
  };

  const handleCopy = async (key: GasFileKey) => {
    try {
      await navigator.clipboard.writeText(bundle[key]);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setDownloadMsg('Gagal menyalin otomatis. Silakan gunakan tombol Download.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Export Aplikasi Google Apps Script
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Download kode sumber utuh aplikasi CBT versi Google Apps Script + Google Sheets yang
            otomatis disesuaikan dengan identitas{' '}
            <strong className="text-slate-900">{settings.schoolName}</strong>.
          </p>
        </div>

        <button
          type="button"
          disabled={downloadingAll}
          onClick={handleDownloadAll}
          className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-sm font-bold neon-cta disabled:opacity-50 shrink-0"
        >
          <FolderDown className="w-4 h-4" />
          <span>{downloadingAll ? 'Mengunduh File...' : 'Download Semua File (4 File)'}</span>
        </button>
      </div>

      {downloadMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{downloadMsg}</span>
        </div>
      )}

      {/* Feature Parity & Auto-Installer Highlights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#31679B]">
            <Database className="w-4 h-4" />
            <span>Auto-Installer Google Sheets</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Jalankan fungsi <code className="font-mono bg-slate-100 px-1 rounded">setupDatabase()</code>{' '}
            sekali saja untuk membuat otomatis 7 sheet database (Settings, Classrooms, Students,
            Questions, Exams, Sessions, Violations) beserta data contoh.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#31679B]">
            <FileCode2 className="w-4 h-4" />
            <span>Tampilan & Fitur Identik ANBK</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Memuat tampilan login ANBK Puspendik dengan ikon SVG, animasi transisi, tombol modern,
            Portal Siswa, Soal Media Gambar/Video/YouTube, serta Kop Sekolah resmi pada semua hasil
            cetak (Kartu, Daftar Hadir, Berita Acara, Rekap Nilai, dan Analisis Butir Soal).
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#31679B]">
            <FileText className="w-4 h-4" />
            <span>Keamanan Praktis Apps Script</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Pelanggaran perpindahan tab/jendela dicatat otomatis ke sheet{' '}
            <code className="font-mono bg-slate-100 px-1 rounded">Violations</code>. Jika mencapai
            batas pelanggaran (default 2x), sesi dikunci &amp; siswa otomatis keluar.
          </p>
        </div>
      </div>

      {/* Individual File Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {FILE_META.map((meta) => {
          const isActive = activeFile === meta.key;
          return (
            <div
              key={meta.key}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                isActive
                  ? 'bg-blue-50/50 border-[#007BFF] shadow-xs'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div>
                <button
                  type="button"
                  onClick={() => setActiveFile(meta.key)}
                  className="text-left w-full"
                >
                  <div className="font-mono text-sm font-bold text-[#31679B] hover:underline">
                    {meta.filename}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 leading-snug">{meta.desc}</div>
                </button>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleDownloadSingle(meta.key)}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#31679B] hover:bg-[#25527C] text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy(meta.key)}
                  className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                  title="Salin kode"
                >
                  {copiedKey === meta.key ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Code Preview Panel */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILE_META.map((meta) => (
              <button
                key={meta.key}
                type="button"
                onClick={() => setActiveFile(meta.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors ${
                  activeFile === meta.key
                    ? 'bg-[#31679B] text-white'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {meta.filename}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono text-slate-500">{lineCount} baris</span>
            <button
              type="button"
              onClick={() => void handleCopy(activeFile)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-700"
            >
              {copiedKey === activeFile ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin {currentMeta.filename}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleDownloadSingle(activeFile)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#007BFF] hover:bg-[#0069D9] text-white font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download {currentMeta.filename}</span>
            </button>
          </div>
        </div>

        <pre className="p-5 bg-slate-900 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto max-h-[520px]">
          <code>{currentContent}</code>
        </pre>
      </div>
    </div>
  );
};
