import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../server/app';
import { resolveConfig } from '../../server/config';
import { closeDb, getDb, initDb } from '../../server/db';
import {
  computeStreaks,
  eachDayKey,
  localRangeBounds,
  longestActiveStreak,
  normalizeRange,
  type StatsOverview,
} from '../../server/services/stats';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'focusflow-stats-test-'));
let app: Awaited<ReturnType<typeof buildApp>>;

beforeAll(async () => {
  const config = resolveConfig({ dataDir: tmpDir, dbPath: path.join(tmpDir, 'test.db'), production: false });
  const db = initDb({ dataDir: config.dataDir, dbPath: config.dbPath, uploadsDir: config.uploadsDir, backupsDir: config.backupsDir });
  app = await buildApp({ config, initDatabase: false, serveStatic: false });

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const [y, m, d] = today.split('-').map(Number);
  const todayAt = (h: number, min = 0) => new Date(y, m - 1, d, h, min, 0, 0);
  const yesterdayAt = (h: number, min = 0) => new Date(y, m - 1, d - 1, h, min, 0, 0);
  const createdAt = new Date(y, m - 1, d - 3, 9, 0, 0).toISOString();

  db.prepare("INSERT INTO modules (id, name, color, icon, target_minutes, created_at, updated_at) VALUES ('mod-math', 'Mathematik', '#818CF8', 'BookOpen', 600, ?, ?)").run(createdAt, createdAt);
  db.prepare("INSERT INTO modules (id, name, color, icon, created_at, updated_at) VALUES ('mod-db', 'Datenbanksysteme', '#34D399', 'Database', ?, ?)").run(createdAt, createdAt);
  db.prepare("INSERT INTO topics (id, module_id, name, created_at, updated_at) VALUES ('topic-1', 'mod-math', 'Lineare Algebra', ?, ?)").run(createdAt, createdAt);
  db.prepare("INSERT INTO tasks (id, title, module_id, status, priority, created_at, updated_at, completed_at) VALUES ('task-1', 'Übungsblatt 3', 'mod-math', 'done', 'high', ?, ?, ?)").run(createdAt, createdAt, todayAt(12).toISOString());
  db.prepare("INSERT INTO tasks (id, title, module_id, status, priority, created_at, updated_at) VALUES ('task-2', 'SQL üben', 'mod-db', 'open', 'medium', ?, ?)").run(createdAt, createdAt);

  const insertSession = db.prepare(
    `INSERT INTO sessions (id, mode, status, phase, module_id, topic_id, task_id, method, goal, focus_seconds, break_seconds, pause_seconds,
       distractions, concentration, success, difficulty, satisfaction, learned, repeat_text, next_step, notes, started_at, ended_at, journaled_at, created_at, updated_at)
     VALUES (?, ?, 'completed', 'focus', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  // Heute: 2 Sitzungen (90 Min. gesamt), gestern: 1 Sitzung (30 Min.)
  insertSession.run('s1', 'pomodoro', 'mod-math', 'topic-1', 'task-1', 'Aktives Erinnern', 'Analysis wiederholen', 3000, 600, 120, 1, 4, 5, 3, 4, 'Ableitungsregeln', 'Kettenregel', 'Übungsblatt 4', 'Gute Sitzung', todayAt(9).toISOString(), todayAt(9, 55).toISOString(), todayAt(9, 56).toISOString(), createdAt, createdAt);
  insertSession.run('s2', 'countdown', 'mod-math', 'topic-1', null, 'Üben', 'Integrale', 2400, 300, 0, 2, 5, 4, 4, 5, 'Partielle Integration', 'Substitution', 'Aufgaben 5–8', '', todayAt(14).toISOString(), todayAt(14, 42).toISOString(), todayAt(14, 43).toISOString(), createdAt, createdAt);
  insertSession.run('s3', 'stopwatch', 'mod-db', null, 'task-2', '', 'SQL SELECT', 1800, 0, 0, 0, 3, 4, 2, 3, '', 'JOINs', '', '', yesterdayAt(11).toISOString(), yesterdayAt(11, 30).toISOString(), yesterdayAt(11, 31).toISOString(), createdAt, createdAt);
  // Abgebrochene Sitzung zählt nicht zur Lernzeit
  db.prepare(
    `INSERT INTO sessions (id, mode, status, phase, module_id, focus_seconds, break_seconds, started_at, ended_at, created_at, updated_at)
     VALUES ('s4', 'pomodoro', 'cancelled', 'focus', 'mod-math', 1200, 0, ?, ?, ?, ?)`,
  ).run(todayAt(16).toISOString(), todayAt(16, 20).toISOString(), createdAt, createdAt);

  // Geplanter Lernblock heute 10:00–11:00 (60 Min.)
  db.prepare(
    `INSERT INTO calendar_events (id, title, start_at, end_at, type, module_id, source, created_at, updated_at)
     VALUES ('ev1', 'Mathematik lernen', ?, ?, 'study', 'mod-math', 'plan', ?, ?)`,
  ).run(todayAt(10).toISOString(), todayAt(11).toISOString(), createdAt, createdAt);

  db.prepare("INSERT INTO flashcard_decks (id, name, created_at, updated_at) VALUES ('deck-1', 'Mathe', ?, ?)").run(createdAt, createdAt);
  db.prepare("INSERT INTO flashcards (id, deck_id, front, back, due, created_at, updated_at) VALUES ('card-1', 'deck-1', 'A', 'B', ?, ?, ?)").run(createdAt, createdAt, createdAt);
  db.prepare("INSERT INTO card_reviews (id, card_id, rating, reviewed_at, scheduled_days, elapsed_ms, state_before, state_after) VALUES ('r1', 'card-1', 3, ?, 1, 5000, 0, 2)").run(todayAt(15).toISOString());
  db.prepare("INSERT INTO card_reviews (id, card_id, rating, reviewed_at, scheduled_days, elapsed_ms, state_before, state_after) VALUES ('r2', 'card-1', 3, ?, 2, 6000, 0, 2)").run(todayAt(15, 1).toISOString());
});

afterAll(async () => {
  await app?.close();
  closeDb();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('Statistik-Hilfsfunktionen', () => {
  it('normalisiert Zeiträume und füllt Tageslisten lückenlos', () => {
    expect(normalizeRange('2026-12-10', '2026-12-05')).toEqual({ from: '2026-12-05', to: '2026-12-10' });
    expect(eachDayKey('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(() => normalizeRange('kein-datum', '2026-12-05')).toThrow();
    const bounds = localRangeBounds('2026-12-05', '2026-12-05');
    expect(Date.parse(bounds.endIso) - Date.parse(bounds.startIso)).toBe(86400000 - 1);
  });

  it('berechnet aktuelle und längste Lern-Serien korrekt', () => {
    const map = new Map<string, number>([
      ['2026-12-01', 120],
      ['2026-12-02', 60],
      ['2026-12-03', 59], // unter 1 Minute zählt nicht
      ['2026-12-05', 3600],
      ['2026-12-06', 60],
    ]);
    expect(longestActiveStreak(map)).toBe(2);
    // Heute (06.12.) aktiv, gestern (05.12.) aktiv, 04.12. fehlt -> Streak 2
    expect(computeStreaks(map, '2026-12-06')).toEqual({ currentStreak: 2, longestStreak: 2, activeDays: 4 });
    // Heute noch nichts gelernt, gestern aktiv -> Streak bleibt ab gestern erhalten
    expect(computeStreaks(map, '2026-12-07').currentStreak).toBe(2);
    // Zwei Tage Pause -> Streak 0
    expect(computeStreaks(map, '2026-12-08').currentStreak).toBe(0);
  });
});

describe('Statistik-API', () => {
  it('liefert echte Kennzahlen, Filter und Verteilungen', async () => {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const from = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

    const res = await app.inject({ method: 'GET', url: `/api/stats/overview?from=${from}&to=${todayKey}` });
    expect(res.statusCode).toBe(200);
    const data = res.json() as StatsOverview;
    // 90 + 30 = 120 Minuten, abgebrochene Sitzung zählt nicht
    expect(data.metrics.focusMinutes).toBe(120);
    expect(data.metrics.sessionCount).toBe(3);
    expect(data.metrics.avgSessionMinutes).toBe(40);
    expect(data.metrics.longestSessionMinutes).toBe(50);
    expect(data.metrics.cancelledSessions).toBe(1);
    expect(data.metrics.plannedMinutes).toBe(60);
    expect(data.metrics.totalBreakSeconds).toBe(900);
    expect(data.metrics.distractions).toBe(3);
    expect(data.metrics.goalsReachedDays).toBe(0); // Tagesziel 120 Min., heute 90, gestern 30
    expect(data.daily).toHaveLength(2);
    const todayRow = data.daily.find((d) => d.date === todayKey)!;
    expect(todayRow.minutes).toBe(90);
    expect(todayRow.plannedMinutes).toBe(60);
    expect(todayRow.sessions).toBe(2);
    expect(data.byModule.find((m) => m.moduleId === 'mod-math')?.minutes).toBe(90);
    expect(data.byModule.find((m) => m.moduleId === 'mod-db')?.minutes).toBe(30);
    expect(data.byTopic[0].name).toBe('Lineare Algebra');
    expect(data.byTask.find((t) => t.taskId === 'task-1')?.minutes).toBe(50);
    expect(data.byMode.find((m) => m.mode === 'pomodoro')?.sessions).toBe(1);
    expect(data.dailyByModule.length).toBeGreaterThan(0);
    expect(data.goalProgress.todayMinutes).toBe(90);
    expect(data.weekdayHours).toHaveLength(168);
    expect(data.durationBuckets).toHaveLength(6);
    expect(data.filters.modules.find((m) => m.id === 'mod-math')?.targetMinutes).toBe(600);

    // Filter nach Fach
    const filtered = await app.inject({ method: 'GET', url: `/api/stats/overview?from=${from}&to=${todayKey}&moduleId=mod-db` });
    const fdata = filtered.json() as StatsOverview;
    expect(fdata.metrics.focusMinutes).toBe(30);
    expect(fdata.metrics.sessionCount).toBe(1);
    expect(fdata.byModule).toHaveLength(1);
    // Gesamtwerte bleiben global
    expect(fdata.totals.totalSessions).toBe(3);

    // Timeline des heutigen Tages
    const timeline = await app.inject({ method: 'GET', url: `/api/stats/timeline?date=${todayKey}` });
    expect(timeline.statusCode).toBe(200);
    const tl = timeline.json() as { sessions: unknown[]; totalFocusSeconds: number; breaksSeconds: number };
    expect(tl.sessions).toHaveLength(2);
    expect(tl.totalFocusSeconds).toBe(5400);
    expect(tl.breaksSeconds).toBe(900);
  });

  it('erzeugt Insights, Berichte und Journal mit Datenbasis', async () => {
    const insightsRes = await app.inject({ method: 'GET', url: '/api/stats/insights' });
    expect(insightsRes.statusCode).toBe(200);
    const insights = insightsRes.json() as { insights: { id: string; title: string; text: string; basis: string; tone: string }[]; hasEnoughData: boolean };
    expect(insights.hasEnoughData).toBe(false);
    expect(insights.insights.length).toBeGreaterThan(0);
    expect(insights.insights.every((i) => i.title && i.text && i.basis)).toBe(true);
    expect(insights.insights.some((i) => i.id === 'peak-hour-insufficient')).toBe(true);

    const reportsRes = await app.inject({ method: 'GET', url: '/api/stats/reports' });
    expect(reportsRes.statusCode).toBe(200);
    const reports = reportsRes.json() as { weekly: { title: string; metrics: { focusMinutes: number }; insights: unknown[] }; monthly: { title: string } };
    expect(reports.weekly.title).toContain('Wochenbericht');
    expect(reports.monthly.title).toContain('Monatsbericht');
    // Gestern kann je nach Wochentag zur Vorwoche gehören (z. B. wenn heute Montag ist).
    const nowForWeek = new Date();
    const mondayOffset = (nowForWeek.getDay() + 6) % 7;
    const weekStart = new Date(nowForWeek.getFullYear(), nowForWeek.getMonth(), nowForWeek.getDate() - mondayOffset);
    const yesterdayDate = new Date(nowForWeek.getFullYear(), nowForWeek.getMonth(), nowForWeek.getDate() - 1);
    const expectedWeeklyMinutes = yesterdayDate >= weekStart ? 120 : 90;
    expect(reports.weekly.metrics.focusMinutes).toBe(expectedWeeklyMinutes);
    expect(reports.weekly.insights.length).toBeGreaterThan(0);

    const journalRes = await app.inject({ method: 'GET', url: '/api/journal?scope=journal&q=Ableitungsregeln' });
    expect(journalRes.statusCode).toBe(200);
    const journal = journalRes.json() as { entries: { id: string; learned: string; moduleName: string }[]; total: number; stats: { journalCount: number; avgConcentration: number | null } };
    expect(journal.total).toBe(1);
    expect(journal.entries[0].id).toBe('s1');
    expect(journal.entries[0].moduleName).toBe('Mathematik');
    expect(journal.stats.journalCount).toBe(3);
    expect(journal.stats.avgConcentration).toBeCloseTo(4, 2);

    const history = await app.inject({ method: 'GET', url: '/api/journal?scope=history' });
    expect((history.json() as { total: number }).total).toBe(3);
  });

  it('liefert und aktualisiert Gewohnheiten, Ziele und Urlaubsmodus', async () => {
    const db = getDb();
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    db.prepare("INSERT INTO habits (id, name, description, type, target_value, period, weekdays, rest_days, color, icon, active, created_at, updated_at) VALUES ('h1', 'Täglich lernen', '', 'study_minutes', 60, 'daily', '[1,2,3,4,5,6,7]', '[]', '#818CF8', 'Clock', 1, ?, ?)").run('2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');

    let res = await app.inject({ method: 'GET', url: `/api/habits?month=${todayKey.slice(0, 7)}` });
    expect(res.statusCode).toBe(200);
    let overview = res.json() as { habits: { id: string; todayValue: number; todayCompleted: boolean; periodCompleted: boolean; streak: number; calendar: Record<string, { completed: boolean; vacation: boolean; rest: boolean }> }[]; modules: unknown[] };
    const habit = overview.habits.find((h) => h.id === 'h1')!;
    // Heute wurden 90 Minuten gelernt -> Tagesziel 60 Min. erfüllt
    expect(habit.todayValue).toBe(90);
    expect(habit.todayCompleted).toBe(true);
    expect(habit.periodCompleted).toBe(true);
    expect(habit.streak).toBeGreaterThanOrEqual(1);
    expect(habit.calendar[todayKey].completed).toBe(true);
    // 6 Vortage für die 7-Tage-Vorschau müssen im Kalender enthalten sein
    const sixDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    const sixKey = `${sixDaysAgo.getFullYear()}-${String(sixDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(sixDaysAgo.getDate()).padStart(2, '0')}`;
    expect(habit.calendar[sixKey]).toBeDefined();

    // Manuelle Gewohnheit anlegen, bestätigen, zurücknehmen
    res = await app.inject({
      method: 'POST',
      url: '/api/habits',
      payload: { name: 'Vorlesung nachbereiten', type: 'manual', targetValue: 1, period: 'daily', weekdays: [1, 2, 3, 4, 5], restDays: [], color: '#FBBF24', icon: 'NotebookPen' },
    });
    expect(res.statusCode).toBe(201);
    const created = (res.json() as { habit: { id: string; name: string; restDays: number[] } }).habit;
    expect(created.name).toBe('Vorlesung nachbereiten');
    expect(created.restDays).toEqual([]);

    res = await app.inject({ method: 'POST', url: `/api/habits/${created.id}/toggle`, payload: { date: todayKey } });
    expect(res.statusCode).toBe(200);
    expect((res.json() as { completed: boolean }).completed).toBe(true);
    overview = (await app.inject({ method: 'GET', url: `/api/habits?month=${todayKey.slice(0, 7)}` })).json() as typeof overview;
    const manual = overview.habits.find((h) => h.id === created.id)!;
    expect(manual.periodCompleted).toBe(true);
    expect(manual.calendar[todayKey].completed).toBe(true);

    res = await app.inject({ method: 'POST', url: `/api/habits/${created.id}/toggle`, payload: { date: todayKey } });
    expect((res.json() as { completed: boolean }).completed).toBe(false);

    // Validierung: leerer Name wird abgelehnt
    res = await app.inject({ method: 'POST', url: '/api/habits', payload: { name: '' } });
    expect(res.statusCode).toBe(400);

    // Bearbeiten
    res = await app.inject({ method: 'PATCH', url: `/api/habits/${created.id}`, payload: { targetValue: 2 } });
    expect(res.statusCode).toBe(200);
    expect((res.json() as { habit: { targetValue: number } }).habit.targetValue).toBe(2);

    // Urlaubsmodus ohne Datumsangaben gilt ab heute
    res = await app.inject({ method: 'PUT', url: '/api/habits/vacation', payload: { vacationMode: true, vacationFrom: '', vacationTo: '' } });
    expect(res.statusCode).toBe(200);
    overview = (await app.inject({ method: 'GET', url: `/api/habits?month=${todayKey.slice(0, 7)}` })).json() as typeof overview;
    expect(overview.habits.find((h) => h.id === created.id)!.calendar[todayKey].vacation).toBe(true);
    overview = (await app.inject({ method: 'GET', url: `/api/habits?month=${todayKey.slice(0, 7)}` })).json() as typeof overview;

    // Urlaubsmodus mit Zeitraum
    res = await app.inject({ method: 'PUT', url: '/api/habits/vacation', payload: { vacationMode: true, vacationFrom: todayKey, vacationTo: todayKey } });
    expect(res.statusCode).toBe(200);
    overview = (await app.inject({ method: 'GET', url: `/api/habits?month=${todayKey.slice(0, 7)}` })).json() as typeof overview;
    expect(overview.habits.find((h) => h.id === created.id)!.calendar[todayKey].vacation).toBe(true);

    // Ungültiger Urlaubszeitraum
    res = await app.inject({ method: 'PUT', url: '/api/habits/vacation', payload: { vacationMode: true, vacationFrom: '2026-12-10', vacationTo: '2026-12-01' } });
    expect(res.statusCode).toBe(400);
    await app.inject({ method: 'PUT', url: '/api/habits/vacation', payload: { vacationMode: false, vacationFrom: '', vacationTo: '' } });

    // Wöchentliche manuelle Gewohnheit: Bestätigung mitten in der Woche möglich, Serie zählt Perioden
    res = await app.inject({
      method: 'POST',
      url: '/api/habits',
      payload: { name: 'Wöchentliche Probeklausur', type: 'manual', targetValue: 1, period: 'weekly', weekdays: [6], restDays: [7], color: '#FB7185', icon: 'ClipboardCheck' },
    });
    expect(res.statusCode).toBe(201);
    const weekly = (res.json() as { habit: { id: string } }).habit;
    res = await app.inject({ method: 'POST', url: `/api/habits/${weekly.id}/toggle`, payload: { date: todayKey } });
    expect(res.statusCode).toBe(200);
    const toggleResult = res.json() as { completed: boolean; periodKey: string };
    expect(toggleResult.completed).toBe(true);
    overview = (await app.inject({ method: 'GET', url: `/api/habits?month=${todayKey.slice(0, 7)}` })).json() as typeof overview;
    const weeklyProgress = overview.habits.find((h) => h.id === weekly.id) as unknown as {
      periodCompleted: boolean;
      periodManual: boolean;
      todayRest: boolean;
      streak: number;
      periodKey?: string;
    };
    expect(weeklyProgress.periodCompleted).toBe(true);
    expect(weeklyProgress.periodManual).toBe(true);
    expect(weeklyProgress.streak).toBeGreaterThanOrEqual(1);
    expect(toggleResult.periodKey.length).toBe(10);

    // Beispiele anlegen (idempotent)
    res = await app.inject({ method: 'POST', url: '/api/habits/examples' });
    expect(res.statusCode).toBe(201);
    const firstCreated = (res.json() as { created: number }).created;
    expect(firstCreated).toBeGreaterThan(0);
    res = await app.inject({ method: 'POST', url: '/api/habits/examples' });
    expect((res.json() as { created: number }).created).toBe(0);

    // Ziele
    res = await app.inject({ method: 'POST', url: '/api/habits/goals', payload: { title: 'Mathe-Ziel', scope: 'module', moduleId: 'mod-math', targetMinutes: 60 } });
    expect(res.statusCode).toBe(201);
    const goal = (res.json() as { goal: { id: string; investedMinutes: number; progressPercent: number } }).goal;
    expect(goal.investedMinutes).toBe(90);
    expect(goal.progressPercent).toBe(150);
    res = await app.inject({ method: 'GET', url: '/api/habits/goals' });
    const goalsPayload = res.json() as { goals: unknown[]; standardProgress: { todayMinutes: number } };
    expect(goalsPayload.goals).toHaveLength(1);
    expect(goalsPayload.standardProgress.todayMinutes).toBe(90);
    res = await app.inject({ method: 'PATCH', url: `/api/habits/goals/${goal.id}`, payload: { title: 'Mathe-Ziel neu' } });
    expect((res.json() as { goal: { title: string } }).goal.title).toBe('Mathe-Ziel neu');
    res = await app.inject({ method: 'DELETE', url: `/api/habits/goals/${goal.id}` });
    expect(res.statusCode).toBe(200);
  });
});
