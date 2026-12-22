import crypto from 'node:crypto';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { getDb } from '../db';
import { badRequest, notFound, unauthorized } from '../lib/errors';
import { nowIso, dateKey } from '../lib/time';
import { getSettings, setSetting } from '../services/settings';
import { finishTimer, resolveGap } from '../services/timer';

interface SessionRow {
  id: string;
  status: string;
  phase: string;
  mode: string;
  goal: string;
  module_id: string | null;
  owner_token: string | null;
  phase_started_at: string | null;
  phase_ends_at: string | null;
  remaining_seconds: number | null;
  focus_seconds: number;
  planned_seconds: number;
  started_at: string;
  pending_gap: string | null;
  module_name?: string | null;
  module_color?: string | null;
}

function ensureToken(): string {
  const settings = getSettings();
  if (settings.extension.token) return settings.extension.token;
  const token = crypto.randomUUID();
  setSetting('extension', { token });
  return token;
}

function providedToken(request: FastifyRequest): string {
  const header = request.headers['x-extension-token'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  const query = request.query as { token?: string } | undefined;
  if (typeof query?.token === 'string' && query.token.trim()) return query.token.trim();
  return '';
}

function requireToken(request: FastifyRequest): void {
  const expected = ensureToken();
  const provided = providedToken(request);
  if (!provided || provided.length !== expected.length) {
    throw unauthorized('Ungültiges oder fehlendes Erweiterungs-Token.');
  }
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw unauthorized('Ungültiges oder fehlendes Erweiterungs-Token.');
  }
}

function getActiveSession(): SessionRow | undefined {
  return getDb()
    .prepare(
      `SELECT s.*, m.name AS module_name, m.color AS module_color
       FROM sessions s LEFT JOIN modules m ON m.id = s.module_id
       WHERE s.status IN ('running','paused')
       ORDER BY s.started_at DESC LIMIT 1`,
    )
    .get() as SessionRow | undefined;
}

function secondsSince(iso: string | null, now: number): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? Math.max(0, Math.floor((now - ms) / 1000)) : 0;
}

function timerPayload(row: SessionRow | undefined) {
  const now = Date.now();
  const serverNow = new Date(now).toISOString();
  if (!row) return { active: false, serverNow };
  const endsAt = row.phase_ends_at ? Date.parse(row.phase_ends_at) : null;
  let remainingSeconds: number | null = null;
  if (row.status === 'paused') {
    if (row.remaining_seconds !== null) remainingSeconds = Math.max(0, Math.ceil(row.remaining_seconds / 1000));
  } else if (endsAt !== null && Number.isFinite(endsAt)) {
    remainingSeconds = Math.max(0, Math.ceil((endsAt - now) / 1000));
  }
  const activeFocusSeconds =
    row.status === 'running' && row.phase === 'focus'
      ? row.focus_seconds + secondsSince(row.phase_started_at, now)
      : row.focus_seconds;
  return {
    active: true,
    sessionId: row.id,
    status: row.status,
    phase: row.phase,
    mode: row.mode,
    goal: row.goal,
    moduleName: row.module_name ?? null,
    moduleColor: row.module_color ?? null,
    remainingSeconds,
    focusSeconds: activeFocusSeconds,
    plannedSeconds: row.planned_seconds,
    phaseEndsAt: row.phase_ends_at,
    startedAt: row.started_at,
    paused: row.status === 'paused',
    requiresGapResolution: Boolean(row.pending_gap),
    serverNow,
  };
}

const extensionRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/extension/token', async () => ({ token: ensureToken() }));

  fastify.post('/extension/token/rotate', async () => {
    const token = crypto.randomUUID();
    setSetting('extension', { token });
    return { token };
  });

  fastify.get('/extension/timer', async (request) => {
    requireToken(request);
    return timerPayload(getActiveSession());
  });

  fastify.post('/extension/end-session', async (request) => {
    requireToken(request);
    const body = (request.body ?? {}) as { sessionId?: string };
    const row = getActiveSession();
    if (!row) return { ok: true, ended: false, message: 'Keine aktive Sitzung.' };
    if (body.sessionId && body.sessionId !== row.id) {
      throw notFound('Die angegebene Sitzung ist nicht mehr aktiv.');
    }
    if (!row.owner_token) throw badRequest('Die Sitzung besitzt keinen Besitzer-Token.');
    let view = finishTimer(row.owner_token, 'complete');
    if (view.requiresGapResolution) {
      resolveGap(row.owner_token, false);
      view = finishTimer(row.owner_token, 'complete');
    }
    return { ok: true, ended: true, session: { id: view.id, focusSeconds: view.focusSeconds, status: view.status } };
  });

  fastify.post('/extension/blocked', async (request) => {
    requireToken(request);
    const body = (request.body ?? {}) as { domain?: string; url?: string };
    const domain = String(body.domain ?? '').trim().slice(0, 255);
    if (!domain) throw badRequest('Domain fehlt.');
    const url = String(body.url ?? '').slice(0, 2000);
    getDb()
      .prepare('INSERT INTO blocked_attempts (id, domain, url, blocked_at) VALUES (?, ?, ?, ?)')
      .run(crypto.randomUUID(), domain, url, nowIso());
    return { ok: true };
  });

  fastify.get('/extension/stats', async (request) => {
    requireToken(request);
    const db = getDb();
    const today = dateKey();
    const all = db.prepare('SELECT COUNT(*) AS c FROM blocked_attempts').get() as { c: number };
    const todayRow = db
      .prepare('SELECT COUNT(*) AS c FROM blocked_attempts WHERE blocked_at >= ?')
      .get(new Date(`${today}T00:00:00`).toISOString()) as { c: number };
    const byDomain = db
      .prepare('SELECT domain, COUNT(*) AS count FROM blocked_attempts GROUP BY domain ORDER BY count DESC LIMIT 12')
      .all() as { domain: string; count: number }[];
    const recent = db
      .prepare('SELECT id, domain, url, blocked_at FROM blocked_attempts ORDER BY blocked_at DESC LIMIT 20')
      .all() as { id: string; domain: string; url: string; blocked_at: string }[];
    return {
      total: all.c,
      today: todayRow.c,
      byDomain,
      recent: recent.map((r) => ({ id: r.id, domain: r.domain, url: r.url, blockedAt: r.blocked_at })),
    };
  });
};

export default extensionRoutes;
