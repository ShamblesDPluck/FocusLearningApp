import crypto from 'node:crypto';
import { getDb } from '../db';
import { badRequest, notFound } from '../lib/errors';
import {
  addDaysKey,
  dateKey,
  nowIso,
  parseDateKey,
  parseJsonArray,
  safeJson,
} from '../lib/time';
import { expandEventOccurrences } from './planner';
import {
  buildIcs,
  inferEventType,
  parseIcsEvents,
  type IcsEventInput,
  type IcsRecurrenceFreq,
} from './ics';

export const CALENDAR_TYPES = ['study', 'break', 'lecture', 'private', 'deadline', 'free'] as const;
export type CalendarEventType = (typeof CALENDAR_TYPES)[number];
const RECURRENCES = ['none', 'daily', 'weekly', 'monthly', 'yearly'] as const;
type Recurrence = (typeof RECURRENCES)[number];

export interface CalendarEventRow {
  id: string;
  title: string;
  description: string;
  start_at: string;
  end_at: string;
  all_day: number;
  type: string;
  module_id: string | null;
  topic_id: string | null;
  task_id: string | null;
  exam_id: string | null;
  session_id: string | null;
  recurrence: string;
  recurrence_until: string | null;
  recurrence_config: string;
  fixed: number;
  completed: number;
  source: string;
  plan_history_id: string | null;
  color: string;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
}

export interface ModuleOption {
  id: string;
  name: string;
  color: string;
}

export interface CalendarOccurrence {
  id: string;
  occurrenceId: string;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  originalStartAt: string;
  originalEndAt: string;
  allDay: boolean;
  type: CalendarEventType;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  topicId: string | null;
  taskId: string | null;
  examId: string | null;
  sessionId: string | null;
  recurrence: Recurrence;
  recurrenceUntil: string | null;
  recurrenceConfig: { days?: number[] };
  fixed: boolean;
  completed: boolean;
  source: string;
  color: string;
  planHistoryId: string | null;
  isOccurrence: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VirtualExam {
  id: string;
  title: string;
  name: string;
  startAt: string;
  endAt: string;
  date: string;
  time: string;
  room: string;
  type: 'exam';
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  description: string;
}

export interface VirtualDeadline {
  id: string;
  title: string;
  dueAt: string;
  type: 'deadline';
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  priority: string;
  completed: boolean;
  status: string;
}

export interface VirtualSession {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  focusSeconds: number;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  taskId: string | null;
  taskTitle: string | null;
  mode: string;
}

export interface CalendarData {
  range: { from: string; to: string };
  events: CalendarOccurrence[];
  exams: VirtualExam[];
  deadlines: VirtualDeadline[];
  sessions: VirtualSession[];
  modules: ModuleOption[];
}

function toMs(value: unknown): number {
  if (typeof value !== 'string' || !value.trim()) return Number.NaN;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return parseDateKey(value).getTime();
  return Date.parse(value);
}

function parseRequiredDateTime(value: unknown, field: string): Date {
  const ms = toMs(value);
  if (!Number.isFinite(ms)) throw badRequest(`${field} ist kein gültiges Datum.`);
  return new Date(ms);
}

function asBool(value: unknown, fallback = false): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return ['1', 'true', 'yes', 'ja'].includes(value.toLowerCase());
  return fallback;
}

function normalizeRecurrence(value: unknown): Recurrence {
  const rec = String(value ?? 'none').toLowerCase();
  if (!(RECURRENCES as readonly string[]).includes(rec)) throw badRequest('Ungültige Wiederholungsregel.');
  return rec as Recurrence;
}

function normalizeType(value: unknown): CalendarEventType {
  const type = String(value ?? 'study').toLowerCase();
  if (!(CALENDAR_TYPES as readonly string[]).includes(type)) throw badRequest('Ungültiger Termintyp.');
  return type as CalendarEventType;
}

function normalizeRecurrenceConfig(value: unknown): { days?: number[] } {
  let source: unknown = value;
  if (typeof value === 'string') source = safeJson<unknown>(value, {});
  if (!source || typeof source !== 'object' || Array.isArray(source)) return {};
  const days = (source as { days?: unknown }).days;
  if (!Array.isArray(days)) return {};
  const clean = Array.from(
    new Set(days.map((d) => Math.round(Number(d))).filter((d) => Number.isFinite(d) && d >= 1 && d <= 7)),
  ).sort((a, b) => a - b);
  return clean.length > 0 ? { days: clean } : {};
}

function normalizeRecurrenceUntil(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    const check = new Date(y, m - 1, d);
    if (Number.isNaN(check.getTime()) || dateKey(check) !== raw) throw badRequest('Wiederholung bis ist kein gültiges Datum.');
    return raw;
  }
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) throw badRequest('Wiederholung bis ist kein gültiges Datum.');
  return raw;
}

function moduleMap(): Map<string, ModuleOption> {
  const rows = getDb().prepare('SELECT id, name, color FROM modules').all() as ModuleOption[];
  return new Map(rows.map((m) => [m.id, m]));
}

function getEventRow(id: string): CalendarEventRow | undefined {
  return getDb().prepare('SELECT * FROM calendar_events WHERE id = ?').get(id) as CalendarEventRow | undefined;
}

function serializeOccurrence(
  row: CalendarEventRow,
  startMs: number,
  endMs: number,
  modules: Map<string, ModuleOption>,
): CalendarOccurrence {
  const mod = row.module_id ? modules.get(row.module_id) : undefined;
  return {
    id: row.id,
    occurrenceId: `${row.id}:${startMs}`,
    title: row.title,
    description: row.description ?? '',
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(endMs).toISOString(),
    originalStartAt: row.start_at,
    originalEndAt: row.end_at,
    allDay: Boolean(row.all_day),
    type: (CALENDAR_TYPES as readonly string[]).includes(row.type) ? (row.type as CalendarEventType) : 'private',
    moduleId: row.module_id ?? null,
    moduleName: mod?.name ?? null,
    moduleColor: mod?.color ?? null,
    topicId: row.topic_id ?? null,
    taskId: row.task_id ?? null,
    examId: row.exam_id ?? null,
    sessionId: row.session_id ?? null,
    recurrence: (RECURRENCES as readonly string[]).includes(row.recurrence) ? (row.recurrence as Recurrence) : 'none',
    recurrenceUntil: row.recurrence_until ?? null,
    recurrenceConfig: normalizeRecurrenceConfig(row.recurrence_config),
    fixed: Boolean(row.fixed),
    completed: Boolean(row.completed),
    source: row.source || 'local',
    color: row.color || mod?.color || '',
    planHistoryId: row.plan_history_id ?? null,
    isOccurrence: row.recurrence !== 'none',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getCalendarData(fromInput: unknown, toInput: unknown): CalendarData {
  const fromDate = fromInput ? parseRequiredDateTime(String(fromInput), 'Von') : new Date(new Date().setHours(0, 0, 0, 0));
  const toDate = toInput ? parseRequiredDateTime(String(toInput), 'Bis') : new Date(new Date().setHours(23, 59, 59, 999));
  if (toDate.getTime() <= fromDate.getTime()) throw badRequest('Das Ende des Zeitraums muss nach dem Beginn liegen.');
  const rangeStartMs = fromDate.getTime();
  const rangeEndMs = toDate.getTime();
  const rangeStartIso = fromDate.toISOString();
  const rangeEndIso = toDate.toISOString();
  const db = getDb();
  const modulesList = db
    .prepare('SELECT id, name, color FROM modules WHERE archived = 0 ORDER BY name COLLATE NOCASE')
    .all() as ModuleOption[];
  const modules = new Map(modulesList.map((m) => [m.id, m]));

  // Kalendertermine inkl. Wiederholungen
  const rows = db
    .prepare('SELECT * FROM calendar_events WHERE start_at <= ? ORDER BY start_at ASC')
    .all(rangeEndIso) as CalendarEventRow[];
  const events: CalendarOccurrence[] = [];
  for (const row of rows) {
    const occurrences = expandEventOccurrences(row, rangeStartMs, rangeEndMs);
    for (const occ of occurrences) {
      events.push(serializeOccurrence(row, occ.startMs, occ.endMs, modules));
    }
  }
  events.sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt) || a.title.localeCompare(b.title, 'de'));

  // Prüfungen
  const fromKey = dateKey(fromDate);
  const toKey = dateKey(toDate);
  const examRows = db
    .prepare(
      `SELECT e.*, m.name AS module_name, m.color AS module_color
       FROM exams e LEFT JOIN modules m ON m.id = e.module_id
       WHERE e.date >= ? AND e.date <= ? ORDER BY e.date ASC, e.time ASC`,
    )
    .all(fromKey, toKey) as Record<string, unknown>[];
  const exams: VirtualExam[] = examRows
    .map((row) => {
      const dateStr = String(row.date).slice(0, 10);
      const [y, m, d] = dateStr.split('-').map(Number);
      if (!y || !m || !d) return null;
      const [hh, mm] = String(row.time ?? '09:00').split(':').map(Number);
      const start = new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 9, Number.isFinite(mm) ? mm : 0, 0, 0);
      if (Number.isNaN(start.getTime())) return null;
      const end = new Date(start.getTime() + 90 * 60_000);
      return {
        id: String(row.id),
        title: String(row.name),
        name: String(row.name),
        startAt: start.toISOString(),
        endAt: end.toISOString(),
        date: dateStr,
        time: String(row.time ?? '09:00'),
        room: String(row.room ?? ''),
        type: 'exam' as const,
        moduleId: (row.module_id as string | null) ?? null,
        moduleName: (row.module_name as string | null) ?? null,
        moduleColor: (row.module_color as string | null) ?? null,
        description: String(row.notes ?? ''),
      };
    })
    .filter((e): e is VirtualExam => e !== null);

  // Abgabefristen (Aufgaben mit Fälligkeitsdatum)
  const taskRows = db
    .prepare(
      `SELECT t.id, t.title, t.due_date, t.module_id, t.priority, t.status, m.name AS module_name, m.color AS module_color
       FROM tasks t LEFT JOIN modules m ON m.id = t.module_id
       WHERE t.due_date IS NOT NULL AND t.due_date != ''`,
    )
    .all() as Record<string, unknown>[];
  const deadlines: VirtualDeadline[] = [];
  for (const row of taskRows) {
    const dueRaw = String(row.due_date);
    const dueMs = /^\d{4}-\d{2}-\d{2}$/.test(dueRaw) ? parseDateKey(dueRaw).getTime() : Date.parse(dueRaw);
    if (!Number.isFinite(dueMs) || dueMs < rangeStartMs || dueMs > rangeEndMs) continue;
    deadlines.push({
      id: String(row.id),
      title: String(row.title),
      dueAt: new Date(dueMs).toISOString(),
      type: 'deadline',
      moduleId: (row.module_id as string | null) ?? null,
      moduleName: (row.module_name as string | null) ?? null,
      moduleColor: (row.module_color as string | null) ?? null,
      priority: String(row.priority ?? 'medium'),
      completed: row.status === 'done',
      status: String(row.status ?? 'open'),
    });
  }
  deadlines.sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));

  // Abgeschlossene Lernsitzungen (tatsächliche Lernzeit)
  const sessionRows = db
    .prepare(
      `SELECT s.id, s.started_at, s.ended_at, s.focus_seconds, s.module_id, s.task_id, s.mode,
              m.name AS module_name, m.color AS module_color, t.title AS task_title
       FROM sessions s
       LEFT JOIN modules m ON m.id = s.module_id
       LEFT JOIN tasks t ON t.id = s.task_id
       WHERE s.status = 'completed' AND s.started_at >= ? AND s.started_at <= ?
       ORDER BY s.started_at ASC`,
    )
    .all(rangeStartIso, rangeEndIso) as Record<string, unknown>[];
  const sessions: VirtualSession[] = sessionRows
    .map((row) => {
      const startMs = Date.parse(String(row.started_at));
      if (!Number.isFinite(startMs)) return null;
      const focusSeconds = Math.max(0, Number(row.focus_seconds) || 0);
      const endedMs = row.ended_at ? Date.parse(String(row.ended_at)) : Number.NaN;
      const endMs = Number.isFinite(endedMs) && endedMs > startMs ? endedMs : startMs + focusSeconds * 1000;
      return {
        id: String(row.id),
        title: (row.task_title as string | null) || (row.module_name as string | null) || 'Lerneinheit',
        startAt: new Date(startMs).toISOString(),
        endAt: new Date(endMs).toISOString(),
        focusSeconds,
        moduleId: (row.module_id as string | null) ?? null,
        moduleName: (row.module_name as string | null) ?? null,
        moduleColor: (row.module_color as string | null) ?? null,
        taskId: (row.task_id as string | null) ?? null,
        taskTitle: (row.task_title as string | null) ?? null,
        mode: String(row.mode ?? 'pomodoro'),
      };
    })
    .filter((s): s is VirtualSession => s !== null);

  return {
    range: { from: rangeStartIso, to: rangeEndIso },
    events,
    exams,
    deadlines,
    sessions,
    modules: modulesList,
  };
}

export interface CalendarEventInput {
  title?: unknown;
  description?: unknown;
  startAt?: unknown;
  endAt?: unknown;
  allDay?: unknown;
  type?: unknown;
  moduleId?: unknown;
  topicId?: unknown;
  taskId?: unknown;
  examId?: unknown;
  sessionId?: unknown;
  recurrence?: unknown;
  recurrenceUntil?: unknown;
  recurrenceConfig?: unknown;
  fixed?: unknown;
  completed?: unknown;
  color?: unknown;
  source?: unknown;
}

function validateModuleId(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  const id = String(value);
  const exists = getDb().prepare('SELECT id FROM modules WHERE id = ?').get(id);
  if (!exists) throw badRequest('Das gewählte Studienfach existiert nicht.');
  return id;
}

function buildCommonFields(input: CalendarEventInput, current?: CalendarEventRow) {
  const has = (key: keyof CalendarEventInput) => Object.prototype.hasOwnProperty.call(input, key);
  const titleRaw = has('title') ? input.title : current?.title;
  const title = String(titleRaw ?? '').trim();
  if (!title) throw badRequest('Bitte einen Titel für den Termin angeben.');
  if (title.length > 200) throw badRequest('Der Titel darf höchstens 200 Zeichen lang sein.');

  const startRaw = has('startAt') ? input.startAt : current?.start_at;
  const endRaw = has('endAt') ? input.endAt : current?.end_at;
  const start = parseRequiredDateTime(startRaw, 'Beginn');
  const end = parseRequiredDateTime(endRaw, 'Ende');
  if (end.getTime() <= start.getTime()) throw badRequest('Das Ende muss nach dem Beginn liegen.');
  if (end.getTime() - start.getTime() > 366 * 86_400_000) throw badRequest('Ein Termin darf höchstens ein Jahr dauern.');

  const allDay = has('allDay') ? asBool(input.allDay) : Boolean(current?.all_day);
  const type = has('type') ? normalizeType(input.type) : normalizeType(current?.type ?? 'study');
  const recurrence = has('recurrence') ? normalizeRecurrence(input.recurrence) : normalizeRecurrence(current?.recurrence ?? 'none');
  let recurrenceUntil = has('recurrenceUntil') ? normalizeRecurrenceUntil(input.recurrenceUntil) : (current?.recurrence_until ?? null);
  if (recurrence === 'none') recurrenceUntil = null;
  if (recurrenceUntil && recurrence !== 'none') {
    const untilEnd = /^\d{4}-\d{2}-\d{2}$/.test(recurrenceUntil)
      ? new Date(`${recurrenceUntil}T23:59:59`).getTime()
      : Date.parse(recurrenceUntil);
    const startLocalRaw = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
    if (Number.isFinite(untilEnd) && untilEnd < startLocalRaw) {
      throw badRequest('„Wiederholung bis“ darf nicht vor dem Beginn des Termins liegen.');
    }
  }
  const recurrenceConfig = has('recurrenceConfig')
    ? normalizeRecurrenceConfig(input.recurrenceConfig)
    : normalizeRecurrenceConfig(current?.recurrence_config ?? '{}');
  const description = (has('description') ? String(input.description ?? '') : current?.description ?? '').slice(0, 5000);

  const moduleId = has('moduleId') ? validateModuleId(input.moduleId) : (current?.module_id ?? null);
  const colorRaw = has('color') ? String(input.color ?? '').trim() : current?.color ?? '';
  const color = /^#[0-9a-fA-F]{6}$/.test(colorRaw) ? colorRaw : '';
  const fixed = has('fixed') ? asBool(input.fixed) : Boolean(current?.fixed);
  const completed = has('completed') ? asBool(input.completed) : Boolean(current?.completed);

  return {
    title,
    description,
    start_at: start.toISOString(),
    end_at: end.toISOString(),
    all_day: allDay ? 1 : 0,
    type,
    module_id: moduleId,
    topic_id: has('topicId') ? (input.topicId ? String(input.topicId) : null) : (current?.topic_id ?? null),
    task_id: has('taskId') ? (input.taskId ? String(input.taskId) : null) : (current?.task_id ?? null),
    exam_id: has('examId') ? (input.examId ? String(input.examId) : null) : (current?.exam_id ?? null),
    session_id: has('sessionId') ? (input.sessionId ? String(input.sessionId) : null) : (current?.session_id ?? null),
    recurrence,
    recurrence_until: recurrenceUntil,
    recurrence_config: JSON.stringify(recurrenceConfig),
    fixed: fixed ? 1 : 0,
    completed: completed ? 1 : 0,
    color,
    startMs: start.getTime(),
    endMs: end.getTime(),
  };
}

export function createCalendarEvent(input: CalendarEventInput): CalendarOccurrence {
  const fields = buildCommonFields(input);
  const id = crypto.randomUUID();
  const now = nowIso();
  getDb()
    .prepare(
      `INSERT INTO calendar_events (
        id, title, description, start_at, end_at, all_day, type, module_id, topic_id, task_id, exam_id, session_id,
        recurrence, recurrence_until, recurrence_config, fixed, completed, source, plan_history_id, color, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'local', NULL, ?, ?, ?)`,
    )
    .run(
      id,
      fields.title,
      fields.description,
      fields.start_at,
      fields.end_at,
      fields.all_day,
      fields.type,
      fields.module_id,
      fields.topic_id,
      fields.task_id,
      fields.exam_id,
      fields.session_id,
      fields.recurrence,
      fields.recurrence_until,
      fields.recurrence_config,
      fields.fixed,
      fields.completed,
      fields.color,
      now,
      now,
    );
  const row = getEventRow(id) as CalendarEventRow;
  return serializeOccurrence(row, Date.parse(row.start_at), Date.parse(row.end_at), moduleMap());
}

export function updateCalendarEvent(id: string, input: CalendarEventInput): CalendarOccurrence {
  const current = getEventRow(id);
  if (!current) throw notFound('Termin nicht gefunden.');
  const fields = buildCommonFields(input, current);
  const timesChanged = fields.start_at !== current.start_at || fields.end_at !== current.end_at;
  // Geplante Lernblöcke werden bei manueller Verschiebung oder Größenänderung automatisch fixiert.
  const fixed = current.source === 'plan' && timesChanged ? 1 : fields.fixed;
  const now = nowIso();
  getDb()
    .prepare(
      `UPDATE calendar_events SET
        title = ?, description = ?, start_at = ?, end_at = ?, all_day = ?, type = ?, module_id = ?, topic_id = ?,
        task_id = ?, exam_id = ?, session_id = ?, recurrence = ?, recurrence_until = ?, recurrence_config = ?,
        fixed = ?, completed = ?, color = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(
      fields.title,
      fields.description,
      fields.start_at,
      fields.end_at,
      fields.all_day,
      fields.type,
      fields.module_id,
      fields.topic_id,
      fields.task_id,
      fields.exam_id,
      fields.session_id,
      fields.recurrence,
      fields.recurrence_until,
      fields.recurrence_config,
      fixed,
      fields.completed,
      fields.color,
      now,
      id,
    );
  const row = getEventRow(id) as CalendarEventRow;
  return serializeOccurrence(row, Date.parse(row.start_at), Date.parse(row.end_at), moduleMap());
}

export function deleteCalendarEvent(id: string): void {
  const result = getDb().prepare('DELETE FROM calendar_events WHERE id = ?').run(id);
  if (result.changes === 0) throw notFound('Termin nicht gefunden.');
}

/* ------------------------------------------------------------------ */
/* ICS Export / Import                                                 */
/* ------------------------------------------------------------------ */

export function exportCalendarIcs(fromInput: unknown, toInput: unknown): string {
  const fromDate = fromInput ? parseRequiredDateTime(String(fromInput), 'Von') : new Date(new Date().setHours(0, 0, 0, 0));
  const toDate = toInput ? parseRequiredDateTime(String(toInput), 'Bis') : new Date(new Date().setHours(23, 59, 59, 999));
  if (toDate.getTime() <= fromDate.getTime()) throw badRequest('Das Ende des Zeitraums muss nach dem Beginn liegen.');
  const fromIso = fromDate.toISOString();
  const toIso = toDate.toISOString();
  const fromMs = fromDate.getTime();
  const toMs = toDate.getTime();
  const db = getDb();
  const items: IcsEventInput[] = [];

  const rows = db.prepare('SELECT * FROM calendar_events WHERE start_at <= ? ORDER BY start_at ASC').all(toIso) as CalendarEventRow[];
  for (const row of rows) {
    const occ = expandEventOccurrences(row, fromMs, toMs);
    if (occ.length === 0) continue;
    const isRecurring = ['daily', 'weekly', 'monthly'].includes(row.recurrence);
    const startMs = Date.parse(row.start_at);
    const endMs = Date.parse(row.end_at);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;
    let start = new Date(startMs);
    let end = new Date(endMs);
    if (row.all_day) {
      // Ganztägige Termine: DTSTART/DTEND als lokale Datumswerte (DTEND exklusiv).
      const endKey = dateKey(new Date(Math.max(startMs + 86_400_000, endMs - 1)));
      start = parseDateKey(dateKey(start));
      end = parseDateKey(endKey);
    }
    const freq: IcsRecurrenceFreq | null =
      row.recurrence === 'daily' ? 'DAILY' : row.recurrence === 'weekly' ? 'WEEKLY' : row.recurrence === 'monthly' ? 'MONTHLY' : null;
    items.push({
      uid: row.id,
      start,
      end,
      allDay: Boolean(row.all_day),
      summary: row.title,
      description: row.description || undefined,
      recurrence: isRecurring && freq ? { freq, until: row.recurrence_until, byDay: normalizeRecurrenceConfig(row.recurrence_config).days } : null,
    });
  }

  const examRows = db
    .prepare(
      `SELECT e.*, m.name AS module_name FROM exams e LEFT JOIN modules m ON m.id = e.module_id
       WHERE e.date >= ? AND e.date <= ? ORDER BY e.date ASC`,
    )
    .all(dateKey(fromDate), dateKey(toDate)) as Record<string, unknown>[];
  for (const row of examRows) {
    const key = String(row.date).slice(0, 10);
    const [y, m, d] = key.split('-').map(Number);
    if (!y || !m || !d) continue;
    const [hh, mm] = String(row.time ?? '09:00').split(':').map(Number);
    const start = new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 9, Number.isFinite(mm) ? mm : 0, 0, 0);
    if (Number.isNaN(start.getTime())) continue;
    items.push({
      uid: `exam-${row.id}`,
      start,
      end: new Date(start.getTime() + 90 * 60_000),
      allDay: false,
      summary: `Prüfung: ${row.name}`,
      description: [row.module_name ? `Fach: ${row.module_name}` : '', row.room ? `Raum: ${row.room}` : '', row.notes ? String(row.notes) : '']
        .filter(Boolean)
        .join('\n'),
      location: String(row.room ?? ''),
    });
  }

  const taskRows = db
    .prepare(`SELECT id, title, due_date, notes FROM tasks WHERE due_date IS NOT NULL AND due_date != '' AND status != 'done'`)
    .all() as Record<string, unknown>[];
  for (const row of taskRows) {
    const raw = String(row.due_date);
    const dueMs = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? parseDateKey(raw).getTime() : Date.parse(raw);
    if (!Number.isFinite(dueMs) || dueMs < fromMs - 86_400_000 || dueMs > toMs + 86_400_000) continue;
    const day = parseDateKey(dateKey(dueMs));
    if (day.getTime() > toMs || day.getTime() + 86_400_000 < fromMs) continue;
    items.push({
      uid: `task-${row.id}`,
      start: day,
      end: new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1),
      allDay: true,
      summary: `Abgabe: ${row.title}`,
      description: row.notes ? String(row.notes) : undefined,
    });
  }

  return buildIcs(items, 'FocusFlow Kalender');
}

export function importCalendarIcs(icsText: unknown): { imported: number; skipped: number; errors: string[] } {
  if (typeof icsText !== 'string' || !icsText.trim()) throw badRequest('Bitte eine ICS-Datei auswählen oder den ICS-Inhalt einfügen.');
  if (icsText.length > 5 * 1024 * 1024) throw badRequest('Die ICS-Datei ist zu groß (maximal 5 MB).');
  if (!/BEGIN:VCALENDAR/i.test(icsText)) throw badRequest('Die Datei ist keine gültige ICS-Kalenderdatei (BEGIN:VCALENDAR fehlt).');
  const parsed = parseIcsEvents(icsText);
  const db = getDb();
  const now = nowIso();
  let imported = 0;
  let skipped = 0;
  const errors = [...parsed.errors];
  const insert = db.prepare(
    `INSERT INTO calendar_events (
      id, title, description, start_at, end_at, all_day, type, recurrence, recurrence_until, recurrence_config,
      fixed, completed, source, color, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'ics', '', ?, ?)`,
  );
  const exists = db.prepare(
    `SELECT id FROM calendar_events WHERE source = 'ics' AND title = ? AND start_at = ? AND end_at = ? LIMIT 1`,
  );
  const run = db.transaction(() => {
    for (const event of parsed.events) {
      const rawTitle = event.summary.trim();
      if (rawTitle.length > 200) {
        skipped += 1;
        errors.push(`Termin „${rawTitle.slice(0, 40)}…“ übersprungen: Titel zu lang.`);
        continue;
      }
      const title = rawTitle || 'Unbenannter Termin';
      const startIso = event.start.toISOString();
      const endIso = event.end.toISOString();
      const duplicate = exists.get(title, startIso, endIso);
      if (duplicate) {
        skipped += 1;
        continue;
      }
      const description = [event.description, event.location ? `Ort: ${event.location}` : ''].filter(Boolean).join('\n').slice(0, 5000);
      insert.run(
        crypto.randomUUID(),
        title,
        description,
        startIso,
        endIso,
        event.allDay ? 1 : 0,
        inferEventType(title),
        event.recurrence,
        event.recurrence === 'none' ? null : event.recurrenceUntil,
        JSON.stringify(event.recurrenceDays.length > 0 ? { days: event.recurrenceDays } : {}),
        now,
        now,
      );
      imported += 1;
    }
  });
  run();
  return { imported, skipped, errors };
}

export function getSemestersForCalendar(): {
  semesters: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    examStart: string | null;
    examEnd: string | null;
    archived: boolean;
    examCount: number;
  }[];
} {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT s.*, (SELECT COUNT(*) FROM exams e WHERE e.semester_id = s.id) AS exam_count
       FROM semesters s ORDER BY s.archived ASC, s.start_date DESC`,
    )
    .all() as Record<string, unknown>[];
  return {
    semesters: rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      startDate: String(row.start_date),
      endDate: String(row.end_date),
      examStart: (row.exam_start as string | null) ?? null,
      examEnd: (row.exam_end as string | null) ?? null,
      archived: Boolean(row.archived),
      examCount: Number(row.exam_count) || 0,
    })),
  };
}

/** Wird für Module/Filter genutzt und hält die Wiederholungs-Konfiguration robust. */
export function parseRecurrenceDays(raw: string): number[] {
  return parseJsonArray<number>(raw).filter((d) => Number.isFinite(d));
}
