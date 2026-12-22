import crypto from 'node:crypto';
import { getDb } from '../db';
import { badRequest, notFound } from '../lib/errors';
import { nowIso, parseJsonArray, safeJson } from '../lib/time';
import { awardXp, checkAchievements } from './gamification';
import { getSettings } from './settings';

export type TaskStatus = 'open' | 'planned' | 'in_progress' | 'review' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type TaskView = 'all' | 'today' | 'tomorrow' | 'week' | 'overdue' | 'completed';

export const TASK_STATUSES: TaskStatus[] = ['open', 'planned', 'in_progress', 'review', 'done'];
export const TASK_PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];
export const TASK_RECURRENCES: TaskRecurrence[] = ['none', 'daily', 'weekly', 'monthly'];
export const TASK_VIEWS: TaskView[] = ['all', 'today', 'tomorrow', 'week', 'overdue', 'completed'];

interface TaskRow {
  id: string;
  title: string;
  description: string;
  module_id: string | null;
  topic_id: string | null;
  priority: string;
  due_date: string | null;
  estimated_minutes: number;
  actual_minutes: number;
  status: string;
  tags: string;
  notes: string;
  recurrence: string;
  recurrence_config: string;
  important: number;
  urgent: number;
  completed_at: string | null;
  sort_order: number;
  recurrence_parent_id: string | null;
  created_at: string;
  updated_at: string;
}

interface SubtaskRow {
  id: string;
  task_id: string;
  title: string;
  done: number;
  estimated_minutes: number;
  created_at: string;
}

export interface SubtaskDTO {
  id: string;
  taskId: string;
  title: string;
  done: boolean;
  estimatedMinutes: number;
  createdAt: string;
}

export interface TaskDTO {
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
  subtasks: SubtaskDTO[];
}

export interface TaskFilters {
  view?: string;
  moduleId?: string;
  status?: string;
  priority?: string;
  search?: string;
}

export interface TaskInput {
  [key: string]: unknown;
}

const PRIORITY_WEIGHT: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1 };

function subtaskDto(row: SubtaskRow): SubtaskDTO {
  return {
    id: row.id,
    taskId: row.task_id,
    title: row.title,
    done: Boolean(row.done),
    estimatedMinutes: row.estimated_minutes,
    createdAt: row.created_at,
  };
}

function taskDto(row: TaskRow, subtasks: SubtaskRow[]): TaskDTO {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    moduleId: row.module_id,
    topicId: row.topic_id,
    priority: (TASK_PRIORITIES.includes(row.priority as TaskPriority) ? row.priority : 'medium') as TaskPriority,
    dueDate: row.due_date,
    estimatedMinutes: row.estimated_minutes,
    actualMinutes: row.actual_minutes,
    status: (TASK_STATUSES.includes(row.status as TaskStatus) ? row.status : 'open') as TaskStatus,
    tags: parseJsonArray<string>(row.tags).filter((t) => typeof t === 'string'),
    notes: row.notes ?? '',
    recurrence: (TASK_RECURRENCES.includes(row.recurrence as TaskRecurrence) ? row.recurrence : 'none') as TaskRecurrence,
    recurrenceConfig: safeJson<Record<string, unknown>>(row.recurrence_config, {}),
    important: Boolean(row.important),
    urgent: Boolean(row.urgent),
    completedAt: row.completed_at,
    sortOrder: row.sort_order,
    recurrenceParentId: row.recurrence_parent_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    subtasks: subtasks.map(subtaskDto),
  };
}

function getSubtaskRowsForTasks(taskIds: string[]): Map<string, SubtaskRow[]> {
  const map = new Map<string, SubtaskRow[]>();
  if (taskIds.length === 0) return map;
  const db = getDb();
  const chunkSize = 400;
  for (let i = 0; i < taskIds.length; i += chunkSize) {
    const chunk = taskIds.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => '?').join(',');
    const rows = db
      .prepare(`SELECT * FROM subtasks WHERE task_id IN (${placeholders}) ORDER BY created_at ASC, rowid ASC`)
      .all(...chunk) as SubtaskRow[];
    for (const row of rows) {
      const list = map.get(row.task_id);
      if (list) list.push(row);
      else map.set(row.task_id, [row]);
    }
  }
  return map;
}

function hydrateTasks(rows: TaskRow[]): TaskDTO[] {
  const subtasks = getSubtaskRowsForTasks(rows.map((r) => r.id));
  return rows.map((row) => taskDto(row, subtasks.get(row.id) ?? []));
}

function getRow(id: string): TaskRow | undefined {
  return getDb().prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
}

export function getTask(id: string): TaskDTO {
  const row = getRow(id);
  if (!row) throw notFound('Aufgabe nicht gefunden.');
  const subs = getDb().prepare('SELECT * FROM subtasks WHERE task_id = ? ORDER BY created_at ASC, rowid ASC').all(id) as SubtaskRow[];
  return taskDto(row, subs);
}

function has(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function pick(input: Record<string, unknown>, camel: string, snake: string): { present: boolean; value: unknown } {
  if (has(input, camel)) return { present: true, value: input[camel] };
  if (has(input, snake)) return { present: true, value: input[snake] };
  return { present: false, value: undefined };
}

function asObject(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw badRequest('Ungültige Aufgabendaten.');
  }
  return input as Record<string, unknown>;
}

function normalizeTitle(value: unknown): string {
  const title = String(value ?? '').trim();
  if (!title) throw badRequest('Bitte gib einen Titel für die Aufgabe ein.');
  if (title.length > 300) throw badRequest('Der Titel darf höchstens 300 Zeichen lang sein.');
  return title;
}

function normalizeText(value: unknown, max = 20000): string {
  return String(value ?? '').slice(0, max);
}

function normalizeStatus(value: unknown): TaskStatus {
  if (!TASK_STATUSES.includes(value as TaskStatus)) throw badRequest('Ungültiger Aufgabenstatus.');
  return value as TaskStatus;
}

function normalizePriority(value: unknown): TaskPriority {
  if (!TASK_PRIORITIES.includes(value as TaskPriority)) throw badRequest('Ungültige Priorität.');
  return value as TaskPriority;
}

function normalizeRecurrence(value: unknown): TaskRecurrence {
  if (!TASK_RECURRENCES.includes(value as TaskRecurrence)) throw badRequest('Ungültige Wiederholungsregel.');
  return value as TaskRecurrence;
}

function normalizeTags(value: unknown): string[] {
  let raw: unknown[] = [];
  if (Array.isArray(value)) raw = value;
  else if (typeof value === 'string') raw = value.split(',');
  else if (value === null || value === undefined) raw = [];
  else throw badRequest('Ungültige Tags.');
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    const tag = String(item ?? '').trim().slice(0, 40);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
    if (result.length >= 20) break;
  }
  return result;
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === '1' || value === 'true') return true;
  if (value === 0 || value === '0' || value === 'false') return false;
  throw badRequest('Ungültiger Wahrheitswert.');
}

function normalizeMinutes(value: unknown, fallback: number, label: string): number {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) throw badRequest(`${label} muss eine Zahl größer oder gleich 0 sein.`);
  return Math.min(100000, Math.round(num));
}

function normalizeDueDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value);
  // Reines Datum (YYYY-MM-DD) wird als lokaler Abend (18:00) interpretiert.
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [y, m, d] = text.split('-').map(Number);
    const local = new Date(y, m - 1, d, 18, 0, 0, 0);
    if (Number.isNaN(local.getTime())) throw badRequest('Ungültiges Fälligkeitsdatum.');
    return local.toISOString();
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) throw badRequest('Ungültiges Fälligkeitsdatum.');
  if (date.getFullYear() < 1970 || date.getFullYear() > 2200) throw badRequest('Das Fälligkeitsdatum liegt außerhalb des gültigen Bereichs.');
  return date.toISOString();
}

function normalizeOptionalId(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  return String(value).slice(0, 100);
}

function assertForeignKey(table: 'modules' | 'topics', id: string | null, message: string): void {
  if (!id) return;
  const row = getDb().prepare(`SELECT id FROM ${table} WHERE id = ?`).get(id);
  if (!row) throw badRequest(message);
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`);
}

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

function dueTime(row: TaskRow): number | null {
  if (!row.due_date) return null;
  const t = Date.parse(row.due_date);
  return Number.isFinite(t) ? t : null;
}

function matchesView(row: TaskRow, view: TaskView, now: Date): boolean {
  const done = row.status === 'done';
  const due = dueTime(row);
  const today = startOfDay(now);
  const tomorrowStart = addDays(today, 1).getTime();
  const dayAfterTomorrow = addDays(today, 2).getTime();
  const weekEndExclusive = addDays(today, 8).getTime();
  switch (view) {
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

export function listTasks(filters: TaskFilters = {}): TaskDTO[] {
  const db = getDb();
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.moduleId) {
    where.push('module_id = ?');
    params.push(filters.moduleId);
  }
  if (filters.status) {
    if (!TASK_STATUSES.includes(filters.status as TaskStatus)) throw badRequest('Ungültiger Statusfilter.');
    where.push('status = ?');
    params.push(filters.status);
  }
  if (filters.priority) {
    if (!TASK_PRIORITIES.includes(filters.priority as TaskPriority)) throw badRequest('Ungültiger Prioritätsfilter.');
    where.push('priority = ?');
    params.push(filters.priority);
  }
  const search = String(filters.search ?? '').trim();
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    where.push(
      `(title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\' OR notes LIKE ? ESCAPE '\\' OR tags LIKE ? ESCAPE '\\' OR id IN (SELECT task_id FROM subtasks WHERE title LIKE ? ESCAPE '\\'))`,
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  const sql = `SELECT * FROM tasks ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`;
  let rows = db.prepare(sql).all(...params) as TaskRow[];

  const view = String(filters.view ?? 'all') as TaskView;
  if (!TASK_VIEWS.includes(view)) throw badRequest('Ungültige Ansicht.');
  const now = new Date();
  rows = rows.filter((row) => matchesView(row, view, now));

  rows.sort((a, b) => {
    const aDone = a.status === 'done' ? 1 : 0;
    const bDone = b.status === 'done' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    if (aDone === 1) {
      const ac = a.completed_at ? Date.parse(a.completed_at) : 0;
      const bc = b.completed_at ? Date.parse(b.completed_at) : 0;
      return bc - ac;
    }
    const ad = dueTime(a) ?? Number.POSITIVE_INFINITY;
    const bd = dueTime(b) ?? Number.POSITIVE_INFINITY;
    if (ad < bd) return -1;
    if (ad > bd) return 1;
    const ap = PRIORITY_WEIGHT[a.priority] ?? 0;
    const bp = PRIORITY_WEIGHT[b.priority] ?? 0;
    if (ap !== bp) return bp - ap;
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0;
  });

  return hydrateTasks(rows);
}

export function createTask(input: unknown): TaskDTO {
  const body = asObject(input);
  const db = getDb();
  const title = normalizeTitle(body.title);
  const description = normalizeText(pick(body, 'description', 'description').value ?? '', 10000);
  const moduleId = normalizeOptionalId(pick(body, 'moduleId', 'module_id').value);
  const topicId = normalizeOptionalId(pick(body, 'topicId', 'topic_id').value);
  assertForeignKey('modules', moduleId, 'Das gewählte Studienfach existiert nicht.');
  assertForeignKey('topics', topicId, 'Das gewählte Unterthema existiert nicht.');
  const priority = normalizePriority(pick(body, 'priority', 'priority').value ?? 'medium');
  const dueDate = normalizeDueDate(pick(body, 'dueDate', 'due_date').value);
  const estimatedMinutes = normalizeMinutes(pick(body, 'estimatedMinutes', 'estimated_minutes').value, 0, 'Geschätzte Zeit');
  const actualMinutes = normalizeMinutes(pick(body, 'actualMinutes', 'actual_minutes').value, 0, 'Erfasste Zeit');
  const status = normalizeStatus(pick(body, 'status', 'status').value ?? 'open');
  const tags = normalizeTags(pick(body, 'tags', 'tags').value);
  const notes = normalizeText(pick(body, 'notes', 'notes').value ?? '', 20000);
  const recurrence = normalizeRecurrence(pick(body, 'recurrence', 'recurrence').value ?? 'none');
  const recurrenceConfigRaw = pick(body, 'recurrenceConfig', 'recurrence_config').value;
  const recurrenceConfig = recurrenceConfigRaw && typeof recurrenceConfigRaw === 'object' ? recurrenceConfigRaw : {};
  const important = normalizeBoolean(pick(body, 'important', 'important').value, false);
  const urgent = normalizeBoolean(pick(body, 'urgent', 'urgent').value, false);
  const sortOrderRaw = pick(body, 'sortOrder', 'sort_order').value;
  const sortOrder = typeof sortOrderRaw === 'number' && Number.isFinite(sortOrderRaw) ? sortOrderRaw : Date.now();

  const id = crypto.randomUUID();
  const now = nowIso();
  const row: TaskRow = {
    id,
    title,
    description,
    module_id: moduleId,
    topic_id: topicId,
    priority,
    due_date: dueDate,
    estimated_minutes: estimatedMinutes,
    actual_minutes: actualMinutes,
    status,
    tags: JSON.stringify(tags),
    notes,
    recurrence,
    recurrence_config: JSON.stringify(recurrenceConfig),
    important: important ? 1 : 0,
    urgent: urgent ? 1 : 0,
    completed_at: status === 'done' ? now : null,
    sort_order: sortOrder,
    recurrence_parent_id: null,
    created_at: now,
    updated_at: now,
  };

  db.prepare(
    `INSERT INTO tasks (
      id, title, description, module_id, topic_id, priority, due_date,
      estimated_minutes, actual_minutes, status, tags, notes, recurrence,
      recurrence_config, important, urgent, completed_at, sort_order,
      recurrence_parent_id, created_at, updated_at
    ) VALUES (
      @id, @title, @description, @module_id, @topic_id, @priority, @due_date,
      @estimated_minutes, @actual_minutes, @status, @tags, @notes, @recurrence,
      @recurrence_config, @important, @urgent, @completed_at, @sort_order,
      @recurrence_parent_id, @created_at, @updated_at
    )`,
  ).run(row);

  if (status === 'done') {
    handleTaskCompleted(id, row);
  }
  return getTask(id);
}

function computeNextDue(dueDate: string | null, recurrence: TaskRecurrence): string {
  const base = dueDate ? new Date(dueDate) : new Date();
  const next = Number.isNaN(base.getTime()) ? new Date() : new Date(base.getTime());
  const now = Date.now();
  let guard = 0;
  do {
    if (recurrence === 'daily') next.setDate(next.getDate() + 1);
    else if (recurrence === 'weekly') next.setDate(next.getDate() + 7);
    else if (recurrence === 'monthly') next.setMonth(next.getMonth() + 1);
    guard += 1;
  } while (next.getTime() <= now && guard < 600);
  return next.toISOString();
}

/** XP, Erfolge und nächste Wiederholung. Idempotent bzgl. XP und Folgeaufgabe. */
function handleTaskCompleted(taskId: string, row: TaskRow): TaskDTO | null {
  const db = getDb();
  const settings = getSettings();
  if (settings.gamification.enabled) {
    awardXp({
      amount: settings.gamification.xpPerTask,
      reason: 'Aufgabe erledigt',
      sourceType: 'task',
      sourceId: taskId,
    });
  }
  try {
    checkAchievements();
  } catch (error) {
    console.error('[tasks] Erfolgsprüfung fehlgeschlagen:', error);
  }

  const recurrence = TASK_RECURRENCES.includes(row.recurrence as TaskRecurrence)
    ? (row.recurrence as TaskRecurrence)
    : 'none';
  if (recurrence === 'none') return null;

  const existingChild = db.prepare('SELECT id FROM tasks WHERE recurrence_parent_id = ?').get(taskId) as { id: string } | undefined;
  if (existingChild) return getTask(existingChild.id);

  const nextId = crypto.randomUUID();
  const now = nowIso();
  const nextDue = computeNextDue(row.due_date, recurrence);
  db.prepare(
    `INSERT INTO tasks (
      id, title, description, module_id, topic_id, priority, due_date,
      estimated_minutes, actual_minutes, status, tags, notes, recurrence,
      recurrence_config, important, urgent, completed_at, sort_order,
      recurrence_parent_id, created_at, updated_at
    ) VALUES (
      @id, @title, @description, @module_id, @topic_id, @priority, @due_date,
      @estimated_minutes, 0, 'open', @tags, @notes, @recurrence,
      @recurrence_config, @important, @urgent, NULL, @sort_order,
      @recurrence_parent_id, @created_at, @updated_at
    )`,
  ).run({
    id: nextId,
    title: row.title,
    description: row.description,
    module_id: row.module_id,
    topic_id: row.topic_id,
    priority: row.priority,
    due_date: nextDue,
    estimated_minutes: row.estimated_minutes,
    tags: row.tags,
    notes: row.notes,
    recurrence: row.recurrence,
    recurrence_config: row.recurrence_config,
    important: row.important,
    urgent: row.urgent,
    sort_order: Date.now(),
    recurrence_parent_id: taskId,
    created_at: now,
    updated_at: now,
  });

  const subtasks = db.prepare('SELECT * FROM subtasks WHERE task_id = ?').all(taskId) as SubtaskRow[];
  const insertSubtask = db.prepare(
    'INSERT INTO subtasks (id, task_id, title, done, estimated_minutes, created_at) VALUES (?, ?, ?, 0, ?, ?)',
  );
  for (const subtask of subtasks) {
    insertSubtask.run(crypto.randomUUID(), nextId, subtask.title, subtask.estimated_minutes, now);
  }
  return getTask(nextId);
}

export function updateTask(id: string, input: unknown): { task: TaskDTO; nextTask: TaskDTO | null } {
  const body = asObject(input);
  const existing = getRow(id);
  if (!existing) throw notFound('Aufgabe nicht gefunden.');
  const merged: TaskRow = { ...existing };

  const title = pick(body, 'title', 'title');
  if (title.present) merged.title = normalizeTitle(title.value);
  const description = pick(body, 'description', 'description');
  if (description.present) merged.description = normalizeText(description.value, 10000);
  const moduleId = pick(body, 'moduleId', 'module_id');
  if (moduleId.present) {
    merged.module_id = normalizeOptionalId(moduleId.value);
    assertForeignKey('modules', merged.module_id, 'Das gewählte Studienfach existiert nicht.');
  }
  const topicId = pick(body, 'topicId', 'topic_id');
  if (topicId.present) {
    merged.topic_id = normalizeOptionalId(topicId.value);
    assertForeignKey('topics', merged.topic_id, 'Das gewählte Unterthema existiert nicht.');
  }
  const priority = pick(body, 'priority', 'priority');
  if (priority.present) merged.priority = normalizePriority(priority.value);
  const dueDate = pick(body, 'dueDate', 'due_date');
  if (dueDate.present) merged.due_date = normalizeDueDate(dueDate.value);
  const estimated = pick(body, 'estimatedMinutes', 'estimated_minutes');
  if (estimated.present) merged.estimated_minutes = normalizeMinutes(estimated.value, merged.estimated_minutes, 'Geschätzte Zeit');
  const actual = pick(body, 'actualMinutes', 'actual_minutes');
  if (actual.present) merged.actual_minutes = normalizeMinutes(actual.value, merged.actual_minutes, 'Erfasste Zeit');
  const tags = pick(body, 'tags', 'tags');
  if (tags.present) merged.tags = JSON.stringify(normalizeTags(tags.value));
  const notes = pick(body, 'notes', 'notes');
  if (notes.present) merged.notes = normalizeText(notes.value, 20000);
  const recurrence = pick(body, 'recurrence', 'recurrence');
  if (recurrence.present) merged.recurrence = normalizeRecurrence(recurrence.value);
  const recurrenceConfig = pick(body, 'recurrenceConfig', 'recurrence_config');
  if (recurrenceConfig.present) {
    merged.recurrence_config = JSON.stringify(
      recurrenceConfig.value && typeof recurrenceConfig.value === 'object' ? recurrenceConfig.value : {},
    );
  }
  const important = pick(body, 'important', 'important');
  if (important.present) merged.important = normalizeBoolean(important.value, Boolean(merged.important)) ? 1 : 0;
  const urgent = pick(body, 'urgent', 'urgent');
  if (urgent.present) merged.urgent = normalizeBoolean(urgent.value, Boolean(merged.urgent)) ? 1 : 0;
  const sortOrder = pick(body, 'sortOrder', 'sort_order');
  if (sortOrder.present && typeof sortOrder.value === 'number' && Number.isFinite(sortOrder.value)) {
    merged.sort_order = sortOrder.value;
  }

  let becameDone = false;
  const status = pick(body, 'status', 'status');
  if (status.present) {
    merged.status = normalizeStatus(status.value);
    if (merged.status === 'done' && existing.status !== 'done') {
      merged.completed_at = nowIso();
      becameDone = true;
    } else if (merged.status !== 'done') {
      merged.completed_at = null;
    }
  }

  merged.updated_at = nowIso();
  getDb()
    .prepare(
      `UPDATE tasks SET
        title = @title, description = @description, module_id = @module_id, topic_id = @topic_id,
        priority = @priority, due_date = @due_date, estimated_minutes = @estimated_minutes,
        actual_minutes = @actual_minutes, status = @status, tags = @tags, notes = @notes,
        recurrence = @recurrence, recurrence_config = @recurrence_config,
        important = @important, urgent = @urgent, completed_at = @completed_at,
        sort_order = @sort_order, updated_at = @updated_at
      WHERE id = @id`,
    )
    .run(merged);

  let nextTask: TaskDTO | null = null;
  if (becameDone) nextTask = handleTaskCompleted(id, merged);
  return { task: getTask(id), nextTask };
}

export function toggleTask(id: string): { task: TaskDTO; nextTask: TaskDTO | null } {
  const row = getRow(id);
  if (!row) throw notFound('Aufgabe nicht gefunden.');
  if (row.status === 'done') {
    return updateTask(id, { status: 'open' });
  }
  return updateTask(id, { status: 'done' });
}

export function deleteTask(id: string): void {
  const result = getDb().prepare('DELETE FROM tasks WHERE id = ?').run(id);
  if (result.changes === 0) throw notFound('Aufgabe nicht gefunden.');
}

function normalizeSubtaskTitle(value: unknown): string {
  const title = String(value ?? '').trim();
  if (!title) throw badRequest('Bitte gib einen Titel für die Unteraufgabe ein.');
  if (title.length > 300) throw badRequest('Der Titel der Unteraufgabe darf höchstens 300 Zeichen lang sein.');
  return title;
}

function subtaskRow(id: string): SubtaskRow | undefined {
  return getDb().prepare('SELECT * FROM subtasks WHERE id = ?').get(id) as SubtaskRow | undefined;
}

export function addSubtask(taskId: string, input: unknown): SubtaskDTO {
  const body = asObject(input);
  if (!getRow(taskId)) throw notFound('Aufgabe nicht gefunden.');
  const title = normalizeSubtaskTitle(body.title);
  const estimatedMinutes = normalizeMinutes(
    pick(body, 'estimatedMinutes', 'estimated_minutes').value,
    0,
    'Geschätzte Zeit der Unteraufgabe',
  );
  const id = crypto.randomUUID();
  getDb()
    .prepare('INSERT INTO subtasks (id, task_id, title, done, estimated_minutes, created_at) VALUES (?, ?, ?, 0, ?, ?)')
    .run(id, taskId, title, estimatedMinutes, nowIso());
  getDb().prepare('UPDATE tasks SET updated_at = ? WHERE id = ?').run(nowIso(), taskId);
  return subtaskDto(subtaskRow(id) as SubtaskRow);
}

export function updateSubtask(id: string, input: unknown): SubtaskDTO {
  const body = asObject(input);
  const existing = subtaskRow(id);
  if (!existing) throw notFound('Unteraufgabe nicht gefunden.');
  const merged: SubtaskRow = { ...existing };
  const title = pick(body, 'title', 'title');
  if (title.present) merged.title = normalizeSubtaskTitle(title.value);
  const done = pick(body, 'done', 'done');
  if (done.present) merged.done = normalizeBoolean(done.value, Boolean(merged.done)) ? 1 : 0;
  const estimated = pick(body, 'estimatedMinutes', 'estimated_minutes');
  if (estimated.present) merged.estimated_minutes = normalizeMinutes(estimated.value, merged.estimated_minutes, 'Geschätzte Zeit der Unteraufgabe');
  getDb()
    .prepare('UPDATE subtasks SET title = ?, done = ?, estimated_minutes = ? WHERE id = ?')
    .run(merged.title, merged.done, merged.estimated_minutes, id);
  getDb().prepare('UPDATE tasks SET updated_at = ? WHERE id = ?').run(nowIso(), merged.task_id);
  return subtaskDto(subtaskRow(id) as SubtaskRow);
}

export function deleteSubtask(id: string): void {
  const existing = subtaskRow(id);
  if (!existing) throw notFound('Unteraufgabe nicht gefunden.');
  getDb().prepare('DELETE FROM subtasks WHERE id = ?').run(id);
  getDb().prepare('UPDATE tasks SET updated_at = ? WHERE id = ?').run(nowIso(), existing.task_id);
}

export function getTaskMeta(): {
  modules: { id: string; name: string; color: string }[];
  topics: { id: string; moduleId: string | null; name: string }[];
} {
  const db = getDb();
  const modules = db
    .prepare('SELECT id, name, color FROM modules WHERE archived = 0 ORDER BY name COLLATE NOCASE')
    .all() as { id: string; name: string; color: string }[];
  const topics = (
    db
      .prepare('SELECT id, module_id, name FROM topics ORDER BY name COLLATE NOCASE LIMIT 2000')
      .all() as { id: string; module_id: string | null; name: string }[]
  ).map((t) => ({ id: t.id, moduleId: t.module_id, name: t.name }));
  return { modules, topics };
}
