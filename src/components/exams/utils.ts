import { dateKey, parseDateKey } from '@/lib/format';
import type {
  Exam,
  GradeThreshold,
  PlannerConfigLite,
  TaskMark,
} from './types';

export const DEFAULT_GRADE_SCALE: GradeThreshold[] = [
  { grade: 1.0, minPercent: 92 },
  { grade: 1.3, minPercent: 85 },
  { grade: 1.7, minPercent: 80 },
  { grade: 2.0, minPercent: 75 },
  { grade: 2.3, minPercent: 70 },
  { grade: 2.7, minPercent: 65 },
  { grade: 3.0, minPercent: 60 },
  { grade: 3.3, minPercent: 55 },
  { grade: 3.7, minPercent: 50 },
  { grade: 4.0, minPercent: 45 },
  { grade: 5.0, minPercent: 0 },
];

export const DEFAULT_WEEKDAYS: Record<string, number> = {
  '1': 240,
  '2': 240,
  '3': 240,
  '4': 240,
  '5': 240,
  '6': 360,
  '7': 0,
};

export type RiskLevel = 'green' | 'yellow' | 'red' | 'past';

export interface ExamMetrics {
  countdownDays: number;
  learningDaysRemaining: number;
  investedHours: number;
  remainingHours: number;
  requiredHoursPerDay: number;
  availableHoursPerDay: number;
  topicProgressPercent: number;
  planFulfillmentPercent: number;
  riskLevel: RiskLevel;
  riskLabel: string;
  bufferDays: number;
}

export function riskLabel(level: RiskLevel): string {
  switch (level) {
    case 'green':
      return 'Im Zeitplan';
    case 'yellow':
      return 'Leichter Rückstand';
    case 'red':
      return 'Erheblicher Rückstand';
    default:
      return 'Vergangen';
  }
}

export function computeExamMetrics(
  exam: Exam,
  planner: PlannerConfigLite | undefined,
  now: Date = new Date(),
): ExamMetrics {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const examDay = parseDateKey(exam.date);
  const countdownDays = Math.round((examDay.getTime() - today.getTime()) / 86400000);
  const weekdayMinutes = planner?.weekdayMinutes ?? DEFAULT_WEEKDAYS;
  const bufferDays = Math.max(0, Number(planner?.bufferDays ?? 1) || 0);
  const bufferRatio = Math.min(0.9, Math.max(0, Number(planner?.bufferRatio ?? 0.15) || 0));
  const freeDays = new Set(Array.isArray(planner?.freeDays) ? (planner!.freeDays as string[]) : []);

  let learningDaysRemaining = 0;
  let usableMinutes = 0;
  if (countdownDays > 0) {
    for (let i = 0; i < countdownDays; i += 1) {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const daysBeforeExam = countdownDays - i;
      // Puffer: In den letzten Puffertagen vor der Prüfung wird kein neuer Stoff eingeplant.
      if (daysBeforeExam <= bufferDays) continue;
      if (freeDays.has(dateKey(day))) continue;
      const jsDay = day.getDay();
      const isoWeekday = jsDay === 0 ? 7 : jsDay;
      const capacity = Math.max(0, Number(weekdayMinutes[String(isoWeekday)] ?? weekdayMinutes[isoWeekday] ?? 0) || 0);
      if (capacity <= 0) continue;
      learningDaysRemaining += 1;
      usableMinutes += capacity * (1 - bufferRatio);
    }
  }

  const investedHours = Math.max(0, Number(exam.investedMinutes) || 0) / 60;
  const plannedHours = Math.max(0, Number(exam.plannedMinutes) || 0) / 60;
  const estimatedHours = Math.max(0, Number(exam.estimatedHours) || 0);
  const remainingHours = Math.max(0, estimatedHours - investedHours);
  const requiredHoursPerDay = learningDaysRemaining > 0 ? remainingHours / learningDaysRemaining : remainingHours;
  const availableHoursPerDay = learningDaysRemaining > 0 ? usableMinutes / 60 / learningDaysRemaining : 0;

  let riskLevel: RiskLevel;
  if (countdownDays < 0) {
    riskLevel = 'past';
  } else if (remainingHours <= 0) {
    riskLevel = 'green';
  } else if (learningDaysRemaining === 0) {
    riskLevel = 'red';
  } else {
    const ratio = availableHoursPerDay > 0 ? requiredHoursPerDay / availableHoursPerDay : Number.POSITIVE_INFINITY;
    if (ratio <= 0.65) riskLevel = 'green';
    else if (ratio <= 1.0) riskLevel = 'yellow';
    else riskLevel = 'red';
  }

  const topicProgressPercent =
    exam.topics.length > 0
      ? (exam.topics.reduce((sum, topic) => {
          if (topic.status === 'erledigt') return sum + 1;
          return sum + Math.min(1, Math.max(0, topic.knowledge / 100));
        }, 0) /
          exam.topics.length) *
        100
      : Math.min(100, Math.max(0, exam.knowledge));

  const planFulfillmentPercent =
    estimatedHours > 0 ? Math.min(100, ((investedHours + plannedHours) / estimatedHours) * 100) : 0;

  return {
    countdownDays,
    learningDaysRemaining,
    investedHours,
    remainingHours,
    requiredHoursPerDay,
    availableHoursPerDay,
    topicProgressPercent,
    planFulfillmentPercent,
    riskLevel,
    riskLabel: riskLabel(riskLevel),
    bufferDays,
  };
}

export function gradeForPercent(percent: number | null, scale: GradeThreshold[]): number | null {
  if (percent === null || !Number.isFinite(percent)) return null;
  const sorted = [...scale].sort((a, b) => b.minPercent - a.minPercent);
  const thresholds = sorted.length ? sorted : DEFAULT_GRADE_SCALE;
  for (const threshold of thresholds) {
    if (percent >= threshold.minPercent) return threshold.grade;
  }
  return 5.0;
}

export function formatGrade(grade: number | null | undefined): string {
  if (grade === null || grade === undefined || !Number.isFinite(grade)) return '–';
  return grade.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function formatHoursValue(hours: number, digits = 1): string {
  if (!Number.isFinite(hours)) return '∞';
  return `${Math.max(0, hours).toLocaleString('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} h`;
}

export function countdownLabel(days: number): string {
  if (days < 0) return `vor ${Math.abs(days)} ${Math.abs(days) === 1 ? 'Tag' : 'Tagen'}`;
  if (days === 0) return 'Heute';
  if (days === 1) return 'Morgen';
  return `in ${days} Tagen`;
}

export function normalizeTaskMarks(tasks: TaskMark[]): TaskMark[] {
  return tasks.map((task, index) => ({
    ...task,
    no: index + 1,
    maxPoints: Math.max(0, Math.round((Number(task.maxPoints) || 0) * 100) / 100),
    earnedPoints:
      task.earnedPoints === null || task.earnedPoints === undefined || Number.isNaN(Number(task.earnedPoints))
        ? null
        : Math.min(
            Math.max(0, Math.round((Number(task.earnedPoints) || 0) * 100) / 100),
            Math.max(0, Math.round((Number(task.maxPoints) || 0) * 100) / 100),
          ),
    status: task.status ?? 'offen',
    note: task.note ?? '',
  }));
}

export function sumTaskMarks(tasks: TaskMark[]): { points: number; maxPoints: number } {
  let points = 0;
  let maxPoints = 0;
  for (const task of tasks) {
    const max = Number(task.maxPoints) || 0;
    maxPoints += max;
    const earned = task.earnedPoints === null || task.earnedPoints === undefined ? 0 : Number(task.earnedPoints) || 0;
    points += Math.min(max, Math.max(0, earned));
  }
  return {
    points: Math.round(points * 100) / 100,
    maxPoints: Math.round(maxPoints * 100) / 100,
  };
}

export function durationMinutesBetween(startIso: string | null, endIso: string | null, fallback = 0): number {
  if (!startIso || !endIso) return fallback;
  const diff = Date.parse(endIso) - Date.parse(startIso);
  if (!Number.isFinite(diff) || diff < 0) return fallback;
  return Math.round(diff / 60000);
}

export function formatDurationMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} Min.`;
  if (m === 0) return `${h} Std.`;
  return `${h} Std. ${m} Min.`;
}

export function riskClasses(level: RiskLevel): { badge: string; dot: string; panel: string } {
  switch (level) {
    case 'green':
      return { badge: 'border-success/25 bg-success/10 text-success', dot: 'bg-success', panel: 'border-success/20 bg-success/6' };
    case 'yellow':
      return { badge: 'border-warning/25 bg-warning/10 text-warning', dot: 'bg-warning', panel: 'border-warning/20 bg-warning/6' };
    case 'red':
      return { badge: 'border-danger/25 bg-danger/10 text-danger', dot: 'bg-danger', panel: 'border-danger/20 bg-danger/6' };
    default:
      return { badge: 'border-border bg-card2 text-muted', dot: 'bg-muted', panel: 'border-border bg-card2/60' };
  }
}
