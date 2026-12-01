import React, { useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { api } from '../../lib/api';
import {
  downloadQuestionTemplate,
  exportQuestionsToExcel,
  parseQuestionsFromExcel,
  type ParsedImportResult,
} from '../../lib/excel';
import type { Question } from '../../types';

interface AdminExcelToolsProps {
  questions: Question[];
  onRefresh: () => Promise<void>;
}

export const AdminExcelTools: React.FC<AdminExcelToolsProps> = ({ questions, onRefresh }) => {
  const [exportSubject, setExportSubject] = useState('all');
  const [parsed, setParsed] = useState<ParsedImportResult | null>(null);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const subjects = Array.from(new Set(questions.map((q) => q.subject))).sort();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setImportSuccess(null);
    setFileName(file.name);
    try {
      const result = await parseQuestionsFromExcel(file);
      setParsed(result);
    } catch {
      setError('Gagal membaca file Excel. Pastikan menggunakan format .xlsx atau .xls yang valid.');
      setParsed(null);
    }
  };

  const handleConfirmImport = async () => {
    if (!parsed || parsed.validQuestions.length === 0) return;
    setImporting(true);
    setError(null);
    try {
      const res = await api.bulkImportQuestions(parsed.validQuestions);
      setImportSuccess(`${res.importedCount} butir soal berhasil diimpor ke Bank Soal.`);
      setParsed(null);
      setFileName('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengimpor soal.');
    } finally {
      setImporting(false);
    }
  };

  const handleExport = () => {
    const filtered =
      exportSubject === 'all'
        ? questions
        : questions.filter((q) => q.subject === exportSubject);
    exportQuestionsToExcel(filtered, exportSubject === 'all' ? 'Semua_Mapel' : exportSubject);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Import & Export Soal Template Excel</h1>
        <p className="mt-1 text-sm text-slate-600">
          Unduh template resmi Excel (.xlsx) yang mendukung 5 tipe soal, impor soal massal, atau
          ekspor bank soal.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {importSuccess && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{importSuccess}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 shadow-xs rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">1. Unduh Template & Import Soal</h2>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Template Excel sudah dilengkapi contoh untuk tipe Pilihan Ganda, Pilihan Ganda
              Kompleks, Benar/Salah, Menjodohkan, dan Isian Singkat beserta lembar petunjuk.
            </p>
          </div>

          <button
            type="button"
            onClick={downloadQuestionTemplate}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-slate-300 bg-slate-50 hover:border-[#007BFF] hover:bg-blue-50/40 text-sm font-semibold text-slate-800 transition-colors"
          >
            <Download className="w-4 h-4 text-[#007BFF]" />
            <span>Unduh Template Excel (.xlsx)</span>
          </button>

          <div className="border-t border-slate-200 pt-5">
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Unggah File Excel Soal (.xlsx / .xls)
            </label>
            <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 hover:border-[#007BFF] rounded-2xl p-8 cursor-pointer bg-slate-50 hover:bg-blue-50/30 transition-colors">
              <Upload className="w-7 h-7 text-[#007BFF]" />
              <span className="text-sm font-semibold text-slate-900">
                {fileName || 'Pilih File Excel dari Perangkat'}
              </span>
              <span className="text-xs text-slate-500">Mendukung format .xlsx dan .xls</span>
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        </section>

        <section className="bg-white border border-slate-200 shadow-xs rounded-2xl p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">2. Export Bank Soal ke Excel</h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Cadangkan seluruh bank soal atau saring berdasarkan mata pelajaran tertentu dalam
                format Excel siap pakai.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Pilih Mata Pelajaran
              </label>
              <select
                value={exportSubject}
                onChange={(e) => setExportSubject(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              >
                <option value="all">Semua Mata Pelajaran ({questions.length} soal)</option>
                {subjects.map((sub) => {
                  const count = questions.filter((q) => q.subject === sub).length;
                  return (
                    <option key={sub} value={sub}>
                      {sub} ({count} soal)
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={questions.length === 0}
            onClick={handleExport}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-sm font-bold neon-cta disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export Bank Soal (.xlsx)</span>
          </button>
        </section>
      </div>

      {/* Preview Table */}
      {parsed && (
        <section className="bg-white border border-slate-200 shadow-xs rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Pratinjau Hasil Pembacaan Excel
              </h3>
              <p className="text-xs text-slate-600 font-mono">
                {parsed.validQuestions.length} soal valid · {parsed.errors.length} baris bermasalah
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setParsed(null);
                  setFileName('');
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={importing || parsed.validQuestions.length === 0}
                onClick={handleConfirmImport}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {importing
                  ? 'Mengimpor...'
                  : `Simpan ${parsed.validQuestions.length} Soal ke Bank Soal`}
              </button>
            </div>
          </div>

          {parsed.errors.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-800 space-y-1">
              <div className="font-semibold">Baris yang dilewati karena format tidak sesuai:</div>
              {parsed.errors.map((err, i) => (
                <div key={i}>
                  Baris {err.rowNumber}: {err.message}
                </div>
              ))}
            </div>
          )}

          {parsed.validQuestions.length > 0 && (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-[#31679B] text-left font-semibold text-white">
                  <tr>
                    <th className="py-2.5 px-4">No</th>
                    <th className="py-2.5 px-4">Mapel</th>
                    <th className="py-2.5 px-4">Tipe</th>
                    <th className="py-2.5 px-4">Pertanyaan</th>
                    <th className="py-2.5 px-4 text-right">Bobot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700">
                  {parsed.validQuestions.map((q, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono">{idx + 1}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{q.subject}</td>
                      <td className="py-2.5 px-4 font-mono text-[#31679B]">{q.type}</td>
                      <td className="py-2.5 px-4 max-w-md truncate">{q.prompt}</td>
                      <td className="py-2.5 px-4 text-right font-mono">{q.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
