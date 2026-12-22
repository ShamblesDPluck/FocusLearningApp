import type { FastifyPluginAsync } from 'fastify';
import {
  addLap,
  addSessionNote,
  claimSession,
  createTemplate,
  deleteSession,
  deleteTemplate,
  extendTimer,
  finishTimer,
  listRecentSessions,
  listTemplates,
  markDistraction,
  nextPhase,
  pauseTimer,
  readCurrent,
  resolveGap,
  resumeTimer,
  saveJournal,
  startSession,
  switchFlowPhase,
  switchTask,
  syncActive,
  type StartSessionInput,
} from '../services/timer';
import { badRequest } from '../lib/errors';
import { getDb } from '../db';

function tokenFromBody(body: unknown): string {
  const token = (body as { ownerToken?: unknown } | null)?.ownerToken;
  return typeof token === 'string' ? token : '';
}

const timerRoutes: FastifyPluginAsync = async (fastify) => {
  /** Minimale Auswahllisten für die Fokus-Seite (Module, offene Aufgaben, Themen). */
  fastify.get('/timer/context', async (request) => {
    const db = getDb();
    const moduleId = (request.query as { moduleId?: string }).moduleId;
    const modules = db
      .prepare('SELECT id, name, color, icon FROM modules WHERE archived = 0 ORDER BY name COLLATE NOCASE')
      .all();
    const tasks = db
      .prepare(
        "SELECT id, title, module_id, topic_id, due_date, status, estimated_minutes FROM tasks WHERE status != 'done' ORDER BY CASE WHEN due_date IS NULL THEN 1 ELSE 0 END, due_date ASC, created_at DESC LIMIT 300",
      )
      .all();
    const topics = moduleId
      ? db.prepare('SELECT id, module_id, exam_id, name FROM topics WHERE module_id = ? ORDER BY name COLLATE NOCASE').all(moduleId)
      : db.prepare('SELECT id, module_id, exam_id, name FROM topics ORDER BY name COLLATE NOCASE LIMIT 500').all();
    return { modules, tasks, topics };
  });

  fastify.get('/timer/current', async (request) => {
    const token = (request.query as { token?: string }).token;
    return { session: readCurrent(token) };
  });

  fastify.get('/timer/recent', async (request) => {
    const query = request.query as { limit?: string; includeCancelled?: string };
    return {
      sessions: listRecentSessions(Number(query.limit ?? 10), query.includeCancelled === 'true'),
    };
  });

  fastify.post('/timer/start', async (request, reply) => {
    const body = (request.body ?? {}) as StartSessionInput;
    const session = startSession(body);
    return reply.code(201).send({ session });
  });

  fastify.post('/timer/sync', async (request) => {
    const session = syncActive(tokenFromBody(request.body));
    return { session };
  });

  fastify.post('/timer/pause', async (request) => {
    return { session: pauseTimer(tokenFromBody(request.body)) };
  });

  fastify.post('/timer/resume', async (request) => {
    return { session: resumeTimer(tokenFromBody(request.body)) };
  });

  fastify.post('/timer/next-phase', async (request) => {
    return { session: nextPhase(tokenFromBody(request.body)) };
  });

  fastify.post('/timer/flow-phase', async (request) => {
    const body = (request.body ?? {}) as { ownerToken?: string; phase?: 'focus' | 'break' };
    if (body.phase !== 'focus' && body.phase !== 'break') throw badRequest('Ungültige Phase.');
    return { session: switchFlowPhase(tokenFromBody(body), body.phase) };
  });

  fastify.post('/timer/extend', async (request) => {
    const body = (request.body ?? {}) as { ownerToken?: string; seconds?: number };
    return { session: extendTimer(tokenFromBody(body), Number(body.seconds)) };
  });

  fastify.post('/timer/finish', async (request) => {
    const body = (request.body ?? {}) as { ownerToken?: string; action?: 'complete' | 'cancel' };
    const action = body.action === 'cancel' ? 'cancel' : 'complete';
    return { session: finishTimer(tokenFromBody(body), action) };
  });

  fastify.post('/timer/resolve-gap', async (request) => {
    const body = (request.body ?? {}) as { ownerToken?: string; accept?: boolean };
    return { session: resolveGap(tokenFromBody(body), Boolean(body.accept)) };
  });

  fastify.post('/timer/claim', async (request) => {
    return { session: claimSession(tokenFromBody(request.body)) };
  });

  fastify.post('/timer/lap', async (request) => {
    const body = (request.body ?? {}) as { ownerToken?: string; label?: string };
    return { session: addLap(tokenFromBody(body), body.label) };
  });

  fastify.post('/timer/note', async (request) => {
    const body = (request.body ?? {}) as { ownerToken?: string; text?: string };
    return { session: addSessionNote(tokenFromBody(body), String(body.text ?? '')) };
  });

  fastify.post('/timer/distraction', async (request) => {
    const body = (request.body ?? {}) as { ownerToken?: string; text?: string };
    return { session: markDistraction(tokenFromBody(body), body.text) };
  });

  fastify.post('/timer/switch-task', async (request) => {
    const body = (request.body ?? {}) as {
      ownerToken?: string;
      taskId?: string | null;
      topicId?: string | null;
      moduleId?: string | null;
      goal?: string;
    };
    return {
      session: switchTask(tokenFromBody(body), {
        taskId: body.taskId,
        topicId: body.topicId,
        moduleId: body.moduleId,
        goal: body.goal,
      }),
    };
  });

  fastify.post('/timer/journal', async (request) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (!body.sessionId) throw badRequest('Sitzungs-ID fehlt.');
    saveJournal({
      sessionId: String(body.sessionId),
      concentration: body.concentration as number | null | undefined,
      success: body.success as number | null | undefined,
      difficulty: body.difficulty as number | null | undefined,
      satisfaction: body.satisfaction as number | null | undefined,
      learned: String(body.learned ?? ''),
      repeatText: String(body.repeatText ?? ''),
      distractionText: String(body.distractionText ?? ''),
      nextStep: String(body.nextStep ?? ''),
    });
    return { ok: true };
  });

  fastify.delete('/timer/sessions/:id', async (request) => {
    const { id } = request.params as { id: string };
    deleteSession(id);
    return { ok: true };
  });

  fastify.get('/timer/templates', async () => ({ templates: listTemplates() }));

  fastify.post('/timer/templates', async (request, reply) => {
    const body = (request.body ?? {}) as { name?: string; mode?: StartSessionInput['mode']; config?: Record<string, unknown> };
    const template = createTemplate({
      name: String(body.name ?? ''),
      mode: body.mode as StartSessionInput['mode'],
      config: body.config ?? {},
    });
    return reply.code(201).send({ template });
  });

  fastify.delete('/timer/templates/:id', async (request) => {
    const { id } = request.params as { id: string };
    deleteTemplate(id);
    return { ok: true };
  });
};

export default timerRoutes;
