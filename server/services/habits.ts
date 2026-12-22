import crypto from 'node:crypto';
import { getDb } from '../db';
import { badRequest, notFound } from '../lib/errors';
import {
  addDaysKey,
  dateKey,
  endOfMonthKey,
  nowIso,
  parseDateKey,
  parseJsonArray,
  round,
  startOfMonthKey,
  startOfWeekKey,
} from '../lib/time';
import { getSettings, setSetting } from './settings';
import { awardXp, checkAchievements } from './gamification';

export type HabitType = 'study_minutes' | 'sessions' | 'tasks_done' | 'cards_reviewed' | 'module_days' | 'manual';
export type HabitPeriod = 'daily' | 'weekly' | 'monthly';

export const HABIT_TYPES: HabitType[] = ['study_minutes', 'sessions', 'tasks_done', 'cards_reviewed', 'module_days', 'manual'];
export const HABIT_PERIODS: HabitPeriod[] = ['daily', 'weekly', 'monthly'];

export interface HabitRow {
  id: string;
  name: string;
  description: string;
  type: HabitType;
  target_value: number;
  period: HabitPeriod;
  module_id: string | null;
  weekdays: string;
  rest_days: string;
  color: string;
  icon: string;
  active: number;
  created_at: string;
  updated_at: string;
}

export interface SerializedHabit {
  id: string;
  name: string;
  description: string;
  type: HabitType;
  targetValue: number;
  period: HabitPeriod;
  moduleId: string | null;
  weekdays: number[];
  restDays: number[];
  color: string;
  icon: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HabitCalendarCell {
  value: number;
  target: number;
  completed: boolean;
  partial: boolean;
  rest: boolean;
  future: boolean;
  vacation: boolean;
  manual: boolean;
}

export interface HabitProgress extends SerializedHabit {
  todayValue: number;
  todayTarget: number;
  todayCompleted: boolean;
  todayRest: boolean;
  todayVacation: boolean;
  periodValue: number;
  periodTarget: number;
  periodCompleted: boolean;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  periodManual: boolean;
  streak: number;
  bestStreak: number;
  calendar: Record<string, HabitCalendarCell>;
}

interface VacationSettings {
  mode: boolean;
  from: string;
  to: string;
}

interface HabitData {
  todayKey: string;
  vacation: VacationSettings;
  studySecondsDay: Map<string, number>;
  studySecondsByModuleDay: Map<string, Map<string, number>>;
  sessionCountDay: Map<string, number>;
  sessionCountByModuleDay: Map<string, Map<string, number>>;
  tasksDoneDay: Map<string, number>;
  reviewsDay: Map<string, number>;
  manualByHabit: Map<string, Map<string, { value: number; manual: number }>>;
}

interface PeriodInfo {
  start: string;
  end: string;
  key: string;
}

interface PeriodStat {
  value: number;
  target: number;
  completed: boolean;
  manual: boolean;
  period: PeriodInfo;
}

/* -------------------------------------------------------------------------- */
/* Datums- und Periodenhelfer                                                 */
/* -------------------------------------------------------------------------- */

export function isoWeekdayFromKey(key: string): number {
  const d = parseDateKey(key);
  const wd = d.getDay();
  return wd === 0 ? 7 : wd;
}

export function periodInfo(period: HabitPeriod, dayKey: string): PeriodInfo {
  if (period === 'weekly') {
    const start = startOfWeekKey(parseDateKey(dayKey), 1);
    return { start, end: addDaysKey(start, 6), key: start };
  }
  if (period === 'monthly') {
    const start = startOfMonthKey(parseDateKey(dayKey));
    return { start, end: endOfMonthKey(parseDateKey(dayKey)), key: start };
  }
  return { start: dayKey, end: dayKey, key: dayKey };
}

function eachDayInclusive(start: string, end: string): string[] {
  const result: string[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 400) {
    result.push(cursor);
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  return result;
}

function shiftMonth(monthStartKey: string, delta: number): string {
  const [y, m] = monthStartKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function isVacationDate(dayKey: string, vacation: VacationSettings): boolean {
  if (!vacation.mode) return false;
  const from = vacation.from || (vacation.to ? '' : dateKey());
  const to = vacation.to || '9999-12-31';
  // Ohne Datumsangaben gilt der Urlaubsmodus ab heute, bis er wieder deaktiviert wird.
  return dayKey >= (from || '0000-01-01') && dayKey <= to;
}

function normalizeMonth(monthRaw?: string | null): string {
  const fallback = startOfMonthKey(new Date());
  if (!monthRaw) return fallback;
  const trimmed = monthRaw.trim();
  if (!/^\d{4}-\d{2}$/.test(trimmed)) throw badRequest('Ungültiger Monat. Erwartet wird JJJJ-MM.');
  const month = Number(trimmed.slice(5, 7));
  if (month < 1 || month > 12) throw badRequest('Ungültiger Monat.');
  return `${trimmed}-01`;
}

/* -------------------------------------------------------------------------- */
/* Daten laden                                                                */
/* -------------------------------------------------------------------------- */

function addToDayMap(map: Map<string, number>, key: string, value: number): void {
  map.set(key, (map.get(key) ?? 0) + value);
}

function addToNestedMap(nested: Map<string, Map<string, number>>, id: string, key: string, value: number): void {
  let inner = nested.get(id);
  if (!inner) {
    inner = new Map<string, number>();
    nested.set(id, inner);
  }
  addToDayMap(inner, key, value);
}

function loadHabitData(): HabitData {
  const db = getDb();
  const settings = getSettings();
  const vacation: VacationSettings = {
    mode: Boolean(settings.habits.vacationMode),
    from: settings.habits.vacationFrom || '',
    to: settings.habits.vacationTo || '',
  };

  const data: HabitData = {
    todayKey: dateKey(),
    vacation,
    studySecondsDay: new Map(),
    studySecondsByModuleDay: new Map(),
    sessionCountDay: new Map(),
    sessionCountByModuleDay: new Map(),
    tasksDoneDay: new Map(),
    reviewsDay: new Map(),
    manualByHabit: new Map(),
  };

  const sessions = db
    .prepare("SELECT started_at, module_id, focus_seconds FROM sessions WHERE status = 'completed'")
    .all() as { started_at: string; module_id: string | null; focus_seconds: number }[];
  for (const row of sessions) {
    const d = new Date(row.started_at);
    if (Number.isNaN(d.getTime())) continue;
    const key = dateKey(d);
    const sec = Math.max(0, Number(row.focus_seconds) || 0);
    addToDayMap(data.studySecondsDay, key, sec);
    addToDayMap(data.sessionCountDay, key, 1);
    if (row.module_id) {
      addToNestedMap(data.studySecondsByModuleDay, row.module_id, key, sec);
      addToNestedMap(data.sessionCountByModuleDay, row.module_id, key, 1);
    }
  }

  const completedTasks = db
    .prepare("SELECT completed_at FROM tasks WHERE status = 'done' AND completed_at IS NOT NULL")
    .all() as { completed_at: string }[];
  for (const row of completedTasks) {
    const d = new Date(row.completed_at);
    if (Number.isNaN(d.getTime())) continue;
    addToDayMap(data.tasksDoneDay, dateKey(d), 1);
  }

  const reviews = db.prepare('SELECT reviewed_at FROM card_reviews').all() as { reviewed_at: string }[];
  for (const row of reviews) {
    const d = new Date(row.reviewed_at);
    if (Number.isNaN(d.getTime())) continue;
    addToDayMap(data.reviewsDay, dateKey(d), 1);
  }

  const completions = db
    .prepare('SELECT habit_id, period_start, value, manual FROM habit_completions')
    .all() as { habit_id: string; period_start: string; value: number; manual: number }[];
  for (const row of completions) {
    let inner = data.manualByHabit.get(row.habit_id);
    if (!inner) {
      inner = new Map();
      data.manualByHabit.set(row.habit_id, inner);
    }
    inner.set(row.period_start, { value: Number(row.value) || 0, manual: Number(row.manual) || 0 });
  }

  return data;
}

/* -------------------------------------------------------------------------- */
/* Berechnung pro Gewohnheit                                                  */
/* -------------------------------------------------------------------------- */

function dailyAutoValue(serialized: SerializedHabit, dayKey: string, data: HabitData): number {
  switch (serialized.type) {
    case 'study_minutes': {
      const secs = serialized.moduleId
        ? data.studySecondsByModuleDay.get(serialized.moduleId)?.get(dayKey) ?? 0
        : data.studySecondsDay.get(dayKey) ?? 0;
      return round(secs / 60, 1);
    }
    case 'sessions':
      return serialized.moduleId
        ? data.sessionCountByModuleDay.get(serialized.moduleId)?.get(dayKey) ?? 0
        : data.sessionCountDay.get(dayKey) ?? 0;
    case 'tasks_done':
      return data.tasksDoneDay.get(dayKey) ?? 0;
    case 'cards_reviewed':
      return data.reviewsDay.get(dayKey) ?? 0;
    case 'module_days': {
      if (serialized.moduleId) return (data.studySecondsByModuleDay.get(serialized.moduleId)?.get(dayKey) ?? 0) > 0 ? 1 : 0;
      return (data.sessionCountDay.get(dayKey) ?? 0) > 0 ? 1 : 0;
    }
    case 'manual':
    default:
      return 0;
  }
}

function periodAutoValue(serialized: SerializedHabit, info: PeriodInfo, data: HabitData): number {
  switch (serialized.type) {
    case 'study_minutes': {
      let seconds = 0;
      const days = eachDayInclusive(info.start, info.end);
      if (serialized.moduleId) {
        const inner = data.studySecondsByModuleDay.get(serialized.moduleId);
        if (inner) for (const d of days) seconds += inner.get(d) ?? 0;
      } else {
        for (const d of days) seconds += data.studySecondsDay.get(d) ?? 0;
      }
      return round(seconds / 60, 1);
    }
    case 'sessions': {
      let count = 0;
      const days = eachDayInclusive(info.start, info.end);
      const inner = serialized.moduleId ? data.sessionCountByModuleDay.get(serialized.moduleId) : undefined;
      for (const d of days) count += serialized.moduleId ? inner?.get(d) ?? 0 : data.sessionCountDay.get(d) ?? 0;
      return count;
    }
    case 'tasks_done': {
      let count = 0;
      for (const d of eachDayInclusive(info.start, info.end)) count += data.tasksDoneDay.get(d) ?? 0;
      return count;
    }
    case 'cards_reviewed': {
      let count = 0;
      for (const d of eachDayInclusive(info.start, info.end)) count += data.reviewsDay.get(d) ?? 0;
      return count;
    }
    case 'module_days': {
      let count = 0;
      const inner = serialized.moduleId ? data.studySecondsByModuleDay.get(serialized.moduleId) : undefined;
      for (const d of eachDayInclusive(info.start, info.end)) {
        const active = serialized.moduleId ? (inner?.get(d) ?? 0) > 0 : (data.sessionCountDay.get(d) ?? 0) > 0;
        if (active) count += 1;
      }
      return count;
    }
    case 'manual':
    default:
      return 0;
  }
}

function isScheduledWeekday(serialized: SerializedHabit, dayKey: string): boolean {
  const wd = isoWeekdayFromKey(dayKey);
  if (serialized.restDays.includes(wd)) return false;
  // Wochentage steuern die Fälligkeit täglicher Gewohnheiten. Wochen- und Monatsgewohnheiten
  // sind an jedem Tag der Periode erfüllbar; nur zusätzliche Ruhetage gelten dort als Ruhetag.
  if (serialized.period === 'daily') return serialized.weekdays.includes(wd);
  return true;
}

function isScheduledDay(serialized: SerializedHabit, dayKey: string, data: HabitData): boolean {
  return isScheduledWeekday(serialized, dayKey) && !isVacationDate(dayKey, data.vacation);
}

function periodHasScheduledDay(serialized: SerializedHabit, info: PeriodInfo, data: HabitData): boolean {
  return eachDayInclusive(info.start, info.end).some((d) => isScheduledDay(serialized, d, data));
}

function createPeriodResolver(serialized: SerializedHabit, data: HabitData): (dayKey: string) => PeriodStat {
  const cache = new Map<string, PeriodStat>();
  const manualMap = data.manualByHabit.get(serialized.id);
  return (dayKey: string): PeriodStat => {
    const info = periodInfo(serialized.period, dayKey);
    const cached = cache.get(info.key);
    if (cached) return cached;
    const auto = periodAutoValue(serialized, info, data);
    const manualRow = manualMap?.get(info.key);
    const manual = Boolean(manualRow && manualRow.manual);
    const target = Math.max(0, Number(serialized.targetValue) || 0);
    const value = manual ? Math.max(auto, target) : round(auto, 1);
    const completed = target > 0 && value >= target;
    const stat: PeriodStat = { value, target, completed, manual, period: info };
    cache.set(info.key, stat);
    return stat;
  };
}

function computeDailyStreak(
  serialized: SerializedHabit,
  data: HabitData,
  resolve: (dayKey: string) => PeriodStat,
): { streak: number; bestStreak: number } {
  const todayKey = data.todayKey;
  let cursor = todayKey;
  if (!(isScheduledDay(serialized, todayKey, data) && resolve(todayKey).completed)) {
    cursor = addDaysKey(todayKey, -1);
  }
  let streak = 0;
  for (let i = 0; i < 4000; i += 1) {
    const key = addDaysKey(cursor, -i);
    if (isScheduledDay(serialized, key, data)) {
      if (resolve(key).completed) streak += 1;
      else break;
    }
  }

  const createdKey = dateKey(new Date(serialized.createdAt));
  const startKey = createdKey && createdKey <= todayKey ? createdKey : todayKey;
  let best = 0;
  let run = 0;
  let d = startKey;
  let guard = 0;
  while (d <= todayKey && guard < 4000) {
    guard += 1;
    if (isScheduledDay(serialized, d, data)) {
      if (resolve(d).completed) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    d = addDaysKey(d, 1);
  }
  return { streak, bestStreak: Math.max(best, streak) };
}

function computePeriodStreak(
  serialized: SerializedHabit,
  data: HabitData,
  resolve: (dayKey: string) => PeriodStat,
): { streak: number; bestStreak: number } {
  const isWeekly = serialized.period === 'weekly';
  const todayPeriod = periodInfo(serialized.period, data.todayKey);

  const previousPeriodStart = (start: string): string => {
    if (isWeekly) return addDaysKey(start, -7);
    return shiftMonth(start, -1);
  };
  const nextPeriodStart = (start: string): string => {
    if (isWeekly) return addDaysKey(start, 7);
    return shiftMonth(start, 1);
  };
  const periodOfStart = (start: string): PeriodInfo => periodInfo(serialized.period, start);

  const todayStat = resolve(todayPeriod.start);
  let cursorStart = todayStat.completed ? todayPeriod.start : previousPeriodStart(todayPeriod.start);
  let streak = 0;
  for (let i = 0; i < 1000; i += 1) {
    const info = periodOfStart(cursorStart);
    const stat = resolve(info.start);
    if (periodHasScheduledDay(serialized, info, data)) {
      if (stat.completed) streak += 1;
      else break;
    }
    cursorStart = previousPeriodStart(cursorStart);
  }

  const createdKey = dateKey(new Date(serialized.createdAt));
  const createdStart = createdKey && createdKey <= data.todayKey ? createdKey : data.todayKey;
  let start = periodOfStart(createdStart).start;
  const end = todayPeriod.start;
  let best = 0;
  let run = 0;
  let guard = 0;
  while (start <= end && guard < 1000) {
    guard += 1;
    const info = periodOfStart(start);
    if (periodHasScheduledDay(serialized, info, data)) {
      if (resolve(info.start).completed) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    start = nextPeriodStart(start);
  }
  return { streak, bestStreak: Math.max(best, streak) };
}

export function serializeHabit(row: HabitRow): SerializedHabit {
  const weekdaysRaw = parseJsonArray<number>(row.weekdays).map(Number).filter((n) => n >= 1 && n <= 7);
  const restRaw = parseJsonArray<number>(row.rest_days).map(Number).filter((n) => n >= 1 && n <= 7);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    type: row.type,
    targetValue: Number(row.target_value) || 0,
    period: row.period,
    moduleId: row.module_id,
    weekdays: weekdaysRaw.length > 0 ? [...new Set(weekdaysRaw)].sort((a, b) => a - b) : [1, 2, 3, 4, 5, 6, 7],
    restDays: [...new Set(restRaw)].sort((a, b) => a - b),
    color: row.color,
    icon: row.icon,
    active: Boolean(row.active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/* -------------------------------------------------------------------------- */
/* Übersicht                                                                  */
/* -------------------------------------------------------------------------- */

export interface HabitsOverview {
  month: string;
  monthLabel: string;
  today: string;
  modules: { id: string; name: string; color: string; archived: boolean }[];
  vacationMode: boolean;
  vacationFrom: string;
  vacationTo: string;
  summary: { activeCount: number; completedToday: number; bestStreak: number; completionsThisMonth: number };
  habits: HabitProgress[];
}

export function getHabitsOverview(monthRaw?: string | null): HabitsOverview {
  const db = getDb();
  const month = normalizeMonth(monthRaw);
  const data = loadHabitData();
  const [year, monthNum] = month.split('-').map(Number);
  const monthEnd = endOfMonthKey(parseDateKey(month));
  const monthDays = eachDayInclusive(month, monthEnd);
  const currentMonth = startOfMonthKey(new Date());
  const settings = getSettings();

  const rows = db.prepare('SELECT * FROM habits ORDER BY active DESC, created_at ASC').all() as HabitRow[];
  const moduleRows = db
    .prepare('SELECT id, name, color, archived FROM modules ORDER BY name COLLATE NOCASE')
    .all() as { id: string; name: string; color: string; archived: number }[];
  const modules = moduleRows.map((m) => ({ id: m.id, name: m.name, color: m.color, archived: Boolean(m.archived) }));

  const progressList: HabitProgress[] = [];
  let xpAwarded = false;

  for (const row of rows) {
    const serialized = serializeHabit(row);
    const resolve = createPeriodResolver(serialized, data);
    const todayStat = resolve(data.todayKey);
    const todayInfo = periodInfo(serialized.period, data.todayKey);

    // Zusätzlich die sechs Tage vor Monatsbeginn aufnehmen, damit die 7-Tage-Vorschau
    // auf Karten auch am Monatsanfang vollständig ist. Die Kalendermatrix nutzt nur monthDays.
    const calendar: Record<string, HabitCalendarCell> = {};
    for (const day of eachDayInclusive(addDaysKey(month, -6), monthEnd)) {
      const stat = resolve(day);
      const restWeekday = !isScheduledWeekday(serialized, day);
      const vacation = isVacationDate(day, data.vacation);
      calendar[day] = {
        value: stat.value,
        target: stat.target,
        completed: stat.completed,
        partial: !stat.completed && stat.value > 0,
        rest: restWeekday,
        future: day > data.todayKey,
        vacation,
        manual: stat.manual,
      };
    }

    const streakInfo =
      serialized.period === 'daily' ? computeDailyStreak(serialized, data, resolve) : computePeriodStreak(serialized, data, resolve);

    const todayAuto = dailyAutoValue(serialized, data.todayKey, data);
    const todayManual = Boolean(data.manualByHabit.get(serialized.id)?.get(todayInfo.key)?.manual);
    const todayValue = serialized.period === 'daily' ? todayStat.value : round(todayAuto, 1);
    const todayTarget = serialized.period === 'daily' ? todayStat.target : serialized.targetValue;

    const progress: HabitProgress = {
      ...serialized,
      todayValue,
      todayTarget,
      todayCompleted: todayStat.completed,
      todayRest: !isScheduledWeekday(serialized, data.todayKey),
      todayVacation: isVacationDate(data.todayKey, data.vacation),
      periodValue: todayStat.value,
      periodTarget: todayStat.target,
      periodCompleted: todayStat.completed,
      periodLabel: serialized.period === 'daily' ? 'Heute' : serialized.period === 'weekly' ? 'Diese Woche' : 'Dieser Monat',
      periodStart: todayStat.period.start,
      periodEnd: todayStat.period.end,
      periodManual: todayManual,
      streak: streakInfo.streak,
      bestStreak: streakInfo.bestStreak,
      calendar,
    };
    progressList.push(progress);

    // XP für erfüllte aktuelle Perioden (idempotent, nur aktive Gewohnheiten)
    if (serialized.active && todayStat.completed) {
      const expected =
        serialized.period === 'daily'
          ? isScheduledDay(serialized, data.todayKey, data)
          : periodHasScheduledDay(serialized, todayStat.period, data);
      if (expected) {
        const awarded = awardXp({
          amount: settings.gamification.xpPerGoal,
          reason: 'Lernziel erreicht',
          sourceType: 'habit',
          sourceId: `${serialized.id}:${todayStat.period.key}`,
        });
        if (awarded) xpAwarded = true;
      }
    }
  }

  if (xpAwarded) {
    try {
      checkAchievements();
    } catch (error) {
      console.error('[habits] Erfolgsprüfung fehlgeschlagen:', error);
    }
  }

  const activeHabits = progressList.filter((h) => h.active);
  const completedToday = activeHabits.filter((h) => h.todayCompleted && !h.todayRest && !h.todayVacation).length;
  const bestStreak = activeHabits.reduce((max, h) => Math.max(max, h.bestStreak), 0);

  let completionsThisMonth = 0;
  const isCurrentMonth = currentMonth === month;
  for (const habit of activeHabits) {
    const days = isCurrentMonth ? monthDays.filter((d) => d <= data.todayKey) : monthDays;
    for (const day of days) {
      const cell = habit.calendar[day];
      if (cell && cell.completed && !cell.rest && !cell.vacation) completionsThisMonth += 1;
    }
  }

  return {
    month,
    monthLabel: parseDateKey(month).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }),
    today: data.todayKey,
    modules,
    vacationMode: data.vacation.mode,
    vacationFrom: data.vacation.from,
    vacationTo: data.vacation.to,
    summary: {
      activeCount: activeHabits.length,
      completedToday,
      bestStreak,
      completionsThisMonth,
    },
    habits: progressList,
  };
}

/* -------------------------------------------------------------------------- */
/* CRUD                                                                       */
/* -------------------------------------------------------------------------- */

function parseWeekdayList(value: unknown, fallback: number[], fieldName: string): number[] {
  if (value === undefined || value === null) return fallback;
  if (!Array.isArray(value)) throw badRequest(`${fieldName} muss eine Liste von Wochentagen sein.`);
  const nums = value.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);
  const invalid = value.some((v) => !Number.isInteger(Number(v)) || Number(v) < 1 || Number(v) > 7);
  if (invalid) throw badRequest(`${fieldName}: Wochentage müssen zwischen 1 (Montag) und 7 (Sonntag) liegen.`);
  return [...new Set(nums)].sort((a, b) => a - b);
}

interface HabitInput {
  name?: unknown;
  description?: unknown;
  type?: unknown;
  targetValue?: unknown;
  period?: unknown;
  moduleId?: unknown;
  weekdays?: unknown;
  restDays?: unknown;
  color?: unknown;
  icon?: unknown;
  active?: unknown;
}

function validateModuleId(value: unknown): string | null {
  if (value === undefined || value === null || value === '' || value === 'none') return null;
  const id = String(value);
  const exists = getDb().prepare('SELECT id FROM modules WHERE id = ?').get(id) as { id: string } | undefined;
  if (!exists) throw badRequest('Das ausgewählte Studienfach existiert nicht.');
  return id;
}

function buildHabitFields(input: HabitInput, existing?: SerializedHabit) {
  const nameRaw = input.name !== undefined ? input.name : existing?.name;
  const name = String(nameRaw ?? '').trim();
  if (!name) throw badRequest('Der Name der Gewohnheit darf nicht leer sein.');
  if (name.length > 120) throw badRequest('Der Name der Gewohnheit ist zu lang (maximal 120 Zeichen).');

  const description = String(input.description !== undefined ? input.description : existing?.description ?? '').slice(0, 1000);

  const typeRaw = input.type !== undefined ? input.type : existing?.type;
  if (!HABIT_TYPES.includes(typeRaw as HabitType)) throw badRequest('Unbekannter Gewohnheitstyp.');
  const type = typeRaw as HabitType;

  const targetRaw = input.targetValue !== undefined ? input.targetValue : existing?.targetValue ?? 1;
  const targetValue = Number(targetRaw);
  if (!Number.isFinite(targetValue) || targetValue <= 0) throw badRequest('Der Zielwert muss größer als 0 sein.');
  if (targetValue > 1000000) throw badRequest('Der Zielwert ist unrealistisch hoch.');

  const periodRaw = input.period !== undefined ? input.period : existing?.period ?? 'daily';
  if (!HABIT_PERIODS.includes(periodRaw as HabitPeriod)) throw badRequest('Unbekannte Periode.');
  const period = periodRaw as HabitPeriod;

  const moduleId = input.moduleId !== undefined ? validateModuleId(input.moduleId) : existing?.moduleId ?? null;

  const weekdays = parseWeekdayList(input.weekdays, existing?.weekdays ?? [1, 2, 3, 4, 5, 6, 7], 'Wochentage');
  if (weekdays.length === 0) throw badRequest('Mindestens ein Wochentag muss ausgewählt sein.');
  const restDays = parseWeekdayList(input.restDays, existing?.restDays ?? [], 'Ruhetage');

  const colorRaw = input.color !== undefined ? input.color : existing?.color ?? '#818CF8';
  const color = /^#[0-9a-fA-F]{6}$/.test(String(colorRaw)) ? String(colorRaw) : '#818CF8';
  const icon = String(input.icon !== undefined ? input.icon : existing?.icon ?? 'Target').slice(0, 40) || 'Target';
  const active = input.active !== undefined ? (input.active ? 1 : 0) : existing?.active === false ? 0 : 1;

  return {
    name,
    description,
    type,
    target_value: Math.round(targetValue * 100) / 100,
    period,
    module_id: moduleId,
    weekdays: JSON.stringify(weekdays),
    rest_days: JSON.stringify(restDays),
    color,
    icon,
    active,
  };
}

export function getHabit(id: string): SerializedHabit {
  const row = getDb().prepare('SELECT * FROM habits WHERE id = ?').get(id) as HabitRow | undefined;
  if (!row) throw notFound('Gewohnheit nicht gefunden.');
  return serializeHabit(row);
}

export function createHabit(input: HabitInput): SerializedHabit {
  const fields = buildHabitFields(input);
  const db = getDb();
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(
    `INSERT INTO habits (id, name, description, type, target_value, period, module_id, weekdays, rest_days, color, icon, active, created_at, updated_at)
     VALUES (@id, @name, @description, @type, @target_value, @period, @module_id, @weekdays, @rest_days, @color, @icon, @active, @created_at, @updated_at)`,
  ).run({ id, ...fields, created_at: now, updated_at: now });
  return getHabit(id);
}

export function updateHabit(id: string, input: HabitInput): SerializedHabit {
  const existing = getHabit(id);
  const fields = buildHabitFields(input, existing);
  getDb()
    .prepare(
      `UPDATE habits SET name = @name, description = @description, type = @type, target_value = @target_value,
         period = @period, module_id = @module_id, weekdays = @weekdays, rest_days = @rest_days,
         color = @color, icon = @icon, active = @active, updated_at = @updated_at
       WHERE id = @id`,
    )
    .run({ id, ...fields, updated_at: nowIso() });
  return getHabit(id);
}

export function deleteHabit(id: string): void {
  const result = getDb().prepare('DELETE FROM habits WHERE id = ?').run(id);
  if (result.changes === 0) throw notFound('Gewohnheit nicht gefunden.');
}

export function toggleHabit(id: string, dateRaw?: string | null): { ok: true; completed: boolean; periodKey: string } {
  const habitual = getHabit(id);
  const day = dateRaw?.trim() || dateKey();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(parseDateKey(day).getTime()) || dateKey(parseDateKey(day)) !== day) {
    throw badRequest('Ungültiges Datum für die Bestätigung.');
  }
  const info = periodInfo(habitual.period, day);
  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM habit_completions WHERE habit_id = ? AND period_start = ?')
    .get(id, info.key) as { id: string } | undefined;
  if (existing) {
    db.prepare('DELETE FROM habit_completions WHERE id = ?').run(existing.id);
    return { ok: true, completed: false, periodKey: info.key };
  }
  db.prepare(
    'INSERT INTO habit_completions (id, habit_id, period_start, value, note, manual, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
  ).run(crypto.randomUUID(), id, info.key, habitual.targetValue, '', nowIso());
  return { ok: true, completed: true, periodKey: info.key };
}

export function createExampleHabits(): { created: number } {
  const examples: { name: string; description: string; type: HabitType; targetValue: number; period: HabitPeriod; weekdays: number[]; color: string; icon: string }[] = [
    {
      name: 'Täglich zwei Stunden lernen',
      description: 'Zwei Stunden echte Fokuszeit pro Tag.',
      type: 'study_minutes',
      targetValue: 120,
      period: 'daily',
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      color: '#818CF8',
      icon: 'Clock',
    },
    {
      name: 'Zehn Aufgaben pro Woche erledigen',
      description: 'Wöchentliches Aufgabenziel.',
      type: 'tasks_done',
      targetValue: 10,
      period: 'weekly',
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      color: '#34D399',
      icon: 'CheckSquare',
    },
    {
      name: 'Täglich Karteikarten wiederholen',
      description: 'Fällige Karten jeden Tag wiederholen.',
      type: 'cards_reviewed',
      targetValue: 20,
      period: 'daily',
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      color: '#38BDF8',
      icon: 'Layers',
    },
    {
      name: 'Mindestens drei Tage pro Woche lernen',
      description: 'Regelmäßigkeit über die Woche verteilt.',
      type: 'module_days',
      targetValue: 3,
      period: 'weekly',
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      color: '#A78BFA',
      icon: 'CalendarDays',
    },
    {
      name: 'Vorlesungen nachbereiten',
      description: 'Nach jeder Vorlesung die Mitschrift ergänzen.',
      type: 'manual',
      targetValue: 1,
      period: 'daily',
      weekdays: [1, 2, 3, 4, 5],
      color: '#FBBF24',
      icon: 'NotebookPen',
    },
    {
      name: 'Eine Probeklausur pro Woche bearbeiten',
      description: 'Einmal pro Woche eine Klausursimulation durchführen.',
      type: 'manual',
      targetValue: 1,
      period: 'weekly',
      weekdays: [6],
      color: '#FB7185',
      icon: 'ClipboardCheck',
    },
  ];
  const db = getDb();
  let created = 0;
  const existsStmt = db.prepare('SELECT id FROM habits WHERE name = ?');
  for (const ex of examples) {
    if (existsStmt.get(ex.name)) continue;
    createHabit(ex as unknown as HabitInput);
    created += 1;
  }
  return { created };
}

/* -------------------------------------------------------------------------- */
/* Urlaubsmodus                                                               */
/* -------------------------------------------------------------------------- */

export function setVacation(input: { vacationMode?: unknown; vacationFrom?: unknown; vacationTo?: unknown }): VacationSettings {
  const current = getSettings().habits;
  const mode = input.vacationMode !== undefined ? Boolean(input.vacationMode) : Boolean(current.vacationMode);
  const from = input.vacationFrom !== undefined ? String(input.vacationFrom || '').trim() : current.vacationFrom || '';
  const to = input.vacationTo !== undefined ? String(input.vacationTo || '').trim() : current.vacationTo || '';
  const validDate = (v: string) => !v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && dateKey(parseDateKey(v)) === v);
  if (!validDate(from)) throw badRequest('Ungültiges Startdatum für den Urlaubsmodus.');
  if (!validDate(to)) throw badRequest('Ungültiges Enddatum für den Urlaubsmodus.');
  if (from && to && from > to) throw badRequest('Das Urlaubs-Enddatum darf nicht vor dem Startdatum liegen.');
  const saved = setSetting('habits', { vacationMode: mode, vacationFrom: from, vacationTo: to });
  return { mode: Boolean(saved.vacationMode), from: saved.vacationFrom || '', to: saved.vacationTo || '' };
}

/* -------------------------------------------------------------------------- */
/* Lernziele (goals-Tabelle)                                                  */
/* -------------------------------------------------------------------------- */

interface GoalRow {
  id: string;
  title: string;
  scope: string;
  target_minutes: number;
  module_id: string | null;
  active: number;
  created_at: string;
  updated_at: string;
}

export interface GoalView {
  id: string;
  title: string;
  scope: string;
  targetMinutes: number;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  active: boolean;
  investedMinutes: number;
  progressPercent: number;
  createdAt: string;
  updatedAt: string;
}

function investedMinutesByModule(): { total: number; byModule: Map<string, number> } {
  const rows = getDb()
    .prepare("SELECT module_id, SUM(focus_seconds) AS seconds FROM sessions WHERE status = 'completed' GROUP BY module_id")
    .all() as { module_id: string | null; seconds: number }[];
  let total = 0;
  const byModule = new Map<string, number>();
  for (const row of rows) {
    const minutes = (Number(row.seconds) || 0) / 60;
    total += minutes;
    if (row.module_id) byModule.set(row.module_id, minutes);
  }
  return { total, byModule };
}

export function getStandardGoalProgress(): { todayMinutes: number; weekMinutes: number; monthMinutes: number } {
  const rows = getDb()
    .prepare("SELECT started_at, focus_seconds FROM sessions WHERE status = 'completed'")
    .all() as { started_at: string; focus_seconds: number }[];
  const today = dateKey();
  const weekStart = startOfWeekKey(parseDateKey(today), 1);
  const weekEnd = addDaysKey(weekStart, 6);
  const monthStart = startOfMonthKey(parseDateKey(today));
  const monthEnd = endOfMonthKey(parseDateKey(today));
  let todaySec = 0;
  let weekSec = 0;
  let monthSec = 0;
  for (const row of rows) {
    const d = new Date(row.started_at);
    if (Number.isNaN(d.getTime())) continue;
    const key = dateKey(d);
    const sec = Math.max(0, Number(row.focus_seconds) || 0);
    if (key === today) todaySec += sec;
    if (key >= weekStart && key <= weekEnd) weekSec += sec;
    if (key >= monthStart && key <= monthEnd) monthSec += sec;
  }
  return {
    todayMinutes: round(todaySec / 60, 1),
    weekMinutes: round(weekSec / 60, 1),
    monthMinutes: round(monthSec / 60, 1),
  };
}

export function listGoals(): GoalView[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM goals ORDER BY created_at ASC').all() as GoalRow[];
  const modules = db.prepare('SELECT id, name, color FROM modules').all() as { id: string; name: string; color: string }[];
  const moduleMap = new Map(modules.map((m) => [m.id, m]));
  const invested = investedMinutesByModule();
  return rows.map((row) => {
    const mod = row.module_id ? moduleMap.get(row.module_id) : undefined;
    const minutes = row.scope === 'module' && row.module_id ? invested.byModule.get(row.module_id) ?? 0 : invested.total;
    const target = Math.max(1, Number(row.target_minutes) || 1);
    return {
      id: row.id,
      title: row.title,
      scope: row.scope,
      targetMinutes: Number(row.target_minutes) || 0,
      moduleId: row.module_id,
      moduleName: mod?.name ?? null,
      moduleColor: mod?.color ?? null,
      active: Boolean(row.active),
      investedMinutes: round(minutes, 1),
      progressPercent: round((minutes / target) * 100, 1),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

function goalFields(input: Record<string, unknown>, existing?: GoalRow) {
  const title = String(input.title !== undefined ? input.title : existing?.title ?? '').trim();
  if (!title) throw badRequest('Der Titel des Lernziels darf nicht leer sein.');
  if (title.length > 140) throw badRequest('Der Titel des Lernziels ist zu lang.');
  const targetRaw = input.targetMinutes !== undefined ? input.targetMinutes : existing?.target_minutes;
  const targetMinutes = Math.round(Number(targetRaw));
  if (!Number.isFinite(targetMinutes) || targetMinutes <= 0) throw badRequest('Die Ziel-Lernzeit muss größer als 0 Minuten sein.');
  if (targetMinutes > 1000000) throw badRequest('Die Ziel-Lernzeit ist unrealistisch hoch.');
  const scope = String(input.scope !== undefined ? input.scope : existing?.scope ?? 'custom');
  if (scope !== 'module' && scope !== 'custom') throw badRequest('Unbekannter Zieltyp.');
  const moduleId = input.moduleId !== undefined ? validateModuleId(input.moduleId) : existing?.module_id ?? null;
  if (scope === 'module' && !moduleId) throw badRequest('Für ein Modulziel muss ein Studienfach ausgewählt werden.');
  const active = input.active !== undefined ? (input.active ? 1 : 0) : existing?.active ?? 1;
  return { title, scope, target_minutes: targetMinutes, module_id: scope === 'module' ? moduleId : null, active };
}

export function createGoal(input: Record<string, unknown>): GoalView {
  const fields = goalFields(input);
  const id = crypto.randomUUID();
  const now = nowIso();
  getDb()
    .prepare(
      `INSERT INTO goals (id, title, scope, target_minutes, module_id, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, fields.title, fields.scope, fields.target_minutes, fields.module_id, fields.active, now, now);
  return listGoals().find((g) => g.id === id)!;
}

export function updateGoal(id: string, input: Record<string, unknown>): GoalView {
  const existing = getDb().prepare('SELECT * FROM goals WHERE id = ?').get(id) as GoalRow | undefined;
  if (!existing) throw notFound('Lernziel nicht gefunden.');
  const fields = goalFields(input, existing);
  getDb()
    .prepare(
      `UPDATE goals SET title = ?, scope = ?, target_minutes = ?, module_id = ?, active = ?, updated_at = ? WHERE id = ?`,
    )
    .run(fields.title, fields.scope, fields.target_minutes, fields.module_id, fields.active, nowIso(), id);
  return listGoals().find((g) => g.id === id)!;
}

export function deleteGoal(id: string): void {
  const result = getDb().prepare('DELETE FROM goals WHERE id = ?').run(id);
  if (result.changes === 0) throw notFound('Lernziel nicht gefunden.');
}
