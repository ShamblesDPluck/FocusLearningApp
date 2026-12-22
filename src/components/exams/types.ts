export type TopicStatus = 'offen' | 'lernen' | 'wiederholen' | 'erledigt';

export interface ExamTopic {
  id: string;
  moduleId: string | null;
  examId: string | null;
  name: string;
  difficulty: number;
  estimatedMinutes: number;
  knowledge: number;
  status: TopicStatus;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Exam {
  id: string;
  semesterId: string | null;
  moduleId: string | null;
  name: string;
  date: string;
  time: string;
  room: string;
  difficulty: number;
  priority: number;
  knowledge: number;
  estimatedHours: number;
  goalGrade: number | null;
  repeatDays: number[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  moduleName: string | null;
  moduleColor: string | null;
  investedMinutes: number;
  plannedMinutes: number;
  topics: ExamTopic[];
}

export interface ModuleOption {
  id: string;
  name: string;
  color: string;
}

export interface SemesterOption {
  id: string;
  name: string;
}

export interface PdfOption {
  id: string;
  uploadId: string;
  name: string;
  moduleId?: string | null;
}

export interface ExamOptions {
  modules: ModuleOption[];
  semesters: SemesterOption[];
  pdfs: PdfOption[];
}

export interface GradeThreshold {
  grade: number;
  minPercent: number;
}

export type TaskMarkStatus = 'offen' | 'erledigt' | 'schwer';

export interface TaskMark {
  no: number;
  maxPoints: number;
  earnedPoints: number | null;
  status: TaskMarkStatus;
  note: string;
}

export interface ErrorTopic {
  topic: string;
  errors: number;
  note: string;
}

export interface MockExam {
  id: string;
  title: string;
  moduleId: string | null;
  examId: string | null;
  pdfFileId: string | null;
  solutionPdfFileId: string | null;
  durationMinutes: number;
  startedAt: string | null;
  completedAt: string | null;
  status: 'planned' | 'running' | 'completed';
  points: number | null;
  maxPoints: number | null;
  grade: number | null;
  gradeScale: GradeThreshold[];
  timeWarnings: number[];
  taskMarks: TaskMark[];
  errorTopics: ErrorTopic[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  pdfName: string | null;
  pdfUploadId: string | null;
  solutionPdfUploadId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  examName: string | null;
}

export interface PlannerConfigLite {
  weekdayMinutes?: Record<string, number>;
  bufferDays?: number;
  bufferRatio?: number;
  freeDays?: string[];
  [key: string]: unknown;
}

export interface FinishMockPayload {
  taskMarks: TaskMark[];
  points: number;
  maxPoints: number;
  auto?: boolean;
}

export const TOPIC_STATUS_LABELS: Record<TopicStatus, string> = {
  offen: 'Offen',
  lernen: 'Lernen',
  wiederholen: 'Wiederholen',
  erledigt: 'Erledigt',
};

export const TOPIC_STATUS_ORDER: TopicStatus[] = ['offen', 'lernen', 'wiederholen', 'erledigt'];

export const PRIORITY_LABELS: Record<number, string> = {
  1: 'Sehr niedrig',
  2: 'Niedrig',
  3: 'Mittel',
  4: 'Hoch',
  5: 'Sehr hoch',
};

export const MOCK_STATUS_LABELS: Record<MockExam['status'], string> = {
  planned: 'Geplant',
  running: 'Läuft',
  completed: 'Abgeschlossen',
};
