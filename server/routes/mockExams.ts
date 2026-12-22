import crypto from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { getDb } from '../db';
import { badRequest, notFound } from '../lib/errors';
import { nowIso, parseJsonArray, safeJson } from '../lib/time';

export interface GradeThreshold {
  grade: number;
  minPercent: number;
}

export interface TaskMark {
  no: number;
  maxPoints: number;
  earnedPoints: number | null;
  status: 'offen' | 'erledigt' | 'schwer';
  note: string;
}

export interface ErrorTopic {
  topic: string;
  errors: number;
  note: string;
}

const DEFAULT_GRADE_SCALE: GradeThreshold[] = [
  { grade: 1.0, minPercent: 92 },
  { grade: 1.3, minPercent: 85 },
  { grade: 1.7, minPercent: 80 },
  { grade: 2.0, minPercent: 75 },
  { grade: 2.3, minPercent: 70 },
  { grade: 2.7, minPercent: 65 },
  { grade: 3.0, minPercent: 60 },
  { grade: 3.3, minPercent: 55 },
  { grade: 3.7, minPercent: 50 },
  { grade: 4.0, minPercent: 45 },
  { grade: 5.0, minPercent: 0 },
];

interface MockExamRow {
  id: string;
  title: string;
  module_id: string | null;
  exam_id: string | null;
  pdf_file_id: string | null;
  solution_pdf_file_id: string | null;
  duration_minutes: number;
  started_at: string | null;
  completed_at: string | null;
  status: string;
  points: number | null;
  max_points: number | null;
  grade: number | null;
  grade_scale: string;
  time_warnings: string;
  task_marks: string;
  error_topics: string;
  notes: string;
  created_at: string;
  updated_at: string;
  pdf_name?: string | null;
  pdf_upload_id?: string | null;
  solution_pdf_upload_id?: string | null;
  module_name?: string | null;
  module_color?: string | null;
  exam_name?: string | null;
}

function clampNumber(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

function parseGradeScale(value: unknown): GradeThreshold[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? safeJson<unknown>(value, []) : [];
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      const obj = (item ?? {}) as Record<string, unknown>;
      const grade = Number(obj.grade);
      const minPercent = Number(obj.minPercent);
      if (!Number.isFinite(grade) || !Number.isFinite(minPercent)) return null;
      return {
        grade: Math.min(5, Math.max(1, Math.round(grade * 10) / 10)),
        minPercent: Math.min(100, Math.max(0, Math.round(minPercent * 10) / 10)),
      };
    })
    .filter((item): item is GradeThreshold => item !== null)
    .sort((a, b) => b.minPercent - a.minPercent);
}

function parseTaskMarks(value: unknown): TaskMark[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? safeJson<unknown>(value, []) : [];
  if (!Array.isArray(raw)) return [];
  return raw.map((item, index) => {
    const obj = (item ?? {}) as Record<string, unknown>;
    const rawStatus = String(obj.status ?? 'offen');
    const status: TaskMark['status'] = rawStatus === 'erledigt' || rawStatus === 'schwer' ? rawStatus : 'offen';
    const maxPoints = Math.max(0, Math.min(1000, Number(obj.maxPoints) || 0));
    const rawEarned = obj.earnedPoints;
    const earnedPoints =
      rawEarned === null || rawEarned === undefined || rawEarned === ''
        ? null
        : Math.min(maxPoints, Math.max(0, Number(rawEarned) || 0));
    return {
      no: Math.max(1, Math.round(Number(obj.no) || index + 1)),
      maxPoints: Math.round(maxPoints * 100) / 100,
      earnedPoints: earnedPoints === null ? null : Math.round(earnedPoints * 100) / 100,
      status,
      note: String(obj.note ?? '').slice(0, 1000),
    };
  });
}

function parseErrorTopics(value: unknown): ErrorTopic[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? safeJson<unknown>(value, []) : [];
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      const obj = (item ?? {}) as Record<string, unknown>;
      const topic = String(obj.topic ?? '').trim();
      if (!topic) return null;
      return {
        topic: topic.slice(0, 200),
        errors: Math.max(0, Math.min(999, Math.round(Number(obj.errors) || 0))),
        note: String(obj.note ?? '').slice(0, 1000),
      };
    })
    .filter((item): item is ErrorTopic => item !== null);
}

function parseWarnings(value: unknown): number[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? safeJson<unknown>(value, []) : [];
  if (!Array.isArray(raw)) return [10, 5];
  const list = raw
    .map((v) => Math.round(Number(v)))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 600);
  return Array.from(new Set(list)).sort((a, b) => b - a);
}

export function computeGrade(percent: number | null, scaleInput: unknown): number | null {
  if (percent === null || !Number.isFinite(percent)) return null;
  const scale = parseGradeScale(scaleInput);
  const thresholds = scale.length ? scale : DEFAULT_GRADE_SCALE;
  for (const threshold of thresholds) {
    if (percent >= threshold.minPercent) return threshold.grade;
  }
  return 5.0;
}

function computePointsFromTasks(tasks: TaskMark[]): { points: number; maxPoints: number } {
  let points = 0;
  let maxPoints = 0;
  for (const task of tasks) {
    maxPoints += task.maxPoints;
    if (task.earnedPoints !== null) points += task.earnedPoints;
  }
  return { points: Math.round(points * 100) / 100, maxPoints: Math.round(maxPoints * 100) / 100 };
}

function formatMockExam(row: MockExamRow) {
  return {
    id: row.id,
    title: row.title,
    moduleId: row.module_id,
    examId: row.exam_id,
    pdfFileId: row.pdf_file_id,
    solutionPdfFileId: row.solution_pdf_file_id ?? null,
    durationMinutes: row.duration_minutes,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    status: row.status,
    points: row.points,
    maxPoints: row.max_points,
    grade: row.grade,
    gradeScale: parseGradeScale(row.grade_scale),
    timeWarnings: parseWarnings(row.time_warnings),
    taskMarks: parseTaskMarks(row.task_marks),
    errorTopics: parseErrorTopics(row.error_topics),
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    pdfName: row.pdf_name ?? null,
    pdfUploadId: row.pdf_upload_id ?? null,
    solutionPdfUploadId: row.solution_pdf_upload_id ?? null,
    moduleName: row.module_name ?? null,
    moduleColor: row.module_color ?? null,
    examName: row.exam_name ?? null,
  };
}

const SELECT_MOCK = `
  SELECT me.*, pf.name AS pdf_name, pf.upload_id AS pdf_upload_id,
         spf.upload_id AS solution_pdf_upload_id,
         m.name AS module_name, m.color AS module_color, e.name AS exam_name
  FROM mock_exams me
  LEFT JOIN pdf_files pf ON pf.id = me.pdf_file_id
  LEFT JOIN pdf_files spf ON spf.id = me.solution_pdf_file_id
  LEFT JOIN modules m ON m.id = me.module_id
  LEFT JOIN exams e ON e.id = me.exam_id
`;

function getMockRow(id: string): MockExamRow | undefined {
  return getDb().prepare(`${SELECT_MOCK} WHERE me.id = ?`).get(id) as MockExamRow | undefined;
}

function assertPdfExists(pdfId: string | null, label: string): void {
  if (!pdfId) return;
  const found = getDb().prepare('SELECT id FROM pdf_files WHERE id = ?').get(pdfId);
  if (!found) throw badRequest(`${label} wurde nicht gefunden. Bitte lade die PDF erneut hoch.`);
}

function defaultTaskMarks(): TaskMark[] {
  return [{ no: 1, maxPoints: 10, earnedPoints: null, status: 'offen', note: '' }];
}

function normalizeMockInput(input: Record<string, unknown>, existing?: MockExamRow) {
  const title = input.title !== undefined ? String(input.title).trim() : existing?.title ?? '';
  if (!title) throw badRequest('Bitte gib einen Titel für die Probeklausur ein.');
  if (title.length > 160) throw badRequest('Der Titel ist zu lang (maximal 160 Zeichen).');
  const durationRaw = input.durationMinutes !== undefined ? Number(input.durationMinutes) : existing?.duration_minutes ?? 90;
  if (!Number.isFinite(durationRaw) || durationRaw < 5 || durationRaw > 600) {
    throw badRequest('Die Dauer muss zwischen 5 und 600 Minuten liegen.');
  }
  const durationMinutes = Math.round(durationRaw);
  const moduleId =
    input.moduleId !== undefined ? (input.moduleId ? String(input.moduleId) : null) : existing?.module_id ?? null;
  const examId = input.examId !== undefined ? (input.examId ? String(input.examId) : null) : existing?.exam_id ?? null;
  const pdfFileId =
    input.pdfFileId !== undefined ? (input.pdfFileId ? String(input.pdfFileId) : null) : existing?.pdf_file_id ?? null;
  const solutionPdfFileId =
    input.solutionPdfFileId !== undefined
      ? input.solutionPdfFileId
        ? String(input.solutionPdfFileId)
        : null
      : existing?.solution_pdf_file_id ?? null;
  assertPdfExists(pdfFileId, 'Die Klausur-PDF');
  assertPdfExists(solutionPdfFileId, 'Die Musterlösungs-PDF');
  const gradeScale =
    input.gradeScale !== undefined ? parseGradeScale(input.gradeScale) : parseGradeScale(existing?.grade_scale ?? []);
  const timeWarnings =
    input.timeWarnings !== undefined ? parseWarnings(input.timeWarnings) : parseWarnings(existing?.time_warnings ?? [10, 5]);
  const taskMarks =
    input.taskMarks !== undefined ? parseTaskMarks(input.taskMarks) : existing ? parseTaskMarks(existing.task_marks) : defaultTaskMarks();
  const errorTopics =
    input.errorTopics !== undefined ? parseErrorTopics(input.errorTopics) : parseErrorTopics(existing?.error_topics ?? []);
  const notes = input.notes !== undefined ? String(input.notes).slice(0, 10000) : existing?.notes ?? '';
  return {
    title,
    module_id: moduleId,
    exam_id: examId,
    pdf_file_id: pdfFileId,
    solution_pdf_file_id: solutionPdfFileId,
    duration_minutes: durationMinutes,
    grade_scale: JSON.stringify(gradeScale.length ? gradeScale : DEFAULT_GRADE_SCALE),
    time_warnings: JSON.stringify(timeWarnings),
    task_marks: JSON.stringify(taskMarks),
    error_topics: JSON.stringify(errorTopics),
    notes,
  };
}

const mockExamRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/mock-exams', async () => {
    const rows = getDb().prepare(`${SELECT_MOCK} ORDER BY COALESCE(me.completed_at, me.started_at, me.created_at) DESC`).all() as MockExamRow[];
    return { mockExams: rows.map(formatMockExam) };
  });

  fastify.get('/mock-exams/:id', async (request) => {
    const { id } = request.params as { id: string };
    const row = getMockRow(id);
    if (!row) throw notFound('Probeklausur nicht gefunden.');
    return { mockExam: formatMockExam(row) };
  });

  fastify.post('/mock-exams', async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const data = normalizeMockInput(body);
    const db = getDb();
    const id = crypto.randomUUID();
    const now = nowIso();
    db.prepare(
      `INSERT INTO mock_exams (
        id, title, module_id, exam_id, pdf_file_id, solution_pdf_file_id, duration_minutes,
        started_at, completed_at, status, points, max_points, grade, grade_scale,
        time_warnings, task_marks, error_topics, notes, created_at, updated_at
      ) VALUES (
        @id, @title, @module_id, @exam_id, @pdf_file_id, @solution_pdf_file_id, @duration_minutes,
        NULL, NULL, 'planned', NULL, NULL, NULL, @grade_scale,
        @time_warnings, @task_marks, @error_topics, @notes, @created_at, @updated_at
      )`,
    ).run({ id, ...data, created_at: now, updated_at: now });
    return reply.code(201).send({ mockExam: formatMockExam(getMockRow(id) as MockExamRow) });
  });

  fastify.patch('/mock-exams/:id', async (request) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const existing = getMockRow(id);
    if (!existing) throw notFound('Probeklausur nicht gefunden.');
    const body = (request.body ?? {}) as Record<string, unknown>;
    const data = normalizeMockInput(body, existing);
    const now = nowIso();

    let points = existing.points;
    if (body.points !== undefined) {
      points = clampNumber(body.points, 0, 100000);
    }
    let maxPoints = existing.max_points;
    if (body.maxPoints !== undefined) {
      maxPoints = clampNumber(body.maxPoints, 0, 100000);
    }
    if (body.points === undefined && body.maxPoints === undefined && body.taskMarks !== undefined) {
      const computed = computePointsFromTasks(parseTaskMarks(data.task_marks));
      points = computed.points;
      maxPoints = computed.maxPoints || null;
    }
    if (points !== null && maxPoints !== null && points > maxPoints && body.points === undefined) {
      points = maxPoints;
    }
    let grade = existing.grade;
    if (body.grade !== undefined) grade = clampNumber(body.grade, 1, 5);
    if (points !== null && maxPoints !== null && maxPoints > 0) {
      const percent = (points / maxPoints) * 100;
      grade = computeGrade(percent, data.grade_scale);
    } else if (body.points !== undefined || body.maxPoints !== undefined) {
      grade = null;
    }

    db.prepare(
      `UPDATE mock_exams SET
        title = @title, module_id = @module_id, exam_id = @exam_id, pdf_file_id = @pdf_file_id,
        solution_pdf_file_id = @solution_pdf_file_id, duration_minutes = @duration_minutes,
        points = @points, max_points = @max_points, grade = @grade, grade_scale = @grade_scale,
        time_warnings = @time_warnings, task_marks = @task_marks, error_topics = @error_topics,
        notes = @notes, updated_at = @updated_at
       WHERE id = @id`,
    ).run({
      id,
      ...data,
      points,
      max_points: maxPoints,
      grade,
      updated_at: now,
    });
    return { mockExam: formatMockExam(getMockRow(id) as MockExamRow) };
  });

  fastify.delete('/mock-exams/:id', async (request) => {
    const { id } = request.params as { id: string };
    const result = getDb().prepare('DELETE FROM mock_exams WHERE id = ?').run(id);
    if (result.changes === 0) throw notFound('Probeklausur nicht gefunden.');
    return { ok: true };
  });

  fastify.post('/mock-exams/:id/start', async (request) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const existing = getMockRow(id);
    if (!existing) throw notFound('Probeklausur nicht gefunden.');
    if (existing.status === 'completed') throw badRequest('Diese Probeklausur ist bereits abgeschlossen. Erstelle eine Wiederholung.');
    const otherRunning = db.prepare("SELECT id, title FROM mock_exams WHERE status = 'running' AND id != ? LIMIT 1").get(id) as
      | { id: string; title: string }
      | undefined;
    if (otherRunning && existing.status === 'planned') {
      throw badRequest(`Es läuft bereits eine andere Probeklausur („${otherRunning.title}“). Setze sie fort oder gib sie zuerst ab.`);
    }
    const now = nowIso();
    if (existing.status !== 'running') {
      db.prepare("UPDATE mock_exams SET status = 'running', started_at = ?, updated_at = ? WHERE id = ?").run(now, now, id);
    } else if (!existing.started_at) {
      db.prepare('UPDATE mock_exams SET started_at = ?, updated_at = ? WHERE id = ?').run(now, now, id);
    }
    return { mockExam: formatMockExam(getMockRow(id) as MockExamRow) };
  });

  fastify.post('/mock-exams/:id/finish', async (request) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const existing = getMockRow(id);
    if (!existing) throw notFound('Probeklausur nicht gefunden.');
    const body = (request.body ?? {}) as Record<string, unknown>;
    const data = normalizeMockInput(body, existing);
    const taskMarks = parseTaskMarks(data.task_marks);
    const errorTopics = parseErrorTopics(data.error_topics);
    const computed = computePointsFromTasks(taskMarks);

    let points: number | null;
    if (body.points !== undefined) {
      points = clampNumber(body.points, 0, 100000);
    } else {
      points = computed.maxPoints > 0 || taskMarks.length > 0 ? computed.points : existing.points;
    }
    let maxPoints: number | null;
    if (body.maxPoints !== undefined) {
      maxPoints = clampNumber(body.maxPoints, 0, 100000);
    } else {
      maxPoints = computed.maxPoints > 0 || taskMarks.length > 0 ? computed.maxPoints : existing.max_points;
    }
    if (points !== null && maxPoints !== null && maxPoints > 0 && points > maxPoints) {
      points = maxPoints;
    }
    const percent = points !== null && maxPoints !== null && maxPoints > 0 ? (points / maxPoints) * 100 : null;
    const grade = computeGrade(percent, data.grade_scale);
    const now = nowIso();
    db.prepare(
      `UPDATE mock_exams SET
        title = @title, module_id = @module_id, exam_id = @exam_id, pdf_file_id = @pdf_file_id,
        solution_pdf_file_id = @solution_pdf_file_id, duration_minutes = @duration_minutes,
        status = 'completed', completed_at = @completed_at, points = @points, max_points = @max_points,
        grade = @grade, grade_scale = @grade_scale, time_warnings = @time_warnings,
        task_marks = @task_marks, error_topics = @error_topics, notes = @notes, updated_at = @updated_at
       WHERE id = @id`,
    ).run({
      id,
      ...data,
      completed_at: now,
      points,
      max_points: maxPoints,
      grade,
      updated_at: now,
    });
    return { mockExam: formatMockExam(getMockRow(id) as MockExamRow) };
  });

  fastify.post('/mock-exams/:id/convert', async (request) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const existing = getMockRow(id);
    if (!existing) throw notFound('Probeklausur nicht gefunden.');
    const body = (request.body ?? {}) as {
      tasks?: { title?: string; moduleId?: string | null; estimatedMinutes?: number }[];
      cards?: { front?: string; back?: string; deckId?: string | null }[];
    };
    const tasksInput = Array.isArray(body.tasks) ? body.tasks : [];
    const cardsInput = Array.isArray(body.cards) ? body.cards : [];
    const now = nowIso();
    const createdTasks: { id: string; title: string }[] = [];
    const createdCards: { id: string; front: string }[] = [];

    const insertTask = (title: string, moduleId: string | null, estimatedMinutes: number) => {
      const taskId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO tasks (
          id, title, description, module_id, topic_id, priority, due_date, estimated_minutes,
          actual_minutes, status, tags, notes, recurrence, recurrence_config, important, urgent,
          completed_at, sort_order, created_at, updated_at
        ) VALUES (?, ?, '', ?, NULL, 'medium', NULL, ?, 0, 'open', '["Probeklausur"]', '', 'none', '{}', 0, 0, NULL, 0, ?, ?)`,
      ).run(taskId, title, moduleId, estimatedMinutes, now, now);
      createdTasks.push({ id: taskId, title });
    };

    const findOrCreateDeck = (): string => {
      const name = `Probeklausur: ${existing.title}`.slice(0, 120);
      const found = db.prepare('SELECT id FROM flashcard_decks WHERE name = ? LIMIT 1').get(name) as { id: string } | undefined;
      if (found) return found.id;
      const deckId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO flashcard_decks (id, name, parent_id, module_id, description, color, created_at, updated_at)
         VALUES (?, ?, NULL, ?, ?, '#818CF8', ?, ?)`,
      ).run(deckId, name, existing.module_id, `Karten aus der Probeklausur „${existing.title}“`, now, now);
      return deckId;
    };

    let defaultDeckId: string | null = null;
    const insertCard = (front: string, back: string, deckIdInput?: string | null) => {
      let deckId = deckIdInput || null;
      if (deckId) {
        const exists = db.prepare('SELECT id FROM flashcard_decks WHERE id = ?').get(deckId);
        if (!exists) deckId = null;
      }
      if (!deckId) {
        if (!defaultDeckId) defaultDeckId = findOrCreateDeck();
        deckId = defaultDeckId;
      }
      const cardId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO flashcards (
          id, deck_id, front, back, type, tags, image_url, suspended, due, stability, difficulty,
          elapsed_days, scheduled_days, reps, lapses, learning_steps, state, last_review, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'basic', '[]', '', 0, ?, 0, 0, 0, 0, 0, 0, 0, 0, NULL, ?, ?)`,
      ).run(cardId, deckId, front, back, now, now, now);
      createdCards.push({ id: cardId, front });
    };

    const run = db.transaction(() => {
      for (const item of tasksInput.slice(0, 200)) {
        const title = String(item.title ?? '').trim().slice(0, 300);
        if (!title) continue;
        let moduleId = item.moduleId !== undefined ? item.moduleId || null : existing.module_id;
        if (moduleId) {
          const found = db.prepare('SELECT id FROM modules WHERE id = ?').get(moduleId);
          if (!found) moduleId = null;
        }
        const estimate = Math.min(600, Math.max(5, Math.round(Number(item.estimatedMinutes) || 25)));
        insertTask(title, moduleId, estimate);
      }
      for (const item of cardsInput.slice(0, 500)) {
        const front = String(item.front ?? '').trim().slice(0, 5000);
        const back = String(item.back ?? '').trim().slice(0, 5000);
        if (!front || !back) continue;
        insertCard(front, back, item.deckId ?? null);
      }
    });
    run();

    return { createdTasks, createdCards };
  });

  // Export für Tests und andere Module
  void parseJsonArray;
};

export default mockExamRoutes;
