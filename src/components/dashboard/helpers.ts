import { formatDate, formatMinutes, formatTime } from '@/lib/format';
import type { DashboardTask, Recommendation } from './types';

export function dueMeta(task: DashboardTask): { label: string; overdue: boolean; dueSoon: boolean } {
  if (!task.dueDate) return { label: 'Ohne Datum', overdue: false, dueSoon: false };
  const date = new Date(task.dueDate);
  if (Number.isNaN(date.getTime())) return { label: 'Ohne Datum', overdue: false, dueSoon: false };
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dueMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((dueMidnight.getTime() - today.getTime()) / 86400000);
  const overdue = date.getTime() < now.getTime();
  let label: string;
  if (diffDays === 0) label = 'Heute';
  else if (diffDays === 1) label = 'Morgen';
  else if (diffDays === -1) label = 'Gestern';
  else label = formatDate(date, { day: '2-digit', month: 'short' });
  return { label, overdue, dueSoon: diffDays >= 0 && diffDays <= 1 };
}

export function recommendationPath(recommendation: Recommendation): string {
  return recommendation.actionPath || '/fokus';
}

export function sessionDuration(seconds: number): string {
  return formatMinutes(Math.round(Math.max(0, seconds) / 60));
}

export function sessionTime(iso: string): string {
  return formatTime(iso);
}

export const PRIORITY_LABELS: Record<string, string> = {
  low: 'Niedrig',
  medium: 'Mittel',
  high: 'Hoch',
  urgent: 'Dringend',
};

export const MODE_LABELS: Record<string, string> = {
  pomodoro: 'Pomodoro',
  countdown: 'Countdown',
  stopwatch: 'Stoppuhr',
  flowtime: 'Flowtime',
  deep_work: 'Deep Work',
};

export const RECORD_ICONS: Record<string, string> = {
  'longest-session': 'Timer',
  'best-day': 'Sun',
  'best-week': 'CalendarDays',
  'longest-streak': 'Flame',
  'most-tasks': 'ListTodo',
};
