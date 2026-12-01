import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Lock,
  Maximize2,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { api, type StartExamResponse } from '../../lib/api';
import type { AuthUser, StudentQuestion, ViolationType } from '../../types';
import { MediaRenderer } from '../MediaRenderer';

interface ExamRunnerProps {
  user: AuthUser;
  examData: StartExamResponse;
  onFinished: (result: { score: number; maxScore: number; percentage: number; showScore: boolean }) => void;
}

export const ExamRunner: React.FC<ExamRunnerProps> = ({ user, examData, onFinished }) => {
  const { exam, questions } = examData;
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, unknown>>(examData.session.answers || {});
  const [flaggedIds, setFlaggedIds] = useState<string[]>(examData.session.flaggedIds || []);
  const [remainingSeconds, setRemainingSeconds] = useState(examData.session.remainingSeconds);
  const [sessionStatus, setSessionStatus] = useState<'in_progress' | 'locked' | 'submitted'>(
    examData.session.status
  );
  const [violationCount, setViolationCount] = useState(examData.session.violationCount);
  const [lockReason, setLockReason] = useState(examData.session.lockReason || '');
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(Boolean(document.fullscreenElement));

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const statusRef = useRef(sessionStatus);
  statusRef.current = sessionStatus;
  const lastViolationAtRef = useRef<number>(0);

  const requestFullscreenSafe = useCallback(() => {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);

  const exitFullscreenSafe = useCallback(() => {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const triggerViolation = useCallback(
    async (type: ViolationType, description: string) => {
      if (statusRef.current !== 'in_progress') return;
      const now = Date.now();
      if (now - lastViolationAtRef.current < 1800) return;
      lastViolationAtRef.current = now;

      try {
        const res = await api.reportViolation(examData.session.id, type, description);
        setViolationCount(res.violationCount);
        setSessionStatus(res.status);
        if (res.status === 'locked') {
          setLockReason(res.lockReason || description);
          setWarningMessage(null);
        } else {
          setWarningMessage(
            `Pelanggaran ke-${res.violationCount} dari batas ${res.maxViolations}: ${description}`
          );
        }
      } catch {
        // Ignore transient network errors
      }
    },
    [examData.session.id]
  );

  useEffect(() => {
    if (exam.lockBrowser) {
      requestFullscreenSafe();
    }
  }, [exam.lockBrowser, requestFullscreenSafe]);

  useEffect(() => {
    if (sessionStatus === 'submitted') return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sessionStatus]);

  useEffect(() => {
    if (remainingSeconds === 0 && sessionStatus === 'in_progress' && !submitting) {
      void handleFinalSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSeconds, sessionStatus]);

  useEffect(() => {
    if (sessionStatus !== 'locked') return;
    const interval = window.setInterval(async () => {
      try {
        const st = await api.pollSessionStatus(examData.session.id);
        setViolationCount(st.violationCount);
        if (st.status === 'in_progress') {
          setSessionStatus('in_progress');
          setLockReason('');
          if (exam.lockBrowser) requestFullscreenSafe();
        } else if (st.status === 'submitted') {
          setSessionStatus('submitted');
          exitFullscreenSafe();
          onFinished({ score: 0, maxScore: 0, percentage: 0, showScore: false });
        }
      } catch {
        // Ignore poll failure
      }
    }, 3000);
    return () => window.clearInterval(interval);
  }, [sessionStatus, examData.session.id, exam.lockBrowser, requestFullscreenSafe, exitFullscreenSafe, onFinished]);

  useEffect(() => {
    if (!exam.lockBrowser) return;

    const onVisibilityChange = () => {
      if (document.hidden && statusRef.current === 'in_progress') {
        void triggerViolation(
          'tab_switch',
          'Siswa berpindah tab atau keluar dari jendela aplikasi ujian.'
        );
      }
    };

    const onWindowBlur = () => {
      if (statusRef.current === 'in_progress') {
        void triggerViolation(
          'window_blur',
          'Fokus aplikasi ujian hilang (berpindah jendela / aplikasi lain).'
        );
      }
    };

    const onFullscreenChange = () => {
      const full = Boolean(document.fullscreenElement);
      setIsFullscreen(full);
      if (!full && statusRef.current === 'in_progress') {
        void triggerViolation(
          'fullscreen_exit',
          'Siswa keluar dari mode layar penuh (Fullscreen) sebelum ujian selesai.'
        );
      }
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (statusRef.current !== 'submitted') {
        e.preventDefault();
        e.returnValue = 'Ujian sedang berlangsung dan terkunci. Anda tidak dapat keluar sebelum menyelesaikan ujian.';
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onCopyPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      void triggerViolation('restricted_key', 'Percobaan menyalin/menempel teks saat ujian.');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'u', 'p', 's'].includes(key)) ||
        (e.ctrlKey && e.shiftKey && ['i', 'j', 'c'].includes(key))
      ) {
        e.preventDefault();
        void triggerViolation(
          'restricted_key',
          `Menekan tombol terlarang (${e.ctrlKey ? 'Ctrl+' : ''}${e.key.toUpperCase()}) selama ujian.`
        );
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('copy', onCopyPaste);
    document.addEventListener('cut', onCopyPaste);
    document.addEventListener('paste', onCopyPaste);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('copy', onCopyPaste);
      document.removeEventListener('cut', onCopyPaste);
      document.removeEventListener('paste', onCopyPaste);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [exam.lockBrowser, triggerViolation]);

  const persistProgress = async (nextAnswers: Record<string, unknown>, nextFlags: string[]) => {
    try {
      await api.saveSessionProgress(examData.session.id, nextAnswers, nextFlags);
    } catch {
      // Keep local answers intact
    }
  };

  const handleAnswerChange = (qId: string, value: unknown) => {
    if (sessionStatus !== 'in_progress') return;
    const next = { ...answers, [qId]: value };
    setAnswers(next);
    void persistProgress(next, flaggedIds);
  };

  const toggleFlag = (qId: string) => {
    const next = flaggedIds.includes(qId)
      ? flaggedIds.filter((id) => id !== qId)
      : [...flaggedIds, qId];
    setFlaggedIds(next);
    void persistProgress(answers, next);
  };

  const handleFinalSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await api.submitExam(examData.session.id, answersRef.current);
      setSessionStatus('submitted');
      exitFullscreenSafe();
      onFinished({
        score: res.session.score,
        maxScore: res.session.maxScore,
        percentage: res.session.percentage,
        showScore: res.showScore,
      });
    } catch (err) {
      setWarningMessage(err instanceof Error ? err.message : 'Gagal mengirim jawaban.');
    } finally {
      setSubmitting(false);
      setConfirmSubmitOpen(false);
    }
  };

  const formatTimer = (sec: number): string => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  const currentQuestion: StudentQuestion | undefined = questions[currentIdx];
  const answeredCount = questions.filter((q) => {
    const val = answers[q.id];
    if (val === undefined || val === null || val === '') return false;
    if (Array.isArray(val)) return val.length > 0;
    if (typeof val === 'object') return Object.keys(val as Record<string, unknown>).length > 0;
    return true;
  }).length;

  const questionTypeLabel: Record<string, string> = {
    pilihan_ganda: 'Pilihan Ganda',
    pilihan_ganda_kompleks: 'Pilihan Ganda Kompleks',
    benar_salah: 'Benar / Salah',
    menjodohkan: 'Menjodohkan',
    isian_singkat: 'Isian Singkat',
  };

  return (
    <div className="min-h-screen bg-[#F1F4F8] text-slate-900 flex flex-col select-none">
      {/* Locked Exam Bar — Puspendik Blue */}
      <header className="bg-[#31679B] text-white px-6 py-3.5 flex items-center justify-between gap-6 border-b border-[#24527E] shadow-xs">
        <div className="min-w-0">
          <div className="text-sm font-bold truncate">{exam.title}</div>
          <div className="text-xs text-blue-100 font-mono truncate">
            {user.nama} · {user.className} · Pelanggaran: {violationCount}/{exam.maxViolations}
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {exam.lockBrowser && !isFullscreen && sessionStatus === 'in_progress' && (
            <button
              type="button"
              onClick={requestFullscreenSafe}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 transition-colors whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Aktifkan Layar Penuh</span>
            </button>
          )}
          <div
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-mono text-sm font-bold tabular-nums border ${
              remainingSeconds <= 300
                ? 'bg-rose-600 border-rose-400 text-white'
                : 'bg-white border-white/80 text-[#235280]'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{formatTimer(remainingSeconds)}</span>
          </div>
          <button
            type="button"
            onClick={() => setConfirmSubmitOpen(true)}
            disabled={sessionStatus !== 'in_progress'}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Selesai Ujian</span>
          </button>
        </div>
      </header>

      {/* Main 2-Zone ANBK CBT Layout */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Question Area */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl shadow-xs p-6 lg:p-8 flex flex-col justify-between">
          {currentQuestion ? (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                  <span className="font-mono font-bold text-[#007BFF]">
                    Soal No. {currentIdx + 1} / {questions.length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{questionTypeLabel[currentQuestion.type]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Bobot {currentQuestion.points} poin</span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleFlag(currentQuestion.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    flaggedIds.includes(currentQuestion.id)
                      ? 'bg-amber-50 border-amber-400 text-amber-800'
                      : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{flaggedIds.includes(currentQuestion.id) ? 'Ditandai Ragu' : 'Tandai Ragu'}</span>
                </button>
              </div>

              <div className="mt-6 text-base lg:text-lg text-slate-900 leading-relaxed whitespace-pre-line">
                {currentQuestion.prompt}
              </div>

              <MediaRenderer media={currentQuestion.media} />

              {/* Render Question Input by Type */}
              <div className="mt-6 space-y-3">
                {currentQuestion.type === 'pilihan_ganda' &&
                  currentQuestion.options?.map((opt) => {
                    const selected = answers[currentQuestion.id] === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleAnswerChange(currentQuestion.id, opt.key)}
                        className={`w-full text-left flex items-start gap-3.5 p-4 rounded-xl border transition-colors ${
                          selected
                            ? 'border-[#007BFF] bg-blue-50/80 text-slate-900 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-[#007BFF]/60 hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                            selected
                              ? 'bg-[#007BFF] text-white'
                              : 'bg-slate-100 border border-slate-200 text-slate-700'
                          }`}
                        >
                          {opt.key}
                        </span>
                        <div className="flex-1 min-w-0 pt-0.5">
                          {opt.text && <div className="text-sm lg:text-base">{opt.text}</div>}
                          {opt.media && <MediaRenderer media={opt.media} compact />}
                        </div>
                      </button>
                    );
                  })}

                {currentQuestion.type === 'pilihan_ganda_kompleks' && (
                  <div className="space-y-2.5">
                    <p className="text-xs text-slate-500">
                      Pilih satu atau lebih jawaban yang benar.
                    </p>
                    {currentQuestion.options?.map((opt) => {
                      const currentArr = Array.isArray(answers[currentQuestion.id])
                        ? (answers[currentQuestion.id] as string[])
                        : [];
                      const checked = currentArr.includes(opt.key);
                      const toggleOpt = () => {
                        const nextArr = checked
                          ? currentArr.filter((k) => k !== opt.key)
                          : [...currentArr, opt.key];
                        handleAnswerChange(currentQuestion.id, nextArr);
                      };
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={toggleOpt}
                          className={`w-full text-left flex items-start gap-3.5 p-4 rounded-xl border transition-colors ${
                            checked
                              ? 'border-[#007BFF] bg-blue-50/80 text-slate-900 shadow-xs'
                              : 'border-slate-200 bg-white hover:border-[#007BFF]/60 hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-md border flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                              checked
                                ? 'bg-[#007BFF] border-[#007BFF] text-white'
                                : 'bg-slate-50 border-slate-300 text-slate-600'
                            }`}
                          >
                            {checked ? '✓' : opt.key}
                          </span>
                          <div className="flex-1 min-w-0">
                            {opt.text && <div className="text-sm lg:text-base">{opt.text}</div>}
                            {opt.media && <MediaRenderer media={opt.media} compact />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {currentQuestion.type === 'benar_salah' && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                    <table className="w-full text-sm">
                      <thead className="bg-[#31679B] text-left text-xs font-semibold text-white">
                        <tr>
                          <th className="py-3 px-4">Pernyataan</th>
                          <th className="py-3 px-4 text-center w-24">Benar</th>
                          <th className="py-3 px-4 text-center w-24">Salah</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {currentQuestion.statements?.map((st) => {
                          const currentObj =
                            (answers[currentQuestion.id] as Record<string, string> | undefined) ?? {};
                          const val = currentObj[st.id];
                          const setChoice = (choice: 'Benar' | 'Salah') => {
                            handleAnswerChange(currentQuestion.id, {
                              ...currentObj,
                              [st.id]: choice,
                            });
                          };
                          return (
                            <tr key={st.id} className="hover:bg-slate-50">
                              <td className="py-3.5 px-4 text-slate-800">{st.text}</td>
                              <td className="py-3.5 px-4 text-center">
                                <button
                                  type="button"
                                  onClick={() => setChoice('Benar')}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                    val === 'Benar'
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200'
                                  }`}
                                >
                                  Benar
                                </button>
                              </td>
                              <td className="py-3.5 px-4 text-center">
                                <button
                                  type="button"
                                  onClick={() => setChoice('Salah')}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                    val === 'Salah'
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200'
                                  }`}
                                >
                                  Salah
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {currentQuestion.type === 'menjodohkan' && (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-500">
                      Pilih pasangan jawaban yang paling tepat untuk setiap pernyataan di sebelah kiri.
                    </p>
                    {currentQuestion.matchingLeft?.map((leftItem) => {
                      const currentObj =
                        (answers[currentQuestion.id] as Record<string, string> | undefined) ?? {};
                      const selectedRight = currentObj[leftItem.id] ?? '';
                      return (
                        <div
                          key={leftItem.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/70"
                        >
                          <div className="font-medium text-sm text-slate-900">{leftItem.text}</div>
                          <select
                            value={selectedRight}
                            onChange={(e) => {
                              handleAnswerChange(currentQuestion.id, {
                                ...currentObj,
                                [leftItem.id]: e.target.value,
                              });
                            }}
                            className="sm:w-64 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#007BFF] focus:outline-none"
                          >
                            <option value="">-- Pilih Pasangan --</option>
                            {currentQuestion.matchingRightOptions?.map((optText) => (
                              <option key={optText} value={optText}>
                                {optText}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                )}

                {currentQuestion.type === 'isian_singkat' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-2">
                      Tulis jawaban Anda di bawah ini:
                    </label>
                    <textarea
                      rows={4}
                      value={typeof answers[currentQuestion.id] === 'string' ? (answers[currentQuestion.id] as string) : ''}
                      onChange={(e) => handleAnswerChange(currentQuestion.id, e.target.value)}
                      placeholder="Ketik jawaban singkat atau uraian..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#007BFF] focus:outline-none focus:ring-2 focus:ring-[#007BFF]/20"
                    />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-slate-500">Tidak ada soal pada ujian ini.</div>
          )}

          {/* Bottom Prev / Next Bar */}
          <div className="mt-8 pt-5 border-t border-slate-200 flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>

            {currentIdx < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#007BFF] hover:bg-[#0069D9] text-white text-sm font-bold neon-cta"
              >
                <span>Selanjutnya</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Selesaikan Ujian</span>
              </button>
            )}
          </div>
        </section>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Navigasi Nomor Soal</h3>
              <span className="text-xs font-mono font-semibold text-[#007BFF] tabular-nums">
                {answeredCount}/{questions.length} Terjawab
              </span>
            </div>

            <div className="mt-4 grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const val = answers[q.id];
                const isAnswered =
                  val !== undefined &&
                  val !== null &&
                  val !== '' &&
                  (!Array.isArray(val) || val.length > 0) &&
                  (typeof val !== 'object' || Object.keys(val as Record<string, unknown>).length > 0);
                const isFlagged = flaggedIds.includes(q.id);
                const isCurrent = idx === currentIdx;

                let btnClass = 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100';
                if (isFlagged) {
                  btnClass = 'bg-amber-400 text-slate-950 border-amber-500';
                } else if (isAnswered) {
                  btnClass = 'bg-[#007BFF] text-white border-[#0069D9]';
                }
                if (isCurrent) {
                  btnClass += ' ring-2 ring-slate-900 ring-offset-2 ring-offset-white';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-10 rounded-lg border text-xs font-mono font-bold transition-all ${btnClass}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-200 grid grid-cols-2 gap-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-[#007BFF] inline-block" />
                <span>Sudah Dijawab</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-amber-400 border border-amber-500 inline-block" />
                <span>Ragu-ragu</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-slate-50 border border-slate-300 inline-block" />
                <span>Belum Dijawab</span>
              </div>
            </div>
          </div>

          {exam.lockBrowser && (
            <div className="bg-white border border-slate-200 text-slate-700 rounded-2xl shadow-xs p-5 text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold text-[#235280]">
                <Lock className="w-4 h-4" />
                <span>Mode Kunci Aplikasi Aktif</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Aplikasi dikunci selama ujian berlangsung. Keluar dari layar penuh, berpindah tab,
                atau menutup jendela akan dicatat sebagai pelanggaran dan mengunci sesi ujian hingga
                selesai atau dibuka oleh pengawas.
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Warning Modal (Pre-Lock) */}
      {warningMessage && sessionStatus === 'in_progress' && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-6">
          <div className="bg-white border border-amber-300 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3 text-amber-600">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-lg font-bold text-slate-900">Peringatan Pelanggaran Ujian</h3>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{warningMessage}</p>
            <p className="text-xs text-slate-500">
              Jika mencapai {exam.maxViolations} pelanggaran, sesi ujian Anda akan dikunci otomatis.
            </p>
            <button
              type="button"
              onClick={() => {
                setWarningMessage(null);
                if (exam.lockBrowser) requestFullscreenSafe();
              }}
              className="w-full py-2.5 px-4 rounded-full bg-[#007BFF] hover:bg-[#0069D9] text-white text-sm font-bold neon-cta"
            >
              Kembali ke Layar Penuh & Lanjutkan Ujian
            </button>
          </div>
        </div>
      )}

      {/* Locked Overlay */}
      {sessionStatus === 'locked' && (
        <div className="fixed inset-0 z-50 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="bg-white border border-rose-300 rounded-2xl max-w-lg w-full p-8 text-center space-y-5 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Aplikasi Ujian Terkunci</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {lockReason ||
                  'Anda terdeteksi keluar dari aplikasi ujian. Sesi ujian dikunci otomatis dan pelanggaran telah dikirim ke Panel Admin.'}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 space-y-1">
              <div>
                Peserta: <span className="font-semibold text-slate-900">{user.nama}</span> ({user.className})
              </div>
              <div className="font-mono">
                Total Pelanggaran Tercatat: <span className="font-bold text-rose-600">{violationCount}</span>
              </div>
              <div className="font-mono">
                Sisa Waktu: <span className="font-semibold text-[#007BFF]">{formatTimer(remainingSeconds)}</span>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Anda tidak dapat keluar atau melanjutkan sebelum ujian selesai atau pengawas membuka
              kunci sesi Anda dari menu Pelanggaran di Panel Admin. Halaman ini akan terbuka otomatis
              setelah diizinkan pengawas.
            </p>
          </div>
        </div>
      )}

      {/* Confirm Submit Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-6">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Kumpulkan Jawaban Ujian?</h3>
            <p className="text-sm text-slate-600">
              Anda telah menjawab{' '}
              <span className="font-semibold text-[#007BFF]">
                {answeredCount} dari {questions.length} soal
              </span>
              . Setelah dikumpulkan, Anda tidak dapat mengubah jawaban dan aplikasi akan dibuka
              kuncinya.
            </p>
            {flaggedIds.length > 0 && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Masih ada {flaggedIds.length} soal yang ditandai ragu-ragu.
              </p>
            )}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinalSubmit}
                className="px-5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold disabled:opacity-50"
              >
                {submitting ? 'Mengirim...' : 'Ya, Kumpulkan Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
