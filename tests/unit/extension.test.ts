import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initDb, closeDb, getDb } from '../../server/db';
import extensionRoutes from '../../server/routes/extension';
import { startSession } from '../../server/services/timer';

let app: FastifyInstance;
let tempDir: string;

beforeEach(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'focusflow-extension-'));
  initDb({ dataDir: tempDir });
  app = Fastify();
  await app.register(extensionRoutes, { prefix: '/api' });
  await app.ready();
});

afterEach(async () => {
  await app.close();
  closeDb();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('Erweiterungs-API', () => {
  it('erzeugt ein Token, schützt Endpunkte und liefert den Timerstatus', async () => {
    const tokenRes = await app.inject({ method: 'GET', url: '/api/extension/token' });
    expect(tokenRes.statusCode).toBe(200);
    const token = tokenRes.json().token as string;
    expect(token.length).toBeGreaterThan(20);

    const unauthorized = await app.inject({ method: 'GET', url: '/api/extension/timer' });
    expect(unauthorized.statusCode).toBe(401);

    const timer = await app.inject({
      method: 'GET',
      url: '/api/extension/timer',
      headers: { 'x-extension-token': token },
    });
    expect(timer.statusCode).toBe(200);
    expect(timer.json().active).toBe(false);
    expect(timer.json().serverNow).toBeTruthy();

    startSession({ mode: 'stopwatch', ownerToken: 'test-owner', goal: 'Algorithmen üben' });
    const active = await app.inject({
      method: 'GET',
      url: `/api/extension/timer?token=${encodeURIComponent(token)}`,
    });
    expect(active.statusCode).toBe(200);
    expect(active.json().active).toBe(true);
    expect(active.json().phase).toBe('focus');
    expect(active.json().status).toBe('running');
    expect(active.json().goal).toBe('Algorithmen üben');
  });

  it('beendet eine aktive Fokussitzung auf ausdrückliche Anfrage', async () => {
    const token = (await app.inject({ method: 'GET', url: '/api/extension/token' })).json().token as string;
    const session = startSession({ mode: 'stopwatch', ownerToken: 'test-owner' });
    const response = await app.inject({
      method: 'POST',
      url: '/api/extension/end-session',
      headers: { 'x-extension-token': token },
      payload: { sessionId: session.id },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().ended).toBe(true);
    const row = getDb().prepare('SELECT status FROM sessions WHERE id = ?').get(session.id) as { status: string };
    expect(row.status).toBe('completed');
  });

  it('erfasst blockierte Aufrufe und liefert eine Statistik', async () => {
    const token = (await app.inject({ method: 'GET', url: '/api/extension/token' })).json().token as string;
    const headers = { 'x-extension-token': token };
    const first = await app.inject({
      method: 'POST',
      url: '/api/extension/blocked',
      headers,
      payload: { domain: 'youtube.com', url: 'https://youtube.com/watch?v=1' },
    });
    expect(first.statusCode).toBe(200);
    await app.inject({
      method: 'POST',
      url: '/api/extension/blocked',
      headers,
      payload: { domain: 'reddit.com', url: 'https://reddit.com/' },
    });
    await app.inject({
      method: 'POST',
      url: '/api/extension/blocked',
      headers,
      payload: { domain: 'youtube.com', url: 'https://youtube.com/watch?v=2' },
    });

    const stats = await app.inject({ method: 'GET', url: '/api/extension/stats', headers });
    expect(stats.statusCode).toBe(200);
    const data = stats.json() as { total: number; today: number; byDomain: { domain: string; count: number }[] };
    expect(data.total).toBe(3);
    expect(data.today).toBe(3);
    expect(data.byDomain[0]).toEqual({ domain: 'youtube.com', count: 2 });
  });

  it('rotiert das Token und macht das alte ungültig', async () => {
    const oldToken = (await app.inject({ method: 'GET', url: '/api/extension/token' })).json().token as string;
    const rotated = await app.inject({ method: 'POST', url: '/api/extension/token/rotate' });
    expect(rotated.statusCode).toBe(200);
    const newToken = rotated.json().token as string;
    expect(newToken).not.toBe(oldToken);

    const rejected = await app.inject({
      method: 'GET',
      url: '/api/extension/timer',
      headers: { 'x-extension-token': oldToken },
    });
    expect(rejected.statusCode).toBe(401);
  });
});
