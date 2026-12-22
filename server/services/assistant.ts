import { getDb } from '../db';
import { getSettings } from './settings';
import { levelForXp } from './gamification';
import {
  addDays,
  addDaysKey,
  dateKey,
  daysBetween,
  nowIso,
  parseDateKey,
  startOfMonthKey,
  startOfWeekKey,
} from '../lib/time';

/* ------------------------------------------------------------------ */
/* Typen                                                               */
/* ------------------------------------------------------------------ */

export interface DashboardTask {
  id: string;
  title: string;
  priority: string;
  dueDate: string | null;
  estimatedMinutes: number;
  status: string;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  important: boolean;
  urgent: boolean;
}

export interface DashboardSession {
  id: string;
  startedAt: string;
  endedAt: string | null;
  focusSeconds: number;
  breakSeconds: number;
  moduleName: string | null;
  moduleColor: string | null;
  taskTitle: string | null;
  mode: string;
  concentration: number | null;
}

export interface AdviceItem {
  id: string;
  type: 'exam' | 'goal' | 'review' | 'plan' | 'cards' | 'positive' | 'warning';
  icon: string;
  title: string;
  text: string;
  actionPath?: string;
  priority: number;
}

export interface Recommendation {
  id: string;
  type: 'task' | 'topic' | 'review' | 'cards' | 'start';
  title: string;
  moduleId?: string | null;
  moduleName?: string | null;
  moduleColor?: string | null;
  topicId?: string | null;
  taskId?: string | null;
  examId?: string | null;
  estimatedMinutes: number;
  score: number;
  reasons: string[];
  actionPath: string;
}

export interface TaskCandidateInput {
  id: string;
  title: string;
  priority: string;
  dueDate: string | null;
  estimatedMinutes: number;
  status: string;
  important: boolean;
  urgent: boolean;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
}

export interface TopicCandidateInput {
  id: string;
  name: string;
  difficulty: number;
  knowledge: number;
  estimatedMinutes: number;
  status: string;
  nextReviewAt: string | null;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  examId: string | null;
  examName: string | null;
  examDate: string | null;
  examPriority: number;
}

/* ------------------------------------------------------------------ */
/* Interne Datenzeilen                                                  */
/* ------------------------------------------------------------------ */

interface SessionRow {
  id: string;
  started_at: string;
  ended_at: string | null;
  focus_seconds: number;
  break_seconds: number;
  mode: string;
  concentration: number | null;
  module_id: string | null;
  module_name: string | null;
  module_color: string | null;
  task_title: string | null;
}

interface TaskRow {
  id: string;
  title: string;
  priority: string;
  due_date: string | null;
  estimated_minutes: number;
  status: string;
  important: number;
  urgent: number;
  module_id: string | null;
  module_name: string | null;
  module_color: string | null;
}

interface TopicRow {
  id: string;
  name: string;
  difficulty: number;
  estimated_minutes: number;
  knowledge: number;
  status: string;
  next_review_at: string | null;
  module_id: string | null;
  module_name: string | null;
  module_color: string | null;
  exam_id: string | null;
  exam_name: string | null;
  exam_date: string | null;
  exam_priority: number | null;
}

/* ------------------------------------------------------------------ */
/* Hilfsfunktionen                                                     */
/* ------------------------------------------------------------------ */

const PRIORITY_WEIGHT: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1 };
const FALLBACK_COLORS = ['#818CF8', '#34D399', '#FBBF24', '#F472B6', '#38BDF8', '#A78BFA', '#FB7185', '#2DD4BF'];

function minutesFromSeconds(seconds: number): number {
  return Math.round(Math.max(0, Number(seconds) || 0) / 60);
}

function formatMinutesDe(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} Min.`;
  if (m === 0) return `${h} Std.`;
  return `${h} Std. ${m} Min.`;
}

function formatHoursDe(minutes: number): string {
  const value = Math.max(0, minutes) / 60;
  return `${value.toLocaleString('de-DE', { minimumFractionDigits: Number.isInteger(value) ? 0 : 1, maximumFractionDigits: 1 })} Std.`;
}

function parseDueMs(value: string | null): number | null {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/** Tages-Schlüssel eines ISO-Zeitstempels in der lokalen Zeitzone. */
function localKey(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : dateKey(date);
}

function localHour(iso: string): number {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? 0 : date.getHours();
}

function weekKey(iso: string, weekStartsOn: number): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : startOfWeekKey(date, weekStartsOn);
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function taskDto(row: TaskRow): DashboardTask {
  return {
    id: row.id,
    title: row.title,
    priority: row.priority || 'medium',
    dueDate: row.due_date,
    estimatedMinutes: Number(row.estimated_minutes) || 0,
    status: row.status,
    moduleId: row.module_id,
    moduleName: row.module_name,
    moduleColor: row.module_color,
    important: Boolean(row.important),
    urgent: Boolean(row.urgent),
  };
}

function candidateFromTask(task: DashboardTask): TaskCandidateInput {
  return {
    id: task.id,
    title: task.title,
    priority: task.priority,
    dueDate: task.dueDate,
    estimatedMinutes: task.estimatedMinutes,
    status: task.status,
    important: task.important,
    urgent: task.urgent,
    moduleId: task.moduleId,
    moduleName: task.moduleName,
    moduleColor: task.moduleColor,
  };
}

function loadSessions(): SessionRow[] {
  return getDb()
    .prepare(
      `SELECT s.id, s.started_at, s.ended_at, s.focus_seconds, s.break_seconds, s.mode,
              s.concentration, s.module_id, m.name AS module_name, m.color AS module_color,
              t.title AS task_title
       FROM sessions s
       LEFT JOIN modules m ON m.id = s.module_id
       LEFT JOIN tasks t ON t.id = s.task_id
       WHERE s.status = 'completed'
       ORDER BY s.started_at DESC`,
    )
    .all() as SessionRow[];
}

function loadOpenTasks(): DashboardTask[] {
  const rows = getDb()
    .prepare(
      `SELECT t.id, t.title, t.priority, t.due_date, t.estimated_minutes, t.status,
              t.important, t.urgent, t.module_id, m.name AS module_name, m.color AS module_color
       FROM tasks t
       LEFT JOIN modules m ON m.id = t.module_id
       WHERE t.status != 'done'
       ORDER BY CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END, t.due_date ASC, t.created_at DESC`,
    )
    .all() as TaskRow[];
  return rows.map(taskDto);
}

function computeStreaks(daySet: Set<string>): { current: number; longest: number } {
  const sorted = [...daySet].filter(Boolean).sort();
  let longest = 0;
  let running = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && daysBetween(sorted[i - 1], sorted[i]) === 1) running += 1;
    else running = 1;
    if (running > longest) longest = running;
  }
  const today = dateKey();
  const yesterday = addDaysKey(today, -1);
  let cursor: string | null = daySet.has(today) ? today : daySet.has(yesterday) ? yesterday : null;
  let current = 0;
  while (cursor && daySet.has(cursor)) {
    current += 1;
    cursor = addDaysKey(cursor, -1);
  }
  return { current, longest };
}

function plannedMinutesToday(): number {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrowStart = addDays(todayStart, 1);
  const rows = getDb()
    .prepare(
      `SELECT start_at, end_at FROM calendar_events
       WHERE type = 'study' AND start_at < ? AND end_at > ?`,
    )
    .all(tomorrowStart.toISOString(), todayStart.toISOString()) as { start_at: string; end_at: string }[];
  let total = 0;
  for (const row of rows) {
    const start = Math.max(Date.parse(row.start_at), todayStart.getTime());
    const end = Math.min(Date.parse(row.end_at), tomorrowStart.getTime());
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) total += (end - start) / 60000;
  }
  return Math.round(total);
}

function plannedMinutesNextDays(days: number): number {
  const now = new Date();
  const start = now.toISOString();
  const end = addDays(now, days).toISOString();
  const row = getDb()
    .prepare(`SELECT COALESCE(SUM((julianday(end_at) - julianday(start_at)) * 1440), 0) AS minutes FROM calendar_events WHERE type = 'study' AND start_at >= ? AND start_at < ?`)
    .get(start, end) as { minutes: number } | undefined;
  return Math.round(Number(row?.minutes ?? 0));
}

function availableCapacityNextDays(days: number): number {
  const planner = getSettings().planner;
  const freeDays = new Set(planner.freeDays ?? []);
  const buffer = Math.min(0.8, Math.max(0, Number(planner.bufferRatio) || 0));
  let total = 0;
  const today = new Date();
  for (let i = 0; i < days; i += 1) {
    const day = addDays(today, i);
    const key = dateKey(day);
    if (freeDays.has(key)) continue;
    const weekday = day.getDay() === 0 ? 7 : day.getDay();
    const minutes = Number(planner.weekdayMinutes?.[String(weekday)] ?? 0);
    total += Math.max(0, minutes) * (1 - buffer);
  }
  return Math.round(total);
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

export function getDashboardData() {
  const db = getDb();
  const settings = getSettings();
  const now = new Date();
  const today = dateKey(now);
  const yesterday = addDaysKey(today, -1);
  const weekStart = startOfWeekKey(now, settings.general.weekStartsOn);
  const monthStart = startOfMonthKey(now);
  const sessions = loadSessions();
  const weekStartsOn = settings.general.weekStartsOn;

  const dayMinutes = new Map<string, number>();
  const weekMinutesMap = new Map<string, number>();
  const daySet = new Set<string>();
  let totalSeconds = 0;
  let todaySeconds = 0;
  let yesterdaySeconds = 0;
  let weekSeconds = 0;
  let monthSeconds = 0;
  let todaySessions = 0;

  for (const session of sessions) {
    const seconds = Math.max(0, Number(session.focus_seconds) || 0);
    totalSeconds += seconds;
    const key = localKey(session.started_at);
    if (!key) continue;
    if (seconds > 0) daySet.add(key);
    dayMinutes.set(key, (dayMinutes.get(key) ?? 0) + seconds);
    const wk = weekKey(session.started_at, weekStartsOn);
    if (wk) weekMinutesMap.set(wk, (weekMinutesMap.get(wk) ?? 0) + seconds);
    if (key === today) {
      todaySeconds += seconds;
      todaySessions += 1;
    }
    if (key === yesterday) yesterdaySeconds += seconds;
    if (key >= weekStart && key <= today) weekSeconds += seconds;
    if (key >= monthStart && key <= today) monthSeconds += seconds;
  }

  const todayMinutes = minutesFromSeconds(todaySeconds);
  const yesterdayMinutes = minutesFromSeconds(yesterdaySeconds);
  const weekMinutes = minutesFromSeconds(weekSeconds);
  const monthMinutes = minutesFromSeconds(monthSeconds);
  const totalMinutes = minutesFromSeconds(totalSeconds);
  const dailyGoal = Math.max(0, Number(settings.goals.dailyMinutes) || 0);
  const weeklyGoal = Math.max(0, Number(settings.goals.weeklyMinutes) || 0);
  const dailyPercent = dailyGoal > 0 ? Math.round((todayMinutes / dailyGoal) * 100) : 0;
  const weeklyPercent = weeklyGoal > 0 ? Math.round((weekMinutes / weeklyGoal) * 100) : 0;
  const streaks = computeStreaks(daySet);

  const tasks = loadOpenTasks();
  const overdue = tasks.filter((task) => {
    const due = parseDueMs(task.dueDate);
    return due !== null && due < now.getTime();
  });
  const todayTasks = tasks
    .filter((task) => {
      const due = parseDueMs(task.dueDate);
      if (due === null) return false;
      const tomorrowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
      return due >= new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() && due < tomorrowStart;
    })
    .slice(0, 8);

  const dueCardsRow = db
    .prepare('SELECT COUNT(*) AS c FROM flashcards WHERE suspended = 0 AND due <= ?')
    .get(nowIso()) as { c: number } | undefined;
  const dueTopicsRow = db
    .prepare("SELECT COUNT(*) AS c FROM topics WHERE status != 'erledigt' AND next_review_at IS NOT NULL AND next_review_at <= ?")
    .get(nowIso()) as { c: number } | undefined;

  const examRow = db
    .prepare(
      `SELECT e.id, e.name, e.date, e.time, e.room, m.name AS module_name, m.color AS module_color
       FROM exams e LEFT JOIN modules m ON m.id = e.module_id
       WHERE e.date >= ? ORDER BY e.date ASC, e.time ASC LIMIT 1`,
    )
    .get(today) as
    | { id: string; name: string; date: string; time: string; room: string; module_name: string | null; module_color: string | null }
    | undefined;
  let nextExam: {
    id: string;
    name: string;
    date: string;
    time: string;
    room: string;
    moduleName: string | null;
    moduleColor: string | null;
    daysLeft: number;
    daysLabel: string;
  } | null = null;
  if (examRow) {
    const daysLeft = daysBetween(today, examRow.date);
    nextExam = {
      id: examRow.id,
      name: examRow.name,
      date: examRow.date,
      time: examRow.time,
      room: examRow.room,
      moduleName: examRow.module_name,
      moduleColor: examRow.module_color,
      daysLeft,
      daysLabel: daysLeft === 0 ? 'Heute' : daysLeft === 1 ? 'Morgen' : `in ${daysLeft} Tagen`,
    };
  }

  const last7Days = Array.from({ length: 7 }, (_, index) => {
    const key = addDaysKey(today, index - 6);
    const minutes = minutesFromSeconds(dayMinutes.get(key) ?? 0);
    const date = parseDateKey(key);
    return {
      date: key,
      label: date.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', ''),
      minutes,
      goalMet: dailyGoal > 0 && minutes >= dailyGoal,
    };
  });

  const moduleMap = new Map<string, { moduleId: string | null; name: string; color: string; minutes: number }>();
  const thirtyDaysAgo = addDaysKey(today, -29);
  for (const session of sessions) {
    const key = localKey(session.started_at);
    if (!key || key < thirtyDaysAgo || key > today) continue;
    const moduleId = session.module_id;
    const mapKey = moduleId ?? '__none__';
    const existing = moduleMap.get(mapKey);
    const minutes = Math.round((Number(session.focus_seconds) || 0) / 60);
    if (existing) existing.minutes += minutes;
    else {
      moduleMap.set(mapKey, {
        moduleId,
        name: session.module_name ?? 'Ohne Fach',
        color: session.module_color ?? (moduleId ? FALLBACK_COLORS[moduleMap.size % FALLBACK_COLORS.length] : '#64748B'),
        minutes,
      });
    }
  }
  const sortedModules = [...moduleMap.values()].filter((entry) => entry.minutes > 0).sort((a, b) => b.minutes - a.minutes);
  const moduleDistribution = sortedModules.slice(0, 6).map((entry, index) => ({
    ...entry,
    color: entry.color || FALLBACK_COLORS[index % FALLBACK_COLORS.length],
  }));
  const restMinutes = sum(sortedModules.slice(6).map((entry) => entry.minutes));
  if (restMinutes > 0) {
    moduleDistribution.push({ moduleId: null, name: 'Sonstige', color: '#94A3B8', minutes: restMinutes });
  }

  // Rekorde
  const records: { id: string; label: string; value: string; unit: string }[] = [];
  const longestSession = sessions.reduce((best, session) => Math.max(best, Number(session.focus_seconds) || 0), 0);
  if (longestSession > 0) {
    records.push({
      id: 'longest-session',
      label: 'Längste Sitzung',
      value: formatMinutesDe(longestSession / 60),
      unit: '',
    });
  }
  let bestDaySeconds = 0;
  for (const seconds of dayMinutes.values()) if (seconds > bestDaySeconds) bestDaySeconds = seconds;
  if (bestDaySeconds > 0) {
    records.push({ id: 'best-day', label: 'Bester Tag', value: formatMinutesDe(bestDaySeconds / 60), unit: '' });
  }
  let bestWeekSeconds = 0;
  for (const seconds of weekMinutesMap.values()) if (seconds > bestWeekSeconds) bestWeekSeconds = seconds;
  if (bestWeekSeconds > 0) {
    records.push({ id: 'best-week', label: 'Beste Woche', value: formatMinutesDe(bestWeekSeconds / 60), unit: '' });
  }
  records.push({
    id: 'longest-streak',
    label: 'Längste Serie',
    value: String(streaks.longest),
    unit: streaks.longest === 1 ? 'Tag' : 'Tage',
  });
  const completedTaskRows = db
    .prepare("SELECT completed_at FROM tasks WHERE completed_at IS NOT NULL AND status = 'done'")
    .all() as { completed_at: string }[];
  const tasksPerDay = new Map<string, number>();
  for (const row of completedTaskRows) {
    const key = localKey(row.completed_at);
    if (key) tasksPerDay.set(key, (tasksPerDay.get(key) ?? 0) + 1);
  }
  let mostTasks = 0;
  for (const count of tasksPerDay.values()) if (count > mostTasks) mostTasks = count;
  if (mostTasks > 0) {
    records.push({
      id: 'most-tasks',
      label: 'Meiste Aufgaben an einem Tag',
      value: String(mostTasks),
      unit: mostTasks === 1 ? 'Aufgabe' : 'Aufgaben',
    });
  }

  // Empfohlene Aufgabe
  let recommendedTask: {
    taskId: string;
    title: string;
    reason: string;
    moduleId: string | null;
    moduleName: string | null;
    moduleColor: string | null;
    dueDate: string | null;
    estimatedMinutes: number;
    overdueDays: number;
  } | null = null;
  if (tasks.length > 0) {
    const scored = tasks
      .map((task) => {
        const candidate = candidateFromTask(task);
        return { task, ...scoreTaskCandidate(candidate, 50, now) };
      })
      .sort((a, b) => b.score - a.score);
    const best = scored[0];
    const due = parseDueMs(best.task.dueDate);
    recommendedTask = {
      taskId: best.task.id,
      title: best.task.title,
      reason: best.reasons[0] ?? 'Diese Aufgabe bringt dich deinem Ziel näher.',
      moduleId: best.task.moduleId,
      moduleName: best.task.moduleName,
      moduleColor: best.task.moduleColor,
      dueDate: best.task.dueDate,
      estimatedMinutes: best.task.estimatedMinutes,
      overdueDays: due !== null && due < now.getTime() ? Math.max(1, Math.ceil((now.getTime() - due) / 86400000)) : 0,
    };
  }

  const totalXpRow = db.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM xp_events').get() as { total: number } | undefined;
  const coinsRow = db.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM wallet_transactions').get() as { total: number } | undefined;
  const gamificationEnabled = Boolean(settings.gamification.enabled);
  const totalXp = gamificationEnabled ? Number(totalXpRow?.total ?? 0) : 0;
  const level = levelForXp(totalXp);
  const coins = gamificationEnabled ? Math.max(0, Math.floor(Number(coinsRow?.total ?? 0))) : 0;

  return {
    generatedAt: nowIso(),
    profile: { name: settings.profile.name || 'Lernender' },
    stats: {
      todayMinutes,
      yesterdayMinutes,
      weekMinutes,
      monthMinutes,
      totalMinutes,
      todaySessions,
      todayPlannedMinutes: plannedMinutesToday(),
      dailyGoalMinutes: dailyGoal,
      weeklyGoalMinutes: weeklyGoal,
      currentStreak: streaks.current,
      longestStreak: streaks.longest,
      activeDaysTotal: daySet.size,
    },
    goals: {
      dailyPercent,
      weeklyPercent,
      todayRemainingMinutes: Math.max(0, dailyGoal - todayMinutes),
      weekRemainingMinutes: Math.max(0, weeklyGoal - weekMinutes),
    },
    gamification: {
      enabled: gamificationEnabled,
      totalXp,
      level: level.level,
      currentLevelXp: level.currentLevelXp,
      nextLevelXp: level.nextLevelXp,
      xpIntoLevel: level.xpIntoLevel,
      xpForLevel: level.xpForLevel,
      progressPercent: level.progressPercent,
      title: settings.profile.title || level.title,
      coins,
    },
    nextExam,
    counts: {
      overdueTasks: overdue.length,
      openTasks: tasks.length,
      dueCards: Number(dueCardsRow?.c ?? 0),
      dueTopics: Number(dueTopicsRow?.c ?? 0),
    },
    todayTasks: todayTasks.map((task) => ({ ...task, dueDate: task.dueDate })),
    overdueTasks: overdue.slice(0, 6),
    recentSessions: sessions.slice(0, 8).map((session) => ({
      id: session.id,
      startedAt: session.started_at,
      endedAt: session.ended_at,
      focusSeconds: Number(session.focus_seconds) || 0,
      breakSeconds: Number(session.break_seconds) || 0,
      moduleName: session.module_name,
      moduleColor: session.module_color,
      taskTitle: session.task_title,
      mode: session.mode,
      concentration: session.concentration,
    })),
    last7Days,
    moduleDistribution,
    records,
    recommendedTask,
  };
}

/* ------------------------------------------------------------------ */
/* Empfehlungs-Scoring                                                 */
/* ------------------------------------------------------------------ */

export function scoreTaskCandidate(
  task: TaskCandidateInput,
  availableMinutes: number,
  now: Date = new Date(),
): { score: number; reasons: string[] } {
  const available = Math.min(240, Math.max(5, Math.round(availableMinutes)));
  const reasons: string[] = [];
  let score = PRIORITY_WEIGHT[task.priority] ?? 2;

  if (task.important && task.urgent) {
    score += 10;
    reasons.push('Wichtig und dringend.');
  } else if (task.important) {
    score += 5;
    reasons.push('Wichtige Aufgabe.');
  } else if (task.urgent) {
    score += 4;
  }

  if (task.status === 'in_progress') {
    score += 5;
    reasons.push('Du hast bereits daran begonnen.');
  }
  if (task.status === 'review') {
    score += 4;
    reasons.push('Steht zur Wiederholung an.');
  }

  const due = parseDueMs(task.dueDate);
  if (due !== null) {
    const diffMs = due - now.getTime();
    const diffDays = diffMs / 86400000;
    if (diffMs < 0) {
      const overdueDays = Math.max(1, Math.ceil(-diffDays));
      score += 24 + Math.min(24, overdueDays * 5);
      reasons.push(`Die Aufgabe ist seit ${overdueDays} ${overdueDays === 1 ? 'Tag' : 'Tagen'} überfällig.`);
    } else if (diffDays < 1) {
      score += 16;
      reasons.push('Die Aufgabe ist heute fällig.');
    } else if (diffDays < 2) {
      score += 11;
      reasons.push('Die Aufgabe ist morgen fällig.');
    } else if (diffDays < 7) {
      score += 6;
      reasons.push(`Die Aufgabe ist in ${Math.ceil(diffDays)} Tagen fällig.`);
    }
  }

  const estimated = Math.max(0, Number(task.estimatedMinutes) || 0);
  if (estimated > 0) {
    if (estimated <= available) {
      score += 8;
      reasons.push(`Passt gut in ${available} Minuten.`);
    } else if (estimated <= available * 1.5) {
      score -= 3;
      reasons.push(`Etwas länger als ${available} Minuten, aber ein guter Start.`);
    } else {
      score -= Math.min(22, (estimated - available) * 0.3);
      reasons.push(`Braucht etwa ${estimated} Minuten – du kannst in Etappen arbeiten.`);
    }
  }

  if (reasons.length === 0) reasons.push('Nächste offene Aufgabe in deiner Liste.');
  return { score: Math.round(score * 10) / 10, reasons: reasons.slice(0, 4) };
}

export function scoreTopicCandidate(
  topic: TopicCandidateInput,
  availableMinutes: number,
  now: Date = new Date(),
): { score: number; reasons: string[] } {
  const available = Math.min(240, Math.max(5, Math.round(availableMinutes)));
  const reasons: string[] = [];
  let score = 2;

  const reviewAt = parseDueMs(topic.nextReviewAt);
  if (reviewAt !== null && reviewAt <= now.getTime()) {
    const overdueDays = Math.max(1, Math.ceil((now.getTime() - reviewAt) / 86400000));
    score += 26 + Math.min(24, overdueDays * 4);
    reasons.push(overdueDays <= 1 ? 'Die Wiederholung ist fällig.' : `Seit ${overdueDays} Tagen nicht wiederholt.`);
  }

  if (topic.examId && topic.examDate) {
    const today = dateKey(now);
    const days = daysBetween(today, topic.examDate);
    if (days >= 0 && days <= 30) {
      score += Math.max(0, 32 - days * 2);
      score += Math.max(0, Number(topic.examPriority) || 3) * 2;
      reasons.push(days === 0 ? 'Die Prüfung ist heute.' : `Prüfung in ${days} ${days === 1 ? 'Tag' : 'Tagen'}.`);
    }
  }

  const knowledge = Math.min(100, Math.max(0, Number(topic.knowledge) || 0));
  score += (100 - knowledge) * 0.18;
  if (knowledge < 50) reasons.push(`Wissensstand ${knowledge} % – hier lohnt sich Arbeit.`);
  const difficulty = Math.min(10, Math.max(1, Number(topic.difficulty) || 5));
  score += difficulty * 1.4;
  if (difficulty >= 7) reasons.push('Schwieriges Thema – früh einplanen.');

  const estimated = Math.max(0, Number(topic.estimatedMinutes) || 0);
  if (estimated > 0) {
    if (estimated <= available) {
      score += 6;
      reasons.push(`Passt in ${available} Minuten.`);
    } else {
      score -= Math.min(16, (estimated - available) * 0.15);
      reasons.push(`Braucht etwa ${estimated} Minuten – du kannst in Etappen lernen.`);
    }
  }

  if (reasons.length === 0) reasons.push('Dieses Thema bringt dich in deiner Prüfungsvorbereitung weiter.');
  return { score: Math.round(score * 10) / 10, reasons: unique(reasons).slice(0, 4) };
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function topicCandidateFromRow(row: TopicRow): TopicCandidateInput {
  return {
    id: row.id,
    name: row.name,
    difficulty: Number(row.difficulty) || 5,
    knowledge: Number(row.knowledge) || 0,
    estimatedMinutes: Number(row.estimated_minutes) || 50,
    status: row.status,
    nextReviewAt: row.next_review_at,
    moduleId: row.module_id,
    moduleName: row.module_name,
    moduleColor: row.module_color,
    examId: row.exam_id,
    examName: row.exam_name,
    examDate: row.exam_date,
    examPriority: Number(row.exam_priority) || 3,
  };
}

/* ------------------------------------------------------------------ */
/* Was soll ich jetzt lernen?                                          */
/* ------------------------------------------------------------------ */

export function getWhatNow(availableMinutesInput = 50): {
  availableMinutes: number;
  recommendation: Recommendation | null;
  alternatives: Recommendation[];
} {
  const db = getDb();
  const now = new Date();
  const availableMinutes = Math.min(240, Math.max(5, Math.round(Number(availableMinutesInput) || 50)));
  const tasks = loadOpenTasks();
  const candidates: Recommendation[] = [];

  for (const task of tasks) {
    const scored = scoreTaskCandidate(candidateFromTask(task), availableMinutes, now);
    candidates.push({
      id: `task:${task.id}`,
      type: 'task',
      title: task.title,
      moduleId: task.moduleId,
      moduleName: task.moduleName,
      moduleColor: task.moduleColor,
      taskId: task.id,
      estimatedMinutes: task.estimatedMinutes || 25,
      score: scored.score,
      reasons: scored.reasons,
      actionPath: `/fokus?taskId=${encodeURIComponent(task.id)}${task.moduleId ? `&moduleId=${encodeURIComponent(task.moduleId)}` : ''}&start=1`,
    });
  }

  const topicRows = db
    .prepare(
      `SELECT t.id, t.name, t.difficulty, t.estimated_minutes, t.knowledge, t.status, t.next_review_at,
              t.module_id, m.name AS module_name, m.color AS module_color,
              e.id AS exam_id, e.name AS exam_name, e.date AS exam_date, e.priority AS exam_priority
       FROM topics t
       LEFT JOIN modules m ON m.id = t.module_id
       LEFT JOIN exams e ON e.id = t.exam_id
       WHERE t.status != 'erledigt'`,
    )
    .all() as TopicRow[];

  for (const row of topicRows) {
    const candidate = topicCandidateFromRow(row);
    const scored = scoreTopicCandidate(candidate, availableMinutes, now);
    const isDue = row.next_review_at !== null && (parseDueMs(row.next_review_at) ?? Infinity) <= now.getTime();
    if (!isDue && !(row.exam_id && row.exam_date && daysBetween(dateKey(now), row.exam_date) >= 0 && daysBetween(dateKey(now), row.exam_date) <= 30)) {
      continue;
    }
    candidates.push({
      id: `topic:${row.id}`,
      type: isDue ? 'review' : 'topic',
      title: row.name,
      moduleId: row.module_id,
      moduleName: row.module_name,
      moduleColor: row.module_color,
      topicId: row.id,
      examId: row.exam_id,
      estimatedMinutes: Math.max(10, Number(row.estimated_minutes) || 50),
      score: scored.score,
      reasons: scored.reasons,
      actionPath: `/fokus?${row.module_id ? `moduleId=${encodeURIComponent(row.module_id)}&` : ''}topicId=${encodeURIComponent(row.id)}&start=1`,
    });
  }

  const dueCardsRow = db
    .prepare('SELECT COUNT(*) AS c FROM flashcards WHERE suspended = 0 AND due <= ?')
    .get(nowIso()) as { c: number } | undefined;
  const dueCards = Number(dueCardsRow?.c ?? 0);
  if (dueCards > 0) {
    const minutes = Math.max(10, Math.min(availableMinutes, Math.round(dueCards * 0.4)));
    candidates.push({
      id: 'cards:due',
      type: 'cards',
      title: 'Fällige Karteikarten wiederholen',
      estimatedMinutes: minutes,
      score: 20 + Math.min(26, dueCards / 5),
      reasons: [`Heute ${dueCards === 1 ? 'ist 1 Karteikarte' : `sind ${dueCards} Karteikarten`} fällig.`, 'Kurze Wiederholungen festigen dein Wissen.'],
      actionPath: '/karteikarten?tab=study',
    });
  }

  const scored = candidates.sort((a, b) => b.score - a.score);
  const recommendation = scored[0] ?? {
    id: 'start:free',
    type: 'start' as const,
    title: 'Freie Fokussitzung starten',
    estimatedMinutes: availableMinutes,
    score: 1,
    reasons: ['Noch keine konkrete Aufgabe oder Wiederholung fällig.', 'Starte eine freie Sitzung und wähle dein Thema im Timer.'],
    actionPath: '/fokus',
  };

  return {
    availableMinutes,
    recommendation,
    alternatives: scored.filter((candidate) => candidate.id !== recommendation.id).slice(0, 5),
  };
}

/* ------------------------------------------------------------------ */
/* Lernassistent-Hinweise                                              */
/* ------------------------------------------------------------------ */

export function getAdvice(): { advice: AdviceItem[]; generatedAt: string } {
  const db = getDb();
  const settings = getSettings();
  const now = new Date();
  const today = dateKey(now);
  const sessions = loadSessions();
  const tasks = loadOpenTasks();
  const advice: AdviceItem[] = [];

  const weekStart = startOfWeekKey(now, settings.general.weekStartsOn);
  let weekMinutes = 0;
  let todayMinutes = 0;
  let focusDaySet = new Set<string>();
  for (const session of sessions) {
    const key = localKey(session.started_at);
    const minutes = minutesFromSeconds(Number(session.focus_seconds) || 0);
    if (!key) continue;
    if (minutes > 0) focusDaySet.add(key);
    if (key >= weekStart && key <= today) weekMinutes += minutes;
    if (key === today) todayMinutes += minutes;
  }
  const weeklyGoal = Math.max(0, Number(settings.goals.weeklyMinutes) || 0);
  const dailyGoal = Math.max(0, Number(settings.goals.dailyMinutes) || 0);

  const examRows = db
    .prepare(`SELECT id, name, date FROM exams WHERE date >= ? ORDER BY date ASC, time ASC`)
    .all(today) as { id: string; name: string; date: string }[];
  for (const exam of examRows.slice(0, 2)) {
    const days = daysBetween(today, exam.date);
    if (days <= 14) {
      advice.push({
        id: `exam-${exam.id}`,
        type: 'exam',
        icon: 'GraduationCap',
        title: days === 0 ? 'Prüfung heute' : `Prüfung in ${days} ${days === 1 ? 'Tag' : 'Tagen'}`,
        text: `„${exam.name}“ steht ${days === 0 ? 'heute' : days === 1 ? 'morgen' : `in ${days} Tagen`} an. Plane jetzt die letzten Wiederholungen.`,
        actionPath: `/pruefungen?open=${encodeURIComponent(exam.id)}`,
        priority: 100 - days * 3,
      });
    }
  }

  if (weeklyGoal > 0) {
    if (weekMinutes >= weeklyGoal) {
      advice.push({
        id: 'weekly-goal-reached',
        type: 'positive',
        icon: 'Sparkles',
        title: 'Wochenziel erreicht',
        text: `Du hast dein Wochenziel bereits erreicht (${formatMinutesDe(weekMinutes)} von ${formatMinutesDe(weeklyGoal)}).`,
        actionPath: '/statistiken',
        priority: 48,
      });
    } else {
      const missing = weeklyGoal - weekMinutes;
      if (missing >= 10) {
        advice.push({
          id: 'weekly-goal',
          type: 'goal',
          icon: 'Target',
          title: 'Wochenziel im Blick',
          text: `Für dein Wochenziel fehlen noch ${formatMinutesDe(missing)} – du hast bisher ${Math.round((weekMinutes / weeklyGoal) * 100)} % erreicht.`,
          actionPath: '/fokus',
          priority: 55,
        });
      }
    }
  }

  if (dailyGoal > 0 && todayMinutes < dailyGoal && todayMinutes > 0) {
    const missing = dailyGoal - todayMinutes;
    if (missing >= 10) {
      advice.push({
        id: 'daily-goal',
        type: 'goal',
        icon: 'Flame',
        title: 'Tagesziel noch offen',
        text: `Dir fehlen heute noch ${formatMinutesDe(missing)} bis zu deinem Tagesziel.`,
        actionPath: '/fokus',
        priority: 50,
      });
    }
  }

  const overdue = tasks.filter((task) => {
    const due = parseDueMs(task.dueDate);
    return due !== null && due < now.getTime();
  });
  if (overdue.length > 0) {
    advice.push({
      id: 'overdue-tasks',
      type: 'warning',
      icon: 'AlertTriangle',
      title: overdue.length === 1 ? 'Eine Aufgabe ist überfällig' : `${overdue.length} Aufgaben sind überfällig`,
      text: `Beginne mit „${overdue[0].title}“. Überfällige Aufgaben belasten sonst deinen Lernplan.`,
      actionPath: '/aufgaben',
      priority: 78,
    });
  }

  const dueCardsRow = db
    .prepare('SELECT COUNT(*) AS c FROM flashcards WHERE suspended = 0 AND due <= ?')
    .get(nowIso()) as { c: number } | undefined;
  const dueCards = Number(dueCardsRow?.c ?? 0);
  if (dueCards > 0) {
    advice.push({
      id: 'due-cards',
      type: 'cards',
      icon: 'Layers',
      title: 'Karteikarten fällig',
      text: `Heute ${dueCards === 1 ? 'ist 1 Karteikarte' : `sind ${dueCards} Karteikarten`} fällig. Eine kurze Runde hält deine Wiederholungen im Rhythmus.`,
      actionPath: '/karteikarten?tab=study',
      priority: 66,
    });
  }

  const reviewTopic = db
    .prepare(
      `SELECT t.id, t.module_id, t.next_review_at, t.name, m.name AS module_name
       FROM topics t LEFT JOIN modules m ON m.id = t.module_id
       WHERE t.status != 'erledigt' AND t.next_review_at IS NOT NULL AND t.next_review_at <= ?
       ORDER BY t.next_review_at ASC LIMIT 1`,
    )
    .get(nowIso()) as { id: string; module_id: string | null; next_review_at: string; name: string; module_name: string | null } | undefined;
  if (reviewTopic) {
    const days = Math.max(1, Math.ceil((now.getTime() - Date.parse(reviewTopic.next_review_at)) / 86400000));
    advice.push({
      id: 'topic-review',
      type: 'review',
      icon: 'RefreshCw',
      title: 'Wiederholung fällig',
      text: `Du hast „${reviewTopic.name}“ seit ${days} ${days === 1 ? 'Tag' : 'Tagen'} nicht wiederholt.`,
      actionPath: reviewTopic.module_id
        ? `/fokus?moduleId=${encodeURIComponent(reviewTopic.module_id)}&topicId=${encodeURIComponent(reviewTopic.id)}&start=1`
        : '/fokus',
      priority: 70,
    });
  }

  const planned = plannedMinutesNextDays(7);
  const capacity = availableCapacityNextDays(7);
  if (planned > capacity + 30 && capacity > 0) {
    const exceeded = planned - capacity;
    advice.push({
      id: 'plan-overload',
      type: 'plan',
      icon: 'CalendarRange',
      title: 'Lernplan überschreitet deine Zeit',
      text: `Dein bisheriger Lernplan überschreitet deine verfügbare Zeit in den nächsten 7 Tagen um ${formatHoursDe(exceeded)}. Passe den Plan an oder plane Puffer ein.`,
      actionPath: '/lernplaner?tab=plan',
      priority: 85,
    });
  }

  if (todayMinutes >= dailyGoal && dailyGoal > 0) {
    advice.push({
      id: 'daily-goal-reached',
      type: 'positive',
      icon: 'CheckCircle2',
      title: 'Tagesziel geschafft',
      text: `Du hast heute ${formatMinutesDe(todayMinutes)} gelernt. Gönn dir eine Pause – oder wiederhole entspannt einige Karten.`,
      actionPath: '/statistiken',
      priority: 40,
    });
  } else if (focusDaySet.size >= 3) {
    const streak = computeStreaks(focusDaySet).current;
    if (streak >= 3) {
      advice.push({
        id: 'streak-positive',
        type: 'positive',
        icon: 'Flame',
        title: `${streak} Tage in Folge gelernt`,
        text: 'Deine Beständigkeit zahlt sich aus. Ein kurzer Fokusblock hält die Serie am Leben.',
        actionPath: '/fokus',
        priority: 35,
      });
    }
  }

  if (advice.length === 0) {
    const modules = db.prepare('SELECT COUNT(*) AS c FROM modules WHERE archived = 0').get() as { c: number };
    const examsCount = db.prepare('SELECT COUNT(*) AS c FROM exams').get() as { c: number };
    if (modules.c === 0) {
      advice.push({
        id: 'onboarding-module',
        type: 'goal',
        icon: 'BookOpen',
        title: 'Erstes Studienmodul anlegen',
        text: 'Lege deine Studienmodule an. Danach kann FocusFlow Lernzeit, Aufgaben und Prüfungen sinnvoll zuordnen.',
        actionPath: '/module',
        priority: 30,
      });
    }
    if (sessions.length === 0) {
      advice.push({
        id: 'onboarding-focus',
        type: 'goal',
        icon: 'Timer',
        title: 'Erste Fokussitzung starten',
        text: 'Starte mit einer kurzen Pomodoro-Sitzung. Schon 25 Minuten geben dir eine erste echte Lernzeit.',
        actionPath: '/fokus',
        priority: 28,
      });
    }
    if (examsCount.c === 0) {
      advice.push({
        id: 'onboarding-exam',
        type: 'goal',
        icon: 'GraduationCap',
        title: 'Nächste Prüfung eintragen',
        text: 'Trage deine Prüfungstermine ein, damit FocusFlow Countdown und Lernplan berechnen kann.',
        actionPath: '/pruefungen',
        priority: 24,
      });
    }
    if (tasks.length === 0) {
      advice.push({
        id: 'onboarding-task',
        type: 'goal',
        icon: 'ListTodo',
        title: 'Erste Aufgabe anlegen',
        text: 'Notiere eine konkrete nächste Aufgabe – dann kann der Lernassistent dir sagen, was jetzt dran ist.',
        actionPath: '/aufgaben',
        priority: 22,
      });
    }
    if (advice.length === 0) {
      advice.push({
        id: 'all-clear',
        type: 'positive',
        icon: 'Sparkles',
        title: 'Alles im grünen Bereich',
        text: 'Aktuell gibt es keine dringenden Hinweise. Du kannst eine freie Fokussitzung starten.',
        actionPath: '/fokus',
        priority: 10,
      });
    }
  }

  advice.sort((a, b) => b.priority - a.priority);
  return { advice: advice.slice(0, 8), generatedAt: nowIso() };
}

/* ------------------------------------------------------------------ */
/* Optionale lokale KI (Ollama)                                        */
/* ------------------------------------------------------------------ */

export async function getOllamaStatus(): Promise<{
  enabled: boolean;
  available: boolean;
  models: string[];
  message: string;
}> {
  const privacy = getSettings().privacy;
  if (!privacy.ollamaEnabled) {
    return { enabled: false, available: false, models: [], message: 'Lokale KI ist deaktiviert.' };
  }
  const base = String(privacy.ollamaUrl || '').replace(/\/+$/, '');
  if (!base) return { enabled: true, available: false, models: [], message: 'Keine Ollama-Adresse konfiguriert.' };
  try {
    const response = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(2500) });
    if (!response.ok) return { enabled: true, available: false, models: [], message: `Ollama antwortet mit Status ${response.status}.` };
    const data = (await response.json()) as { models?: { name?: string }[] };
    const models = (data.models ?? []).map((model) => model.name ?? '').filter(Boolean);
    const wanted = String(privacy.ollamaModel || '');
    if (wanted && !models.some((model) => model === wanted || model.startsWith(`${wanted}:`))) {
      return { enabled: true, available: false, models, message: `Modell „${wanted}“ ist lokal nicht installiert.` };
    }
    return { enabled: true, available: true, models, message: 'Ollama ist erreichbar.' };
  } catch {
    return { enabled: true, available: false, models: [], message: 'Ollama ist nicht erreichbar. Läuft der lokale Dienst?' };
  }
}

export async function askOllama(promptInput: unknown): Promise<string> {
  const settings = getSettings();
  if (!settings.privacy.ollamaEnabled || !settings.privacy.ollamaModel) {
    const error = new Error('Lokale KI ist nicht aktiviert.') as Error & { status?: number };
    error.status = 400;
    throw error;
  }
  const prompt = String(promptInput ?? '').trim();
  if (!prompt) {
    const error = new Error('Keine Frage übermittelt.') as Error & { status?: number };
    error.status = 400;
    throw error;
  }
  const base = String(settings.privacy.ollamaUrl || '').replace(/\/+$/, '');
  try {
    const response = await fetch(`${base}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: settings.privacy.ollamaModel, prompt, stream: false }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`Ollama-Fehler (${response.status})`);
    const data = (await response.json()) as { response?: string };
    const answer = String(data.response ?? '').trim();
    if (!answer) throw new Error('Ollama hat keine Antwort geliefert.');
    return answer;
  } catch (error) {
    const err = error instanceof Error ? error : new Error('Unbekannter Ollama-Fehler.');
    const wrapped = new Error(`Lokale KI nicht erreichbar: ${err.message}`) as Error & { status?: number };
    wrapped.status = 502;
    throw wrapped;
  }
}
