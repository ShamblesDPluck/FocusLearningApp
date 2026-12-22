import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initDb, closeDb, getDb } from '../../server/db';
import gamificationRoutes from '../../server/routes/gamification';
import roomRoutes from '../../server/routes/room';
import {
  awardXp,
  checkAchievements,
  finalizeStudySession,
  levelForXp,
  xpThresholdForLevel,
  MAX_LEVEL,
} from '../../server/services/gamification';
import { setSetting } from '../../server/services/settings';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ACHIEVEMENTS, ACHIEVEMENT_CATEGORIES } from '../../server/data/achievements';
import { ROOM_ITEMS, ROOM_CATEGORIES, STARTER_ITEM_IDS } from '../../server/data/roomItems';
import { ItemRenderer, ItemThumbnail, WallPosterGraphic, WindowDecorGraphic } from '../../src/components/room/ItemGraphics';
import type { RoomItem } from '../../src/components/room/types';

let app: FastifyInstance;
let tempDir: string;

beforeEach(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'focusflow-gamification-'));
  initDb({ dataDir: tempDir });
  app = Fastify();
  app.setErrorHandler((error: Error & { status?: number; statusCode?: number }, _request, reply) => {
    reply.code(error.status ?? error.statusCode ?? 500).send({ error: error.message });
  });
  await app.register(gamificationRoutes, { prefix: '/api' });
  await app.register(roomRoutes, { prefix: '/api' });
  await app.ready();
});

afterEach(async () => {
  await app.close();
  closeDb();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function insertCompletedSession(id: string, focusSeconds: number, startedAt = new Date()): void {
  const iso = startedAt.toISOString();
  getDb()
    .prepare(
      `INSERT INTO sessions (id, mode, status, phase, started_at, ended_at, focus_seconds, created_at, updated_at)
       VALUES (?, 'pomodoro', 'completed', 'focus', ?, ?, ?, ?, ?)`,
    )
    .run(id, iso, iso, focusSeconds, iso, iso);
}

function grantCoins(amount: number, sourceId = 'test-grant'): void {
  getDb()
    .prepare(
      `INSERT INTO wallet_transactions (id, amount, reason, source_type, source_id, created_at)
       VALUES (?, ?, 'Testgutschrift', 'test', ?, ?)`,
    )
    .run(`wallet-${sourceId}-${Math.random()}`, amount, sourceId, new Date().toISOString());
}

describe('Levelsystem', () => {
  it('bietet mindestens 100 erreichbare Level mit nachvollziehbarer XP-Kurve', () => {
    expect(MAX_LEVEL).toBeGreaterThanOrEqual(100);
    expect(xpThresholdForLevel(1)).toBe(0);
    expect(xpThresholdForLevel(2)).toBe(40);
    expect(xpThresholdForLevel(10)).toBe(1800);
    expect(xpThresholdForLevel(50)).toBe(49000);
    expect(xpThresholdForLevel(100)).toBe(198000);
    expect(xpThresholdForLevel(120)).toBe(285600);

    const l1 = levelForXp(0);
    expect(l1.level).toBe(1);
    expect(l1.title).toBe('Fokus-Neuling');
    expect(l1.progressPercent).toBe(0);

    const l2 = levelForXp(40);
    expect(l2.level).toBe(2);
    expect(l2.currentLevelXp).toBe(40);
    expect(l2.nextLevelXp).toBe(120);
    expect(l2.xpIntoLevel).toBe(0);

    const almost = levelForXp(xpThresholdForLevel(10) - 1);
    expect(almost.level).toBe(9);
    const exact = levelForXp(xpThresholdForLevel(10));
    expect(exact.level).toBe(10);
    expect(exact.progressPercent).toBe(0);

    const legend = levelForXp(xpThresholdForLevel(100));
    expect(legend.level).toBe(100);
    expect(legend.title).toBe('FocusFlow-Legende');

    const max = levelForXp(99999999);
    expect(max.level).toBe(MAX_LEVEL);
    expect(max.progressPercent).toBe(100);
  });
});

describe('Erfolgskatalog', () => {
  it('enthält mindestens 90 eindeutige Erfolge in allen geforderten Kategorien', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(90);
    const ids = ACHIEVEMENTS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    const names = ACHIEVEMENTS.map((entry) => entry.name);
    expect(new Set(names).size).toBe(names.length);

    for (const category of ACHIEVEMENT_CATEGORIES) {
      const entries = ACHIEVEMENTS.filter((entry) => entry.category === category);
      expect(entries.length, `Kategorie ${category}`).toBeGreaterThanOrEqual(5);
      for (const entry of entries) {
        expect(entry.name.length).toBeGreaterThan(2);
        expect(entry.description.length).toBeGreaterThan(5);
        expect(entry.icon.length).toBeGreaterThan(1);
        expect(entry.target).toBeGreaterThan(0);
        expect(entry.rewardXp).toBeGreaterThan(0);
        expect(['common', 'rare', 'epic', 'legendary']).toContain(entry.rarity);
      }
    }
    expect(ACHIEVEMENTS.filter((entry) => entry.hidden).length).toBeGreaterThanOrEqual(5);
    const keys = ['Lernzeit', 'Konzentration', 'Beständigkeit', 'Aufgaben', 'Prüfungen', 'Karteikarten', 'Studienmodule', 'Persönliche Meilensteine', 'Versteckte Erfolge'];
    for (const key of keys) expect(ACHIEVEMENT_CATEGORIES).toContain(key);
  });
});

describe('Gamification-API', () => {
  it('gibt XP idempotent gut, schaltet Erfolge frei und zeigt das Profil', async () => {
    expect(awardXp({ amount: 50, reason: 'Test', sourceType: 'test', sourceId: 'a' })).toBe(true);
    expect(awardXp({ amount: 50, reason: 'Test', sourceType: 'test', sourceId: 'a' })).toBe(false);
    const sum = getDb().prepare("SELECT COALESCE(SUM(amount),0) AS s FROM xp_events WHERE source_type = 'test'").get() as { s: number };
    expect(sum.s).toBe(50);

    insertCompletedSession('s-one', 600); // 10 Minuten Fokus
    const firstProfile = await app.inject({ method: 'GET', url: '/api/gamification/profile' });
    expect(firstProfile.statusCode).toBe(200);
    const profile = firstProfile.json();
    expect(profile.enabled).toBe(true);
    expect(profile.achievements.total).toBeGreaterThanOrEqual(90);
    expect(profile.achievements.unlocked).toBeGreaterThan(0);
    expect(profile.level.totalXp).toBeGreaterThanOrEqual(50);
    expect(profile.titles.length).toBeGreaterThanOrEqual(8);
    expect(profile.categories.length).toBe(9);
    expect(profile.records.length).toBeGreaterThanOrEqual(6);
    expect(profile.xpHistory).toHaveLength(30);
    // Der erste Erfolg "time-first" muss freigeschaltet sein.
    const achievementsRes = await app.inject({ method: 'GET', url: '/api/gamification/achievements' });
    expect(achievementsRes.statusCode).toBe(200);
    const list = achievementsRes.json().achievements as {
      id: string;
      unlocked: boolean;
      hidden: boolean;
      lockedHidden: boolean;
      name: string;
      progress: { current: number | null; target: number | null; percent: number };
    }[];
    expect(list.find((entry) => entry.id === 'time-first')?.unlocked).toBe(true);
    expect(list.find((entry) => entry.id === 'sessions-1000')?.progress.target).toBe(1000);
    const secret = list.find((entry) => entry.hidden && !entry.unlocked);
    expect(secret).toBeTruthy();
    expect(secret?.lockedHidden).toBe(true);
    expect(secret?.name).toBe('Versteckter Erfolg');

    // Zweiter Aufruf darf keine weiteren Erfolge doppelt freischalten.
    const unlockedBefore = getDb().prepare('SELECT COUNT(*) AS c FROM achievements').get() as { c: number };
    expect(checkAchievements()).toEqual([]);
    const unlockedAfter = getDb().prepare('SELECT COUNT(*) AS c FROM achievements').get() as { c: number };
    expect(unlockedAfter.c).toBe(unlockedBefore.c);
  });

  it('schließt eine Lernsitzung genau einmal ab (XP, Münzen, Aufgabe)', async () => {
    const now = new Date().toISOString();
    getDb()
      .prepare(
        `INSERT INTO tasks (id, title, status, actual_minutes, created_at, updated_at)
         VALUES ('task-1', 'Üben', 'open', 0, ?, ?)`,
      )
      .run(now, now);
    getDb()
      .prepare(
        `INSERT INTO sessions (id, mode, status, phase, task_id, started_at, ended_at, focus_seconds, created_at, updated_at)
         VALUES ('s-final', 'pomodoro', 'completed', 'focus', 'task-1', ?, ?, 3600, ?, ?)`,
      )
      .run(now, now, now, now);

    finalizeStudySession('s-final');
    finalizeStudySession('s-final');

    const sessionXp = getDb()
      .prepare("SELECT COALESCE(SUM(amount),0) AS s FROM xp_events WHERE source_type = 'session' AND source_id = 's-final'")
      .get() as { s: number };
    expect(sessionXp.s).toBe(120);
    const sessionCoins = getDb()
      .prepare("SELECT COALESCE(SUM(amount),0) AS s FROM wallet_transactions WHERE source_type = 'session' AND source_id = 's-final'")
      .get() as { s: number };
    expect(sessionCoins.s).toBe(6);
    const task = getDb().prepare("SELECT actual_minutes FROM tasks WHERE id = 'task-1'").get() as { actual_minutes: number };
    expect(task.actual_minutes).toBe(60);
  });

  it('erlaubt Profiländerung und respektiert deaktivierte Gamification', async () => {
    const put = await app.inject({ method: 'PUT', url: '/api/gamification/profile', payload: { name: 'Alex' } });
    expect(put.statusCode).toBe(200);
    expect(put.json().profile.profile.name).toBe('Alex');
    const empty = await app.inject({ method: 'PUT', url: '/api/gamification/profile', payload: { name: '   ' } });
    expect(empty.statusCode).toBe(400);

    setSetting('gamification', { enabled: false });
    expect(awardXp({ amount: 10, reason: 'Test', sourceType: 'test', sourceId: 'disabled' })).toBe(false);
    const profile = await app.inject({ method: 'GET', url: '/api/gamification/profile' });
    expect(profile.json().enabled).toBe(false);
    const room = await app.inject({ method: 'GET', url: '/api/room' });
    expect(room.json().enabled).toBe(false);
  });
});

describe('Virtuelles Lernzimmer', () => {
  it('rendert alle Kataloggegenstände als SVG ohne Laufzeitfehler', () => {
    const items = ROOM_ITEMS as RoomItem[];
    for (const item of items) {
      expect(renderToStaticMarkup(createElement(ItemThumbnail, { item })).length, `Thumbnail ${item.id}`).toBeGreaterThan(20);
      if (item.category === 'wall' || item.category === 'floor') continue;
      if (item.category === 'poster') {
        expect(renderToStaticMarkup(createElement(WallPosterGraphic, { item, cx: 300, cy: 260 })).length).toBeGreaterThan(40);
        continue;
      }
      if (item.category === 'window') continue;
      const markup = renderToStaticMarkup(createElement(ItemRenderer, { item, animated: true }));
      expect(markup.length, `Renderer ${item.id}`).toBeGreaterThan(30);
    }
    const windowItems = items.filter((item) => item.category === 'window');
    expect(renderToStaticMarkup(createElement(WindowDecorGraphic, { items: windowItems, animated: true })).length).toBeGreaterThan(100);
    expect(renderToStaticMarkup(createElement(WindowDecorGraphic, { items: windowItems, animated: false })).length).toBeGreaterThan(100);
  });

  it('nutzt einen vollständigen Katalog mit allen Kategorien und Startern', () => {
    expect(ROOM_ITEMS.length).toBeGreaterThanOrEqual(50);
    const ids = ROOM_ITEMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    const required = ['desk', 'chair', 'monitor', 'computer', 'keyboard', 'plant', 'books', 'bookshelf', 'lamp', 'poster', 'rug', 'window', 'wall', 'floor', 'decor'];
    for (const category of required) {
      expect(ROOM_CATEGORIES.some((entry) => entry.id === category)).toBe(true);
      expect(ROOM_ITEMS.filter((item) => item.category === category).length, `Kategorie ${category}`).toBeGreaterThan(0);
    }
    for (const starter of STARTER_ITEM_IDS) {
      const item = ROOM_ITEMS.find((entry) => entry.id === starter);
      expect(item).toBeTruthy();
      expect(item?.price).toBe(0);
    }
  });

  it('initialisiert ein Standardzimmer, kauft nur mit Guthaben und speichert valide Zustände', async () => {
    const initial = await app.inject({ method: 'GET', url: '/api/room' });
    expect(initial.statusCode).toBe(200);
    const room = initial.json();
    expect(room.enabled).toBe(true);
    expect(room.placements.length).toBeGreaterThanOrEqual(8);
    expect(room.inventory).toContain('desk-basic');
    expect(room.balance).toBe(0);
    expect(room.categories.length).toBe(15);
    expect(room.walls.length).toBeGreaterThan(0);
    expect(room.floors.length).toBeGreaterThan(0);
    expect(room.placements.every((p: { x: number; y: number }) => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100)).toBe(true);

    // Kauf ohne Guthaben scheitert.
    const poor = await app.inject({ method: 'POST', url: '/api/room/buy', payload: { itemId: 'plant-cactus' } });
    expect(poor.statusCode).toBe(400);
    expect(poor.json().error).toContain('Nicht genug Fokusmünzen');

    grantCoins(100, 'grant-1');
    const bought = await app.inject({ method: 'POST', url: '/api/room/buy', payload: { itemId: 'plant-cactus' } });
    expect(bought.statusCode).toBe(200);
    expect(bought.json().balance).toBe(50);
    expect(bought.json().owned).toBe(true);

    const duplicate = await app.inject({ method: 'POST', url: '/api/room/buy', payload: { itemId: 'plant-cactus' } });
    expect(duplicate.statusCode).toBe(409);

    const tooExpensive = await app.inject({ method: 'POST', url: '/api/room/buy', payload: { itemId: 'monitor-4k' } });
    expect(tooExpensive.statusCode).toBe(400);

    const afterBuy = (await app.inject({ method: 'GET', url: '/api/room' })).json();
    expect(afterBuy.inventory).toContain('plant-cactus');
    expect(afterBuy.balance).toBe(50);
    expect(afterBuy.items.find((item: { id: string }) => item.id === 'plant-cactus').owned).toBe(true);

    // Unerlaubter Zustand: nicht besessener Gegenstand.
    const invalid = await app.inject({
      method: 'PUT',
      url: '/api/room/state',
      payload: {
        placements: [{ instanceId: 'x1', itemId: 'desk-standing', x: 50, y: 50, rotation: 0, flip: false, layer: 2 }],
      },
    });
    expect(invalid.statusCode).toBe(400);

    // Unerlaubte Koordinaten / Rotation.
    const badCoords = await app.inject({
      method: 'PUT',
      url: '/api/room/state',
      payload: { placements: [{ instanceId: 'x1', itemId: 'plant-cactus', x: 150, y: 50, rotation: 0 }] },
    });
    expect(badCoords.statusCode).toBe(400);
    const badRotation = await app.inject({
      method: 'PUT',
      url: '/api/room/state',
      payload: { placements: [{ instanceId: 'x1', itemId: 'plant-cactus', x: 50, y: 50, rotation: 4 }] },
    });
    expect(badRotation.statusCode).toBe(400);

    // Gültiger Zustand mit gekauftem Gegenstand, Wandfarbe (besessen) und Nachtmodus.
    const valid = await app.inject({
      method: 'PUT',
      url: '/api/room/state',
      payload: {
        placements: [
          { instanceId: 'p-cactus', itemId: 'plant-cactus', x: 22.5, y: 61.2, rotation: 3, flip: true, layer: 2 },
          { instanceId: 'p-desk', itemId: 'desk-basic', x: 40, y: 30, rotation: 0, flip: false, layer: 2 },
        ],
        wall: 'wall-slate',
        floor: 'floor-oak',
        dayMode: true,
      },
    });
    expect(valid.statusCode).toBe(200);
    expect(valid.json().room.placements).toHaveLength(2);
    expect(valid.json().room.dayMode).toBe(true);

    // Nicht besessene Wandfarbe wird abgelehnt.
    const badWall = await app.inject({ method: 'PUT', url: '/api/room/state', payload: { wall: 'wall-navy' } });
    expect(badWall.statusCode).toBe(400);

    // Persistenz prüfen.
    const reloaded = (await app.inject({ method: 'GET', url: '/api/room' })).json();
    expect(reloaded.placements).toHaveLength(2);
    expect(reloaded.dayMode).toBe(true);
    expect(reloaded.placements[0].x).toBe(22.5);
  });

  it('blockiert Käufe bei deaktivierter Gamification', async () => {
    grantCoins(1000, 'grant-2');
    setSetting('gamification', { enabled: false });
    const res = await app.inject({ method: 'POST', url: '/api/room/buy', payload: { itemId: 'plant-cactus' } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('Gamification ist deaktiviert');
  });
});
