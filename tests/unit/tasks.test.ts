import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initDb, closeDb, getDb } from '../../server/db';
import taskRoutes from '../../server/routes/tasks';

let app: FastifyInstance;
let tempDir: string;
const moduleId = 'mod-math';

beforeEach(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'focusflow-tasks-'));
  initDb({ dataDir: tempDir });
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO modules (id, name, color, icon, description, ects, difficulty, priority, target_minutes, knowledge, archived, created_at, updated_at)
       VALUES (?, 'Mathematik', '#818CF8', 'BookOpen', '', 6, 5, 3, 0, 0, 0, ?, ?)`,
    )
    .run(moduleId, now, now);
  app = Fastify();
  await app.register(taskRoutes, { prefix: '/api' });
  await app.ready();
});

afterEach(async () => {
  await app.close();
  closeDb();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function inDays(days: number, hour = 12): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

async function createTask(payload: Record<string, unknown>) {
  const res = await app.inject({ method: 'POST', url: '/api/tasks', payload });
  expect(res.statusCode).toBe(201);
  return res.json().task;
}

async function listTitles(query: string): Promise<string[]> {
  const res = await app.inject({ method: 'GET', url: `/api/tasks?${query}` });
  expect(res.statusCode).toBe(200);
  return (res.json().tasks as { title: string }[]).map((t) => t.title);
}

describe('Aufgaben-API', () => {
  it('legt Aufgaben an, liest sie mit Unteraufgaben und aktualisiert sie', async () => {
    const task = await createTask({
      title: 'Lineare Algebra wiederholen',
      moduleId,
      priority: 'high',
      dueDate: inDays(0, 23),
      estimatedMinutes: 90,
      tags: ['Klausur', 'Beweise', 'klausur'],
      notes: 'Kapitel 3 bis 5',
      important: true,
      urgent: true,
    });
    expect(task.title).toBe('Lineare Algebra wiederholen');
    expect(task.tags).toEqual(['Klausur', 'Beweise']);
    expect(task.important).toBe(true);
    expect(task.urgent).toBe(true);
    expect(task.subtasks).toEqual([]);

    const subRes = await app.inject({
      method: 'POST',
      url: `/api/tasks/${task.id}/subtasks`,
      payload: { title: 'Aufgabenblatt 4', estimatedMinutes: 30 },
    });
    expect(subRes.statusCode).toBe(201);
    const subtask = subRes.json().subtask;

    const patched = await app.inject({
      method: 'PATCH',
      url: `/api/tasks/subtasks/${subtask.id}`,
      payload: { done: true },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json().subtask.done).toBe(true);

    const detail = await app.inject({ method: 'GET', url: `/api/tasks/${task.id}` });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().task.subtasks).toHaveLength(1);
    expect(detail.json().task.subtasks[0].done).toBe(true);

    const update = await app.inject({
      method: 'PATCH',
      url: `/api/tasks/${task.id}`,
      payload: { status: 'in_progress', urgent: false, estimatedMinutes: 120 },
    });
    expect(update.statusCode).toBe(200);
    expect(update.json().task.status).toBe('in_progress');
    expect(update.json().task.urgent).toBe(false);
    expect(update.json().task.estimatedMinutes).toBe(120);
  });

  it('validiert fehlerhafte Eingaben mit deutschen Meldungen', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/tasks', payload: { title: '   ' } });
    expect(res.statusCode).toBe(400);
    expect(String(res.json().message ?? res.json().error)).toContain('Titel');

    const priority = await app.inject({
      method: 'POST',
      url: '/api/tasks',
      payload: { title: 'Test', priority: 'extrem' },
    });
    expect(priority.statusCode).toBe(400);

    const due = await app.inject({
      method: 'POST',
      url: '/api/tasks',
      payload: { title: 'Test', dueDate: 'kein-datum' },
    });
    expect(due.statusCode).toBe(400);
  });

  it('filtert nach Ansichten, Fach, Priorität und Suche', async () => {
    const overdue = await createTask({ title: 'Überfällig', dueDate: inDays(-2), priority: 'urgent' });
    await createTask({ title: 'Heute', dueDate: inDays(0, 23), priority: 'low' });
    const tomorrow = await createTask({ title: 'Morgen', dueDate: inDays(1), priority: 'medium', moduleId });
    const later = await createTask({ title: 'Später', dueDate: inDays(20), priority: 'high' });
    await createTask({ title: 'Ohne Datum', priority: 'low' });
    const done = await createTask({ title: 'Fertig', status: 'done' });

    expect((await listTitles('view=today')).sort()).toEqual(['Heute', 'Überfällig']);
    expect(await listTitles('view=tomorrow')).toEqual(['Morgen']);
    expect(await listTitles('view=overdue')).toEqual(['Überfällig']);
    const week = await listTitles('view=week');
    expect(week).toContain('Heute');
    expect(week).toContain('Morgen');
    expect(week).not.toContain('Später');
    expect(week).not.toContain('Fertig');
    expect(await listTitles('view=completed')).toEqual(['Fertig']);
    expect(await listTitles(`moduleId=${moduleId}`)).toEqual(['Morgen']);
    expect(await listTitles('priority=high')).toEqual(['Später']);
    const searchRes = await app.inject({ method: 'GET', url: '/api/tasks?search=%C3%9Cberf%C3%A4ll' });
    expect(searchRes.statusCode).toBe(200);
    expect((searchRes.json().tasks as { id: string }[]).map((t) => t.id)).toEqual([overdue.id]);
    expect(tomorrow.moduleId).toBe(moduleId);
    expect(later.priority).toBe('high');
    expect(done.status).toBe('done');
  });

  it('vergibt XP idempotent und erzeugt bei Wiederholungen genau eine Folgeaufgabe', async () => {
    const task = await createTask({
      title: 'Wöchentliches Übungsblatt',
      dueDate: inDays(-1),
      recurrence: 'weekly',
      estimatedMinutes: 60,
    });
    await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/subtasks`, payload: { title: 'Aufgabe 1' } });

    const first = await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/toggle` });
    expect(first.statusCode).toBe(200);
    const firstBody = first.json();
    expect(firstBody.task.status).toBe('done');
    expect(firstBody.task.completedAt).toBeTruthy();
    expect(firstBody.nextTask).toBeTruthy();
    expect(firstBody.nextTask.id).not.toBe(task.id);
    expect(firstBody.nextTask.recurrenceParentId).toBe(task.id);
    expect(firstBody.nextTask.status).toBe('open');
    expect(Date.parse(firstBody.nextTask.dueDate)).toBeGreaterThan(Date.now());
    expect(firstBody.nextTask.subtasks).toHaveLength(1);
    expect(firstBody.nextTask.subtasks[0].done).toBe(false);

    // Erneutes Abschließen darf weder XP noch Folgeaufgabe duplizieren.
    await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/toggle` });
    const second = await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/toggle` });
    expect(second.json().task.status).toBe('done');
    expect(second.json().nextTask.id).toBe(firstBody.nextTask.id);

    const children = getDb().prepare('SELECT id FROM tasks WHERE recurrence_parent_id = ?').all(task.id);
    expect(children).toHaveLength(1);
    const xpRows = getDb().prepare("SELECT * FROM xp_events WHERE source_type = 'task' AND source_id = ?").all(task.id);
    expect(xpRows).toHaveLength(1);
  });

  it('setzt Eisenhower-Felder und löscht Aufgaben samt Unteraufgaben', async () => {
    const task = await createTask({ title: 'Priorisieren', important: false, urgent: false });
    const moved = await app.inject({
      method: 'PATCH',
      url: `/api/tasks/${task.id}`,
      payload: { important: true, urgent: true },
    });
    expect(moved.json().task.important).toBe(true);
    expect(moved.json().task.urgent).toBe(true);

    await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/subtasks`, payload: { title: 'Teil A' } });
    const del = await app.inject({ method: 'DELETE', url: `/api/tasks/${task.id}` });
    expect(del.statusCode).toBe(200);
    expect(getDb().prepare('SELECT COUNT(*) AS c FROM subtasks WHERE task_id = ?').get(task.id)).toEqual({ c: 0 });
    const missing = await app.inject({ method: 'GET', url: `/api/tasks/${task.id}` });
    expect(missing.statusCode).toBe(404);
  });
});
