export type QuestionType =
  | 'pilihan_ganda'
  | 'pilihan_ganda_kompleks'
  | 'benar_salah'
  | 'menjodohkan'
  | 'isian_singkat';

export interface MediaAttachment {
  kind: 'image' | 'video';
  url: string;
  caption?: string;
}

export interface QuestionOption {
  key: string;
  text: string;
  media?: MediaAttachment;
}

export interface TrueFalseStatement {
  id: string;
  text: string;
  answer: 'Benar' | 'Salah';
}

export interface MatchingPair {
  id: string;
  left: string;
  right: string;
}

export interface Question {
  id: string;
  subject: string;
  type: QuestionType;
  prompt: string;
  media?: MediaAttachment;
  options?: QuestionOption[];
  correctOption?: string;
  correctOptions?: string[];
  statements?: TrueFalseStatement[];
  pairs?: MatchingPair[];
  correctAnswer?: string;
  points: number;
  difficulty: 'Mudah' | 'Sedang' | 'Sulit';
  explanation?: string;
  createdAt: string;
}

// Student-safe question payload (answer keys stripped)
export interface StudentQuestion {
  id: string;
  subject: string;
  type: QuestionType;
  prompt: string;
  media?: MediaAttachment;
  options?: QuestionOption[];
  statements?: { id: string; text: string }[];
  matchingLeft?: { id: string; text: string }[];
  matchingRightOptions?: string[];
  points: number;
}

export interface Classroom {
  id: string;
  name: string;
  jenjang: 7 | 8 | 9;
  waliKelas: string;
}

export interface Student {
  id: string;
  nisn: string;
  nama: string;
  classId: string;
  jenisKelamin: 'L' | 'P';
  hasPin: boolean;
}

export interface Exam {
  id: string;
  title: string;
  subject: string;
  description: string;
  classIds: string[];
  questionIds: string[];
  durationMinutes: number;
  token: string;
  requireToken: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  lockBrowser: boolean;
  maxViolations: number;
  status: 'draft' | 'aktif' | 'selesai';
  createdAt: string;
}

export interface ExamSession {
  id: string;
  examId: string;
  studentId: string;
  startedAt: string;
  submittedAt?: string;
  status: 'in_progress' | 'locked' | 'submitted';
  answers: Record<string, unknown>;
  flaggedIds: string[];
  questionOrder: string[];
  violationCount: number;
  lockReason?: string;
  score: number;
  maxScore: number;
  percentage: number;
  manualScores: Record<string, number>;
}

export type ViolationType =
  | 'fullscreen_exit'
  | 'tab_switch'
  | 'window_blur'
  | 'exit_attempt'
  | 'restricted_key';

export interface ViolationLog {
  id: string;
  sessionId: string;
  examId: string;
  studentId: string;
  type: ViolationType;
  description: string;
  timestamp: string;
  resolved: boolean;
}

export interface SchoolSettings {
  schoolName: string;
  npsn: string;
  principalName: string;
  principalNip: string;
  address: string;
  academicYear: string;
  defaultLockBrowser: boolean;
  defaultMaxViolations: number;
  showScoreToStudent: boolean;
  showLeaderboardToStudent: boolean;
}

export interface AuthUser {
  role: 'admin' | 'student';
  id: string;
  nama: string;
  nisn?: string;
  classId?: string;
  className?: string;
  jenjang?: 7 | 8 | 9;
}

export interface LeaderboardEntry {
  rank: number;
  studentId: string;
  nisn: string;
  nama: string;
  classId: string;
  className: string;
  jenjang: 7 | 8 | 9;
  averageScore: number;
  examsCompleted: number;
  totalViolations: number;
}

export interface StudentScoreRecord {
  sessionId: string;
  examId: string;
  examTitle: string;
  subject: string;
  startedAt: string;
  submittedAt?: string;
  status: 'in_progress' | 'locked' | 'submitted';
  score: number;
  maxScore: number;
  percentage: number;
  violationCount: number;
}
