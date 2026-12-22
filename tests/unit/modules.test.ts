import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeDb, getDb, initDb } from '../../server/db';
import { HttpError } from '../../server/lib/errors';
import moduleRoutes from '../../server/routes/modules';

let app: FastifyInstance;
let tempDir: string;

beforeEach(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'focusflow-modules-'));
  initDb({ dataDir: tempDir });
  app = Fastify();
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.status).send({ error: error.message, code: error.code });
    }
    return reply.code(500).send({ error: 'Interner Testfehler.', detail: error instanceof Error ? error.message : String(error) });
  });
  await app.register(moduleRoutes, { prefix: '/api' });
  await app.ready();
});

afterEach(async () => {
  await app.close();
  closeDb();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

async function createSemester(payload: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/semesters',
    payload: {
      name: 'Wintersemester 2026/27',
      startDate: '2026-10-01',
      endDate: '2027-03-31',
      examStart: '2027-02-01',
      examEnd: '2027-03-15',
      ...payload,
    },
  });
  return res;
}

async function createModule(semesterId: string, payload: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/modules',
    payload: {
      name: 'Datenbanksysteme',
      semesterId,
      color: '#FBBF24',
      icon: 'Database',
      description: 'SQL, Normalformen und Transaktionen.',
      ects: 6,
      difficulty: 7,
      priority: 4,
      targetMinutes: 3000,
      knowledge: 20,
      ...payload,
    },
  });
  return res;
}

describe('Semester- und Modul-API', () => {
  it('legt Semester und Module an, berechnet Statistiken und liefert Details', async () => {
    const semesterRes = await createSemester();
    expect(semesterRes.statusCode).toBe(201);
    const semester = semesterRes.json().semester;
    expect(semester.start_date).toBe('2026-10-01');
    expect(semester.exam_end).toBe('2027-03-15');

    const moduleRes = await createModule(semester.id);
    expect(moduleRes.statusCode).toBe(201);
    const module = moduleRes.json().module;
    expect(module.name).toBe('Datenbanksysteme');
    expect(module.semester_id).toBe(semester.id);

    const topicRes = await app.inject({
      method: 'POST',
      url: '/api/topics',
      payload: { moduleId: module.id, name: 'SQL & Integritätsbedingungen', difficulty: 6, estimatedMinutes: 90 },
    });
    expect(topicRes.statusCode).toBe(201);
    const topic = topicRes.json().topic;
    const updatedTopic = await app.inject({
      method: 'PATCH',
      url: `/api/topics/${topic.id}`,
      payload: { status: 'erledigt', knowledge: 100 },
    });
    expect(updatedTopic.statusCode).toBe(200);
    expect(updatedTopic.json().topic.status).toBe('erledigt');

    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO sessions (id, mode, status, module_id, focus_seconds, started_at, created_at, updated_at)
       VALUES ('session-1', 'pomodoro', 'completed', ?, 7200, ?, ?, ?)`,
    ).run(module.id, now, now, now);
    db.prepare(
      `INSERT INTO tasks (id, title, module_id, status, created_at, updated_at)
       VALUES ('task-1', 'Übungsblatt 4', ?, 'done', ?, ?)`,
    ).run(module.id, now, now);
    db.prepare(
      `INSERT INTO exams (id, module_id, name, date, created_at, updated_at)
       VALUES ('exam-1', ?, 'Datenbanken Klausur', '2027-02-10', ?, ?)`,
    ).run(module.id, now, now);

    const list = await app.inject({ method: 'GET', url: '/api/modules' });
    expect(list.statusCode).toBe(200);
    expect(list.json().semesters).toHaveLength(1);
    const listedModule = (list.json().modules as Record<string, unknown>[]).find((entry) => entry.id === module.id) as {
      stats: Record<string, number>;
    };
    expect(listedModule.stats.investedMinutes).toBe(120);
    expect(listedModule.stats.sessionsCount).toBe(1);
    expect(listedModule.stats.topicCount).toBe(1);
    expect(listedModule.stats.topicsDone).toBe(1);
    expect(listedModule.stats.taskCount).toBe(1);
    expect(listedModule.stats.tasksDone).toBe(1);
    expect(listedModule.stats.examCount).toBe(1);

    const detail = await app.inject({ method: 'GET', url: `/api/modules/${module.id}` });
    expect(detail.statusCode).toBe(200);
    const body = detail.json();
    expect(body.topics).toHaveLength(1);
    expect(body.exams[0].name).toBe('Datenbanken Klausur');
    expect(body.tasks[0].title).toBe('Übungsblatt 4');
    expect(Array.isArray(body.notes)).toBe(true);
    expect(Array.isArray(body.decks)).toBe(true);
  });

  it('archiviert Module verlustfrei und filtert sie standardmäßig aus', async () => {
    const semester = (await createSemester()).json().semester;
    const module = (await createModule(semester.id)).json().module;

    const archived = await app.inject({ method: 'PATCH', url: `/api/modules/${module.id}`, payload: { archived: true } });
    expect(archived.statusCode).toBe(200);
    expect(archived.json().module.archived).toBe(1);

    const defaultList = await app.inject({ method: 'GET', url: '/api/modules' });
    expect(defaultList.json().modules).toHaveLength(0);

    const archivedList = await app.inject({ method: 'GET', url: '/api/modules?includeArchived=true' });
    expect(archivedList.json().modules).toHaveLength(1);

    const reactivated = await app.inject({ method: 'PATCH', url: `/api/modules/${module.id}`, payload: { archived: false } });
    expect(reactivated.json().module.archived).toBe(0);
  });

  it('behält Module beim Löschen eines Semesters und entfernt Themen mit dem Modul', async () => {
    const semester = (await createSemester()).json().semester;
    const module = (await createModule(semester.id)).json().module;
    const topic = (
      await app.inject({ method: 'POST', url: '/api/topics', payload: { moduleId: module.id, name: 'Normalformen' } })
    ).json().topic;

    const deletedSemester = await app.inject({ method: 'DELETE', url: `/api/semesters/${semester.id}` });
    expect(deletedSemester.statusCode).toBe(200);
    const afterSemesterDelete = getDb().prepare('SELECT semester_id FROM modules WHERE id = ?').get(module.id) as {
      semester_id: string | null;
    };
    expect(afterSemesterDelete.semester_id).toBeNull();

    const deletedModule = await app.inject({ method: 'DELETE', url: `/api/modules/${module.id}` });
    expect(deletedModule.statusCode).toBe(200);
    expect(getDb().prepare('SELECT COUNT(*) AS c FROM topics WHERE id = ?').get(topic.id)).toEqual({ c: 0 });
    const missing = await app.inject({ method: 'GET', url: `/api/modules/${module.id}` });
    expect(missing.statusCode).toBe(404);
  });

  it('validiert Eingaben mit verständlichen deutschen Fehlern', async () => {
    const noName = await createSemester({ name: '   ' });
    expect(noName.statusCode).toBe(400);
    expect(noName.json().error).toContain('Name');

    const wrongOrder = await createSemester({ startDate: '2027-03-01', endDate: '2026-10-01' });
    expect(wrongOrder.statusCode).toBe(400);

    const impossibleDate = await createSemester({ startDate: '2026-02-31' });
    expect(impossibleDate.statusCode).toBe(400);
    expect(impossibleDate.json().error).toContain('Kalenderdatum');

    const semester = (await createSemester()).json().semester;
    const moduleNoName = await createModule(semester.id, { name: '' });
    expect(moduleNoName.statusCode).toBe(400);

    const invalidDifficulty = await createModule(semester.id, { name: 'Test', difficulty: 11 });
    expect(invalidDifficulty.statusCode).toBe(400);

    const unknownSemester = await createModule('does-not-exist');
    expect(unknownSemester.statusCode).toBe(400);

    const module = (await createModule(semester.id)).json().module;
    const invalidTopicStatus = await app.inject({
      method: 'POST',
      url: '/api/topics',
      payload: { moduleId: module.id, name: 'Test', status: 'unbekannt' },
    });
    expect(invalidTopicStatus.statusCode).toBe(400);

    const missingTopic = await app.inject({ method: 'PATCH', url: '/api/topics/unbekannt', payload: { status: 'lernen' } });
    expect(missingTopic.statusCode).toBe(404);
  });

  it('liefert alle elf Vorlagen und importiert sie idempotent mit Themen', async () => {
    const templates = await app.inject({ method: 'GET', url: '/api/modules/templates' });
    expect(templates.statusCode).toBe(200);
    expect(templates.json().templates).toHaveLength(11);
    expect(templates.json().templates.map((template: { name: string }) => template.name)).toContain('Algorithmen und Datenstrukturen');

    const first = await app.inject({ method: 'POST', url: '/api/modules/import-templates', payload: {} });
    expect(first.statusCode).toBe(201);
    const firstBody = first.json();
    expect(firstBody.imported).toBe(11);
    expect(firstBody.skipped).toBe(0);
    expect(firstBody.modules).toHaveLength(11);
    const topicCount = getDb().prepare('SELECT COUNT(*) AS c FROM topics').get() as { c: number };
    expect(topicCount.c).toBeGreaterThanOrEqual(44);

    const second = await app.inject({
      method: 'POST',
      url: '/api/modules/import-templates',
      payload: { semesterId: firstBody.semesterId },
    });
    expect(second.statusCode).toBe(201);
    expect(second.json().imported).toBe(0);
    expect(second.json().skipped).toBe(11);

    const selected = await app.inject({
      method: 'POST',
      url: '/api/modules/import-templates',
      payload: { names: ['Mathematik'], semesterName: 'Zweites Semester' },
    });
    expect(selected.statusCode).toBe(201);
    expect(selected.json().imported).toBe(1);
    expect(selected.json().modules[0].name).toBe('Mathematik');

    const invalidSelection = await app.inject({
      method: 'POST',
      url: '/api/modules/import-templates',
      payload: { names: ['Nicht vorhanden'] },
    });
    expect(invalidSelection.statusCode).toBe(400);
  });
});
