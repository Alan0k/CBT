import React, { useState } from 'react';
import { Calendar, Edit2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import type {
  Classroom,
  Exam,
  MatchingPair,
  MediaAttachment,
  Question,
  QuestionOption,
  QuestionType,
  TrueFalseStatement,
} from '../../types';
import { MediaRenderer } from '../MediaRenderer';
import { MediaInput } from './MediaInput';

interface AdminQuestionsExamsProps {
  classrooms: Classroom[];
  questions: Question[];
  exams: Exam[];
  onRefresh: () => Promise<void>;
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  pilihan_ganda: 'Pilihan Ganda',
  pilihan_ganda_kompleks: 'Pilihan Ganda Kompleks',
  benar_salah: 'Benar / Salah',
  menjodohkan: 'Menjodohkan',
  isian_singkat: 'Isian Singkat / Esai',
};

export const AdminQuestionsExams: React.FC<AdminQuestionsExamsProps> = ({
  classrooms,
  questions,
  exams,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'bank' | 'exams'>('bank');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Question Modal State
  const [qModalOpen, setQModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [qSubject, setQSubject] = useState('Matematika');
  const [qType, setQType] = useState<QuestionType>('pilihan_ganda');
  const [qPrompt, setQPrompt] = useState('');
  const [qMedia, setQMedia] = useState<MediaAttachment | undefined>(undefined);
  const [qPoints, setQPoints] = useState(10);
  const [qDifficulty, setQDifficulty] = useState<'Mudah' | 'Sedang' | 'Sulit'>('Sedang');
  const [qExplanation, setQExplanation] = useState('');
  const [qOptions, setQOptions] = useState<QuestionOption[]>([
    { key: 'A', text: '' },
    { key: 'B', text: '' },
    { key: 'C', text: '' },
    { key: 'D', text: '' },
  ]);
  const [qCorrectOpt, setQCorrectOpt] = useState('A');
  const [qCorrectOpts, setQCorrectOpts] = useState<string[]>(['A']);
  const [qStatements, setQStatements] = useState<TrueFalseStatement[]>([
    { id: 'st-1', text: '', answer: 'Benar' },
    { id: 'st-2', text: '', answer: 'Salah' },
  ]);
  const [qPairs, setQPairs] = useState<MatchingPair[]>([
    { id: 'pr-1', left: '', right: '' },
    { id: 'pr-2', left: '', right: '' },
  ]);
  const [qCorrectAnswer, setQCorrectAnswer] = useState('');

  // Exam Modal State
  const [exModalOpen, setExModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [exTitle, setExTitle] = useState('');
  const [exSubject, setExSubject] = useState('Matematika');
  const [exDescription, setExDescription] = useState('');
  const [exClassIds, setExClassIds] = useState<string[]>([]);
  const [exQuestionIds, setExQuestionIds] = useState<string[]>([]);
  const [exDuration, setExDuration] = useState(60);
  const [exToken, setExToken] = useState('WKB123');
  const [exRequireToken, setExRequireToken] = useState(true);
  const [exShuffleQ, setExShuffleQ] = useState(false);
  const [exShuffleOpt, setExShuffleOpt] = useState(false);
  const [exLockBrowser, setExLockBrowser] = useState(true);
  const [exMaxViolations, setExMaxViolations] = useState(2);
  const [exStatus, setExStatus] = useState<'draft' | 'aktif' | 'selesai'>('aktif');

  const subjects = Array.from(new Set(questions.map((q) => q.subject))).sort();

  const filteredQuestions = questions.filter((q) => {
    if (subjectFilter !== 'all' && q.subject !== subjectFilter) return false;
    if (typeFilter !== 'all' && q.type !== typeFilter) return false;
    return true;
  });

  const openCreateQuestion = () => {
    setEditingQuestion(null);
    setQSubject('Matematika');
    setQType('pilihan_ganda');
    setQPrompt('');
    setQMedia(undefined);
    setQPoints(10);
    setQDifficulty('Sedang');
    setQExplanation('');
    setQOptions([
      { key: 'A', text: '' },
      { key: 'B', text: '' },
      { key: 'C', text: '' },
      { key: 'D', text: '' },
    ]);
    setQCorrectOpt('A');
    setQCorrectOpts(['A']);
    setQStatements([
      { id: `st-${Date.now()}-1`, text: '', answer: 'Benar' },
      { id: `st-${Date.now()}-2`, text: '', answer: 'Salah' },
    ]);
    setQPairs([
      { id: `pr-${Date.now()}-1`, left: '', right: '' },
      { id: `pr-${Date.now()}-2`, left: '', right: '' },
    ]);
    setQCorrectAnswer('');
    setError(null);
    setQModalOpen(true);
  };

  const openEditQuestion = (q: Question) => {
    setEditingQuestion(q);
    setQSubject(q.subject);
    setQType(q.type);
    setQPrompt(q.prompt);
    setQMedia(q.media);
    setQPoints(q.points);
    setQDifficulty(q.difficulty);
    setQExplanation(q.explanation || '');
    setQOptions(
      q.options && q.options.length > 0
        ? q.options
        : [
            { key: 'A', text: '' },
            { key: 'B', text: '' },
            { key: 'C', text: '' },
            { key: 'D', text: '' },
          ]
    );
    setQCorrectOpt(q.correctOption || 'A');
    setQCorrectOpts(q.correctOptions || ['A']);
    setQStatements(
      q.statements && q.statements.length > 0
        ? q.statements
        : [{ id: `st-${Date.now()}`, text: '', answer: 'Benar' }]
    );
    setQPairs(
      q.pairs && q.pairs.length > 0
        ? q.pairs
        : [{ id: `pr-${Date.now()}`, left: '', right: '' }]
    );
    setQCorrectAnswer(q.correctAnswer || '');
    setError(null);
    setQModalOpen(true);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const payload: Omit<Question, 'id' | 'createdAt'> = {
        subject: qSubject.trim(),
        type: qType,
        prompt: qPrompt.trim(),
        media: qMedia,
        points: Number(qPoints) || 10,
        difficulty: qDifficulty,
        explanation: qExplanation.trim(),
      };

      if (qType === 'pilihan_ganda') {
        const validOpts = qOptions.filter(
          (o) => o.text.trim().length > 0 || Boolean(o.media?.url)
        );
        if (validOpts.length < 2) {
          setError('Isi minimal 2 opsi jawaban (teks atau media).');
          setBusy(false);
          return;
        }
        payload.options = validOpts;
        payload.correctOption = qCorrectOpt;
      } else if (qType === 'pilihan_ganda_kompleks') {
        const validOpts = qOptions.filter(
          (o) => o.text.trim().length > 0 || Boolean(o.media?.url)
        );
        if (validOpts.length < 2) {
          setError('Isi minimal 2 opsi jawaban (teks atau media).');
          setBusy(false);
          return;
        }
        payload.options = validOpts;
        payload.correctOptions = qCorrectOpts;
      } else if (qType === 'benar_salah') {
        payload.statements = qStatements.filter((s) => s.text.trim().length > 0);
      } else if (qType === 'menjodohkan') {
        payload.pairs = qPairs.filter((p) => p.left.trim() && p.right.trim());
      } else if (qType === 'isian_singkat') {
        payload.correctAnswer = qCorrectAnswer.trim();
      }

      if (editingQuestion) {
        await api.updateQuestion(editingQuestion.id, payload);
      } else {
        await api.createQuestion(payload);
      }
      setQModalOpen(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan soal.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    setBusy(true);
    try {
      await api.deleteQuestion(id);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const openCreateExam = () => {
    setEditingExam(null);
    setExTitle('');
    setExSubject(subjects[0] || 'Matematika');
    setExDescription('');
    setExClassIds(classrooms.slice(0, 2).map((c) => c.id));
    setExQuestionIds([]);
    setExDuration(60);
    setExToken(Math.random().toString(36).substring(2, 8).toUpperCase());
    setExRequireToken(true);
    setExShuffleQ(false);
    setExShuffleOpt(false);
    setExLockBrowser(true);
    setExMaxViolations(2);
    setExStatus('aktif');
    setError(null);
    setExModalOpen(true);
  };

  const openEditExam = (ex: Exam) => {
    setEditingExam(ex);
    setExTitle(ex.title);
    setExSubject(ex.subject);
    setExDescription(ex.description);
    setExClassIds(ex.classIds);
    setExQuestionIds(ex.questionIds);
    setExDuration(ex.durationMinutes);
    setExToken(ex.token);
    setExRequireToken(ex.requireToken);
    setExShuffleQ(ex.shuffleQuestions);
    setExShuffleOpt(ex.shuffleOptions);
    setExLockBrowser(ex.lockBrowser);
    setExMaxViolations(ex.maxViolations);
    setExStatus(ex.status);
    setError(null);
    setExModalOpen(true);
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (exClassIds.length === 0) {
      setError('Pilih minimal satu kelas peserta.');
      return;
    }
    setBusy(true);
    try {
      const payload: Omit<Exam, 'id' | 'createdAt'> = {
        title: exTitle.trim(),
        subject: exSubject.trim(),
        description: exDescription.trim(),
        classIds: exClassIds,
        questionIds: exQuestionIds,
        durationMinutes: Number(exDuration) || 60,
        token: exToken.trim().toUpperCase(),
        requireToken: exRequireToken,
        shuffleQuestions: exShuffleQ,
        shuffleOptions: exShuffleOpt,
        lockBrowser: exLockBrowser,
        maxViolations: Number(exMaxViolations) || 2,
        status: exStatus,
      };
      if (editingExam) {
        await api.updateExam(editingExam.id, payload);
      } else {
        await api.createExam(payload);
      }
      setExModalOpen(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal ujian.');
    } finally {
      setBusy(false);
    }
  };

  const handleExamStatusToggle = async (ex: Exam, status: 'draft' | 'aktif' | 'selesai') => {
    setBusy(true);
    try {
      await api.updateExam(ex.id, { status });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteExam = async (id: string) => {
    setBusy(true);
    try {
      await api.deleteExam(id);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Kelola Soal & Paket Ujian</h1>
          <p className="mt-1 text-sm text-slate-600">
            Susun bank soal 5 format AKM dan atur jadwal ujian beserta kebijakan penguncian layar.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 shadow-xs rounded-xl self-start">
          <button
            type="button"
            onClick={() => setSubTab('bank')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'bank'
                ? 'bg-[#007BFF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            Bank Soal ({questions.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('exams')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'exams'
                ? 'bg-[#007BFF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            Paket & Jadwal Ujian ({exams.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {subTab === 'bank' ? (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 shadow-xs rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              >
                <option value="all">Semua Mata Pelajaran</option>
                {subjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              >
                <option value="all">Semua Tipe Soal</option>
                {Object.entries(QUESTION_TYPE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={openCreateQuestion}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Soal Baru</span>
            </button>
          </div>

          <div className="space-y-3">
            {filteredQuestions.map((q, idx) => (
              <div
                key={q.id}
                className="bg-white border border-slate-200 shadow-xs rounded-2xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-bold text-[#31679B]">#{idx + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-800">{q.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span>{QUESTION_TYPE_LABELS[q.type]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{q.points} poin</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.difficulty}</span>
                  </div>
                  <div className="text-sm font-medium text-slate-900 whitespace-pre-line">
                    {q.prompt}
                  </div>
                  {q.media && <MediaRenderer media={q.media} compact />}
                  {q.type === 'pilihan_ganda' && q.options && (
                    <div className="text-xs text-slate-600 grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {q.options.map((o) => (
                        <div
                          key={o.key}
                          className={o.key === q.correctOption ? 'font-semibold text-emerald-700' : ''}
                        >
                          <div>
                            {o.key}. {o.text || (o.media ? `[${o.media.kind === 'video' ? 'Video' : 'Gambar'}]` : '')}{' '}
                            {o.key === q.correctOption ? '(Kunci)' : ''}
                          </div>
                          {o.media && <MediaRenderer media={o.media} compact />}
                        </div>
                      ))}
                    </div>
                  )}
                  {q.type === 'pilihan_ganda_kompleks' && q.options && (
                    <div className="text-xs text-slate-600 space-y-1.5 pt-1">
                      {q.options.map((o) => {
                        const isKey = q.correctOptions?.includes(o.key);
                        return (
                          <div key={o.key} className={isKey ? 'font-semibold text-emerald-700' : ''}>
                            <div>
                              [{isKey ? '✓' : ' '}] {o.key}.{' '}
                              {o.text || (o.media ? `[${o.media.kind === 'video' ? 'Video' : 'Gambar'}]` : '')}
                            </div>
                            {o.media && <MediaRenderer media={o.media} compact />}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {q.type === 'benar_salah' && q.statements && (
                    <div className="text-xs text-slate-600 space-y-0.5 pt-1">
                      {q.statements.map((st) => (
                        <div key={st.id}>
                          • {st.text} → <span className="font-semibold text-[#31679B]">{st.answer}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {q.type === 'menjodohkan' && q.pairs && (
                    <div className="text-xs text-slate-600 space-y-0.5 pt-1">
                      {q.pairs.map((p) => (
                        <div key={p.id}>
                          • {p.left} ⇄ <span className="font-semibold text-[#31679B]">{p.right}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {q.type === 'isian_singkat' && (
                    <div className="text-xs text-emerald-700 font-semibold pt-1">
                      Kunci Jawaban: {q.correctAnswer || '(Koreksi Manual)'}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditQuestion(q)}
                    className="p-2 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteQuestion(q.id)}
                    className="p-2 rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openCreateExam}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta"
            >
              <Calendar className="w-4 h-4" />
              <span>Buat Paket Ujian Baru</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {exams.map((ex) => {
              const targetClassNames = ex.classIds
                .map((id) => classrooms.find((c) => c.id === id)?.name)
                .filter(Boolean)
                .join(', ');

              return (
                <div
                  key={ex.id}
                  className="bg-white border border-slate-200 shadow-xs rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span
                        className={`font-semibold ${
                          ex.status === 'aktif'
                            ? 'text-emerald-700'
                            : ex.status === 'selesai'
                              ? 'text-slate-500'
                              : 'text-amber-700'
                        }`}
                      >
                        Status: {ex.status.toUpperCase()}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700">{ex.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{ex.questionIds.length} Soal</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{ex.durationMinutes} Menit</span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">{ex.title}</h3>
                    <div className="text-xs text-slate-600 space-y-1">
                      <div>Kelas Target: {targetClassNames}</div>
                      <div className="font-mono">
                        Token:{' '}
                        <span className="font-bold text-[#31679B]">
                          {ex.requireToken ? ex.token : 'Tidak Wajib'}
                        </span>{' '}
                        · Kunci Layar:{' '}
                        {ex.lockBrowser ? `Aktif (Maks ${ex.maxViolations}x pelanggaran)` : 'Nonaktif'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {ex.status !== 'aktif' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleExamStatusToggle(ex, 'aktif')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        Aktifkan Ujian
                      </button>
                    )}
                    {ex.status === 'aktif' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleExamStatusToggle(ex, 'selesai')}
                        className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Tandai Selesai
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditExam(ex)}
                      className="p-2 rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDeleteExam(ex.id)}
                      className="p-2 rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Question Editor Modal */}
      {qModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <form
            onSubmit={handleSaveQuestion}
            className="bg-white border border-slate-200 shadow-2xl rounded-2xl max-w-2xl w-full p-6 space-y-4 my-8"
          >
            <h3 className="text-lg font-bold text-slate-900">
              {editingQuestion ? 'Edit Butir Soal' : 'Tambah Butir Soal Baru'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Mata Pelajaran</label>
                <input
                  type="text"
                  required
                  value={qSubject}
                  onChange={(e) => setQSubject(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Tipe Soal</label>
                <select
                  value={qType}
                  onChange={(e) => setQType(e.target.value as QuestionType)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                >
                  {Object.entries(QUESTION_TYPE_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Bobot</label>
                  <input
                    type="number"
                    min={1}
                    value={qPoints}
                    onChange={(e) => setQPoints(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#007BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Kesulitan</label>
                  <select
                    value={qDifficulty}
                    onChange={(e) =>
                      setQDifficulty(e.target.value as 'Mudah' | 'Sedang' | 'Sulit')
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                  >
                    <option value="Mudah">Mudah</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Sulit">Sulit</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Pertanyaan</label>
              <textarea
                rows={3}
                required
                value={qPrompt}
                onChange={(e) => setQPrompt(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>

            <MediaInput
              label="Media Soal (Gambar / Video — Opsional)"
              value={qMedia}
              onChange={setQMedia}
            />

            {(qType === 'pilihan_ganda' || qType === 'pilihan_ganda_kompleks') && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700">
                    Opsi Jawaban & Kunci ({qType === 'pilihan_ganda' ? 'Pilih 1' : 'Centang Benar'})
                  </label>
                  {qOptions.length < 5 && (
                    <button
                      type="button"
                      onClick={() =>
                        setQOptions((prev) => [...prev, { key: 'E', text: '' }])
                      }
                      className="text-xs font-semibold text-[#007BFF] hover:underline"
                    >
                      + Tambah Opsi E
                    </button>
                  )}
                </div>
                {qOptions.map((opt, i) => (
                  <div
                    key={opt.key}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      {qType === 'pilihan_ganda' ? (
                        <input
                          type="radio"
                          name="correct-opt"
                          checked={qCorrectOpt === opt.key}
                          onChange={() => setQCorrectOpt(opt.key)}
                          className="accent-[#007BFF]"
                        />
                      ) : (
                        <input
                          type="checkbox"
                          checked={qCorrectOpts.includes(opt.key)}
                          onChange={(e) => {
                            setQCorrectOpts((prev) =>
                              e.target.checked
                                ? [...prev, opt.key]
                                : prev.filter((k) => k !== opt.key)
                            );
                          }}
                          className="accent-[#007BFF]"
                        />
                      )}
                      <span className="w-6 text-xs font-bold font-mono text-[#31679B]">
                        {opt.key}.
                      </span>
                      <input
                        type="text"
                        value={opt.text}
                        onChange={(e) => {
                          const next = [...qOptions];
                          next[i] = { ...next[i], text: e.target.value };
                          setQOptions(next);
                        }}
                        placeholder={`Teks opsi ${opt.key} (opsional jika melampirkan media)`}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                      />
                    </div>
                    <div className="pl-8">
                      <MediaInput
                        compact
                        value={opt.media}
                        onChange={(media) => {
                          const next = [...qOptions];
                          next[i] = { ...next[i], media };
                          setQOptions(next);
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {qType === 'benar_salah' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">Daftar Pernyataan</label>
                  <button
                    type="button"
                    onClick={() =>
                      setQStatements((prev) => [
                        ...prev,
                        { id: `st-${Date.now()}`, text: '', answer: 'Benar' },
                      ])
                    }
                    className="text-xs font-semibold text-[#007BFF] hover:underline"
                  >
                    + Tambah Pernyataan
                  </button>
                </div>
                {qStatements.map((st, i) => (
                  <div key={st.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={st.text}
                      onChange={(e) => {
                        const next = [...qStatements];
                        next[i] = { ...next[i], text: e.target.value };
                        setQStatements(next);
                      }}
                      placeholder="Teks pernyataan..."
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                    />
                    <select
                      value={st.answer}
                      onChange={(e) => {
                        const next = [...qStatements];
                        next[i] = { ...next[i], answer: e.target.value as 'Benar' | 'Salah' };
                        setQStatements(next);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#007BFF] focus:outline-none"
                    >
                      <option value="Benar">Benar</option>
                      <option value="Salah">Salah</option>
                    </select>
                  </div>
                ))}
              </div>
            )}

            {qType === 'menjodohkan' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">Pasangan Kiri ⇄ Kanan</label>
                  <button
                    type="button"
                    onClick={() =>
                      setQPairs((prev) => [...prev, { id: `pr-${Date.now()}`, left: '', right: '' }])
                    }
                    className="text-xs font-semibold text-[#007BFF] hover:underline"
                  >
                    + Tambah Pasangan
                  </button>
                </div>
                {qPairs.map((p, i) => (
                  <div key={p.id} className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={p.left}
                      onChange={(e) => {
                        const next = [...qPairs];
                        next[i] = { ...next[i], left: e.target.value };
                        setQPairs(next);
                      }}
                      placeholder="Sisi Kiri"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={p.right}
                      onChange={(e) => {
                        const next = [...qPairs];
                        next[i] = { ...next[i], right: e.target.value };
                        setQPairs(next);
                      }}
                      placeholder="Pasangan Kanan"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}

            {qType === 'isian_singkat' && (
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Kunci Jawaban Singkat (Kosongkan jika ingin dikoreksi manual)
                </label>
                <input
                  type="text"
                  value={qCorrectAnswer}
                  onChange={(e) => setQCorrectAnswer(e.target.value)}
                  placeholder="Contoh: 126"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700">Pembahasan (Opsional)</label>
              <input
                type="text"
                value={qExplanation}
                onChange={(e) => setQExplanation(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta"
              >
                {busy ? 'Menyimpan...' : 'Simpan Soal'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Exam Package Modal */}
      {exModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <form
            onSubmit={handleSaveExam}
            className="bg-white border border-slate-200 shadow-2xl rounded-2xl max-w-2xl w-full p-6 space-y-4 my-8"
          >
            <h3 className="text-lg font-bold text-slate-900">
              {editingExam ? 'Edit Paket Ujian' : 'Buat Paket Ujian Baru'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Judul Ujian</label>
                <input
                  type="text"
                  required
                  value={exTitle}
                  onChange={(e) => setExTitle(e.target.value)}
                  placeholder="Misal: PAS Matematika Kelas VIII"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Mata Pelajaran</label>
                <input
                  type="text"
                  required
                  value={exSubject}
                  onChange={(e) => setExSubject(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Deskripsi / Petunjuk</label>
              <input
                type="text"
                value={exDescription}
                onChange={(e) => setExDescription(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Durasi (Menit)</label>
                <input
                  type="number"
                  min={5}
                  value={exDuration}
                  onChange={(e) => setExDuration(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#007BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Token Ujian</label>
                <div className="mt-1 flex gap-1">
                  <input
                    type="text"
                    value={exToken}
                    onChange={(e) => setExToken(e.target.value.toUpperCase())}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-mono font-bold uppercase text-[#31679B] focus:border-[#007BFF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setExToken(Math.random().toString(36).substring(2, 8).toUpperCase())
                    }
                    className="p-2 rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                    title="Acak Token"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Batas Pelanggaran</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={exMaxViolations}
                  onChange={(e) => setExMaxViolations(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#007BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Status</label>
                <select
                  value={exStatus}
                  onChange={(e) => setExStatus(e.target.value as 'draft' | 'aktif' | 'selesai')}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                >
                  <option value="draft">Draft</option>
                  <option value="aktif">Aktif</option>
                  <option value="selesai">Selesai</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-slate-700 pt-1">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={exRequireToken}
                  onChange={(e) => setExRequireToken(e.target.checked)}
                  className="accent-[#007BFF]"
                />
                <span>Wajib Token Masuk</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={exLockBrowser}
                  onChange={(e) => setExLockBrowser(e.target.checked)}
                  className="accent-[#007BFF]"
                />
                <span>Kunci Layar Penuh & Deteksi Keluar</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={exShuffleQ}
                  onChange={(e) => setExShuffleQ(e.target.checked)}
                  className="accent-[#007BFF]"
                />
                <span>Acak Urutan Soal</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={exShuffleOpt}
                  onChange={(e) => setExShuffleOpt(e.target.checked)}
                  className="accent-[#007BFF]"
                />
                <span>Acak Pilihan Jawaban</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Kelas Target Peserta
              </label>
              <div className="flex flex-wrap gap-2">
                {classrooms.map((cls) => {
                  const checked = exClassIds.includes(cls.id);
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() =>
                        setExClassIds((prev) =>
                          checked ? prev.filter((id) => id !== cls.id) : [...prev, cls.id]
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                        checked
                          ? 'bg-[#007BFF] border-[#007BFF] text-white'
                          : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {cls.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Pilih Soal dari Bank Soal ({exQuestionIds.length} terpilih)
              </label>
              <div className="max-h-48 overflow-y-auto border border-slate-200 bg-slate-50 rounded-xl divide-y divide-slate-200">
                {questions.map((q) => {
                  const checked = exQuestionIds.includes(q.id);
                  return (
                    <label
                      key={q.id}
                      className="flex items-start gap-2.5 p-2.5 hover:bg-white cursor-pointer text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setExQuestionIds((prev) =>
                            checked ? prev.filter((id) => id !== q.id) : [...prev, q.id]
                          )
                        }
                        className="mt-0.5 accent-[#007BFF]"
                      />
                      <div>
                        <span className="font-semibold text-[#31679B]">
                          [{q.subject} · {QUESTION_TYPE_LABELS[q.type]}]
                        </span>{' '}
                        <span className="text-slate-700">{q.prompt}</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold neon-cta"
              >
                {busy ? 'Menyimpan...' : 'Simpan Paket Ujian'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
