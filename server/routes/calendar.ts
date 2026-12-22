import type { FastifyPluginAsync } from 'fastify';
import {
  createCalendarEvent,
  deleteCalendarEvent,
  exportCalendarIcs,
  getCalendarData,
  getSemestersForCalendar,
  importCalendarIcs,
  updateCalendarEvent,
  type CalendarEventInput,
} from '../services/calendar';
import { badRequest } from '../lib/errors';

const calendarRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/calendar/events', async (request) => {
    const query = request.query as { from?: string; to?: string };
    return getCalendarData(query.from, query.to);
  });

  fastify.get('/calendar/semesters', async () => getSemestersForCalendar());

  fastify.post('/calendar/events', async (request, reply) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw badRequest('Ungültige Termindaten.');
    const event = createCalendarEvent(body as CalendarEventInput);
    return reply.code(201).send({ event });
  });

  fastify.patch('/calendar/events/:id', async (request) => {
    const { id } = request.params as { id: string };
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw badRequest('Ungültige Termindaten.');
    return { event: updateCalendarEvent(id, body as CalendarEventInput) };
  });

  fastify.delete('/calendar/events/:id', async (request) => {
    const { id } = request.params as { id: string };
    deleteCalendarEvent(id);
    return { ok: true };
  });

  fastify.get('/calendar/ics', async (request, reply) => {
    const query = request.query as { from?: string; to?: string };
    const ics = exportCalendarIcs(query.from, query.to);
    return reply
      .header('Content-Type', 'text/calendar; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="focusflow-kalender.ics"')
      .send(ics);
  });

  fastify.post('/calendar/import-ics', async (request) => {
    const body = (request.body ?? {}) as { ics?: unknown };
    return importCalendarIcs(body.ics);
  });
};

export default calendarRoutes;
