import crypto from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { getDb } from '../db';
import { badRequest, notFound } from '../lib/errors';
import { addDays, nowIso, parseJsonArray, safeJson } from '../lib/time';

const TOPIC_STATUSES = ['offen', 'lernen', 'wiederholen', 'erledigt'] as const;
const DEFAULT_REVIEW_DAYS = [1, 3, 7, 14];

interface ExamRow {
  id: string;
  semester_id: string | null;
  module_id: string | null;
  name: string;
  date: string;
  time: string;
  room: string;
  difficulty: number;
  priority: number;
  knowledge: number;
  estimated_hours: number;
  goal_grade: number | null;
  repeat_days: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface TopicRow {
  id: string;
  module_id: string | null;
  exam_id: string | null;
  name: string;
  difficulty: number;
  estimated_minutes: number;
  knowledge: number;
  status: string;
  last_reviewed_at: string | null;
  next_review_at: string | null;
  created_at: string;
  updated_at: string;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00`);
  return !Number.isNaN(d.getTime());
}

function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function parseRepeatDays(value: unknown): number[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? safeJson<unknown>(value, []) : [];
  const list = (Array.isArray(raw) ? raw : [])
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 180)
    .map((n) => Math.round(n));
  return Array.from(new Set(list)).sort((a, b) => a - b);
}

function parseTopic(row: TopicRow) {
  return {
    id: row.id,
    moduleId: row.module_id,
    examId: row.exam_id,
    name: row.name,
    difficulty: row.difficulty,
    estimatedMinutes: row.estimated_minutes,
    knowledge: row.knowledge,
    status: row.status,
    lastReviewedAt: row.last_reviewed_at,
    nextReviewAt: row.next_review_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getTopicsForExam(examId: string) {
  const rows = getDb()
    .prepare('SELECT * FROM topics WHERE exam_id = ? ORDER BY created_at ASC, name COLLATE NOCASE ASC')
    .all(examId) as TopicRow[];
  return rows.map(parseTopic);
}

function parseExam(row: ExamRow) {
  const db = getDb();
  const module = row.module_id
    ? (db.prepare('SELECT name, color FROM modules WHERE id = ?').get(row.module_id) as { name: string; color: string } | undefined)
    : undefined;
  const invested = row.module_id
    ? (db
        .prepare("SELECT COALESCE(SUM(focus_seconds), 0) AS total FROM sessions WHERE module_id = ? AND status = 'completed'")
        .get(row.module_id) as { total: number })
    : { total: 0 };
  const planned = db
    .prepare(
      `SELECT COALESCE(SUM(MAX(0, (julianday(end_at) - julianday(start_at)) * 24 * 60)), 0) AS total
       FROM calendar_events WHERE exam_id = ? AND source = 'plan' AND type = 'study' AND start_at >= ?`,
    )
    .get(row.id, nowIso()) as { total: number };
  const topics = getTopicsForExam(row.id);
  return {
    id: row.id,
    semesterId: row.semester_id,
    moduleId: row.module_id,
    name: row.name,
    date: row.date,
    time: row.time,
    room: row.room,
    difficulty: row.difficulty,
    priority: row.priority,
    knowledge: row.knowledge,
    estimatedHours: row.estimated_hours,
    goalGrade: row.goal_grade,
    repeatDays: parseRepeatDays(row.repeat_days),
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    moduleName: module?.name ?? null,
    moduleColor: module?.color ?? null,
    investedMinutes: Math.round(Number(invested.total) || 0),
    plannedMinutes: Math.round(Number(planned.total) || 0),
    topics,
  };
}

function normalizeExamInput(input: Record<string, unknown>, existing?: ExamRow) {
  const title = input.name !== undefined ? String(input.name).trim() : existing?.name ?? '';
  if (!title) throw badRequest('Bitte gib einen Prüfungsnamen ein.');
  if (title.length > 160) throw badRequest('Der Prüfungsname ist zu lang (maximal 160 Zeichen).');
  const date = input.date !== undefined ? String(input.date) : existing?.date ?? '';
  if (!isValidDateKey(date)) throw badRequest('Bitte gib ein gültiges Prüfungsdatum an.');
  const time = input.time !== undefined ? String(input.time || '09:00') : existing?.time ?? '09:00';
  if (!isValidTime(time)) throw badRequest('Bitte gib eine gültige Uhrzeit (HH:MM) an.');
  const room = input.room !== undefined ? String(input.room).trim().slice(0, 120) : existing?.room ?? '';
  const difficulty = clampInt(input.difficulty ?? existing?.difficulty, 1, 10, 5);
  const priority = clampInt(input.priority ?? existing?.priority, 1, 5, 3);
  const knowledge = clampInt(input.knowledge ?? existing?.knowledge, 0, 100, 0);
  const estimatedHours = clampNumber(input.estimatedHours ?? existing?.estimated_hours, 0, 2000, 0);
  let goalGrade: number | null = existing?.goal_grade ?? null;
  if (input.goalGrade !== undefined) {
    if (input.goalGrade === null || input.goalGrade === '') goalGrade = null;
    else {
      const g = Number(input.goalGrade);
      if (!Number.isFinite(g) || g < 1 || g > 5) throw badRequest('Die Zielnote muss zwischen 1,0 und 5,0 liegen.');
      goalGrade = Math.round(g * 10) / 10;
    }
  }
  const repeatDays =
    input.repeatDays !== undefined ? parseRepeatDays(input.repeatDays) : parseRepeatDays(existing?.repeat_days ?? DEFAULT_REVIEW_DAYS);
  const notes = input.notes !== undefined ? String(input.notes).slice(0, 5000) : existing?.notes ?? '';
  const moduleId =
    input.moduleId !== undefined ? (input.moduleId ? String(input.moduleId) : null) : existing?.module_id ?? null;
  const semesterId =
    input.semesterId !== undefined ? (input.semesterId ? String(input.semesterId) : null) : existing?.semester_id ?? null;
  return {
    name: title,
    date,
    time,
    room,
    difficulty,
    priority,
    knowledge,
    estimated_hours: Math.round(estimatedHours * 100) / 100,
    goal_grade: goalGrade,
    repeat_days: JSON.stringify(repeatDays.length ? repeatDays : DEFAULT_REVIEW_DAYS),
    notes,
    module_id: moduleId,
    semester_id: semesterId,
  };
}

function normalizeTopicInput(input: Record<string, unknown>, existing?: TopicRow) {
  const name = input.name !== undefined ? String(input.name).trim() : existing?.name ?? '';
  if (!name) throw badRequest('Bitte gib einen Themennamen ein.');
  if (name.length > 200) throw badRequest('Der Themenname ist zu lang (maximal 200 Zeichen).');
  let status = input.status !== undefined ? String(input.status) : existing?.status ?? 'offen';
  if (!TOPIC_STATUSES.includes(status as (typeof TOPIC_STATUSES)[number])) {
    throw badRequest('Ungültiger Themenstatus.');
  }
  const difficulty = clampInt(input.difficulty ?? existing?.difficulty, 1, 10, 5);
  const estimatedMinutes = clampInt(input.estimatedMinutes ?? existing?.estimated_minutes, 5, 6000, 60);
  const knowledge = clampInt(input.knowledge ?? existing?.knowledge, 0, 100, 0);
  if (knowledge >= 100 && input.status === undefined) status = 'erledigt';
  let lastReviewedAt: string | null = existing?.last_reviewed_at ?? null;
  let nextReviewAt: string | null = existing?.next_review_at ?? null;
  if (input.lastReviewedAt !== undefined) {
    lastReviewedAt = input.lastReviewedAt ? String(input.lastReviewedAt) : null;
  }
  if (input.nextReviewAt !== undefined) {
    nextReviewAt = input.nextReviewAt ? String(input.nextReviewAt) : null;
  }
  return {
    name,
    difficulty,
    estimated_minutes: estimatedMinutes,
    knowledge,
    status,
    last_reviewed_at: lastReviewedAt,
    next_review_at: nextReviewAt,
  };
}

const examRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/exams/options', async () => {
    const db = getDb();
    const modules = db
      .prepare('SELECT id, name, color FROM modules WHERE archived = 0 ORDER BY name COLLATE NOCASE')
      .all();
    const semesters = db.prepare('SELECT id, name FROM semesters ORDER BY start_date DESC').all();
    const pdfs = db
      .prepare(
        `SELECT pf.id, pf.upload_id AS uploadId, pf.name, pf.module_id AS moduleId, u.original_name AS originalName
         FROM pdf_files pf JOIN uploads u ON u.id = pf.upload_id
         ORDER BY pf.created_at DESC`,
      )
      .all();
    return { modules, semesters, pdfs };
  });

  fastify.get('/exams', async () => {
    const rows = getDb().prepare('SELECT * FROM exams ORDER BY date ASC, time ASC').all() as ExamRow[];
    return { exams: rows.map(parseExam) };
  });

  fastify.get('/exams/:id', async (request) => {
    const { id } = request.params as { id: string };
    const row = getDb().prepare('SELECT * FROM exams WHERE id = ?').get(id) as ExamRow | undefined;
    if (!row) throw notFound('Prüfung nicht gefunden.');
    return { exam: parseExam(row) };
  });

  fastify.post('/exams', async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const data = normalizeExamInput(body);
    const db = getDb();
    const id = crypto.randomUUID();
    const now = nowIso();
    db.prepare(
      `INSERT INTO exams (
        id, semester_id, module_id, name, date, time, room, difficulty, priority, knowledge,
        estimated_hours, goal_grade, repeat_days, notes, created_at, updated_at
      ) VALUES (
        @id, @semester_id, @module_id, @name, @date, @time, @room, @difficulty, @priority, @knowledge,
        @estimated_hours, @goal_grade, @repeat_days, @notes, @created_at, @updated_at
      )`,
    ).run({ id, ...data, created_at: now, updated_at: now });
    const row = db.prepare('SELECT * FROM exams WHERE id = ?').get(id) as ExamRow;
    return reply.code(201).send({ exam: parseExam(row) });
  });

  fastify.patch('/exams/:id', async (request) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const existing = db.prepare('SELECT * FROM exams WHERE id = ?').get(id) as ExamRow | undefined;
    if (!existing) throw notFound('Prüfung nicht gefunden.');
    const data = normalizeExamInput((request.body ?? {}) as Record<string, unknown>, existing);
    const now = nowIso();
    db.prepare(
      `UPDATE exams SET
        semester_id = @semester_id, module_id = @module_id, name = @name, date = @date, time = @time,
        room = @room, difficulty = @difficulty, priority = @priority, knowledge = @knowledge,
        estimated_hours = @estimated_hours, goal_grade = @goal_grade, repeat_days = @repeat_days,
        notes = @notes, updated_at = @updated_at
       WHERE id = @id`,
    ).run({ id, ...data, updated_at: now });
    const row = db.prepare('SELECT * FROM exams WHERE id = ?').get(id) as ExamRow;
    return { exam: parseExam(row) };
  });

  fastify.delete('/exams/:id', async (request) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const remove = db.transaction(() => {
      db.prepare('DELETE FROM topics WHERE exam_id = ?').run(id);
      return db.prepare('DELETE FROM exams WHERE id = ?').run(id);
    });
    const result = remove();
    if (result.changes === 0) throw notFound('Prüfung nicht gefunden.');
    return { ok: true };
  });

  fastify.post('/exams/:id/topics', async (request, reply) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(id) as ExamRow | undefined;
    if (!exam) throw notFound('Prüfung nicht gefunden.');
    const data = normalizeTopicInput((request.body ?? {}) as Record<string, unknown>);
    const topicId = crypto.randomUUID();
    const now = nowIso();
    db.prepare(
      `INSERT INTO topics (
        id, module_id, exam_id, name, difficulty, estimated_minutes, knowledge, status,
        last_reviewed_at, next_review_at, created_at, updated_at
      ) VALUES (
        @id, @module_id, @exam_id, @name, @difficulty, @estimated_minutes, @knowledge, @status,
        @last_reviewed_at, @next_review_at, @created_at, @updated_at
      )`,
    ).run({
      id: topicId,
      module_id: exam.module_id,
      exam_id: id,
      ...data,
      created_at: now,
      updated_at: now,
    });
    const row = db.prepare('SELECT * FROM topics WHERE id = ?').get(topicId) as TopicRow;
    return reply.code(201).send({ topic: parseTopic(row) });
  });

  fastify.patch('/exams/topics/:id', async (request) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const existing = db.prepare('SELECT * FROM topics WHERE id = ?').get(id) as TopicRow | undefined;
    if (!existing) throw notFound('Thema nicht gefunden.');
    const data = normalizeTopicInput((request.body ?? {}) as Record<string, unknown>, existing);
    db.prepare(
      `UPDATE topics SET
        name = @name, difficulty = @difficulty, estimated_minutes = @estimated_minutes,
        knowledge = @knowledge, status = @status, last_reviewed_at = @last_reviewed_at,
        next_review_at = @next_review_at, updated_at = @updated_at
       WHERE id = @id`,
    ).run({ id, ...data, updated_at: nowIso() });
    const row = db.prepare('SELECT * FROM topics WHERE id = ?').get(id) as TopicRow;
    return { topic: parseTopic(row) };
  });

  fastify.delete('/exams/topics/:id', async (request) => {
    const { id } = request.params as { id: string };
    const result = getDb().prepare('DELETE FROM topics WHERE id = ?').run(id);
    if (result.changes === 0) throw notFound('Thema nicht gefunden.');
    return { ok: true };
  });

  fastify.post('/exams/topics/:id/review', async (request) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const topic = db.prepare('SELECT * FROM topics WHERE id = ?').get(id) as TopicRow | undefined;
    if (!topic) throw notFound('Thema nicht gefunden.');
    const body = (request.body ?? {}) as { knowledge?: number; status?: string };
    const exam = topic.exam_id
      ? (db.prepare('SELECT * FROM exams WHERE id = ?').get(topic.exam_id) as ExamRow | undefined)
      : undefined;
    const days = parseRepeatDays(exam?.repeat_days ?? DEFAULT_REVIEW_DAYS);
    const schedule = days.length ? days : DEFAULT_REVIEW_DAYS;
    const now = new Date();
    const nowIsoString = now.toISOString();
    let intervalIndex = 0;
    if (topic.last_reviewed_at) {
      const daysSince = (now.getTime() - Date.parse(topic.last_reviewed_at)) / 86400000;
      const nextIndex = schedule.findIndex((d) => d > daysSince);
      intervalIndex = nextIndex === -1 ? schedule.length - 1 : nextIndex;
    }
    const intervalDays = schedule[intervalIndex] ?? 1;
    const nextReviewAt = addDays(now, intervalDays).toISOString();
    const knowledge = body.knowledge !== undefined ? clampInt(body.knowledge, 0, 100, topic.knowledge) : topic.knowledge;
    let status = body.status !== undefined ? String(body.status) : topic.status;
    if (!TOPIC_STATUSES.includes(status as (typeof TOPIC_STATUSES)[number])) status = topic.status;
    if (body.status === undefined && knowledge >= 100) status = 'erledigt';
    db.prepare(
      `UPDATE topics SET knowledge = ?, status = ?, last_reviewed_at = ?, next_review_at = ?, updated_at = ? WHERE id = ?`,
    ).run(knowledge, status, nowIsoString, nextReviewAt, nowIsoString, id);
    const row = db.prepare('SELECT * FROM topics WHERE id = ?').get(id) as TopicRow;
    return { topic: parseTopic(row), intervalDays, nextReviewAt };
  });
};

export default examRoutes;
