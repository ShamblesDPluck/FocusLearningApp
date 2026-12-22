export type TaskStatus = 'open' | 'planned' | 'in_progress' | 'review' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type TaskQuickFilter = 'all' | 'today' | 'tomorrow' | 'week' | 'overdue' | 'completed';
export type TaskViewMode = 'list' | 'kanban' | 'calendar' | 'eisenhower';

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  done: boolean;
  estimatedMinutes: number;
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  moduleId: string | null;
  topicId: string | null;
  priority: TaskPriority;
  dueDate: string | null;
  estimatedMinutes: number;
  actualMinutes: number;
  status: TaskStatus;
  tags: string[];
  notes: string;
  recurrence: TaskRecurrence;
  recurrenceConfig: Record<string, unknown>;
  important: boolean;
  urgent: boolean;
  completedAt: string | null;
  sortOrder: number;
  recurrenceParentId: string | null;
  createdAt: string;
  updatedAt: string;
  subtasks: Subtask[];
}

export interface TaskModule {
  id: string;
  name: string;
  color: string;
}

export interface TaskTopic {
  id: string;
  moduleId: string | null;
  name: string;
}

export const TASK_STATUS_ORDER: TaskStatus[] = ['open', 'planned', 'in_progress', 'review', 'done'];

export const STATUS_META: Record<TaskStatus, { label: string; color: string; description: string }> = {
  open: { label: 'Offen', color: 'var(--muted)', description: 'Noch nicht eingeplant' },
  planned: { label: 'Geplant', color: 'var(--primary)', description: 'Für einen Termin vorgesehen' },
  in_progress: { label: 'In Bearbeitung', color: 'var(--warning)', description: 'Wird gerade bearbeitet' },
  review: { label: 'Wiederholen', color: '#c084fc', description: 'Muss wiederholt werden' },
  done: { label: 'Erledigt', color: 'var(--success)', description: 'Abgeschlossen' },
};

export const PRIORITY_META: Record<TaskPriority, { label: string; weight: number }> = {
  low: { label: 'Niedrig', weight: 1 },
  medium: { label: 'Mittel', weight: 2 },
  high: { label: 'Hoch', weight: 3 },
  urgent: { label: 'Dringend', weight: 4 },
};

export const PRIORITY_ORDER: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];

export const RECURRENCE_LABELS: Record<TaskRecurrence, string> = {
  none: 'Keine Wiederholung',
  daily: 'Täglich',
  weekly: 'Wöchentlich',
  monthly: 'Monatlich',
};

export const QUICK_FILTER_LABELS: Record<TaskQuickFilter, string> = {
  all: 'Alle',
  today: 'Heute',
  tomorrow: 'Morgen',
  week: 'Diese Woche',
  overdue: 'Überfällig',
  completed: 'Abgeschlossen',
};

export const QUICK_FILTER_ORDER: TaskQuickFilter[] = ['all', 'today', 'tomorrow', 'week', 'overdue', 'completed'];

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function dueMs(task: Task): number | null {
  if (!task.dueDate) return null;
  const t = Date.parse(task.dueDate);
  return Number.isFinite(t) ? t : null;
}

/** Gleiche Abgrenzung wie im Backend-Filter (lokale Tagesgrenzen). */
export function matchesQuickFilter(task: Task, filter: TaskQuickFilter, now: Date = new Date()): boolean {
  const done = task.status === 'done';
  const due = dueMs(task);
  const today = startOfDay(now);
  const tomorrowStart = addDays(today, 1).getTime();
  const dayAfterTomorrow = addDays(today, 2).getTime();
  const weekEndExclusive = addDays(today, 8).getTime();
  switch (filter) {
    case 'today':
      return !done && due !== null && due < tomorrowStart;
    case 'tomorrow':
      return !done && due !== null && due >= tomorrowStart && due < dayAfterTomorrow;
    case 'week':
      return !done && due !== null && due >= today.getTime() && due < weekEndExclusive;
    case 'overdue':
      return !done && due !== null && due < now.getTime();
    case 'completed':
      return done;
    case 'all':
    default:
      return true;
  }
}

export function isOverdue(task: Task, now: Date = new Date()): boolean {
  if (task.status === 'done') return false;
  const due = dueMs(task);
  return due !== null && due < now.getTime();
}

export type ListGroupKey = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later' | 'nodate' | 'done';

export function listGroupFor(task: Task, now: Date = new Date()): ListGroupKey {
  if (task.status === 'done') return 'done';
  const due = dueMs(task);
  if (due === null) return 'nodate';
  const today = startOfDay(now);
  const tomorrowStart = addDays(today, 1).getTime();
  const dayAfterTomorrow = addDays(today, 2).getTime();
  const weekEndExclusive = addDays(today, 8).getTime();
  if (due < now.getTime()) return 'overdue';
  if (due < tomorrowStart) return 'today';
  if (due < dayAfterTomorrow) return 'tomorrow';
  if (due < weekEndExclusive) return 'week';
  return 'later';
}

export const LIST_GROUP_META: Record<ListGroupKey, { label: string; accent: string }> = {
  overdue: { label: 'Überfällig', accent: 'var(--danger)' },
  today: { label: 'Heute', accent: 'var(--primary)' },
  tomorrow: { label: 'Morgen', accent: 'var(--success)' },
  week: { label: 'Diese Woche', accent: 'var(--warning)' },
  later: { label: 'Später', accent: 'var(--muted)' },
  nodate: { label: 'Ohne Datum', accent: 'var(--muted)' },
  done: { label: 'Erledigt', accent: 'var(--success)' },
};

export const LIST_GROUP_ORDER: ListGroupKey[] = ['overdue', 'today', 'tomorrow', 'week', 'later', 'nodate', 'done'];

/** Erzeugt Titel und Minuten für Lerneinheiten einer großen Aufgabe. */
export function buildUnits(
  estimatedMinutes: number,
  unitSize: number,
  taskTitle: string,
): { title: string; estimatedMinutes: number }[] {
  const total = Math.max(0, Math.round(estimatedMinutes));
  const unit = Math.max(5, Math.round(unitSize));
  if (total <= 0) return [];
  const count = Math.max(1, Math.ceil(total / unit));
  const base = Math.floor(total / count);
  const remainder = total - base * count;
  const baseTitle = taskTitle.trim() || 'Lernen';
  return Array.from({ length: count }, (_, index) => ({
    title: `Einheit ${index + 1} – ${baseTitle}`.slice(0, 200),
    estimatedMinutes: base + (index < remainder ? 1 : 0),
  }));
}

export function priorityBadgeVariant(priority: TaskPriority): 'neutral' | 'default' | 'warning' | 'danger' {
  switch (priority) {
    case 'urgent':
      return 'danger';
    case 'high':
      return 'warning';
    case 'medium':
      return 'default';
    default:
      return 'neutral';
  }
}

export function formatDueLabel(dueDate: string | null, now: Date = new Date()): { label: string; overdue: boolean } {
  if (!dueDate) return { label: 'Ohne Datum', overdue: false };
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return { label: 'Ohne Datum', overdue: false };
  const today = startOfDay(now);
  const dueDay = startOfDay(due);
  const diffDays = Math.round((dueDay.getTime() - today.getTime()) / 86400000);
  const time = due.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const overdue = due.getTime() < now.getTime();
  let dayLabel: string;
  if (diffDays === 0) dayLabel = 'Heute';
  else if (diffDays === 1) dayLabel = 'Morgen';
  else if (diffDays === -1) dayLabel = 'Gestern';
  else dayLabel = due.toLocaleDateString('de-DE', { day: '2-digit', month: 'short' });
  return { label: `${dayLabel}, ${time}`, overdue };
}
