import { getDb } from '../db';
import { badRequest } from '../lib/errors';
import {
  addDaysKey,
  dateKey,
  daysBetween,
  endOfMonthKey,
  nowIso,
  parseDateKey,
  round,
  startOfMonthKey,
  startOfWeekKey,
} from '../lib/time';
import { getSettings } from './settings';

/* -------------------------------------------------------------------------- */
/* Typen                                                                      */
/* -------------------------------------------------------------------------- */

export interface StatsQuery {
  from?: string | null;
  to?: string | null;
  moduleId?: string | null;
  taskId?: string | null;
  topicId?: string | null;
}

export interface DailyStat {
  date: string;
  minutes: number;
  seconds: number;
  sessions: number;
  plannedMinutes: number;
  concentrationAvg: number | null;
}

export interface DistributionItem {
  minutes: number;
  sessions: number;
}

export interface DurationBucketDef {
  id: string;
  label: string;
  minMinutes: number;
  maxMinutes: number | null;
}

export const DURATION_BUCKETS: DurationBucketDef[] = [
  { id: 'lt15', label: 'Unter 15 Min.', minMinutes: 0, maxMinutes: 15 },
  { id: '15-30', label: '15–30 Min.', minMinutes: 15, maxMinutes: 30 },
  { id: '30-50', label: '30–50 Min.', minMinutes: 30, maxMinutes: 50 },
  { id: '50-75', label: '50–75 Min.', minMinutes: 50, maxMinutes: 75 },
  { id: '75-100', label: '75–100 Min.', minMinutes: 75, maxMinutes: 100 },
  { id: 'gt100', label: 'Über 100 Min.', minMinutes: 100, maxMinutes: null },
];

export type InsightTone = 'info' | 'success' | 'warning' | 'neutral';

export interface Insight {
  id: string;
  title: string;
  text: string;
  tone: InsightTone;
  basis: string;
}

export interface StatsReport {
  type: 'weekly' | 'monthly';
  title: string;
  from: string;
  to: string;
  metrics: StatsOverview['metrics'];
  previous: { focusMinutes: number; sessionCount: number; activeDays: number; from: string; to: string };
  byModule: StatsOverview['byModule'];
  daily: DailyStat[];
  insights: Insight[];
  generatedAt: string;
}

interface SessionLite {
  id: string;
  startedAt: string;
  focusSeconds: number;
  breakSeconds: number;
  distractions: number;
  concentration: number | null;
  moduleId: string | null;
  topicId: string | null;
  taskId: string | null;
  method: string;
  mode: string;
  dayKey: string;
  hour: number;
  isoWeekday: number;
}

/* -------------------------------------------------------------------------- */
/* Hilfsfunktionen                                                            */
/* -------------------------------------------------------------------------- */

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateKey(key: string): boolean {
  if (!DATE_KEY_RE.test(key)) return false;
  const d = parseDateKey(key);
  return !Number.isNaN(d.getTime()) && dateKey(d) === key;
}

export function normalizeRange(fromRaw?: string | null, toRaw?: string | null): { from: string; to: string } {
  const today = dateKey();
  let to = toRaw?.trim() || today;
  let from = fromRaw?.trim() || addDaysKey(to, -29);
  if (!isValidDateKey(from) || !isValidDateKey(to)) {
    throw badRequest('Ungültiger Zeitraum. Bitte verwende Datumsangaben im Format JJJJ-MM-TT.');
  }
  if (from > to) [from, to] = [to, from];
  return { from, to };
}

/** Alle lokalen Tages-Schlüssel von from bis to (inklusive). */
export function eachDayKey(from: string, to: string): string[] {
  const result: string[] = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 20000) {
    result.push(cursor);
    cursor = addDaysKey(cursor, 1);
    guard += 1;
  }
  return result;
}

/** UTC-Grenzen für einen lokalen Tagesbereich [from 00:00, to 23:59:59.999]. */
export function localRangeBounds(from: string, to: string): { startIso: string; endIso: string } {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const start = new Date(fy, fm - 1, fd, 0, 0, 0, 0);
  const end = new Date(ty, tm - 1, td + 1, 0, 0, 0, 0);
  return { startIso: start.toISOString(), endIso: new Date(end.getTime() - 1).toISOString() };
}

export function isoWeekdayFromDate(date: Date): number {
  const d = date.getDay();
  return d === 0 ? 7 : d;
}

function toMinutes(seconds: number): number {
  return Math.round(seconds / 6) / 10;
}

function emptyHourDistribution(): {
  hour: number;
  minutes: number;
  sessions: number;
  avgConcentration: number | null;
  concentrationCount: number;
}[] {
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    minutes: 0,
    sessions: 0,
    avgConcentration: null,
    concentrationCount: 0,
  }));
}

/* -------------------------------------------------------------------------- */
/* Streaks                                                                    */
/* -------------------------------------------------------------------------- */

export function computeStreaks(
  daySeconds: Map<string, number>,
  todayKey: string,
): { currentStreak: number; longestStreak: number; activeDays: number } {
  const activeDays = [...daySeconds.values()].filter((s) => s >= 60).length;
  const longestStreak = longestActiveStreak(daySeconds);

  let currentStreak = 0;
  const todaySec = daySeconds.get(todayKey) ?? 0;
  const yesterday = addDaysKey(todayKey, -1);
  let cursor: string | null = null;
  if (todaySec >= 60) cursor = todayKey;
  else if ((daySeconds.get(yesterday) ?? 0) >= 60) cursor = yesterday;

  let guard = 0;
  while (cursor && (daySeconds.get(cursor) ?? 0) >= 60 && guard < 20000) {
    currentStreak += 1;
    cursor = addDaysKey(cursor, -1);
    guard += 1;
  }
  return { currentStreak, longestStreak, activeDays };
}

export function longestActiveStreak(daySeconds: Map<string, number>): number {
  const keys = [...daySeconds.entries()]
    .filter(([, sec]) => sec >= 60)
    .map(([key]) => key)
    .sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const key of keys) {
    if (prev && daysBetween(prev, key) === 1) run += 1;
    else run = 1;
    if (run > best) best = run;
    prev = key;
  }
  return best;
}

/* -------------------------------------------------------------------------- */
/* Daten laden                                                                */
/* -------------------------------------------------------------------------- */

function parseNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function loadFilteredSessions(from: string, to: string, query: StatsQuery): SessionLite[] {
  const db = getDb();
  const { startIso, endIso } = localRangeBounds(from, to);
  const where: string[] = ["s.status = 'completed'", 's.started_at >= ?', 's.started_at <= ?'];
  const params: unknown[] = [startIso, endIso];
  if (query.moduleId) {
    where.push('s.module_id = ?');
    params.push(query.moduleId);
  }
  if (query.taskId) {
    where.push('s.task_id = ?');
    params.push(query.taskId);
  }
  if (query.topicId) {
    where.push('s.topic_id = ?');
    params.push(query.topicId);
  }
  const rows = db
    .prepare(
      `SELECT s.id, s.started_at, s.focus_seconds, s.break_seconds, s.distractions,
              s.concentration, s.module_id, s.topic_id, s.task_id, s.method, s.mode
       FROM sessions s WHERE ${where.join(' AND ')} ORDER BY s.started_at ASC`,
    )
    .all(...params) as Record<string, unknown>[];

  const sessions: SessionLite[] = [];
  for (const row of rows) {
    const startedAt = String(row.started_at);
    const started = new Date(startedAt);
    if (Number.isNaN(started.getTime())) continue;
    const dayKey = dateKey(started);
    if (dayKey < from || dayKey > to) continue;
    sessions.push({
      id: String(row.id),
      startedAt,
      focusSeconds: Math.max(0, Number(row.focus_seconds) || 0),
      breakSeconds: Math.max(0, Number(row.break_seconds) || 0),
      distractions: Math.max(0, Number(row.distractions) || 0),
      concentration: parseNumber(row.concentration),
      moduleId: row.module_id ? String(row.module_id) : null,
      topicId: row.topic_id ? String(row.topic_id) : null,
      taskId: row.task_id ? String(row.task_id) : null,
      method: String(row.method ?? '').trim(),
      mode: String(row.mode ?? ''),
      dayKey,
      hour: started.getHours(),
      isoWeekday: isoWeekdayFromDate(started),
    });
  }
  return sessions;
}

function loadAllDaySeconds(): Map<string, number> {
  const rows = getDb()
    .prepare("SELECT started_at, focus_seconds FROM sessions WHERE status = 'completed'")
    .all() as { started_at: string; focus_seconds: number }[];
  const map = new Map<string, number>();
  for (const row of rows) {
    const d = new Date(row.started_at);
    if (Number.isNaN(d.getTime())) continue;
    const key = dateKey(d);
    map.set(key, (map.get(key) ?? 0) + Math.max(0, Number(row.focus_seconds) || 0));
  }
  return map;
}

function countGoalsReached(daySeconds: Map<string, number>, dailyGoalMinutes: number): number {
  const goalSeconds = Math.max(1, dailyGoalMinutes) * 60;
  let count = 0;
  for (const seconds of daySeconds.values()) {
    if (seconds >= goalSeconds) count += 1;
  }
  return count;
}

function plannedByDay(from: string, to: string, query: StatsQuery): { byDay: Map<string, number>; totalMinutes: number } {
  const db = getDb();
  const { startIso, endIso } = localRangeBounds(from, to);
  const where: string[] = ["ce.type = 'study'", 'ce.start_at <= ?', 'ce.end_at >= ?'];
  const params: unknown[] = [endIso, startIso];
  if (query.moduleId) {
    where.push('ce.module_id = ?');
    params.push(query.moduleId);
  }
  if (query.taskId) {
    where.push('ce.task_id = ?');
    params.push(query.taskId);
  }
  if (query.topicId) {
    where.push('ce.topic_id = ?');
    params.push(query.topicId);
  }
  const events = db
    .prepare(`SELECT ce.start_at, ce.end_at FROM calendar_events ce WHERE ${where.join(' AND ')}`)
    .all(...params) as { start_at: string; end_at: string }[];

  const rangeStartMs = Date.parse(startIso);
  const rangeEndMs = Date.parse(endIso) + 1;
  const byDay = new Map<string, number>();
  let totalMs = 0;

  for (const event of events) {
    const rawStart = Date.parse(event.start_at);
    const rawEnd = Date.parse(event.end_at);
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd) || rawEnd <= rawStart) continue;
    const start = Math.max(rawStart, rangeStartMs);
    const end = Math.min(rawEnd, rangeEndMs);
    if (end <= start) continue;
    totalMs += end - start;
    let cursor = start;
    let guard = 0;
    while (cursor < end && guard < 400) {
      guard += 1;
      const d = new Date(cursor);
      const key = dateKey(d);
      const nextDay = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0).getTime();
      const segEnd = Math.min(end, nextDay);
      byDay.set(key, (byDay.get(key) ?? 0) + (segEnd - cursor) / 60000);
      cursor = segEnd;
    }
  }
  return { byDay, totalMinutes: totalMs / 60000 };
}

/* -------------------------------------------------------------------------- */
/* Übersicht                                                                  */
/* -------------------------------------------------------------------------- */

export interface StatsOverview {
  range: { from: string; to: string; days: number };
  metrics: {
    focusSeconds: number;
    focusMinutes: number;
    sessionCount: number;
    avgSessionMinutes: number;
    longestSessionMinutes: number;
    avgDailyMinutes: number;
    activeDays: number;
    goalsReachedDays: number;
    totalBreakSeconds: number;
    distractions: number;
    cancelledSessions: number;
    plannedMinutes: number;
    concentrationAvg: number | null;
    ratedSessions: number;
    goalRatePercent: number;
  };
  totals: {
    totalFocusSeconds: number;
    totalFocusMinutes: number;
    totalSessions: number;
    activeDays: number;
    currentStreak: number;
    longestStreak: number;
    goalsReached: number;
  };
  goals: { dailyMinutes: number; weeklyMinutes: number; monthlyMinutes: number };
  goalProgress: {
    todayMinutes: number;
    weekMinutes: number;
    monthMinutes: number;
    todaySeconds: number;
    weekSeconds: number;
    monthSeconds: number;
  };
  daily: DailyStat[];
  dailyByModule: { date: string; moduleId: string | null; name: string; color: string; minutes: number }[];
  byModule: {
    moduleId: string | null;
    name: string;
    color: string;
    minutes: number;
    sessions: number;
    concentrationAvg: number | null;
    concentrationCount: number;
  }[];
  byTopic: { topicId: string; name: string; minutes: number; sessions: number }[];
  byTask: { taskId: string; title: string; minutes: number; sessions: number }[];
  byMethod: { method: string; minutes: number; sessions: number }[];
  byMode: { mode: string; minutes: number; sessions: number }[];
  hourDistribution: {
    hour: number;
    minutes: number;
    sessions: number;
    avgConcentration: number | null;
    concentrationCount: number;
  }[];
  weekdayHours: { weekday: number; hour: number; minutes: number }[];
  durationBuckets: {
    id: string;
    label: string;
    minMinutes: number;
    maxMinutes: number | null;
    minutes: number;
    sessions: number;
    avgConcentration: number | null;
    concentrationCount: number;
  }[];
  filters: {
    modules: { id: string; name: string; color: string; archived: boolean; targetMinutes: number }[];
    tasks: { id: string; title: string }[];
    topics: { id: string; name: string }[];
    semesters: { id: string; name: string; startDate: string; endDate: string; archived: boolean }[];
    earliestDate: string | null;
  };
}

export function computeOverview(query: StatsQuery = {}): StatsOverview {
  const db = getDb();
  const settings = getSettings();
  const { from, to } = normalizeRange(query.from, query.to);
  const days = eachDayKey(from, to);
  const dayCount = days.length;
  const rangeDays = Math.max(1, dayCount);

  const sessions = loadFilteredSessions(from, to, query);
  const planned = plannedByDay(from, to, query);
  const { startIso, endIso } = localRangeBounds(from, to);

  // Abgebrochene Sitzungen im Zeitraum (gleiche Filter)
  const cancelWhere: string[] = ["s.status = 'cancelled'", 's.started_at >= ?', 's.started_at <= ?'];
  const cancelParams: unknown[] = [startIso, endIso];
  if (query.moduleId) {
    cancelWhere.push('s.module_id = ?');
    cancelParams.push(query.moduleId);
  }
  if (query.taskId) {
    cancelWhere.push('s.task_id = ?');
    cancelParams.push(query.taskId);
  }
  if (query.topicId) {
    cancelWhere.push('s.topic_id = ?');
    cancelParams.push(query.topicId);
  }
  const cancelledSessions = (
    db.prepare(`SELECT COUNT(*) AS c FROM sessions s WHERE ${cancelWhere.join(' AND ')}`).get(...cancelParams) as { c: number }
  ).c;

  const moduleRows = db
    .prepare('SELECT id, name, color, archived, target_minutes FROM modules ORDER BY name COLLATE NOCASE')
    .all() as { id: string; name: string; color: string; archived: number; target_minutes: number }[];
  const moduleMap = new Map(moduleRows.map((m) => [m.id, m]));

  const semesterRows = db
    .prepare('SELECT id, name, start_date, end_date, archived FROM semesters ORDER BY start_date DESC')
    .all() as { id: string; name: string; start_date: string; end_date: string; archived: number }[];
  const earliestRow = db
    .prepare("SELECT MIN(started_at) AS min_started FROM sessions WHERE status = 'completed'")
    .get() as { min_started: string | null };

  const topicRows = db.prepare('SELECT id, name FROM topics ORDER BY name COLLATE NOCASE LIMIT 1000').all() as { id: string; name: string }[];
  const topicMap = new Map(topicRows.map((t) => [t.id, t.name]));

  const taskRows = db
    .prepare(
      "SELECT id, title FROM tasks ORDER BY CASE WHEN status = 'done' THEN 1 ELSE 0 END, updated_at DESC LIMIT 1000",
    )
    .all() as { id: string; title: string }[];
  const taskMap = new Map(taskRows.map((t) => [t.id, t.title]));

  const dailyMap = new Map<string, DailyStat>();
  for (const date of days) {
    dailyMap.set(date, {
      date,
      minutes: 0,
      seconds: 0,
      sessions: 0,
      plannedMinutes: Math.round((planned.byDay.get(date) ?? 0) * 10) / 10,
      concentrationAvg: null,
    });
  }

  let totalFocusSeconds = 0;
  let totalBreakSeconds = 0;
  let distractions = 0;
  let concentrationSum = 0;
  let concentrationCount = 0;
  let longestSessionSeconds = 0;

  // Summen pro Tag für die Konzentration
  const dayConcentrationSum = new Map<string, number>();
  const dayConcentrationCount = new Map<string, number>();

  const byModuleAcc = new Map<
    string,
    { moduleId: string | null; minutes: number; sessions: number; concSum: number; concCount: number }
  >();
  const dailyModuleAcc = new Map<string, Map<string, number>>();
  const byTopicAcc = new Map<string, { topicId: string; minutes: number; sessions: number }>();
  const byTaskAcc = new Map<string, { taskId: string; title: string; minutes: number; sessions: number }>();
  const byMethodAcc = new Map<string, { method: string; minutes: number; sessions: number }>();
  const byModeAcc = new Map<string, { mode: string; minutes: number; sessions: number }>();
  const hourAcc = emptyHourDistribution();
  const weekdayHourAcc = new Map<string, number>();
  const durationAcc = new Map<string, { minutes: number; sessions: number; concSum: number; concCount: number }>();
  for (const bucket of DURATION_BUCKETS) {
    durationAcc.set(bucket.id, { minutes: 0, sessions: 0, concSum: 0, concCount: 0 });
  }

  for (const s of sessions) {
    const minutes = s.focusSeconds / 60;
    totalFocusSeconds += s.focusSeconds;
    totalBreakSeconds += s.breakSeconds;
    distractions += s.distractions;
    if (s.focusSeconds > longestSessionSeconds) longestSessionSeconds = s.focusSeconds;
    if (s.concentration !== null) {
      concentrationSum += s.concentration;
      concentrationCount += 1;
      dayConcentrationSum.set(s.dayKey, (dayConcentrationSum.get(s.dayKey) ?? 0) + s.concentration);
      dayConcentrationCount.set(s.dayKey, (dayConcentrationCount.get(s.dayKey) ?? 0) + 1);
    }

    const day = dailyMap.get(s.dayKey);
    if (day) {
      day.seconds += s.focusSeconds;
      day.sessions += 1;
    }

    const moduleKey = s.moduleId ?? '__none__';
    const modAcc = byModuleAcc.get(moduleKey) ?? {
      moduleId: s.moduleId,
      minutes: 0,
      sessions: 0,
      concSum: 0,
      concCount: 0,
    };
    modAcc.minutes += minutes;
    modAcc.sessions += 1;
    if (s.concentration !== null) {
      modAcc.concSum += s.concentration;
      modAcc.concCount += 1;
    }
    byModuleAcc.set(moduleKey, modAcc);
    let dayModuleMap = dailyModuleAcc.get(s.dayKey);
    if (!dayModuleMap) {
      dayModuleMap = new Map();
      dailyModuleAcc.set(s.dayKey, dayModuleMap);
    }
    dayModuleMap.set(moduleKey, (dayModuleMap.get(moduleKey) ?? 0) + minutes);

    if (s.topicId) {
      const acc = byTopicAcc.get(s.topicId) ?? { topicId: s.topicId, minutes: 0, sessions: 0 };
      acc.minutes += minutes;
      acc.sessions += 1;
      byTopicAcc.set(s.topicId, acc);
    }
    if (s.taskId) {
      const acc = byTaskAcc.get(s.taskId) ?? {
        taskId: s.taskId,
        title: taskMap.get(s.taskId) ?? 'Gelöschte Aufgabe',
        minutes: 0,
        sessions: 0,
      };
      acc.minutes += minutes;
      acc.sessions += 1;
      byTaskAcc.set(s.taskId, acc);
    }
    const method = s.method || 'Nicht angegeben';
    const methodAcc = byMethodAcc.get(method) ?? { method, minutes: 0, sessions: 0 };
    methodAcc.minutes += minutes;
    methodAcc.sessions += 1;
    byMethodAcc.set(method, methodAcc);

    const modeAcc = byModeAcc.get(s.mode) ?? { mode: s.mode, minutes: 0, sessions: 0 };
    modeAcc.minutes += minutes;
    modeAcc.sessions += 1;
    byModeAcc.set(s.mode, modeAcc);

    const hour = hourAcc[s.hour];
    hour.minutes += minutes;
    hour.sessions += 1;
    if (s.concentration !== null) {
      const prevCount = hour.concentrationCount;
      const prevAvg = hour.avgConcentration ?? 0;
      hour.avgConcentration = round((prevAvg * prevCount + s.concentration) / (prevCount + 1), 2);
      hour.concentrationCount = prevCount + 1;
    }

    const whKey = `${s.isoWeekday}:${s.hour}`;
    weekdayHourAcc.set(whKey, (weekdayHourAcc.get(whKey) ?? 0) + minutes);

    const bucket = DURATION_BUCKETS.find((b) => minutes >= b.minMinutes && (b.maxMinutes === null || minutes < b.maxMinutes));
    if (bucket) {
      const acc = durationAcc.get(bucket.id)!;
      acc.minutes += minutes;
      acc.sessions += 1;
      if (s.concentration !== null) {
        acc.concSum += s.concentration;
        acc.concCount += 1;
      }
    }
  }

  for (const day of dailyMap.values()) {
    day.minutes = toMinutes(day.seconds);
    const count = dayConcentrationCount.get(day.date) ?? 0;
    day.concentrationAvg = count > 0 ? round((dayConcentrationSum.get(day.date) ?? 0) / count, 2) : null;
  }

  const daySeconds = new Map<string, number>();
  for (const [key, day] of dailyMap) daySeconds.set(key, day.seconds);
  const goals = settings.goals;
  const goalsReachedDays = countGoalsReached(daySeconds, goals.dailyMinutes);

  const allDaySeconds = loadAllDaySeconds();
  const todayKey = dateKey();
  const allStreak = computeStreaks(allDaySeconds, todayKey);
  const totalFocusAll = [...allDaySeconds.values()].reduce((a, b) => a + b, 0);
  const totalSessionsAll = (db.prepare("SELECT COUNT(*) AS c FROM sessions WHERE status = 'completed'").get() as { c: number }).c;
  const totalGoalsAll = countGoalsReached(allDaySeconds, goals.dailyMinutes);

  const weekStart = startOfWeekKey(parseDateKey(todayKey), 1);
  const weekEnd = addDaysKey(weekStart, 6);
  const monthStart = startOfMonthKey(parseDateKey(todayKey));
  const monthEnd = endOfMonthKey(parseDateKey(todayKey));
  let weekSeconds = 0;
  let monthSeconds = 0;
  for (const [key, seconds] of allDaySeconds) {
    if (key >= weekStart && key <= weekEnd) weekSeconds += seconds;
    if (key >= monthStart && key <= monthEnd) monthSeconds += seconds;
  }
  const todaySecondsAll = allDaySeconds.get(todayKey) ?? 0;

  const sessionCount = sessions.length;
  const focusMinutes = round(totalFocusSeconds / 60, 1);
  const avgConcentration = concentrationCount > 0 ? round(concentrationSum / concentrationCount, 2) : null;

  const weekdayHours: { weekday: number; hour: number; minutes: number }[] = [];
  for (let weekday = 1; weekday <= 7; weekday += 1) {
    for (let hour = 0; hour < 24; hour += 1) {
      weekdayHours.push({
        weekday,
        hour,
        minutes: round(weekdayHourAcc.get(`${weekday}:${hour}`) ?? 0, 1),
      });
    }
  }

  return {
    range: { from, to, days: dayCount },
    metrics: {
      focusSeconds: totalFocusSeconds,
      focusMinutes,
      sessionCount,
      avgSessionMinutes: sessionCount > 0 ? round(totalFocusSeconds / 60 / sessionCount, 1) : 0,
      longestSessionMinutes: round(longestSessionSeconds / 60, 1),
      avgDailyMinutes: round(totalFocusSeconds / 60 / rangeDays, 1),
      activeDays: [...daySeconds.values()].filter((sec) => sec >= 60).length,
      goalsReachedDays,
      totalBreakSeconds: totalBreakSeconds,
      distractions,
      cancelledSessions: Number(cancelledSessions) || 0,
      plannedMinutes: round(planned.totalMinutes, 1),
      concentrationAvg: avgConcentration,
      ratedSessions: concentrationCount,
      goalRatePercent: dayCount > 0 ? round((goalsReachedDays / dayCount) * 100, 1) : 0,
    },
    totals: {
      totalFocusSeconds: totalFocusAll,
      totalFocusMinutes: round(totalFocusAll / 60, 1),
      totalSessions: totalSessionsAll,
      activeDays: allStreak.activeDays,
      currentStreak: allStreak.currentStreak,
      longestStreak: allStreak.longestStreak,
      goalsReached: totalGoalsAll,
    },
    goals: {
      dailyMinutes: goals.dailyMinutes,
      weeklyMinutes: goals.weeklyMinutes,
      monthlyMinutes: goals.monthlyMinutes,
    },
    goalProgress: {
      todayMinutes: round(todaySecondsAll / 60, 1),
      weekMinutes: round(weekSeconds / 60, 1),
      monthMinutes: round(monthSeconds / 60, 1),
      todaySeconds: todaySecondsAll,
      weekSeconds,
      monthSeconds,
    },
    daily: days.map((d) => dailyMap.get(d)!),
    dailyByModule: [...dailyModuleAcc.entries()]
      .flatMap(([date, map]) =>
        [...map.entries()].map(([moduleKey, minutes]) => {
          const moduleId = moduleKey === '__none__' ? null : moduleKey;
          const mod = moduleId ? moduleMap.get(moduleId) : undefined;
          return {
            date,
            moduleId,
            name: moduleId ? mod?.name ?? 'Unbekanntes Fach' : 'Ohne Fach',
            color: mod?.color ?? '#64748B',
            minutes: round(minutes, 1),
          };
        }),
      )
      .sort((a, b) => (a.date === b.date ? a.name.localeCompare(b.name) : a.date.localeCompare(b.date))),
    byModule: [...byModuleAcc.values()]
      .map((acc) => {
        const mod = acc.moduleId ? moduleMap.get(acc.moduleId) : undefined;
        return {
          moduleId: acc.moduleId,
          name: acc.moduleId ? mod?.name ?? 'Unbekanntes Fach' : 'Ohne Fach',
          color: mod?.color ?? '#64748B',
          minutes: round(acc.minutes, 1),
          sessions: acc.sessions,
          concentrationAvg: acc.concCount > 0 ? round(acc.concSum / acc.concCount, 2) : null,
          concentrationCount: acc.concCount,
        };
      })
      .sort((a, b) => b.minutes - a.minutes),
    byTopic: [...byTopicAcc.values()]
      .map((acc) => ({
        topicId: acc.topicId,
        name: topicMap.get(acc.topicId) ?? 'Unbekanntes Thema',
        minutes: round(acc.minutes, 1),
        sessions: acc.sessions,
      }))
      .sort((a, b) => b.minutes - a.minutes),
    byTask: [...byTaskAcc.values()]
      .map((acc) => ({
        taskId: acc.taskId,
        title: acc.title,
        minutes: round(acc.minutes, 1),
        sessions: acc.sessions,
      }))
      .sort((a, b) => b.minutes - a.minutes),
    byMethod: [...byMethodAcc.values()]
      .map((acc) => ({ method: acc.method, minutes: round(acc.minutes, 1), sessions: acc.sessions }))
      .sort((a, b) => b.minutes - a.minutes),
    byMode: [...byModeAcc.values()]
      .map((acc) => ({ mode: acc.mode, minutes: round(acc.minutes, 1), sessions: acc.sessions }))
      .sort((a, b) => b.minutes - a.minutes),
    hourDistribution: hourAcc.map((h) => ({ ...h, minutes: round(h.minutes, 1) })),
    weekdayHours,
    durationBuckets: DURATION_BUCKETS.map((bucket) => {
      const acc = durationAcc.get(bucket.id)!;
      return {
        ...bucket,
        minutes: round(acc.minutes, 1),
        sessions: acc.sessions,
        avgConcentration: acc.concCount > 0 ? round(acc.concSum / acc.concCount, 2) : null,
        concentrationCount: acc.concCount,
      };
    }),
    filters: {
      modules: moduleRows.map((m) => ({
        id: m.id,
        name: m.name,
        color: m.color,
        archived: Boolean(m.archived),
        targetMinutes: Number(m.target_minutes) || 0,
      })),
      tasks: taskRows,
      topics: topicRows,
      semesters: semesterRows.map((s) => ({
        id: s.id,
        name: s.name,
        startDate: s.start_date,
        endDate: s.end_date,
        archived: Boolean(s.archived),
      })),
      earliestDate: earliestRow.min_started ? dateKey(new Date(earliestRow.min_started)) : null,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Tageszeitstrahl                                                            */
/* -------------------------------------------------------------------------- */

export function getTimeline(dateRaw: string | undefined, moduleId?: string | null): {
  date: string;
  sessions: {
    id: string;
    startAt: string;
    endAt: string;
    focusSeconds: number;
    breakSeconds: number;
    moduleName: string | null;
    color: string;
    mode: string;
    taskTitle: string | null;
    goal: string;
  }[];
  breaksSeconds: number;
  totalFocusSeconds: number;
} {
  const date = dateRaw?.trim() || dateKey();
  if (!isValidDateKey(date)) throw badRequest('Ungültiges Datum für den Tageszeitstrahl.');
  const db = getDb();
  const { startIso, endIso } = localRangeBounds(date, date);
  const params: unknown[] = [startIso, endIso];
  let moduleFilter = '';
  if (moduleId) {
    moduleFilter = ' AND s.module_id = ?';
    params.push(moduleId);
  }
  const rows = db
    .prepare(
      `SELECT s.id, s.started_at, s.ended_at, s.phase_started_at, s.last_seen_at, s.focus_seconds,
              s.break_seconds, s.mode, s.goal, m.name AS module_name, m.color AS module_color, t.title AS task_title
       FROM sessions s
       LEFT JOIN modules m ON m.id = s.module_id
       LEFT JOIN tasks t ON t.id = s.task_id
       WHERE s.status = 'completed' AND s.started_at >= ? AND s.started_at <= ?${moduleFilter}
       ORDER BY s.started_at ASC`,
    )
    .all(...params) as Record<string, unknown>[];

  let breaksSeconds = 0;
  let totalFocusSeconds = 0;
  const sessions = rows.map((row) => {
    const startAt = String(row.started_at);
    const ended = row.ended_at ? String(row.ended_at) : String(row.last_seen_at ?? startAt);
    const focusSeconds = Number(row.focus_seconds) || 0;
    const breakSeconds = Number(row.break_seconds) || 0;
    breaksSeconds += breakSeconds;
    totalFocusSeconds += focusSeconds;
    // Für die visuelle Länge zählt die tatsächliche Anwesenheitsdauer (Fokus + Pausen),
    // mindestens aber die Fokuszeit.
    const endMs = Math.max(
      Date.parse(ended),
      Date.parse(startAt) + (focusSeconds + breakSeconds) * 1000,
    );
    return {
      id: String(row.id),
      startAt,
      endAt: new Date(Number.isFinite(endMs) ? endMs : Date.parse(startAt) + focusSeconds * 1000).toISOString(),
      focusSeconds,
      breakSeconds,
      moduleName: row.module_name ? String(row.module_name) : null,
      color: row.module_color ? String(row.module_color) : '#64748B',
      mode: String(row.mode ?? ''),
      taskTitle: row.task_title ? String(row.task_title) : null,
      goal: String(row.goal ?? ''),
    };
  });
  return { date, sessions, breaksSeconds, totalFocusSeconds };
}

/* -------------------------------------------------------------------------- */
/* Erkenntnisse                                                               */
/* -------------------------------------------------------------------------- */

function formatHourRange(hour: number): string {
  const from = `${String(hour).padStart(2, '0')}:00`;
  const to = `${String((hour + 1) % 24).padStart(2, '0')}:00`;
  return `${from}–${to} Uhr`;
}

export function loadInsights(query: StatsQuery, overview?: StatsOverview): { insights: Insight[]; hasEnoughData: boolean } {
  const db = getDb();
  const settings = getSettings();
  const ov = overview ?? computeOverview(query);
  const { from, to } = ov.range;
  const today = dateKey();
  const insights: Insight[] = [];
  const m = ov.metrics;
  const hasEnoughData = m.sessionCount >= 10 && ov.daily.some((d) => d.seconds >= 60);

  if (m.sessionCount === 0) {
    return {
      insights: [
        {
          id: 'no-data',
          title: 'Noch keine Lernzeit im Zeitraum',
          text: 'Sobald du Lernsitzungen abschließt, erscheinen hier belastbare Auswertungen zu deinen Lerngewohnheiten.',
          tone: 'neutral',
          basis: '0 abgeschlossene Sitzungen im gewählten Zeitraum',
        },
      ],
      hasEnoughData: false,
    };
  }

  // 1. Häufigste Lernuhrzeit
  const peakHour = [...ov.hourDistribution].sort((a, b) => b.minutes - a.minutes)[0];
  if (m.sessionCount >= 10 && peakHour && peakHour.minutes > 0) {
    insights.push({
      id: 'peak-hour',
      title: 'Deine häufigste Lernzeit',
      text: `Du lernst am häufigsten zwischen ${formatHourRange(peakHour.hour)} (${Math.round(peakHour.minutes)} Min. im Zeitraum).`,
      tone: 'info',
      basis: `Verteilung der Sitzungsstartzeiten, ${m.sessionCount} Sitzungen, Mindestmenge 10 erreicht`,
    });
  } else {
    insights.push({
      id: 'peak-hour-insufficient',
      title: 'Lernuhrzeiten noch unsicher',
      text: `Für eine belastbare Aussage zu deinen häufigsten Lernzeiten fehlen noch Sitzungen (mindestens 10, aktuell ${m.sessionCount}).`,
      tone: 'neutral',
      basis: `Stichprobe: ${m.sessionCount} Sitzungen`,
    });
  }

  // 2. Uhrzeit mit höchster Konzentration
  const ratedHours = ov.hourDistribution.filter((h) => h.avgConcentration !== null && h.concentrationCount >= 2);
  if (m.ratedSessions >= 6 && ratedHours.length > 0) {
    const best = [...ratedHours].sort(
      (a, b) => (b.avgConcentration ?? 0) - (a.avgConcentration ?? 0) || b.concentrationCount - a.concentrationCount,
    )[0];
    insights.push({
      id: 'focus-hour',
      title: 'Beste Konzentration',
      text: `Deine höchste durchschnittliche Konzentration erreichst du zwischen ${formatHourRange(best.hour)} (Ø ${best.avgConcentration?.toFixed(1).replace('.', ',')} von 5 bei ${best.concentrationCount} Bewertungen).`,
      tone: 'success',
      basis: `Selbstbewertungen 1–5, ${m.ratedSessions} bewertete Sitzungen, Mindestmenge 6 erreicht`,
    });
  } else {
    insights.push({
      id: 'focus-hour-insufficient',
      title: 'Konzentration nach Uhrzeit noch unsicher',
      text: `Bewerte mehr Sitzungen, um eine verlässliche Aussage zu deiner konzentriertesten Tageszeit zu erhalten (mindestens 6 Bewertungen, aktuell ${m.ratedSessions}).`,
      tone: 'neutral',
      basis: `Stichprobe: ${m.ratedSessions} bewertete Sitzungen`,
    });
  }

  // 3. Beste Sitzungsdauer
  const ratedBuckets = ov.durationBuckets.filter((b) => b.avgConcentration !== null && b.concentrationCount >= 2);
  if (m.ratedSessions >= 6 && ratedBuckets.length > 0) {
    const best = [...ratedBuckets].sort(
      (a, b) => (b.avgConcentration ?? 0) - (a.avgConcentration ?? 0) || b.concentrationCount - a.concentrationCount,
    )[0];
    insights.push({
      id: 'focus-duration',
      title: 'Beste Sitzungslänge',
      text: `Bei Sitzungen von ${best.label.replace(/\.$/, '')} bewertest du deinen Fokus am besten (Ø ${best.avgConcentration?.toFixed(1).replace('.', ',')} von 5, ${best.concentrationCount} Bewertungen).`,
      tone: 'info',
      basis: `Sitzungsdauer-Buckets mit mindestens 2 Bewertungen, ${m.ratedSessions} bewertete Sitzungen`,
    });
  } else {
    insights.push({
      id: 'focus-duration-insufficient',
      title: 'Sitzungslänge und Fokus noch unsicher',
      text: `Für einen Vergleich der Sitzungslängen fehlen bewertete Sitzungen (mindestens 6, aktuell ${m.ratedSessions}).`,
      tone: 'neutral',
      basis: `Stichprobe: ${m.ratedSessions} bewertete Sitzungen`,
    });
  }

  // 4. Entwicklung der Lernzeit
  const rangeDaysN = ov.range.days;
  if (m.activeDays >= 5 && rangeDaysN >= 4) {
    const half = Math.floor(rangeDaysN / 2);
    const first = ov.daily.slice(0, half);
    const second = ov.daily.slice(half);
    const avg = (arr: DailyStat[]) => (arr.length > 0 ? arr.reduce((sum, d) => sum + d.minutes, 0) / arr.length : 0);
    const firstAvg = avg(first);
    const secondAvg = avg(second);
    const change = firstAvg > 0 ? ((secondAvg - firstAvg) / firstAvg) * 100 : secondAvg > 0 ? 100 : 0;
    const base = `Durchschnitt pro Kalendertag: erste Hälfte ${firstAvg.toFixed(1).replace('.', ',')} Min., zweite Hälfte ${secondAvg.toFixed(1).replace('.', ',')} Min.; ${m.activeDays} aktive Tage`;
    if (Math.abs(change) >= 10) {
      const up = change > 0;
      insights.push({
        id: 'trend',
        title: up ? 'Lernzeit steigt' : 'Lernzeit sinkt',
        text: `In der zweiten Hälfte des Zeitraums hast du durchschnittlich ${Math.abs(Math.round(change))} % ${up ? 'mehr' : 'weniger'} pro Tag gelernt als in der ersten Hälfte.`,
        tone: up ? 'success' : 'warning',
        basis: base,
      });
    } else {
      insights.push({
        id: 'trend-stable',
        title: 'Lernzeit stabil',
        text: `Deine durchschnittliche Lernzeit pro Tag ist über den Zeitraum hinweg nahezu konstant geblieben (Veränderung ${change >= 0 ? '+' : ''}${Math.round(change)} %).`,
        tone: 'info',
        basis: base,
      });
    }
  } else {
    insights.push({
      id: 'trend-insufficient',
      title: 'Trend noch unsicher',
      text: `Für eine Trendaussage brauchst du mindestens 5 aktive Tage (aktuell ${m.activeDays}).`,
      tone: 'neutral',
      basis: `Aktive Tage im Zeitraum: ${m.activeDays}, Zeitraum: ${rangeDaysN} Tage`,
    });
  }

  // 5. Zielerreichung
  if (rangeDaysN >= 3) {
    const rate = ov.metrics.goalRatePercent;
    insights.push({
      id: 'goal-rate',
      title: 'Zielerreichung',
      text: `Du hast dein Tagesziel von ${settings.goals.dailyMinutes} Min. an ${m.goalsReachedDays} von ${rangeDaysN} Tagen erreicht (${Math.round(rate)} %).`,
      tone: rate >= 60 ? 'success' : rate >= 30 ? 'info' : 'warning',
      basis: `Tage mit mindestens ${settings.goals.dailyMinutes} Min. Fokuszeit im Zeitraum`,
    });
  } else {
    insights.push({
      id: 'goal-rate-insufficient',
      title: 'Zielerreichung noch unsicher',
      text: 'Für eine aussagekräftige Zielerreichungsquote wähle einen Zeitraum von mindestens 3 Tagen.',
      tone: 'neutral',
      basis: `Zeitraum: ${rangeDaysN} Tag(e)`,
    });
  }

  // 6. Vernachlässigte Fächer / Prüfungsnähe – nur mit echten Daten
  const recentFrom = addDaysKey(today, -13);
  const recentBounds = localRangeBounds(recentFrom, today);
  const recentRows = db
    .prepare(
      "SELECT module_id, SUM(focus_seconds) AS seconds FROM sessions WHERE status = 'completed' AND started_at >= ? AND started_at <= ? AND module_id IS NOT NULL GROUP BY module_id",
    )
    .all(recentBounds.startIso, recentBounds.endIso) as { module_id: string; seconds: number }[];
  const recentByModule = new Map(recentRows.map((r) => [r.module_id, toMinutes(Number(r.seconds) || 0)]));

  const moduleRows = db
    .prepare('SELECT id, name, target_minutes FROM modules WHERE archived = 0')
    .all() as { id: string; name: string; target_minutes: number }[];
  const moduleNameMap = new Map(moduleRows.map((m2) => [m2.id, m2.name]));

  // 6a. Fächer mit Lernzeitziel, die in 14 Tagen nicht gelernt wurden
  if (!query.moduleId) {
    const neglected = moduleRows.filter((mod) => mod.target_minutes > 0 && !(recentByModule.get(mod.id) ?? 0));
    if (neglected.length > 0) {
      const names = neglected.slice(0, 3).map((n) => n.name);
      insights.push({
        id: 'neglected-modules',
        title: 'Vernachlässigte Fächer',
        text: `${names.join(', ')} ${names.length === 1 ? 'wurde' : 'wurden'} in den letzten 14 Tagen nicht gelernt, obwohl ein Lernzeitziel hinterlegt ist.`,
        tone: 'warning',
        basis: `${neglected.length} Fach/Fächer mit Lernzeitziel und 0 Min. in den letzten 14 Tagen`,
      });
    }
  }

  // 6b. Prüfungen in den nächsten 21 Tagen mit wenig Lernzeit
  const upcoming = db
    .prepare(
      "SELECT id, name, substr(date, 1, 10) AS date, module_id FROM exams WHERE substr(date, 1, 10) >= ? AND module_id IS NOT NULL ORDER BY substr(date, 1, 10) ASC LIMIT 20",
    )
    .all(today) as { id: string; name: string; date: string; module_id: string }[];
  const examInsights: Insight[] = [];
  for (const exam of upcoming) {
    if (query.moduleId && exam.module_id !== query.moduleId) continue;
    if (!isValidDateKey(exam.date)) continue;
    const daysLeft = daysBetween(today, exam.date);
    if (daysLeft < 0 || daysLeft > 21) continue;
    const recentMinutes = recentByModule.get(exam.module_id) ?? 0;
    if (recentMinutes < 60) {
      examInsights.push({
        id: `exam-soon-${exam.id}`,
        title: 'Prüfung naht',
        text: `„${exam.name}“ findet in ${daysLeft === 0 ? 'heute' : `${daysLeft} ${daysLeft === 1 ? 'Tag' : 'Tagen'}`} statt. Für ${moduleNameMap.get(exam.module_id) ?? 'das Fach'} wurden in den letzten 14 Tagen nur ${Math.round(recentMinutes)} Min. gelernt.`,
        tone: 'warning',
        basis: `Prüfungsdatum ${exam.date}, Fokuszeit der letzten 14 Tage: ${Math.round(recentMinutes)} Min.`,
      });
    }
    if (examInsights.length >= 2) break;
  }
  insights.push(...examInsights);

  if (!query.moduleId) {
    const hasNeglected = insights.some((i) => i.id === 'neglected-modules' || i.id.startsWith('exam-soon-'));
    if (!hasNeglected && moduleRows.some((mod) => mod.target_minutes > 0)) {
      insights.push({
        id: 'modules-on-track',
        title: 'Fächer im Blick',
        text: 'Alle Fächer mit Lernzeitziel wurden in den letzten 14 Tagen berücksichtigt; es gibt keine Prüfung mit akutem Lernrückstand in den nächsten 21 Tagen.',
        tone: 'success',
        basis: 'Module mit Lernzeitziel, Fokuszeit der letzten 14 Tage, anstehende Prüfungen',
      });
    }
  }

  return { insights, hasEnoughData };
}

/* -------------------------------------------------------------------------- */
/* Wochen- und Monatsberichte                                                 */
/* -------------------------------------------------------------------------- */

function reportTitle(type: 'weekly' | 'monthly', from: string, to: string): string {
  if (type === 'monthly') {
    const [y, m] = from.split('-').map(Number);
    const label = new Date(y, m - 1, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
    return `Monatsbericht · ${label}`;
  }
  const fromDate = parseDateKey(from);
  const toDate = parseDateKey(to);
  const fmt = (d: Date) => d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
  return `Wochenbericht · ${fmt(fromDate)} – ${fmt(toDate)}${fromDate.getFullYear()}`;
}

function buildReport(type: 'weekly' | 'monthly', from: string, to: string, prevFrom: string, prevTo: string): StatsReport {
  const current = computeOverview({ from, to });
  const previous = computeOverview({ from: prevFrom, to: prevTo });
  const { insights } = loadInsights({ from, to }, current);
  return {
    type,
    title: reportTitle(type, from, to),
    from,
    to,
    metrics: current.metrics,
    previous: {
      focusMinutes: previous.metrics.focusMinutes,
      sessionCount: previous.metrics.sessionCount,
      activeDays: previous.metrics.activeDays,
      from: prevFrom,
      to: prevTo,
    },
    byModule: current.byModule,
    daily: current.daily,
    insights,
    generatedAt: nowIso(),
  };
}

export function buildReports(referenceDate: Date = new Date()): { weekly: StatsReport; monthly: StatsReport } {
  const todayKey = dateKey(referenceDate);

  // Laufende Periode bis heute berichten (keine Zukunftstage), damit Kennzahlen wie
  // "Ø pro Tag" und die Zielerreichung aussagekräftig bleiben.
  const weekFrom = startOfWeekKey(parseDateKey(todayKey), 1);
  const weekTo = todayKey;
  const weekSpan = Math.max(1, daysBetween(weekFrom, weekTo) + 1);
  const prevWeekFrom = addDaysKey(weekFrom, -7);
  const prevWeekTo = addDaysKey(prevWeekFrom, weekSpan - 1);

  const monthFrom = startOfMonthKey(parseDateKey(todayKey));
  const monthTo = todayKey;
  const monthSpan = Math.max(1, daysBetween(monthFrom, monthTo) + 1);
  const [y, m] = monthFrom.split('-').map(Number);
  const prevMonthStart = new Date(y, m - 2, 1);
  const prevMonthEnd = new Date(y, m - 1, 0);
  const prevMonthFrom = dateKey(prevMonthStart);
  const prevMonthSameSpanEnd = addDaysKey(prevMonthFrom, monthSpan - 1);
  const prevMonthTo = prevMonthSameSpanEnd <= dateKey(prevMonthEnd) ? prevMonthSameSpanEnd : dateKey(prevMonthEnd);

  return {
    weekly: buildReport('weekly', weekFrom, weekTo, prevWeekFrom, prevWeekTo),
    monthly: buildReport('monthly', monthFrom, monthTo, prevMonthFrom, prevMonthTo),
  };
}
