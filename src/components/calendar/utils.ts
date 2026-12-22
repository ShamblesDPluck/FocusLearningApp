import type { CSSProperties } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Coffee,
  Flag,
  GraduationCap,
  Palmtree,
  Presentation,
  User,
} from 'lucide-react';
import type {
  CalendarData,
  CalendarRecurrence,
  CalendarView,
  DisplayItem,
  DisplayType,
  DisplayTypeMeta,
  FilterKey,
  ModuleOption,
  SemesterInfo,
} from './types';

export const HOUR_HEIGHT = 56;
export const SNAP_MINUTES = 15;
export const DAY_MINUTES = 24 * 60;

export const DISPLAY_TYPE_META: Record<DisplayType, DisplayTypeMeta> = {
  study: { label: 'Lernen', color: '#818CF8', icon: BookOpen },
  missed: { label: 'Verpasst', color: '#F87171', icon: AlertTriangle },
  break: { label: 'Pause', color: '#94A3B8', icon: Coffee },
  lecture: { label: 'Vorlesung', color: '#38BDF8', icon: Presentation },
  private: { label: 'Privat', color: '#A78BFA', icon: User },
  deadline: { label: 'Abgabe', color: '#FBBF24', icon: Flag },
  exam: { label: 'Prüfung', color: '#FB7185', icon: GraduationCap },
  free: { label: 'Freier Tag', color: '#34D399', icon: Palmtree },
  session: { label: 'Tatsächlich gelernt', color: '#34D399', icon: CheckCircle2 },
};

export const FILTER_OPTIONS: { key: FilterKey; label: string; color: string }[] = [
  { key: 'study', label: 'Lernen', color: '#818CF8' },
  { key: 'session', label: 'Tatsächlich', color: '#34D399' },
  { key: 'break', label: 'Pausen', color: '#94A3B8' },
  { key: 'exam', label: 'Prüfungen', color: '#FB7185' },
  { key: 'deadline', label: 'Fristen', color: '#FBBF24' },
  { key: 'lecture', label: 'Vorlesungen', color: '#38BDF8' },
  { key: 'private', label: 'Privat', color: '#A78BFA' },
  { key: 'free', label: 'Frei', color: '#34D399' },
];

export const EVENT_TYPE_LABELS: Record<CalendarView | 'eventType', string> = {
  day: 'Tag',
  week: 'Woche',
  month: 'Monat',
  semester: 'Semester',
  eventType: 'Typ',
};

export const EVENT_TYPE_OPTIONS: { value: DisplayItem['baseType']; label: string }[] = [
  { value: 'study', label: 'Lernen' },
  { value: 'break', label: 'Pause' },
  { value: 'lecture', label: 'Vorlesung' },
  { value: 'private', label: 'Privat' },
  { value: 'deadline', label: 'Abgabe / Frist' },
  { value: 'free', label: 'Freier Tag' },
];

export const RECURRENCE_OPTIONS: { value: CalendarRecurrence; label: string }[] = [
  { value: 'none', label: 'Keine Wiederholung' },
  { value: 'daily', label: 'Täglich' },
  { value: 'weekly', label: 'Wöchentlich' },
  { value: 'monthly', label: 'Monatlich' },
  { value: 'yearly', label: 'Jährlich' },
];

export const COLOR_PRESETS = ['#818CF8', '#34D399', '#FBBF24', '#FB7185', '#38BDF8', '#A78BFA', '#F472B6', '#94A3B8'];

/* --------------------------- Datumsfunktionen --------------------------- */

export function startOfLocalDay(value: Date | string | number): Date {
  const d = value instanceof Date ? value : new Date(value);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

export function endOfLocalDay(value: Date | string | number): Date {
  const d = startOfLocalDay(value);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

export function addDaysDate(value: Date, days: number): Date {
  const d = new Date(value);
  d.setDate(d.getDate() + days);
  return d;
}

export function addMonthsDate(value: Date, months: number): Date {
  return new Date(value.getFullYear(), value.getMonth() + months, 1, 0, 0, 0, 0);
}

export function isoWeekdayMonFirst(date: Date): number {
  return ((date.getDay() + 6) % 7) + 1;
}

export function startOfWeekDate(value: Date): Date {
  const d = startOfLocalDay(value);
  const diff = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

export function startOfMonthDate(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), 1, 0, 0, 0, 0);
}

export function buildMonthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1, 0, 0, 0, 0);
  const gridStart = startOfWeekDate(first);
  return Array.from({ length: 42 }, (_, index) => addDaysDate(gridStart, index));
}

export function buildDateRange(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  let cursor = startOfLocalDay(start);
  const limit = startOfLocalDay(end).getTime();
  let guard = 0;
  while (cursor.getTime() <= limit && guard < 400) {
    days.push(new Date(cursor));
    cursor = addDaysDate(cursor, 1);
    guard += 1;
  }
  return days;
}

export function dayKeyOf(value: Date | string | number): string {
  const d = value instanceof Date ? value : new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function combineDateAndMinutes(day: Date, minutes: number): Date {
  const base = startOfLocalDay(day);
  return new Date(base.getTime() + Math.round(minutes) * 60_000);
}

export function minutesOfLocalDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

export function snapToStep(minutes: number, step = SNAP_MINUTES): number {
  return Math.round(minutes / step) * step;
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

export function formatShortDate(date: Date): string {
  return date.toLocaleDateString('de-DE', { day: '2-digit', month: 'short' });
}

export function formatLongDay(date: Date): string {
  return date.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatMonthYear(date: Date): string {
  return date.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
}

export function formatTimeRange(startMs: number, endMs: number): string {
  const fmt = (ms: number) => new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return `${fmt(startMs)}–${fmt(endMs)}`;
}

export function defaultStartForDay(day: Date, now = new Date()): Date {
  const isToday = dayKeyOf(day) === dayKeyOf(now);
  if (isToday) {
    const next = new Date(now);
    next.setMinutes(0, 0, 0);
    next.setHours(next.getHours() + 1);
    if (next.getHours() >= 23) return combineDateAndMinutes(day, 20 * 60);
    return next;
  }
  return combineDateAndMinutes(day, 9 * 60);
}

export interface CalendarRange {
  from: Date;
  to: Date;
}

export function computeCalendarRange(
  view: CalendarView,
  selectedDate: Date,
  semester: SemesterInfo | null,
): CalendarRange {
  if (view === 'day') {
    return { from: startOfLocalDay(selectedDate), to: endOfLocalDay(selectedDate) };
  }
  if (view === 'week') {
    const start = startOfWeekDate(selectedDate);
    return { from: start, to: new Date(addDaysDate(start, 7).getTime() - 1) };
  }
  if (view === 'month') {
    const first = startOfMonthDate(selectedDate);
    const gridStart = startOfWeekDate(first);
    return { from: gridStart, to: new Date(addDaysDate(gridStart, 42).getTime() - 1) };
  }
  if (semester) {
    const from = parseDayKey(semester.startDate);
    const end = parseDayKey(semester.endDate);
    end.setHours(23, 59, 59, 999);
    return { from, to: end };
  }
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { from: start, to: end };
}

export function formatRangeLabel(view: CalendarView, selectedDate: Date, semesterName?: string | null): string {
  if (view === 'semester') return semesterName || 'Semester';
  if (view === 'day') return formatLongDay(selectedDate);
  if (view === 'month') return formatMonthYear(selectedDate);
  const start = startOfWeekDate(selectedDate);
  const end = addDaysDate(start, 6);
  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    return `${start.getDate()}.–${end.getDate()}. ${end.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}`;
  }
  if (start.getFullYear() === end.getFullYear()) {
    return `${start.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })} – ${end.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  }
  return `${start.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })} – ${end.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

export function semesterForDate(semesters: SemesterInfo[], date: Date): SemesterInfo | null {
  const key = dayKeyOf(date);
  const active = semesters.filter((s) => s.startDate <= key && s.endDate >= key);
  return active.find((s) => !s.archived) ?? active[0] ?? semesters.find((s) => !s.archived) ?? semesters[0] ?? null;
}

/* --------------------------- Anzeige-Elemente --------------------------- */

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}

export function filterKeyForItem(item: DisplayItem): FilterKey {
  if (item.kind === 'exam') return 'exam';
  if (item.kind === 'deadline') return 'deadline';
  if (item.kind === 'session') return 'session';
  if (item.baseType === 'study') return 'study';
  return item.baseType as FilterKey;
}

export function buildDisplayItems(data: CalendarData): DisplayItem[] {
  const now = Date.now();
  const sessionRanges = data.sessions.map((session) => ({
    startMs: Date.parse(session.startAt),
    endMs: Math.max(Date.parse(session.endAt), Date.parse(session.startAt) + 60_000),
    moduleId: session.moduleId,
  }));

  const items: DisplayItem[] = [];

  for (const event of data.events) {
    const startMs = Date.parse(event.startAt);
    const endMs = Date.parse(event.endAt);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;
    let type: DisplayType = event.type;
    let status: DisplayItem['status'] = 'planned';
    let color = event.color || event.moduleColor || DISPLAY_TYPE_META[event.type].color;
    if (event.type === 'study') {
      if (event.completed) {
        status = 'fulfilled';
      } else if (endMs < now) {
        const matched = sessionRanges.some(
          (s) =>
            overlaps(s.startMs, s.endMs, startMs, endMs) >= 5 * 60_000 &&
            (!event.moduleId || !s.moduleId || event.moduleId === s.moduleId),
        );
        if (matched) status = 'fulfilled';
        else {
          status = 'missed';
          type = 'missed';
          color = DISPLAY_TYPE_META.missed.color;
        }
      }
      if (status === 'planned') color = event.color || event.moduleColor || DISPLAY_TYPE_META.study.color;
    }
    items.push({
      key: event.occurrenceId,
      kind: 'event',
      refId: event.id,
      title: event.title,
      description: event.description || '',
      startAt: event.startAt,
      endAt: event.endAt,
      startMs,
      endMs,
      allDay: event.allDay,
      type,
      baseType: event.type,
      status,
      color,
      moduleId: event.moduleId,
      moduleName: event.moduleName,
      editable: true,
      occurrence: event,
      source: event.source,
      fixed: event.fixed,
      recurrence: event.recurrence,
      completed: event.completed,
    });
  }

  for (const exam of data.exams) {
    const startMs = Date.parse(exam.startAt);
    const endMs = Date.parse(exam.endAt);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;
    items.push({
      key: `exam:${exam.id}`,
      kind: 'exam',
      refId: exam.id,
      title: exam.name,
      description: [exam.room ? `Raum ${exam.room}` : '', exam.moduleName ?? '', exam.description].filter(Boolean).join(' · '),
      startAt: exam.startAt,
      endAt: exam.endAt,
      startMs,
      endMs,
      allDay: false,
      type: 'exam',
      baseType: 'private',
      status: 'planned',
      color: DISPLAY_TYPE_META.exam.color,
      moduleId: exam.moduleId,
      moduleName: exam.moduleName,
      editable: false,
      rawExam: exam,
      source: 'exam',
      fixed: true,
      recurrence: 'none',
      completed: false,
    });
  }

  for (const deadline of data.deadlines) {
    const startMs = Date.parse(deadline.dueAt);
    if (!Number.isFinite(startMs)) continue;
    items.push({
      key: `deadline:${deadline.id}`,
      kind: 'deadline',
      refId: deadline.id,
      title: deadline.title,
      description: `${deadline.moduleName ? `${deadline.moduleName} · ` : ''}Aufgaben-Frist`,
      startAt: new Date(startMs).toISOString(),
      endAt: new Date(startMs + 30 * 60_000).toISOString(),
      startMs,
      endMs: startMs + 30 * 60_000,
      allDay: true,
      type: 'deadline',
      baseType: 'deadline',
      status: deadline.completed ? 'completed' : 'planned',
      color: DISPLAY_TYPE_META.deadline.color,
      moduleId: deadline.moduleId,
      moduleName: deadline.moduleName,
      editable: false,
      rawDeadline: deadline,
      source: 'task',
      fixed: true,
      recurrence: 'none',
      completed: deadline.completed,
    });
  }

  for (const session of data.sessions) {
    const startMs = Date.parse(session.startAt);
    if (!Number.isFinite(startMs)) continue;
    const endMs = Math.max(Date.parse(session.endAt), startMs + Math.max(session.focusSeconds, 60) * 1000);
    const focusMinutes = Math.max(1, Math.round(session.focusSeconds / 60));
    items.push({
      key: `session:${session.id}`,
      kind: 'session',
      refId: session.id,
      title: session.taskTitle || session.title || 'Lerneinheit',
      description: `${focusMinutes} Min. tatsächlich gelernt${session.moduleName ? ` · ${session.moduleName}` : ''}`,
      startAt: session.startAt,
      endAt: new Date(endMs).toISOString(),
      startMs,
      endMs,
      allDay: false,
      type: 'session',
      baseType: 'study',
      status: 'completed',
      color: DISPLAY_TYPE_META.session.color,
      moduleId: session.moduleId,
      moduleName: session.moduleName,
      editable: false,
      rawSession: session,
      source: 'session',
      fixed: true,
      recurrence: 'none',
      completed: true,
    });
  }

  return items.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.startMs - b.startMs || a.title.localeCompare(b.title, 'de'));
}

export function itemStyle(item: DisplayItem): CSSProperties {
  const hex = item.color || DISPLAY_TYPE_META[item.type].color;
  const isMissed = item.status === 'missed';
  const isSession = item.type === 'session';
  const isFulfilled = item.type !== 'session' && item.status === 'fulfilled';
  const alpha = isMissed ? 0.07 : isSession ? 0.17 : isFulfilled ? 0.12 : 0.15;
  const style: CSSProperties = {
    backgroundColor: hexToRgba(hex, alpha),
    borderTop: `1px ${isMissed ? 'dashed' : 'solid'} ${hexToRgba(hex, isMissed ? 0.6 : 0.42)}`,
    borderRight: `1px ${isMissed ? 'dashed' : 'solid'} ${hexToRgba(hex, isMissed ? 0.6 : 0.42)}`,
    borderBottom: `1px ${isMissed ? 'dashed' : 'solid'} ${hexToRgba(hex, isMissed ? 0.6 : 0.42)}`,
    borderLeft: `3px solid ${hex}`,
    color: 'var(--text)',
  };
  if (item.baseType === 'break' && item.kind === 'event') {
    style.backgroundImage = `repeating-linear-gradient(135deg, transparent, transparent 6px, ${hexToRgba(hex, 0.14)} 6px, ${hexToRgba(hex, 0.14)} 12px)`;
  }
  if (item.type === 'free') {
    style.backgroundImage = `repeating-linear-gradient(135deg, transparent, transparent 8px, ${hexToRgba(hex, 0.08)} 8px, ${hexToRgba(hex, 0.08)} 16px)`;
  }
  return style;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = String(hex || '').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return `rgba(129, 140, 248, ${alpha})`;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/* --------------------------- Überlappungs-Layout --------------------------- */

export interface OverlapInput {
  key: string;
  startMs: number;
  endMs: number;
}

export interface OverlapPlacement {
  col: number;
  cols: number;
}

/** Verteilt überlappende Zeitblöcke nebeneinander (Spalten innerhalb eines Clusters). */
export function layoutOverlaps(inputs: OverlapInput[]): Map<string, OverlapPlacement> {
  const result = new Map<string, OverlapPlacement>();
  const sorted = [...inputs].sort((a, b) => a.startMs - b.startMs || b.endMs - a.endMs || a.key.localeCompare(b.key));
  let cluster: OverlapInput[] = [];
  let clusterEnd = -Infinity;

  const finalize = () => {
    if (cluster.length === 0) return;
    const colEnds: number[] = [];
    const placed: { key: string; col: number }[] = [];
    for (const item of cluster) {
      let col = colEnds.findIndex((end) => end <= item.startMs);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.endMs);
      } else {
        colEnds[col] = item.endMs;
      }
      placed.push({ key: item.key, col });
    }
    // Spalten, die nur in Teilstücken belegt sind, dürfen sich später teilen. Für eine
    // stabile, einfache Darstellung nutzen wir die maximale Spaltenzahl des Clusters.
    const cols = Math.max(1, colEnds.length);
    for (const entry of placed) result.set(entry.key, { col: entry.col, cols });
    cluster = [];
    clusterEnd = -Infinity;
  };

  for (const item of sorted) {
    if (cluster.length > 0 && item.startMs >= clusterEnd) finalize();
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.endMs);
  }
  finalize();
  return result;
}

/* --------------------------- Vergleichsdaten --------------------------- */

export interface ComparisonBucket {
  label: string;
  fullLabel: string;
  geplant: number;
  tatsaechlich: number;
}

function bucketStarts(from: Date, to: Date, view: CalendarView): { start: Date; end: Date; label: string; fullLabel: string }[] {
  const totalDays = Math.max(1, Math.round((startOfLocalDay(to).getTime() - startOfLocalDay(from).getTime()) / 86_400_000) + 1);
  const buckets: { start: Date; end: Date; label: string; fullLabel: string }[] = [];
  if (totalDays <= 14) {
    let cursor = startOfLocalDay(from);
    while (cursor.getTime() <= to.getTime()) {
      const day = new Date(cursor);
      const start = day;
      const end = endOfLocalDay(day);
      const label =
        totalDays === 1
          ? 'Heute'
          : day.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');
      buckets.push({
        start,
        end,
        label,
        fullLabel: day.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long' }),
      });
      cursor = addDaysDate(cursor, 1);
    }
    return buckets;
  }
  if (totalDays <= 45 || view === 'month') {
    // Wochenblöcke à 7 Tage ab sichtbarem Bereichsstart
    let cursor = startOfLocalDay(from);
    while (cursor.getTime() <= to.getTime()) {
      const start = new Date(cursor);
      const rawEnd = new Date(addDaysDate(cursor, 6));
      const end = rawEnd.getTime() > to.getTime() ? endOfLocalDay(to) : endOfLocalDay(rawEnd);
      const label = `${start.getDate()}.${start.getMonth() + 1}.`;
      const fullLabel = `${formatShortDate(start)} – ${formatShortDate(end)}`;
      buckets.push({ start, end, label, fullLabel });
      cursor = addDaysDate(cursor, 7);
    }
    return buckets;
  }
  // Monatsblöcke (Semester / lange Zeiträume)
  let cursor = new Date(from.getFullYear(), from.getMonth(), 1, 0, 0, 0, 0);
  const multiYear = from.getFullYear() !== to.getFullYear();
  while (cursor.getTime() <= to.getTime()) {
    const monthStart = new Date(cursor);
    const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 23, 59, 59, 999);
    const start = monthStart.getTime() < from.getTime() ? startOfLocalDay(from) : monthStart;
    const end = monthEnd.getTime() > to.getTime() ? endOfLocalDay(to) : monthEnd;
    const label = monthStart.toLocaleDateString('de-DE', { month: 'short' }).replace('.', '');
    const fullLabel = monthStart.toLocaleDateString('de-DE', {
      month: 'long',
      year: multiYear ? 'numeric' : undefined,
    });
    buckets.push({ start, end, label: multiYear ? `${label} ${String(monthStart.getFullYear()).slice(2)}` : label, fullLabel });
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1, 0, 0, 0, 0);
  }
  return buckets;
}

export function buildComparisonBuckets(
  data: CalendarData,
  from: Date,
  to: Date,
  view: CalendarView,
  moduleId = '',
): { buckets: ComparisonBucket[]; plannedTotal: number; actualTotal: number; plannedCount: number } {
  const defs = bucketStarts(from, to, view);
  const buckets: ComparisonBucket[] = defs.map((def) => ({
    label: def.label,
    fullLabel: def.fullLabel,
    geplant: 0,
    tatsaechlich: 0,
  }));
  let plannedTotal = 0;
  let actualTotal = 0;
  let plannedCount = 0;

  const studyEvents = data.events.filter(
    (e) => e.type === 'study' && (!moduleId || e.moduleId === moduleId),
  );
  const sessions = data.sessions.filter((s) => !moduleId || s.moduleId === moduleId);

  for (let i = 0; i < defs.length; i += 1) {
    const bStart = defs[i].start.getTime();
    const bEnd = defs[i].end.getTime() + 1;
    for (const event of studyEvents) {
      const s = Date.parse(event.startAt);
      const e = Date.parse(event.endAt);
      const overlap = Math.min(e, bEnd) - Math.max(s, bStart);
      if (overlap > 0) {
        const minutes = overlap / 60_000;
        buckets[i].geplant += minutes;
        plannedTotal += minutes;
        if (s >= bStart && s < bEnd) plannedCount += 1;
      }
    }
    for (const session of sessions) {
      const ms = Date.parse(session.startAt);
      if (ms >= bStart && ms < bEnd) {
        const minutes = Math.max(0, session.focusSeconds) / 60;
        buckets[i].tatsaechlich += minutes;
        actualTotal += minutes;
      }
    }
  }
  for (const bucket of buckets) {
    bucket.geplant = Math.round(bucket.geplant);
    bucket.tatsaechlich = Math.round(bucket.tatsaechlich);
  }
  return { buckets, plannedTotal: Math.round(plannedTotal), actualTotal: Math.round(actualTotal), plannedCount };
}

/* --------------------------- Monatsraster-Helfer --------------------------- */

export function monthGridItems(
  items: DisplayItem[],
  grid: Date[],
): Map<string, DisplayItem[]> {
  const map = new Map<string, DisplayItem[]>();
  const first = startOfLocalDay(grid[0]);
  const last = new Date(addDaysDate(startOfLocalDay(grid[grid.length - 1]), 1).getTime() - 1);
  if (!first || !last) return map;
  for (const day of grid) {
    map.set(dayKeyOf(day), []);
  }
  for (const item of items) {
    if (item.allDay) {
      for (const day of grid) {
        const dayStart = startOfLocalDay(day).getTime();
        const dayEnd = new Date(dayStart + 86_400_000).getTime();
        if (item.startMs < dayEnd && item.endMs > dayStart) {
          const key = dayKeyOf(day);
          map.get(key)?.push(item);
        }
      }
    } else {
      const key = dayKeyOf(item.startMs);
      if (map.has(key)) map.get(key)?.push(item);
    }
  }
  for (const list of map.values()) {
    list.sort((a, b) => Number(b.allDay) - Number(a.allDay) || Number(b.type === 'exam') - Number(a.type === 'exam') || a.startMs - b.startMs);
  }
  return map;
}

export function modulesToOptions(modules: ModuleOption[]): ModuleOption[] {
  return modules;
}
