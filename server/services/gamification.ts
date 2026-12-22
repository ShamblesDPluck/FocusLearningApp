import crypto from 'node:crypto';
import { getDb } from '../db';
import { nowIso, dateKey, addDaysKey, daysBetween } from '../lib/time';
import { getSettings, setSetting } from './settings';
import { badRequest } from '../lib/errors';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_BY_ID,
  RARITY_LABEL,
  RARITY_ORDER,
  type AchievementCategory,
  type AchievementDef,
  type AchievementMetric,
  type AchievementRarity,
} from '../data/achievements';

/**
 * Gamification-Kern. Die Signaturen werden von Timer, Aufgaben, Karteikarten,
 * Gewohnheiten und dem Gamification-Modul gemeinsam genutzt.
 * Alle Gutschriften sind idempotent (UNIQUE-Constraints + INSERT OR IGNORE).
 */

export const XP_BASE = 20;
export const MAX_LEVEL = 120;

export interface LevelInfo {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpForLevel: number;
  progressPercent: number;
  title: string;
  maxLevel: number;
}

export interface TitleDef {
  id: string;
  title: string;
  level: number;
  requirement: string;
}

export const TITLES: TitleDef[] = [
  { id: 'novice', title: 'Fokus-Neuling', level: 1, requirement: 'Ab Level 1' },
  { id: 'starter', title: 'Lernstarter', level: 5, requirement: 'Level 5 erreichen' },
  { id: 'seeker', title: 'Fokus-Spürhund', level: 10, requirement: 'Level 10 erreichen' },
  { id: 'architect', title: 'Zeitarchitekt', level: 20, requirement: 'Level 20 erreichen' },
  { id: 'collector', title: 'Wissenssammler', level: 30, requirement: 'Level 30 erreichen' },
  { id: 'strategist', title: 'Meisterstratege', level: 50, requirement: 'Level 50 erreichen' },
  { id: 'legend', title: 'Prüfungslegende', level: 75, requirement: 'Level 75 erreichen' },
  { id: 'flowlegend', title: 'FocusFlow-Legende', level: 100, requirement: 'Level 100 erreichen' },
];

/** Gesamt-XP, die man benötigt, um ein bestimmtes Level zu erreichen. */
export function xpThresholdForLevel(level: number): number {
  const safe = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return XP_BASE * (safe - 1) * safe;
}

export function titleForLevel(level: number): string {
  let title = TITLES[0].title;
  for (const entry of TITLES) {
    if (level >= entry.level) title = entry.title;
  }
  return title;
}

/** Berechnet Level, Fortschritt und Titel aus der Gesamt-XP-Zahl. */
export function levelForXp(totalXpInput: number): LevelInfo {
  const totalXp = Math.max(0, Math.floor(Number(totalXpInput) || 0));
  let level = 1;
  for (let l = 2; l <= MAX_LEVEL; l += 1) {
    if (xpThresholdForLevel(l) <= totalXp) level = l;
    else break;
  }
  const currentLevelXp = xpThresholdForLevel(level);
  const atMax = level >= MAX_LEVEL;
  const nextLevelXp = atMax ? currentLevelXp : xpThresholdForLevel(level + 1);
  const xpIntoLevel = totalXp - currentLevelXp;
  const xpForLevel = Math.max(0, nextLevelXp - currentLevelXp);
  const progressPercent = atMax ? 100 : xpForLevel > 0 ? Math.min(100, (xpIntoLevel / xpForLevel) * 100) : 0;
  return {
    level,
    totalXp,
    currentLevelXp,
    nextLevelXp,
    xpIntoLevel,
    xpForLevel,
    progressPercent: Math.round(progressPercent * 10) / 10,
    title: titleForLevel(level),
    maxLevel: MAX_LEVEL,
  };
}

export function awardXp(input: { amount: number; reason: string; sourceType: string; sourceId: string }): boolean {
  const db = getDb();
  const settings = getSettings();
  if (!settings.gamification.enabled) return false;
  const amount = Math.max(0, Math.round(input.amount));
  const result = db
    .prepare(
      `INSERT OR IGNORE INTO xp_events (id, amount, reason, source_type, source_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(crypto.randomUUID(), amount, input.reason, input.sourceType, input.sourceId, nowIso());
  return result.changes > 0;
}

export function awardCoins(input: { amount: number; reason: string; sourceType: string; sourceId: string }): boolean {
  const db = getDb();
  const settings = getSettings();
  if (!settings.gamification.enabled) return false;
  const amount = Math.floor(input.amount);
  if (amount === 0) return false;
  const result = db
    .prepare(
      `INSERT OR IGNORE INTO wallet_transactions (id, amount, reason, source_type, source_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(crypto.randomUUID(), amount, input.reason, input.sourceType, input.sourceId, nowIso());
  return result.changes > 0;
}

export type GamificationMetrics = Record<AchievementMetric, number>;

interface SessionAggRow {
  started_at: string;
  focus_seconds: number;
  concentration: number | null;
  distractions: number;
  mode: string;
  module_id: string | null;
}

function maxGroupedByDate(values: { date: string; value: number }[]): number {
  const grouped = new Map<string, number>();
  for (const entry of values) {
    if (!entry.date) continue;
    grouped.set(entry.date, (grouped.get(entry.date) ?? 0) + entry.value);
  }
  let best = 0;
  for (const value of grouped.values()) if (value > best) best = value;
  return best;
}

/**
 * Liest alle erfolgsrelevanten Kennzahlen aus der lokalen Datenbank.
 * Es werden ausschließlich abgeschlossene Sitzungen als Lernzeit gewertet.
 */
export function computeMetrics(): GamificationMetrics {
  const db = getDb();

  const sessions = db
    .prepare(
      `SELECT started_at, focus_seconds, concentration, distractions, mode, module_id
       FROM sessions WHERE status = 'completed'`,
    )
    .all() as SessionAggRow[];

  let totalFocusSeconds = 0;
  let perfectSessions = 0;
  let lowDistractionSessions = 0;
  let deepWorkSessions = 0;
  let longestSessionMinutes = 0;
  let earlySessions = 0;
  let nightSessions = 0;
  let weekendSessions = 0;
  let concentrationSum = 0;
  let ratedSessions = 0;
  const focusDaysSet = new Set<string>();
  const modes = new Set<string>();
  const subjects = new Set<string>();
  const daySeconds = new Map<string, number>();
  const weekSeconds = new Map<string, number>();

  for (const session of sessions) {
    const seconds = Math.max(0, Number(session.focus_seconds) || 0);
    totalFocusSeconds += seconds;
    const minutes = seconds / 60;
    if (minutes > longestSessionMinutes) longestSessionMinutes = minutes;
    const started = new Date(session.started_at);
    if (!Number.isNaN(started.getTime())) {
      const key = dateKey(started);
      focusDaysSet.add(key);
      daySeconds.set(key, (daySeconds.get(key) ?? 0) + seconds);
      // Wochenschlüssel (Montag) aus lokalem Datum
      const weekStart = new Date(started.getFullYear(), started.getMonth(), started.getDate());
      const weekday = weekStart.getDay();
      weekStart.setDate(weekStart.getDate() - ((weekday + 6) % 7));
      const weekKey = dateKey(weekStart);
      weekSeconds.set(weekKey, (weekSeconds.get(weekKey) ?? 0) + seconds);
      const hour = started.getHours();
      if (hour < 8) earlySessions += 1;
      if (hour >= 22) nightSessions += 1;
      const day = started.getDay();
      if (day === 0 || day === 6) weekendSessions += 1;
    }
    if (session.mode) modes.add(session.mode);
    if (session.mode === 'deep_work') deepWorkSessions += 1;
    if (session.module_id) subjects.add(session.module_id);
    if (session.distractions === 0 && seconds >= 1500) lowDistractionSessions += 1;
    const rating = Number(session.concentration);
    if (Number.isFinite(rating) && rating >= 1 && rating <= 5) {
      ratedSessions += 1;
      concentrationSum += rating;
      if (rating === 5) perfectSessions += 1;
    }
  }

  let bestDayMinutes = 0;
  for (const seconds of daySeconds.values()) bestDayMinutes = Math.max(bestDayMinutes, seconds / 60);
  let bestWeekMinutes = 0;
  for (const seconds of weekSeconds.values()) bestWeekMinutes = Math.max(bestWeekMinutes, seconds / 60);

  // Serien (aufeinanderfolgende lokale Tage mit mindestens einer Sitzung)
  const sortedDays = [...focusDaysSet].sort();
  let longestStreak = 0;
  let running = 0;
  for (let i = 0; i < sortedDays.length; i += 1) {
    if (i > 0 && daysBetween(sortedDays[i - 1], sortedDays[i]) === 1) running += 1;
    else running = 1;
    if (running > longestStreak) longestStreak = running;
  }
  const today = dateKey();
  const yesterday = addDaysKey(today, -1);
  let currentStreak = 0;
  let cursor: string | null = focusDaysSet.has(today) ? today : focusDaysSet.has(yesterday) ? yesterday : null;
  while (cursor && focusDaysSet.has(cursor)) {
    currentStreak += 1;
    cursor = addDaysKey(cursor, -1);
  }

  const count = (sql: string, ...params: unknown[]): number => {
    const row = db.prepare(sql).get(...params) as { c: number } | undefined;
    return Number(row?.c ?? 0);
  };

  const completedTaskRows = db
    .prepare(`SELECT completed_at, priority, recurrence FROM tasks WHERE status = 'done' OR completed_at IS NOT NULL`)
    .all() as { completed_at: string | null; priority: string; recurrence: string }[];
  const completedTasks = completedTaskRows.length;
  const tasksInOneDay = maxGroupedByDate(
    completedTaskRows
      .filter((row) => row.completed_at)
      .map((row) => ({ date: dateKey(row.completed_at as string), value: 1 })),
  );
  const highPriorityTasks = completedTaskRows.filter((row) => row.priority === 'high' || row.priority === 'urgent').length;
  const recurringTasks = completedTaskRows.filter((row) => row.recurrence && row.recurrence !== 'none').length;

  const cardReviewRows = db.prepare('SELECT reviewed_at FROM card_reviews').all() as { reviewed_at: string }[];
  const cardsReviewed = cardReviewRows.length;
  const cardsReviewedInOneDay = maxGroupedByDate(
    cardReviewRows
      .filter((row) => row.reviewed_at && !Number.isNaN(new Date(row.reviewed_at).getTime()))
      .map((row) => ({ date: dateKey(row.reviewed_at), value: 1 })),
  );

  const mockRows = db
    .prepare(`SELECT points, max_points, grade FROM mock_exams WHERE status = 'completed'`)
    .all() as { points: number | null; max_points: number | null; grade: number | null }[];
  const mockExamsCompleted = mockRows.length;
  const mockExamsPassed = mockRows.filter((row) => row.grade !== null && Number(row.grade) <= 4.0).length;
  let mockExamBestPercent = 0;
  for (const row of mockRows) {
    if (row.max_points && row.max_points > 0 && row.points !== null && row.points !== undefined) {
      const percent = (Number(row.points) / Number(row.max_points)) * 100;
      if (percent > mockExamBestPercent) mockExamBestPercent = Math.min(100, percent);
    }
  }

  const totalXp = Number(
    (db.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM xp_events').get() as { total: number }).total ?? 0,
  );
  const coinsEarned = Number(
    (
      db.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM wallet_transactions WHERE amount > 0').get() as {
        total: number;
      }
    ).total ?? 0,
  );
  const goalsReached = count(`SELECT COUNT(*) AS c FROM xp_events WHERE reason = 'Lernziel erreicht'`);
  const level = levelForXp(totalXp).level;

  const avgConcentration = ratedSessions > 0 ? concentrationSum / ratedSessions : 0;

  return {
    totalFocusMinutes: Math.floor(totalFocusSeconds / 60),
    totalSessions: sessions.length,
    ratedSessions,
    concentrationAvg10: ratedSessions >= 10 ? Math.round(avgConcentration * 100) / 100 : 0,
    concentrationAvg20: ratedSessions >= 20 ? Math.round(avgConcentration * 100) / 100 : 0,
    perfectSessions,
    lowDistractionSessions,
    longestSessionMinutes: Math.floor(longestSessionMinutes),
    currentStreak,
    longestStreak,
    focusDays: focusDaysSet.size,
    earlySessions,
    nightSessions,
    weekendSessions,
    goalsReached,
    habitCompletions: count('SELECT COUNT(*) AS c FROM habit_completions WHERE manual = 1'),
    modesUsed: modes.size,
    deepWorkSessions,
    completedTasks,
    tasksInOneDay,
    highPriorityTasks,
    recurringTasks,
    subtasksDone: count('SELECT COUNT(*) AS c FROM subtasks WHERE done = 1'),
    planCreated: count(`SELECT COUNT(*) AS c FROM calendar_events WHERE source = 'plan'`),
    examsCreated: count('SELECT COUNT(*) AS c FROM exams'),
    examsPrepared: count('SELECT COUNT(*) AS c FROM exams WHERE knowledge >= 80'),
    mockExamsCompleted,
    mockExamsPassed,
    mockExamBestPercent: Math.round(mockExamBestPercent * 10) / 10,
    cardsReviewed,
    cardsCreated: count('SELECT COUNT(*) AS c FROM flashcards'),
    cardsLearned: count('SELECT COUNT(*) AS c FROM flashcards WHERE reps > 0'),
    decksCreated: count('SELECT COUNT(*) AS c FROM flashcard_decks'),
    clozeCardsCreated: count(`SELECT COUNT(*) AS c FROM flashcards WHERE type = 'cloze'`),
    cardsReviewedInOneDay,
    modulesCreated: count('SELECT COUNT(*) AS c FROM modules'),
    semestersCreated: count('SELECT COUNT(*) AS c FROM semesters'),
    topicsDone: count(`SELECT COUNT(*) AS c FROM topics WHERE status = 'erledigt'`),
    notesCreated: count('SELECT COUNT(*) AS c FROM notes'),
    subjectsStudied: subjects.size,
    coinsEarned,
    level,
    roomItems: count('SELECT COUNT(*) AS c FROM inventory'),
    totalXp,
    blockedAttempts: count('SELECT COUNT(*) AS c FROM blocked_attempts'),
    bestDayMinutes: Math.floor(bestDayMinutes),
    bestWeekMinutes: Math.floor(bestWeekMinutes),
  };
}

export interface AchievementProgress {
  current: number | null;
  target: number | null;
  percent: number;
}

export interface AchievementView {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: AchievementCategory;
  rarity: AchievementRarity;
  rarityLabel: string;
  hidden: boolean;
  lockedHidden: boolean;
  requirement: string;
  rewardXp: number;
  rewardCoins: number;
  progress: AchievementProgress;
  unlocked: boolean;
  unlockedAt: string | null;
}

function toProgress(def: AchievementDef, value: number): AchievementProgress {
  const safeValue = Math.max(0, Number.isFinite(value) ? value : 0);
  const percent = def.target > 0 ? Math.min(100, (safeValue / def.target) * 100) : 0;
  return {
    current: safeValue,
    target: def.target,
    percent: Math.round(percent * 10) / 10,
  };
}

/**
 * Prüft alle Erfolge, schaltet neue frei und schreibt Belohnungen idempotent gut.
 * Läuft in mehreren Durchgängen, damit XP-Belohnungen weitere Erfolge auslösen können.
 */
export function checkAchievements(): string[] {
  const db = getDb();
  const settings = getSettings();
  if (!settings.gamification.enabled) return [];
  const allNew: string[] = [];

  for (let pass = 0; pass < 4; pass += 1) {
    const metrics = computeMetrics();
    const unlocked = new Set(
      (db.prepare('SELECT achievement_id FROM achievements').all() as { achievement_id: string }[]).map(
        (row) => row.achievement_id,
      ),
    );
    const newlyUnlocked: AchievementDef[] = [];
    for (const def of ACHIEVEMENTS) {
      if (unlocked.has(def.id)) continue;
      const value = Number(metrics[def.metric] ?? 0);
      if (value + 1e-9 >= def.target) newlyUnlocked.push(def);
    }
    if (newlyUnlocked.length === 0) break;

    const unlockTx = db.transaction(() => {
      for (const def of newlyUnlocked) {
        const now = nowIso();
        const inserted = db
          .prepare('INSERT OR IGNORE INTO achievements (achievement_id, unlocked_at, seen) VALUES (?, ?, 0)')
          .run(def.id, now);
        if (inserted.changes === 0) continue;
        allNew.push(def.id);
        if (def.rewardXp > 0) {
          db.prepare(
            `INSERT OR IGNORE INTO xp_events (id, amount, reason, source_type, source_id, created_at)
             VALUES (?, ?, 'Erfolg freigeschaltet', 'achievement', ?, ?)`,
          ).run(crypto.randomUUID(), Math.round(def.rewardXp), def.id, now);
        }
        if (def.rewardCoins > 0) {
          db.prepare(
            `INSERT OR IGNORE INTO wallet_transactions (id, amount, reason, source_type, source_id, created_at)
             VALUES (?, ?, 'Erfolgsbelohnung', 'achievement', ?, ?)`,
          ).run(crypto.randomUUID(), Math.round(def.rewardCoins), def.id, now);
        }
      }
    });
    unlockTx();
  }
  return allNew;
}

export interface ProfileResponse {
  enabled: boolean;
  profile: { name: string; avatar: string; title: string };
  level: LevelInfo;
  coins: number;
  achievements: { unlocked: number; total: number; percent: number };
  titles: (TitleDef & { unlocked: boolean; active: boolean })[];
  rarest: AchievementView[];
  records: { label: string; value: number; unit: string }[];
  xpHistory: { date: string; xp: number }[];
  categories: { category: AchievementCategory; unlocked: number; total: number }[];
  newUnlocked: string[];
}

function getUnlockedMap(): Map<string, { unlocked_at: string; seen: number }> {
  const rows = getDb().prepare('SELECT achievement_id, unlocked_at, seen FROM achievements').all() as {
    achievement_id: string;
    unlocked_at: string;
    seen: number;
  }[];
  return new Map(rows.map((row) => [row.achievement_id, { unlocked_at: row.unlocked_at, seen: row.seen }]));
}

function toAchievementView(def: AchievementDef, unlockedAt: string | null | undefined, metrics: GamificationMetrics): AchievementView {
  const unlocked = Boolean(unlockedAt);
  const lockedHidden = def.hidden && !unlocked;
  const rawValue = Number(metrics[def.metric] ?? 0);
  const realProgress = toProgress(def, rawValue);
  return {
    id: def.id,
    name: lockedHidden ? 'Versteckter Erfolg' : def.name,
    description: lockedHidden ? 'Diese Bedingung bleibt geheim, bis du sie erreichst.' : def.description,
    icon: lockedHidden ? 'Lock' : def.icon,
    category: def.category,
    rarity: def.rarity,
    rarityLabel: RARITY_LABEL[def.rarity],
    hidden: def.hidden,
    lockedHidden,
    requirement: lockedHidden ? 'Versteckte Bedingung' : def.requirement ?? def.description,
    rewardXp: def.rewardXp || 50,
    rewardCoins: def.rewardCoins,
    progress: lockedHidden ? { current: null, target: null, percent: realProgress.percent } : realProgress,
    unlocked,
    unlockedAt: unlockedAt ?? null,
  };
}

export function listAchievements(): {
  achievements: AchievementView[];
  categories: { category: AchievementCategory; unlocked: number; total: number }[];
} {
  const metrics = computeMetrics();
  const unlockedMap = getUnlockedMap();
  const achievements = ACHIEVEMENTS.map((def) => toAchievementView(def, unlockedMap.get(def.id)?.unlocked_at, metrics));
  const categories = ACHIEVEMENT_CATEGORIES.map((category) => {
    const defs = ACHIEVEMENTS.filter((def) => def.category === category);
    return {
      category,
      unlocked: defs.filter((def) => unlockedMap.has(def.id)).length,
      total: defs.length,
    };
  });
  return { achievements, categories };
}

export function getProfile(): ProfileResponse {
  const settings = getSettings();
  if (settings.gamification.enabled) {
    try {
      checkAchievements();
    } catch (error) {
      console.error('[gamification] Erfolgsprüfung im Profil fehlgeschlagen:', error);
    }
  }
  const db = getDb();
  const metrics = computeMetrics();
  const level = levelForXp(metrics.totalXp);
  const unlockedMap = getUnlockedMap();
  const coinsRow = db.prepare('SELECT COALESCE(SUM(amount), 0) AS balance FROM wallet_transactions').get() as {
    balance: number;
  };
  const unlockedCount = ACHIEVEMENTS.filter((def) => unlockedMap.has(def.id)).length;
  const total = ACHIEVEMENTS.length;
  const profileSettings = settings.profile;
  const activeTitle = profileSettings.title || level.title;
  const titles = TITLES.map((titleDef) => ({
    ...titleDef,
    unlocked: level.level >= titleDef.level,
    active: titleDef.title === activeTitle,
  }));
  const rarest = ACHIEVEMENTS.filter((def) => unlockedMap.has(def.id))
    .sort((a, b) => {
      const rarityDiff = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
      if (rarityDiff !== 0) return rarityDiff;
      return b.target - a.target;
    })
    .slice(0, 5)
    .map((def) => toAchievementView(def, unlockedMap.get(def.id)?.unlocked_at, metrics));

  // XP-Verlauf der letzten 30 Tage
  const today = dateKey();
  const history: { date: string; xp: number }[] = [];
  const xpByDay = new Map<string, number>();
  const xpRows = db.prepare('SELECT amount, created_at FROM xp_events').all() as { amount: number; created_at: string }[];
  for (const row of xpRows) {
    const d = new Date(row.created_at);
    if (Number.isNaN(d.getTime())) continue;
    const key = dateKey(d);
    xpByDay.set(key, (xpByDay.get(key) ?? 0) + Number(row.amount ?? 0));
  }
  for (let i = 29; i >= 0; i -= 1) {
    const key = addDaysKey(today, -i);
    history.push({ date: key, xp: xpByDay.get(key) ?? 0 });
  }

  const categories = ACHIEVEMENT_CATEGORIES.map((category) => {
    const defs = ACHIEVEMENTS.filter((def) => def.category === category);
    return {
      category,
      unlocked: defs.filter((def) => unlockedMap.has(def.id)).length,
      total: defs.length,
    };
  });

  const newUnlocked = [...unlockedMap.entries()]
    .filter(([, value]) => value.seen === 0)
    .sort((a, b) => (a[1].unlocked_at < b[1].unlocked_at ? 1 : -1))
    .map(([id]) => id)
    .filter((id) => ACHIEVEMENT_BY_ID[id]);

  return {
    enabled: settings.gamification.enabled,
    profile: {
      name: profileSettings.name || 'Lernender',
      avatar: profileSettings.avatar || '',
      title: activeTitle,
    },
    level,
    coins: Number(coinsRow.balance ?? 0),
    achievements: {
      unlocked: unlockedCount,
      total,
      percent: total > 0 ? Math.round((unlockedCount / total) * 1000) / 10 : 0,
    },
    titles,
    rarest,
    records: [
      { label: 'Längste Sitzung', value: metrics.longestSessionMinutes, unit: 'Min.' },
      { label: 'Bester Lerntag', value: metrics.bestDayMinutes, unit: 'Min.' },
      { label: 'Beste Woche', value: metrics.bestWeekMinutes, unit: 'Min.' },
      { label: 'Längste Serie', value: metrics.longestStreak, unit: 'Tage' },
      { label: 'Aktive Lerntage', value: metrics.focusDays, unit: 'Tage' },
      { label: 'Erledigte Aufgaben', value: metrics.completedTasks, unit: 'Aufgaben' },
      { label: 'Wiederholte Karten', value: metrics.cardsReviewed, unit: 'Karten' },
      { label: 'Gelernte Gesamtzeit', value: metrics.totalFocusMinutes, unit: 'Min.' },
    ],
    xpHistory: history,
    categories,
    newUnlocked,
  };
}

export function updateProfile(input: { name?: string; title?: string; avatar?: string }): ProfileResponse {
  const settings = getSettings();
  const current = settings.profile;
  const patch: { name?: string; title?: string; avatar?: string } = {};
  if (input.name !== undefined) {
    const name = String(input.name).trim();
    if (!name) throw badRequest('Der Name darf nicht leer sein.');
    if (name.length > 60) throw badRequest('Der Name darf höchstens 60 Zeichen lang sein.');
    patch.name = name;
  }
  if (input.title !== undefined) {
    const title = String(input.title).trim();
    const unlockedTitles = new Set(
      TITLES.filter((entry) => levelForXp(computeMetrics().totalXp).level >= entry.level).map((entry) => entry.title),
    );
    if (title && !unlockedTitles.has(title) && title !== current.title) {
      throw badRequest('Dieser Titel ist noch nicht freigeschaltet.');
    }
    patch.title = title;
  }
  if (input.avatar !== undefined) {
    const avatar = String(input.avatar).trim();
    if (avatar.length > 500) throw badRequest('Ungültiger Avatar-Pfad.');
    patch.avatar = avatar;
  }
  setSetting('profile', patch);
  return getProfile();
}

export function markAchievementsSeen(ids?: string[]): number {
  const db = getDb();
  if (Array.isArray(ids) && ids.length > 0) {
    const stmt = db.prepare('UPDATE achievements SET seen = 1 WHERE achievement_id = ?');
    let changes = 0;
    const tx = db.transaction(() => {
      for (const id of ids) changes += stmt.run(String(id)).changes;
    });
    tx();
    return changes;
  }
  return db.prepare('UPDATE achievements SET seen = 1 WHERE seen = 0').run().changes;
}

/**
 * Schließt eine Lernsitzung genau einmal ab: XP, Fokusmünzen, Aufgabenzeit,
 * Erfolgsprüfung. Idempotent über den eindeutigen XP-Eintrag.
 */
export function finalizeStudySession(sessionId: string): void {
  const db = getDb();
  const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId) as Record<string, unknown> | undefined;
  if (!session || session.status !== 'completed') return;
  const settings = getSettings();
  const minutes = Math.floor(Number(session.focus_seconds ?? 0) / 60);
  const xpAmount = minutes * settings.gamification.xpPerFocusMinute;
  const first = awardXp({
    amount: xpAmount,
    reason: 'Abgeschlossene Lernzeit',
    sourceType: 'session',
    sourceId: sessionId,
  });
  if (!first) return;
  const coins = Math.floor(minutes * settings.gamification.coinsPerFocusMinute);
  if (coins > 0) {
    awardCoins({
      amount: coins,
      reason: 'Lernzeit',
      sourceType: 'session',
      sourceId: sessionId,
    });
  }
  if (session.task_id) {
    db.prepare(`UPDATE tasks SET actual_minutes = actual_minutes + ?, updated_at = ? WHERE id = ?`).run(
      Math.round(Number(session.focus_seconds ?? 0) / 60),
      nowIso(),
      session.task_id,
    );
  }
  try {
    checkAchievements();
  } catch (error) {
    console.error('[gamification] Erfolgsprüfung fehlgeschlagen:', error);
  }
}
