export interface PlannerConfig {
  weekdayMinutes: Record<string, number>;
  earliestHour: number;
  latestHour: number;
  sessionMinutes: number;
  breakMinutes: number;
  bufferDays: number;
  bufferRatio: number;
  freeDays: string[];
}

export interface ExamOverview {
  id: string;
  name: string;
  date: string;
  time: string;
  room: string;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  semesterId: string | null;
  difficulty: number;
  priority: number;
  knowledge: number;
  estimatedHours: number;
  investedHours: number;
  remainingHours: number;
  goalGrade: number | null;
  repeatDays: number[];
  notes: string;
  topicsCount: number;
  topicsDone: number;
  topicProgressPercent: number;
  countdownDays: number;
  learningDaysRemaining: number;
  requiredHoursPerDay: number;
  availableHoursPerDay: number;
  plannedFutureHours: number;
  planFulfillmentPercent: number;
  riskLevel: 'green' | 'yellow' | 'red';
  riskLabel: 'Im Zeitplan' | 'Leichter Rückstand' | 'Erheblicher Rückstand';
  isPast: boolean;
  deadline: string;
}

export interface PlanHistoryInfo {
  id: string;
  createdAt: string;
  description: string;
  count: number;
}

export interface PlannerOverviewResponse {
  exams: ExamOverview[];
  config: PlannerConfig;
  canUndo: boolean;
  lastHistory: PlanHistoryInfo | null;
}

export interface PlanBlock {
  id: string;
  examId: string;
  moduleId: string | null;
  topicId: string | null;
  title: string;
  startAt: string;
  endAt: string;
  minutes: number;
  kind: 'study' | 'review';
}

export interface PlanSummary {
  totalRequiredHours: number;
  totalScheduledHours: number;
  totalUnscheduledHours: number;
  totalFixedFutureHours: number;
  capacityHours: number;
  usedCapacityHours: number;
  examCount: number;
  blockCount: number;
  reviewBlocks: number;
  missedPastBlocks: number;
  fixedPreserved: number;
  firstBlockAt: string | null;
  lastBlockAt: string | null;
}

export interface PerExamPlanSummary {
  examId: string;
  examName: string;
  requiredHours: number;
  scheduledHours: number;
  unscheduledHours: number;
  reviewScheduledHours: number;
  fixedHours: number;
  deadline: string;
  examDate: string;
  moduleColor: string;
}

export interface UnscheduledInfo {
  examId: string;
  examName: string;
  hours: number;
}

export interface OverloadedDay {
  date: string;
  plannedMinutes: number;
  capacityMinutes: number;
}

export interface GeneratePlanResponse {
  blocks: PlanBlock[];
  summary: PlanSummary;
  warnings: string[];
  unscheduled: UnscheduledInfo[];
  perExam: PerExamPlanSummary[];
  overloadedDays: OverloadedDay[];
  missedPastBlocks: number;
  fixedPreserved: number;
}

export const WEEKDAY_OPTIONS: { day: number; short: string; label: string }[] = [
  { day: 1, short: 'Mo', label: 'Montag' },
  { day: 2, short: 'Di', label: 'Dienstag' },
  { day: 3, short: 'Mi', label: 'Mittwoch' },
  { day: 4, short: 'Do', label: 'Donnerstag' },
  { day: 5, short: 'Fr', label: 'Freitag' },
  { day: 6, short: 'Sa', label: 'Samstag' },
  { day: 7, short: 'So', label: 'Sonntag' },
];
