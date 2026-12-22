import type { FastifyPluginAsync } from 'fastify';
import { getDb } from '../db';
import { updateSettings, getSettings, DEFAULT_SETTINGS } from '../services/settings';
import { badRequest } from '../lib/errors';
import { nowIso } from '../lib/time';

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`);
}

const settingsRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/settings', async () => getSettings());

  fastify.put('/settings', async (request) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw badRequest('Ungültige Einstellungen.');
    }
    return updateSettings(body as Record<string, unknown>);
  });

  fastify.post('/settings/reset', async (request) => {
    const body = (request.body ?? {}) as { category?: string };
    const db = getDb();
    if (body.category) {
      if (!(body.category in DEFAULT_SETTINGS)) throw badRequest('Unbekannte Einstellungskategorie.');
      db.prepare('DELETE FROM settings WHERE key = ?').run(body.category);
    } else {
      db.prepare('DELETE FROM settings').run();
    }
    return getSettings();
  });

  fastify.get('/search', async (request) => {
    const q = String((request.query as { q?: string }).q ?? '').trim();
    if (q.length < 2) {
      return { query: q, modules: [], tasks: [], notes: [], exams: [], cards: [], flashcards: [] };
    }
    const db = getDb();
    const pattern = `%${escapeLike(q)}%`;
    const like = (column: string) => `${column} LIKE ? ESCAPE '\\'`;
    const modules = db
      .prepare(`SELECT id, name, color, icon FROM modules WHERE ${like('name')} OR ${like('description')} ORDER BY name LIMIT 6`)
      .all(pattern, pattern);
    const tasks = db
      .prepare(`SELECT id, title, status, due_date, priority FROM tasks WHERE ${like('title')} OR ${like('description')} ORDER BY updated_at DESC LIMIT 6`)
      .all(pattern, pattern);
    const notes = db
      .prepare(`SELECT id, title, updated_at FROM notes WHERE ${like('title')} OR ${like('content')} ORDER BY updated_at DESC LIMIT 6`)
      .all(pattern, pattern);
    const exams = db
      .prepare(`SELECT id, name, date, room FROM exams WHERE ${like('name')} OR ${like('room')} ORDER BY date LIMIT 6`)
      .all(pattern, pattern);
    const cards = db
      .prepare(`SELECT id, deck_id, front FROM flashcards WHERE ${like('front')} OR ${like('back')} ORDER BY updated_at DESC LIMIT 6`)
      .all(pattern, pattern);
    return { query: q, modules, tasks, notes, exams, cards, flashcards: cards };
  });

  fastify.post('/system/ping', async () => ({ ok: true, time: nowIso() }));
};

export default settingsRoutes;
