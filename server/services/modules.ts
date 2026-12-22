import crypto from 'node:crypto';
import { getDb } from '../db';
import { badRequest, notFound } from '../lib/errors';
import { addDays, dateKey, nowIso } from '../lib/time';
import { MODULE_TEMPLATES, findTemplateByKey } from '../data/moduleTemplates';

export interface ModuleStats {
  investedMinutes: number;
  sessionsCount: number;
  topicCount: number;
  topicsDone: number;
  taskCount: number;
  tasksDone: number;
  examCount: number;
  noteCount: number;
  cardCount: number;
  knowledge: number;
  targetMinutes: number;
}

type Row = Record<string, unknown>;

const TOPIC_STATUSES = ['offen', 'lernen', 'wiederholen', 'erledigt'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value === null || value === undefined ? '' : String(value).trim();
}

function intInRange(value: unknown, fallback: number, min: number, max: number, label: string): number {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) throw badRequest(`${label} muss eine Zahl sein.`);
  const rounded = Math.round(num);
  if (rounded < min || rounded > max) throw badRequest(`${label} muss zwischen ${min} und ${max} liegen.`);
  return rounded;
}

function numberInRange(value: unknown, fallback: number, min: number, max: number, label: string): number {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) throw badRequest(`${label} muss eine Zahl sein.`);
  if (num < min || num > max) throw badRequest(`${label} muss zwischen ${min} und ${max} liegen.`);
  return Math.round(num * 100) / 100;
}

function validDate(value: unknown, label: string, required = true): string | null {
  const text = str(value);
  if (!text) {
    if (required) throw badRequest(`${label} fehlt.`);
    return null;
  }
  if (!DATE_RE.test(text)) {
    throw badRequest(`${label} muss ein gültiges Datum im Format JJJJ-MM-TT sein.`);
  }
  const [year, month, day] = text.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);
  if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) {
    throw badRequest(`${label} ist kein gültiges Kalenderdatum.`);
  }
  return text;
}

function normalizeColor(value: unknown, fallback = '#818CF8'): string {
  const text = str(value);
  if (!text) return fallback;
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text : fallback;
}

function getAllModulesRaw(): Row[] {
  return getDb().prepare('SELECT * FROM modules ORDER BY archived ASC, name COLLATE NOCASE ASC').all() as Row[];
}

function buildStatsMap(): Map<string, ModuleStats> {
  const db = getDb();
  const map = new Map<string, ModuleStats>();
  for (const row of getAllModulesRaw()) {
    map.set(String(row.id), {
      investedMinutes: 0,
      sessionsCount: 0,
      topicCount: 0,
      topicsDone: 0,
      taskCount: 0,
      tasksDone: 0,
      examCount: 0,
      noteCount: 0,
      cardCount: 0,
      knowledge: Number(row.knowledge ?? 0),
      targetMinutes: Number(row.target_minutes ?? 0),
    });
  }

  const sessionRows = db
    .prepare(
      `SELECT module_id, COALESCE(SUM(focus_seconds), 0) AS seconds, COUNT(*) AS cnt
       FROM sessions WHERE status = 'completed' AND module_id IS NOT NULL GROUP BY module_id`,
    )
    .all() as { module_id: string; seconds: number; cnt: number }[];
  for (const r of sessionRows) {
    const s = map.get(r.module_id);
    if (s) {
      s.investedMinutes = Math.round((Number(r.seconds) || 0) / 60);
      s.sessionsCount = Number(r.cnt) || 0;
    }
  }

  const topicRows = db
    .prepare(
      `SELECT module_id, COUNT(*) AS cnt,
              SUM(CASE WHEN status = 'erledigt' OR knowledge >= 100 THEN 1 ELSE 0 END) AS done
       FROM topics WHERE module_id IS NOT NULL GROUP BY module_id`,
    )
    .all() as { module_id: string; cnt: number; done: number | null }[];
  for (const r of topicRows) {
    const s = map.get(r.module_id);
    if (s) {
      s.topicCount = Number(r.cnt) || 0;
      s.topicsDone = Number(r.done) || 0;
    }
  }

  const taskRows = db
    .prepare(
      `SELECT module_id, COUNT(*) AS cnt, SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done
       FROM tasks WHERE module_id IS NOT NULL GROUP BY module_id`,
    )
    .all() as { module_id: string; cnt: number; done: number | null }[];
  for (const r of taskRows) {
    const s = map.get(r.module_id);
    if (s) {
      s.taskCount = Number(r.cnt) || 0;
      s.tasksDone = Number(r.done) || 0;
    }
  }

  const examRows = db.prepare('SELECT module_id, COUNT(*) AS cnt FROM exams WHERE module_id IS NOT NULL GROUP BY module_id').all() as {
    module_id: string;
    cnt: number;
  }[];
  for (const r of examRows) {
    const s = map.get(r.module_id);
    if (s) s.examCount = Number(r.cnt) || 0;
  }

  const noteRows = db.prepare('SELECT module_id, COUNT(*) AS cnt FROM notes WHERE module_id IS NOT NULL GROUP BY module_id').all() as {
    module_id: string;
    cnt: number;
  }[];
  for (const r of noteRows) {
    const s = map.get(r.module_id);
    if (s) s.noteCount = Number(r.cnt) || 0;
  }

  const cardRows = db
    .prepare(
      `SELECT d.module_id AS module_id, COUNT(c.id) AS cnt
       FROM flashcard_decks d JOIN flashcards c ON c.deck_id = d.id
       WHERE d.module_id IS NOT NULL GROUP BY d.module_id`,
    )
    .all() as { module_id: string; cnt: number }[];
  for (const r of cardRows) {
    const s = map.get(r.module_id);
    if (s) s.cardCount = Number(r.cnt) || 0;
  }

  return map;
}

function withStats(row: Row, stats: ModuleStats): Row {
  return { ...row, stats };
}

function statsForModule(moduleId: string): ModuleStats {
  const map = buildStatsMap();
  return (
    map.get(moduleId) ?? {
      investedMinutes: 0,
      sessionsCount: 0,
      topicCount: 0,
      topicsDone: 0,
      taskCount: 0,
      tasksDone: 0,
      examCount: 0,
      noteCount: 0,
      cardCount: 0,
      knowledge: 0,
      targetMinutes: 0,
    }
  );
}

/* -------------------------------------------------------------------------- */
/* Semesters                                                                  */
/* -------------------------------------------------------------------------- */

export function listSemesters(): Row[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT s.*,
              COUNT(m.id) AS moduleCount,
              COALESCE(SUM(CASE WHEN m.archived = 0 THEN 1 ELSE 0 END), 0) AS activeModuleCount
       FROM semesters s
       LEFT JOIN modules m ON m.semester_id = s.id
       GROUP BY s.id
       ORDER BY s.start_date DESC, s.created_at DESC`,
    )
    .all() as Row[];
}

function getSemesterRow(id: string): Row | undefined {
  return getDb().prepare('SELECT * FROM semesters WHERE id = ?').get(id) as Row | undefined;
}

function validateSemesterDates(startDate: string, endDate: string, examStart: string | null, examEnd: string | null): void {
  if (startDate > endDate) throw badRequest('Das Startdatum muss vor oder am Enddatum liegen.');
  if (examStart && examEnd && examStart > examEnd) {
    throw badRequest('Der Beginn des Prüfungszeitraums muss vor oder am Ende liegen.');
  }
}

export function createSemester(input: unknown): Row {
  const body = (input ?? {}) as Row;
  const name = str(body.name);
  if (!name) throw badRequest('Name des Semesters fehlt.');
  if (name.length > 120) throw badRequest('Der Name des Semesters ist zu lang (maximal 120 Zeichen).');
  const startDate = validDate(body.startDate ?? body.start_date, 'Startdatum') as string;
  const endDate = validDate(body.endDate ?? body.end_date, 'Enddatum') as string;
  const examStart = validDate(body.examStart ?? body.exam_start, 'Beginn des Prüfungszeitraums', false);
  const examEnd = validDate(body.examEnd ?? body.exam_end, 'Ende des Prüfungszeitraums', false);
  validateSemesterDates(startDate, endDate, examStart, examEnd);
  const archived = body.archived ? 1 : 0;

  const db = getDb();
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(
    `INSERT INTO semesters (id, name, start_date, end_date, exam_start, exam_end, archived, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, name, startDate, endDate, examStart, examEnd, archived, now, now);
  return getSemesterRow(id) as Row;
}

export function updateSemester(id: string, input: unknown): Row {
  const existing = getSemesterRow(id);
  if (!existing) throw notFound('Semester nicht gefunden.');
  const body = (input ?? {}) as Row;
  const name = body.name !== undefined ? str(body.name) : String(existing.name);
  if (!name) throw badRequest('Name des Semesters fehlt.');
  if (name.length > 120) throw badRequest('Der Name des Semesters ist zu lang (maximal 120 Zeichen).');
  const startDate =
    body.startDate !== undefined || body.start_date !== undefined
      ? (validDate(body.startDate ?? body.start_date, 'Startdatum') as string)
      : String(existing.start_date);
  const endDate =
    body.endDate !== undefined || body.end_date !== undefined
      ? (validDate(body.endDate ?? body.end_date, 'Enddatum') as string)
      : String(existing.end_date);
  let examStart: string | null =
    body.examStart !== undefined || body.exam_start !== undefined
      ? validDate(body.examStart ?? body.exam_start, 'Beginn des Prüfungszeitraums', false)
      : ((existing.exam_start as string | null) ?? null);
  let examEnd: string | null =
    body.examEnd !== undefined || body.exam_end !== undefined
      ? validDate(body.examEnd ?? body.exam_end, 'Ende des Prüfungszeitraums', false)
      : ((existing.exam_end as string | null) ?? null);
  if (examStart === '' || examStart === undefined) examStart = null;
  if (examEnd === '' || examEnd === undefined) examEnd = null;
  validateSemesterDates(startDate, endDate, examStart, examEnd);
  const archived = body.archived !== undefined ? (body.archived ? 1 : 0) : Number(existing.archived ?? 0);

  getDb()
    .prepare(
      `UPDATE semesters SET name = ?, start_date = ?, end_date = ?, exam_start = ?, exam_end = ?, archived = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(name, startDate, endDate, examStart, examEnd, archived, nowIso(), id);
  return getSemesterRow(id) as Row;
}

export function deleteSemester(id: string): void {
  const result = getDb().prepare('DELETE FROM semesters WHERE id = ?').run(id);
  if (result.changes === 0) throw notFound('Semester nicht gefunden.');
}

/* -------------------------------------------------------------------------- */
/* Modules                                                                    */
/* -------------------------------------------------------------------------- */

function getModuleRow(id: string): Row | undefined {
  return getDb().prepare('SELECT * FROM modules WHERE id = ?').get(id) as Row | undefined;
}

function parseModuleInput(body: Row, existing?: Row): {
  name: string;
  semesterId: string | null;
  color: string;
  icon: string;
  description: string;
  ects: number;
  difficulty: number;
  priority: number;
  targetMinutes: number;
  knowledge: number;
  archived: number;
} {
  const db = getDb();
  const name = body.name !== undefined ? str(body.name) : existing ? String(existing.name) : '';
  if (!name) throw badRequest('Name des Moduls fehlt.');
  if (name.length > 140) throw badRequest('Der Modulname ist zu lang (maximal 140 Zeichen).');

  let semesterId: string | null = existing ? ((existing.semester_id as string | null) ?? null) : null;
  const rawSemester = body.semesterId !== undefined ? body.semesterId : body.semester_id;
  if (rawSemester !== undefined) {
    semesterId = str(rawSemester) || null;
    if (semesterId) {
      const found = db.prepare('SELECT id FROM semesters WHERE id = ?').get(semesterId);
      if (!found) throw badRequest('Das ausgewählte Semester existiert nicht.');
    }
  }

  const color =
    body.color !== undefined ? normalizeColor(body.color, String(existing?.color ?? '#818CF8')) : String(existing?.color ?? '#818CF8');
  const icon = body.icon !== undefined ? str(body.icon) || 'BookOpen' : String(existing?.icon ?? 'BookOpen');
  const description = body.description !== undefined ? str(body.description) : String(existing?.description ?? '');
  if (description.length > 4000) throw badRequest('Die Beschreibung ist zu lang (maximal 4000 Zeichen).');
  const ects =
    body.ects !== undefined
      ? numberInRange(body.ects, 0, 0, 60, 'ECTS')
      : existing
        ? Number(existing.ects ?? 0)
        : 0;
  const difficulty =
    body.difficulty !== undefined
      ? intInRange(body.difficulty, 5, 1, 10, 'Schwierigkeit')
      : existing
        ? Number(existing.difficulty ?? 5)
        : 5;
  const priority =
    body.priority !== undefined
      ? intInRange(body.priority, 3, 1, 5, 'Priorität')
      : existing
        ? Number(existing.priority ?? 3)
        : 3;
  const targetMinutes =
    body.targetMinutes !== undefined
      ? intInRange(body.targetMinutes, 0, 0, 600000, 'Lernzeitziel')
      : existing
        ? Number(existing.target_minutes ?? 0)
        : 0;
  const knowledge =
    body.knowledge !== undefined
      ? intInRange(body.knowledge, 0, 0, 100, 'Wissensstand')
      : existing
        ? Number(existing.knowledge ?? 0)
        : 0;
  const archived =
    body.archived !== undefined ? (body.archived ? 1 : 0) : existing ? Number(existing.archived ?? 0) : 0;

  return { name, semesterId, color, icon, description, ects, difficulty, priority, targetMinutes, knowledge, archived };
}

export function listModules(options: { semesterId?: string | null; includeArchived?: boolean } = {}): {
  modules: Row[];
  semesters: Row[];
  activeSemesterId: string | null;
} {
  const db = getDb();
  const semesters = listSemesters();
  const where: string[] = [];
  const params: unknown[] = [];
  if (options.semesterId) {
    where.push('semester_id = ?');
    params.push(options.semesterId);
  }
  if (!options.includeArchived) where.push('archived = 0');
  const sql = `SELECT * FROM modules ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY archived ASC, name COLLATE NOCASE ASC`;
  const rows = db.prepare(sql).all(...params) as Row[];
  const statsMap = buildStatsMap();
  const modules = rows.map((row) =>
    withStats(row, statsMap.get(String(row.id)) ?? { ...statsForModule(String(row.id)) }),
  );
  const today = dateKey();
  const nonArchived = semesters.filter((s) => !Number(s.archived));
  const current = nonArchived.find((s) => String(s.start_date) <= today && String(s.end_date) >= today) ?? nonArchived[0] ?? null;
  return { modules, semesters, activeSemesterId: current ? String(current.id) : null };
}

export function getModuleDetail(id: string): {
  module: Row;
  topics: Row[];
  exams: Row[];
  tasks: Row[];
  notes: Row[];
  decks: Row[];
} {
  const db = getDb();
  const row = getModuleRow(id);
  if (!row) throw notFound('Modul nicht gefunden.');
  const stats = statsForModule(id);
  const topics = db.prepare('SELECT * FROM topics WHERE module_id = ? ORDER BY created_at ASC, name COLLATE NOCASE ASC').all(id) as Row[];
  const exams = db
    .prepare('SELECT id, name, date, time, priority, knowledge FROM exams WHERE module_id = ? ORDER BY date ASC')
    .all(id) as Row[];
  const tasks = db
    .prepare('SELECT id, title, status, due_date, priority FROM tasks WHERE module_id = ? ORDER BY due_date IS NULL, due_date ASC, created_at DESC')
    .all(id) as Row[];
  const notes = db
    .prepare('SELECT id, title, updated_at, favorite FROM notes WHERE module_id = ? ORDER BY updated_at DESC')
    .all(id) as Row[];
  const decks = db
    .prepare(
      `SELECT d.id, d.name, d.color, COUNT(c.id) AS card_count
       FROM flashcard_decks d LEFT JOIN flashcards c ON c.deck_id = d.id
       WHERE d.module_id = ? GROUP BY d.id ORDER BY d.name COLLATE NOCASE ASC`,
    )
    .all(id) as Row[];
  return { module: withStats(row, stats), topics, exams, tasks, notes, decks };
}

export function createModule(input: unknown): Row {
  const fields = parseModuleInput((input ?? {}) as Row);
  const db = getDb();
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(
    `INSERT INTO modules (id, semester_id, name, color, icon, description, ects, difficulty, priority, target_minutes, knowledge, archived, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    fields.semesterId,
    fields.name,
    fields.color,
    fields.icon,
    fields.description,
    fields.ects,
    fields.difficulty,
    fields.priority,
    fields.targetMinutes,
    fields.knowledge,
    fields.archived,
    now,
    now,
  );
  return getModuleRow(id) as Row;
}

export function updateModule(id: string, input: unknown): Row {
  const existing = getModuleRow(id);
  if (!existing) throw notFound('Modul nicht gefunden.');
  const fields = parseModuleInput((input ?? {}) as Row, existing);
  getDb()
    .prepare(
      `UPDATE modules SET semester_id = ?, name = ?, color = ?, icon = ?, description = ?, ects = ?, difficulty = ?, priority = ?,
        target_minutes = ?, knowledge = ?, archived = ?, updated_at = ? WHERE id = ?`,
    )
    .run(
      fields.semesterId,
      fields.name,
      fields.color,
      fields.icon,
      fields.description,
      fields.ects,
      fields.difficulty,
      fields.priority,
      fields.targetMinutes,
      fields.knowledge,
      fields.archived,
      nowIso(),
      id,
    );
  return getModuleRow(id) as Row;
}

export function deleteModule(id: string): void {
  const result = getDb().prepare('DELETE FROM modules WHERE id = ?').run(id);
  if (result.changes === 0) throw notFound('Modul nicht gefunden.');
}

/* -------------------------------------------------------------------------- */
/* Topics                                                                     */
/* -------------------------------------------------------------------------- */

function getTopicRow(id: string): Row | undefined {
  return getDb().prepare('SELECT * FROM topics WHERE id = ?').get(id) as Row | undefined;
}

export function listTopics(moduleId?: string | null): Row[] {
  const db = getDb();
  if (moduleId) {
    return db.prepare('SELECT * FROM topics WHERE module_id = ? ORDER BY created_at ASC, name COLLATE NOCASE ASC').all(moduleId) as Row[];
  }
  return db.prepare('SELECT * FROM topics ORDER BY module_id, created_at ASC, name COLLATE NOCASE ASC').all() as Row[];
}

function parseStatus(value: unknown, fallback = 'offen'): string {
  if (value === undefined || value === null || value === '') return fallback;
  const status = str(value).toLowerCase();
  if (!TOPIC_STATUSES.includes(status)) throw badRequest('Ungültiger Themenstatus.');
  return status;
}

function optionalIso(value: unknown, label: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) throw badRequest(`${label} ist kein gültiges Datum.`);
  return d.toISOString();
}

export function createTopic(input: unknown): Row {
  const body = (input ?? {}) as Row;
  const db = getDb();
  const moduleId = str(body.moduleId ?? body.module_id);
  if (!moduleId) throw badRequest('Modul für das Thema fehlt.');
  if (!db.prepare('SELECT id FROM modules WHERE id = ?').get(moduleId)) throw badRequest('Das ausgewählte Modul existiert nicht.');
  const name = str(body.name);
  if (!name) throw badRequest('Name des Themas fehlt.');
  if (name.length > 200) throw badRequest('Der Themenname ist zu lang (maximal 200 Zeichen).');
  const examId = str(body.examId ?? body.exam_id) || null;
  if (examId && !db.prepare('SELECT id FROM exams WHERE id = ?').get(examId)) {
    throw badRequest('Die ausgewählte Prüfung existiert nicht.');
  }
  const difficulty = intInRange(body.difficulty, 5, 1, 10, 'Schwierigkeit');
  const estimatedMinutes = intInRange(body.estimatedMinutes ?? body.estimated_minutes, 60, 0, 100000, 'Geschätzter Zeitaufwand');
  const knowledge = intInRange(body.knowledge, 0, 0, 100, 'Wissensstand');
  const status = parseStatus(body.status, 'offen');
  const nextReviewAt = optionalIso(body.nextReviewAt ?? body.next_review_at, 'Nächste Wiederholung');
  const lastReviewedAt = optionalIso(body.lastReviewedAt ?? body.last_reviewed_at, 'Letzte Wiederholung');
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(
    `INSERT INTO topics (id, module_id, exam_id, name, difficulty, estimated_minutes, knowledge, status, last_reviewed_at, next_review_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, moduleId, examId, name, difficulty, estimatedMinutes, knowledge, status, lastReviewedAt, nextReviewAt, now, now);
  return getTopicRow(id) as Row;
}

export function updateTopic(id: string, input: unknown): Row {
  const existing = getTopicRow(id);
  if (!existing) throw notFound('Thema nicht gefunden.');
  const body = (input ?? {}) as Row;
  const db = getDb();
  const name = body.name !== undefined ? str(body.name) : String(existing.name);
  if (!name) throw badRequest('Name des Themas fehlt.');
  if (name.length > 200) throw badRequest('Der Themenname ist zu lang (maximal 200 Zeichen).');
  let examId: string | null = (existing.exam_id as string | null) ?? null;
  if (body.examId !== undefined || body.exam_id !== undefined) {
    examId = str(body.examId ?? body.exam_id) || null;
    if (examId && !db.prepare('SELECT id FROM exams WHERE id = ?').get(examId)) {
      throw badRequest('Die ausgewählte Prüfung existiert nicht.');
    }
  }
  const difficulty =
    body.difficulty !== undefined ? intInRange(body.difficulty, 5, 1, 10, 'Schwierigkeit') : Number(existing.difficulty ?? 5);
  const estimatedMinutes =
    body.estimatedMinutes !== undefined || body.estimated_minutes !== undefined
      ? intInRange(body.estimatedMinutes ?? body.estimated_minutes, 60, 0, 100000, 'Geschätzter Zeitaufwand')
      : Number(existing.estimated_minutes ?? 60);
  const knowledge = body.knowledge !== undefined ? intInRange(body.knowledge, 0, 0, 100, 'Wissensstand') : Number(existing.knowledge ?? 0);
  const status = body.status !== undefined ? parseStatus(body.status, String(existing.status ?? 'offen')) : String(existing.status ?? 'offen');
  const lastReviewedAt =
    body.lastReviewedAt !== undefined || body.last_reviewed_at !== undefined
      ? optionalIso(body.lastReviewedAt ?? body.last_reviewed_at, 'Letzte Wiederholung')
      : ((existing.last_reviewed_at as string | null) ?? null);
  const nextReviewAt =
    body.nextReviewAt !== undefined || body.next_review_at !== undefined
      ? optionalIso(body.nextReviewAt ?? body.next_review_at, 'Nächste Wiederholung')
      : ((existing.next_review_at as string | null) ?? null);

  db.prepare(
    `UPDATE topics SET exam_id = ?, name = ?, difficulty = ?, estimated_minutes = ?, knowledge = ?, status = ?,
      last_reviewed_at = ?, next_review_at = ?, updated_at = ? WHERE id = ?`,
  ).run(examId, name, difficulty, estimatedMinutes, knowledge, status, lastReviewedAt, nextReviewAt, nowIso(), id);
  return getTopicRow(id) as Row;
}

export function deleteTopic(id: string): void {
  const result = getDb().prepare('DELETE FROM topics WHERE id = ?').run(id);
  if (result.changes === 0) throw notFound('Thema nicht gefunden.');
}

/* -------------------------------------------------------------------------- */
/* Templates                                                                  */
/* -------------------------------------------------------------------------- */

export function listTemplates() {
  return MODULE_TEMPLATES;
}

function dateAfterMonths(start: Date, months: number): Date {
  const d = new Date(start);
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  if (d.getDate() < day) d.setDate(0);
  return d;
}

export function importTemplates(input: unknown): {
  imported: number;
  skipped: number;
  semesterId: string;
  modules: Row[];
} {
  const body = (input ?? {}) as Row;
  const db = getDb();

  let requested: string[] | null = null;
  if (Array.isArray(body.names)) {
    requested = body.names.map((v) => str(v)).filter(Boolean);
    if (requested.length === 0) throw badRequest('Bitte wähle mindestens eine Vorlage aus.');
  }
  const selected = requested ? requested.map(findTemplateByKey) : MODULE_TEMPLATES.slice();
  if (selected.some((t) => !t)) throw badRequest('Mindestens eine ausgewählte Vorlage ist unbekannt.');
  const templates = selected.filter((t): t is NonNullable<typeof t> => Boolean(t));
  if (templates.length === 0) throw badRequest('Keine gültigen Vorlagen ausgewählt.');

  let semesterId = str(body.semesterId ?? body.semester_id);
  if (semesterId) {
    if (!db.prepare('SELECT id FROM semesters WHERE id = ?').get(semesterId)) {
      throw badRequest('Das ausgewählte Semester existiert nicht.');
    }
  } else {
    const desiredName = str(body.semesterName ?? body.semester_name) || 'Aktuelles Semester';
    const existing = db
      .prepare('SELECT id FROM semesters WHERE archived = 0 AND lower(name) = lower(?) ORDER BY created_at DESC LIMIT 1')
      .get(desiredName) as { id: string } | undefined;
    if (existing) {
      semesterId = existing.id;
    } else {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const end = dateAfterMonths(today, 6) ?? addDays(today, 182);
      const examStart = addDays(end, -21);
      semesterId = crypto.randomUUID();
      const now = nowIso();
      db.prepare(
        `INSERT INTO semesters (id, name, start_date, end_date, exam_start, exam_end, archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      ).run(semesterId, desiredName.slice(0, 120), dateKey(today), dateKey(end), dateKey(examStart), dateKey(end), now, now);
    }
  }

  let imported = 0;
  let skipped = 0;
  const insertedIds: string[] = [];
  const now = nowIso();

  const run = db.transaction(() => {
    const existsStmt = db.prepare('SELECT id FROM modules WHERE semester_id = ? AND lower(name) = lower(?) LIMIT 1');
    const insertModule = db.prepare(
      `INSERT INTO modules (id, semester_id, name, color, icon, description, ects, difficulty, priority, target_minutes, knowledge, archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
    );
    const insertTopic = db.prepare(
      `INSERT INTO topics (id, module_id, exam_id, name, difficulty, estimated_minutes, knowledge, status, last_reviewed_at, next_review_at, created_at, updated_at)
       VALUES (?, ?, NULL, ?, ?, ?, 0, 'offen', NULL, NULL, ?, ?)`,
    );

    for (const template of templates) {
      const duplicate = existsStmt.get(semesterId, template.name);
      if (duplicate) {
        skipped += 1;
        continue;
      }
      const moduleId = crypto.randomUUID();
      insertModule.run(
        moduleId,
        semesterId,
        template.name,
        template.color,
        template.icon,
        template.description,
        template.ects,
        template.difficulty,
        template.priority,
        template.targetMinutes,
        now,
        now,
      );
      for (const topic of template.topics) {
        insertTopic.run(crypto.randomUUID(), moduleId, topic.name, topic.difficulty, topic.estimatedMinutes, now, now);
      }
      insertedIds.push(moduleId);
      imported += 1;
    }
  });
  run();

  const statsMap = buildStatsMap();
  const modules = insertedIds
    .map((id) => getModuleRow(id))
    .filter((row): row is Row => Boolean(row))
    .map((row) => withStats(row, statsMap.get(String(row.id)) ?? statsForModule(String(row.id))));

  return { imported, skipped, semesterId, modules };
}
