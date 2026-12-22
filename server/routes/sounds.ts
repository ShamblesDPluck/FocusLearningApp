import crypto from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { getDb } from '../db';
import { badRequest, notFound } from '../lib/errors';
import { nowIso, safeJson } from '../lib/time';

interface MixRow {
  id: string;
  name: string;
  volumes: string;
  created_at: string;
  updated_at: string;
}

interface ParkingRow {
  id: string;
  text: string;
  session_id: string | null;
  processed: number;
  created_at: string;
}

const SOUND_IDS = new Set([
  'rain',
  'thunder',
  'ocean',
  'fire',
  'library',
  'cafe',
  'forest',
  'wind',
  'keyboard',
  'white',
  'brown',
  'pink',
]);

function toMix(row: MixRow) {
  const raw = safeJson<Record<string, unknown>>(row.volumes, {});
  const volumes: Record<string, number> = {};
  for (const key of SOUND_IDS) {
    const value = Number(raw[key] ?? 0);
    if (Number.isFinite(value) && value > 0) volumes[key] = Math.min(1, Math.max(0, value));
  }
  return {
    id: row.id,
    name: row.name,
    volumes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toParking(row: ParkingRow) {
  return {
    id: row.id,
    text: row.text,
    sessionId: row.session_id,
    processed: Boolean(row.processed),
    createdAt: row.created_at,
  };
}

function cleanVolumes(input: unknown): Record<string, number> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (!SOUND_IDS.has(key)) continue;
    const num = Number(value);
    if (!Number.isFinite(num)) continue;
    const normalized = num > 1 ? num / 100 : num;
    if (normalized > 0.001) result[key] = Math.round(Math.min(1, Math.max(0, normalized)) * 1000) / 1000;
  }
  return result;
}

const soundRoutes: FastifyPluginAsync = async (fastify) => {
  // ---------- Gespeicherte Sound-Mixes ----------
  fastify.get('/sounds/mixes', async () => {
    const rows = getDb().prepare('SELECT * FROM sound_mixes ORDER BY updated_at DESC').all() as MixRow[];
    return { mixes: rows.map(toMix) };
  });

  fastify.post('/sounds/mixes', async (request, reply) => {
    const body = (request.body ?? {}) as { name?: unknown; volumes?: unknown };
    const name = String(body.name ?? '').trim();
    if (!name) throw badRequest('Bitte gib einen Namen für den Mix an.');
    if (name.length > 60) throw badRequest('Der Name darf höchstens 60 Zeichen lang sein.');
    const volumes = cleanVolumes(body.volumes);
    if (Object.keys(volumes).length === 0) throw badRequest('Der Mix enthält keine aktiven Geräusche.');
    const db = getDb();
    const id = crypto.randomUUID();
    const now = nowIso();
    db.prepare('INSERT INTO sound_mixes (id, name, volumes, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(
      id,
      name,
      JSON.stringify(volumes),
      now,
      now,
    );
    const row = db.prepare('SELECT * FROM sound_mixes WHERE id = ?').get(id) as MixRow;
    return reply.code(201).send({ mix: toMix(row) });
  });

  fastify.put('/sounds/mixes/:id', async (request) => {
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { name?: unknown; volumes?: unknown };
    const db = getDb();
    const existing = db.prepare('SELECT * FROM sound_mixes WHERE id = ?').get(id) as MixRow | undefined;
    if (!existing) throw notFound('Sound-Mix nicht gefunden.');
    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    if (!name) throw badRequest('Bitte gib einen Namen für den Mix an.');
    if (name.length > 60) throw badRequest('Der Name darf höchstens 60 Zeichen lang sein.');
    const volumes = body.volumes !== undefined ? cleanVolumes(body.volumes) : toMix(existing).volumes;
    if (Object.keys(volumes).length === 0) throw badRequest('Der Mix enthält keine aktiven Geräusche.');
    db.prepare('UPDATE sound_mixes SET name = ?, volumes = ?, updated_at = ? WHERE id = ?').run(
      name,
      JSON.stringify(volumes),
      nowIso(),
      id,
    );
    const row = db.prepare('SELECT * FROM sound_mixes WHERE id = ?').get(id) as MixRow;
    return { mix: toMix(row) };
  });

  fastify.delete('/sounds/mixes/:id', async (request) => {
    const { id } = request.params as { id: string };
    const result = getDb().prepare('DELETE FROM sound_mixes WHERE id = ?').run(id);
    if (result.changes === 0) throw notFound('Sound-Mix nicht gefunden.');
    return { ok: true };
  });

  // ---------- Abschweifungsablage ----------
  fastify.get('/parking', async (request) => {
    const query = request.query as { filter?: string; sessionId?: string };
    const db = getDb();
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (query.filter === 'open') conditions.push('processed = 0');
    else if (query.filter === 'done') conditions.push('processed = 1');
    if (query.sessionId) {
      conditions.push('session_id = ?');
      params.push(query.sessionId);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM distraction_parking ${where} ORDER BY processed ASC, created_at DESC LIMIT 300`)
      .all(...params) as ParkingRow[];
    const openCount = (
      db.prepare('SELECT COUNT(*) AS c FROM distraction_parking WHERE processed = 0').get() as { c: number }
    ).c;
    return { items: rows.map(toParking), openCount };
  });

  fastify.post('/parking', async (request, reply) => {
    const body = (request.body ?? {}) as { text?: unknown; sessionId?: unknown };
    const text = String(body.text ?? '').trim();
    if (!text) throw badRequest('Der Gedanke darf nicht leer sein.');
    if (text.length > 2000) throw badRequest('Der Gedanke darf höchstens 2000 Zeichen lang sein.');
    const db = getDb();
    let sessionId: string | null = null;
    if (body.sessionId) {
      const candidate = String(body.sessionId);
      const session = db.prepare('SELECT id FROM sessions WHERE id = ?').get(candidate) as { id: string } | undefined;
      sessionId = session?.id ?? null;
    }
    const id = crypto.randomUUID();
    const now = nowIso();
    db.prepare('INSERT INTO distraction_parking (id, text, session_id, processed, created_at) VALUES (?, ?, ?, 0, ?)').run(
      id,
      text,
      sessionId,
      now,
    );
    const row = db.prepare('SELECT * FROM distraction_parking WHERE id = ?').get(id) as ParkingRow;
    return reply.code(201).send({ item: toParking(row) });
  });

  fastify.patch('/parking/:id', async (request) => {
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { text?: unknown; processed?: unknown };
    const db = getDb();
    const existing = db.prepare('SELECT * FROM distraction_parking WHERE id = ?').get(id) as ParkingRow | undefined;
    if (!existing) throw notFound('Gedanke nicht gefunden.');
    let text = existing.text;
    if (body.text !== undefined) {
      text = String(body.text).trim();
      if (!text) throw badRequest('Der Gedanke darf nicht leer sein.');
      if (text.length > 2000) throw badRequest('Der Gedanke darf höchstens 2000 Zeichen lang sein.');
    }
    const processed = body.processed !== undefined ? (body.processed ? 1 : 0) : existing.processed;
    db.prepare('UPDATE distraction_parking SET text = ?, processed = ? WHERE id = ?').run(text, processed, id);
    const row = db.prepare('SELECT * FROM distraction_parking WHERE id = ?').get(id) as ParkingRow;
    return { item: toParking(row) };
  });

  fastify.delete('/parking/:id', async (request) => {
    const { id } = request.params as { id: string };
    const result = getDb().prepare('DELETE FROM distraction_parking WHERE id = ?').run(id);
    if (result.changes === 0) throw notFound('Gedanke nicht gefunden.');
    return { ok: true };
  });

};

export default soundRoutes;
