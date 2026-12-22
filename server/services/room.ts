import crypto from 'node:crypto';
import { getDb } from '../db';
import { badRequest, conflict, notFound } from '../lib/errors';
import { nowIso, round, safeJson } from '../lib/time';
import { getSettings } from './settings';
import {
  DEFAULT_FLOOR,
  DEFAULT_ROOM_PLACEMENTS,
  DEFAULT_WALL,
  ROOM_ITEM_BY_ID,
  ROOM_ITEMS,
  STARTER_ITEM_IDS,
  getFloors,
  getWalls,
  type RoomItemDef,
} from '../data/roomItems';

export const MAX_ROOM_PLACEMENTS = 40;

export interface RoomPlacement {
  instanceId: string;
  itemId: string;
  x: number;
  y: number;
  rotation: number;
  flip: boolean;
  layer: number;
}

export interface RoomView {
  enabled: boolean;
  placements: RoomPlacement[];
  wall: string;
  floor: string;
  dayMode: boolean;
  balance: number;
  inventory: string[];
  items: (RoomItemDef & { owned: boolean; placedCount: number })[];
  walls: (RoomItemDef & { owned: boolean })[];
  floors: (RoomItemDef & { owned: boolean })[];
  categories: { id: string; name: string; shopVisible: boolean }[];
  maxPlacements: number;
  updatedAt: string | null;
}

interface RoomStateRow {
  id: number;
  placements: string;
  wall: string;
  floor: string;
  day_mode: number;
  updated_at: string;
}

function getOwnedIds(): Set<string> {
  const rows = getDb().prepare('SELECT item_id FROM inventory').all() as { item_id: string }[];
  return new Set(rows.map((row) => row.item_id));
}

function getBalance(): number {
  const row = getDb()
    .prepare('SELECT COALESCE(SUM(amount), 0) AS balance FROM wallet_transactions')
    .get() as { balance: number };
  return Math.round(Number(row.balance ?? 0));
}

/** Legt Starter-Inventar und ein gemütliches Standardzimmer an, falls noch nichts existiert. */
export function ensureRoom(): void {
  const db = getDb();
  const now = nowIso();
  const tx = db.transaction(() => {
    const insertInventory = db.prepare('INSERT OR IGNORE INTO inventory (item_id, purchased_at) VALUES (?, ?)');
    for (const id of STARTER_ITEM_IDS) insertInventory.run(id, now);
    const state = db.prepare('SELECT id FROM room_state WHERE id = 1').get();
    if (!state) {
      db.prepare(
        `INSERT INTO room_state (id, placements, wall, floor, day_mode, updated_at)
         VALUES (1, ?, ?, ?, 0, ?)`,
      ).run(JSON.stringify(DEFAULT_ROOM_PLACEMENTS), DEFAULT_WALL, DEFAULT_FLOOR, now);
    }
  });
  tx();
}

function normalizeStoredPlacements(raw: string): RoomPlacement[] {
  const parsed = safeJson<unknown>(raw, []);
  if (!Array.isArray(parsed)) return [];
  const owned = getOwnedIds();
  const result: RoomPlacement[] = [];
  const seenInstances = new Set<string>();
  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const itemId = String(item.itemId ?? '');
    const def = ROOM_ITEM_BY_ID[itemId];
    if (!def || !owned.has(itemId) || def.category === 'wall' || def.category === 'floor') continue;
    const instanceId = String(item.instanceId ?? '') || crypto.randomUUID();
    if (seenInstances.has(instanceId)) continue;
    seenInstances.add(instanceId);
    const x = Number(item.x);
    const y = Number(item.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    result.push({
      instanceId,
      itemId,
      x: round(Math.min(100, Math.max(0, x)), 2),
      y: round(Math.min(100, Math.max(0, y)), 2),
      rotation: ((Math.trunc(Number(item.rotation) || 0) % 4) + 4) % 4,
      flip: Boolean(item.flip),
      layer: Math.min(10, Math.max(0, Math.trunc(Number(item.layer) || 2))),
    });
    if (result.length >= MAX_ROOM_PLACEMENTS) break;
  }
  return result;
}

export function getRoomView(): RoomView {
  ensureRoom();
  const db = getDb();
  const state = db.prepare('SELECT * FROM room_state WHERE id = 1').get() as RoomStateRow;
  const owned = getOwnedIds();
  let placements = normalizeStoredPlacements(state.placements);
  if (placements.length > MAX_ROOM_PLACEMENTS) placements = placements.slice(0, MAX_ROOM_PLACEMENTS);
  const placedCounts = new Map<string, number>();
  for (const placement of placements) placedCounts.set(placement.itemId, (placedCounts.get(placement.itemId) ?? 0) + 1);

  const wall = ROOM_ITEM_BY_ID[state.wall]?.category === 'wall' && owned.has(state.wall) ? state.wall : DEFAULT_WALL;
  const floor = ROOM_ITEM_BY_ID[state.floor]?.category === 'floor' && owned.has(state.floor) ? state.floor : DEFAULT_FLOOR;

  const settings = getSettings();
  return {
    enabled: settings.gamification.enabled,
    placements,
    wall,
    floor,
    dayMode: Boolean(state.day_mode),
    balance: getBalance(),
    inventory: [...owned],
    items: ROOM_ITEMS.map((it) => ({
      ...it,
      owned: owned.has(it.id),
      placedCount: placedCounts.get(it.id) ?? 0,
    })),
    walls: getWalls().map((it) => ({ ...it, owned: owned.has(it.id) })),
    floors: getFloors().map((it) => ({ ...it, owned: owned.has(it.id) })),
    categories: [],
    maxPlacements: MAX_ROOM_PLACEMENTS,
    updatedAt: state.updated_at,
  };
}

export interface RoomStateInput {
  placements?: unknown;
  wall?: unknown;
  floor?: unknown;
  dayMode?: unknown;
}

/** Validiert und speichert den Raumzustand. Es werden nur tatsächlich besessene Gegenstände erlaubt. */
export function saveRoomState(input: RoomStateInput): RoomView {
  ensureRoom();
  const db = getDb();
  const owned = getOwnedIds();
  const settings = getSettings();
  const current = db.prepare('SELECT * FROM room_state WHERE id = 1').get() as RoomStateRow;
  const now = nowIso();

  let placementsRaw: unknown = input.placements;
  if (placementsRaw === undefined) placementsRaw = safeJson<unknown>(current.placements, []);

  if (!Array.isArray(placementsRaw)) throw badRequest('Ungültige Platzierungen.');
  if (placementsRaw.length > MAX_ROOM_PLACEMENTS) {
    throw badRequest(`Es sind höchstens ${MAX_ROOM_PLACEMENTS} Gegenstände im Zimmer erlaubt.`);
  }

  const placements: RoomPlacement[] = [];
  const instanceIds = new Set<string>();
  for (const raw of placementsRaw) {
    if (!raw || typeof raw !== 'object') throw badRequest('Ungültiger Gegenstand in den Platzierungen.');
    const entry = raw as Record<string, unknown>;
    const instanceId = String(entry.instanceId ?? '').trim();
    if (!instanceId) throw badRequest('Platzierung ohne eindeutige ID.');
    if (instanceIds.has(instanceId)) throw badRequest('Doppelte Platzierungs-ID.');
    const itemId = String(entry.itemId ?? '');
    const def = ROOM_ITEM_BY_ID[itemId];
    if (!def) throw badRequest('Unbekannter Gegenstand.');
    if (def.category === 'wall' || def.category === 'floor') {
      throw badRequest('Wandfarben und Bodenbeläge werden nicht als Gegenstand platziert.');
    }
    if (!owned.has(itemId)) throw badRequest(`„${def.name}“ befindet sich nicht in deinem Inventar.`);
    const x = Number(entry.x);
    const y = Number(entry.y);
    if (!Number.isFinite(x) || x < 0 || x > 100 || !Number.isFinite(y) || y < 0 || y > 100) {
      throw badRequest('Positionen müssen zwischen 0 und 100 liegen.');
    }
    const rotation = Number(entry.rotation ?? 0);
    if (!Number.isInteger(rotation) || rotation < 0 || rotation > 3) {
      throw badRequest('Rotation muss 0, 1, 2 oder 3 sein.');
    }
    const layer = Number(entry.layer ?? 2);
    if (!Number.isFinite(layer) || layer < 0 || layer > 10) {
      throw badRequest('Ebene muss zwischen 0 und 10 liegen.');
    }
    instanceIds.add(instanceId);
    placements.push({
      instanceId,
      itemId,
      x: round(x, 2),
      y: round(y, 2),
      rotation,
      flip: Boolean(entry.flip),
      layer: Math.trunc(layer),
    });
  }

  let wall = current.wall;
  if (input.wall !== undefined) {
    const candidate = String(input.wall);
    const def = ROOM_ITEM_BY_ID[candidate];
    if (!def || def.category !== 'wall') throw badRequest('Unbekannte Wandfarbe.');
    if (!owned.has(candidate)) throw badRequest('Diese Wandfarbe wurde noch nicht gekauft.');
    wall = candidate;
  }
  let floor = current.floor;
  if (input.floor !== undefined) {
    const candidate = String(input.floor);
    const def = ROOM_ITEM_BY_ID[candidate];
    if (!def || def.category !== 'floor') throw badRequest('Unbekannter Bodenbelag.');
    if (!owned.has(candidate)) throw badRequest('Dieser Bodenbelag wurde noch nicht gekauft.');
    floor = candidate;
  }
  const dayMode = input.dayMode !== undefined ? (input.dayMode ? 1 : 0) : current.day_mode;
  void settings;

  db.prepare(
    `UPDATE room_state SET placements = ?, wall = ?, floor = ?, day_mode = ?, updated_at = ? WHERE id = 1`,
  ).run(JSON.stringify(placements), wall, floor, dayMode, now);

  return getRoomView();
}

export function buyRoomItem(itemIdInput: unknown): { owned: true; balance: number; itemId: string } {
  ensureRoom();
  const db = getDb();
  const settings = getSettings();
  if (!settings.gamification.enabled) {
    throw badRequest('Gamification ist deaktiviert. Der Shop ist daher nicht verfügbar.');
  }
  const itemId = String(itemIdInput ?? '');
  const def = ROOM_ITEM_BY_ID[itemId];
  if (!def) throw notFound('Dieser Gegenstand existiert nicht.');
  const owned = getOwnedIds();
  if (owned.has(itemId)) throw conflict('Dieser Gegenstand befindet sich bereits in deinem Inventar.');
  const balance = getBalance();
  if (def.price > balance) {
    throw badRequest('Nicht genug Fokusmünzen. Du verdienst weitere Münzen durch abgeschlossene Lernzeit.');
  }
  const now = nowIso();
  const tx = db.transaction(() => {
    if (def.price > 0) {
      db.prepare(
        `INSERT INTO wallet_transactions (id, amount, reason, source_type, source_id, created_at)
         VALUES (?, ?, 'Shop-Kauf', 'shop', ?, ?)`,
      ).run(crypto.randomUUID(), -Math.round(def.price), itemId, now);
    }
    db.prepare('INSERT OR IGNORE INTO inventory (item_id, purchased_at) VALUES (?, ?)').run(itemId, now);
  });
  tx();
  return { owned: true, balance: getBalance(), itemId };
}
