import crypto from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { createEmptyCard, fsrs, generatorParameters } from 'ts-fsrs';
import { getDb } from '../db';
import { badRequest, notFound } from '../lib/errors';
import {
  addDaysKey,
  clamp,
  dateKey,
  daysBetween,
  nowIso,
  parseDateKey,
  parseJsonArray,
  round,
  startOfWeekKey,
} from '../lib/time';
import { getSettings } from '../services/settings';
import { awardXp, checkAchievements } from '../services/gamification';

interface DeckRow {
  id: string;
  name: string;
  parent_id: string | null;
  module_id: string | null;
  description: string;
  color: string;
  created_at: string;
  updated_at: string;
}

interface CardRow {
  id: string;
  deck_id: string;
  front: string;
  back: string;
  type: string;
  tags: string;
  image_url: string;
  suspended: number;
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  learning_steps: number;
  state: number;
  last_review: string | null;
  created_at: string;
  updated_at: string;
}

interface DeckCounts {
  total: number;
  due: number;
  new: number;
  learning: number;
  review: number;
  suspended: number;
  difficult: number;
}

interface FsrsCardLike {
  due: Date;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  learning_steps: number;
  state: number;
  last_review?: Date;
}

interface FsrsNextCard {
  due: Date;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  learning_steps: number;
  state: number;
  last_review?: Date;
}

const COLOR_PALETTE = ['#818CF8', '#34D399', '#FBBF24', '#F472B6', '#38BDF8', '#A78BFA', '#FB7185', '#2DD4BF'];
const VALID_TYPES = new Set(['basic', 'cloze']);

function deckOut(row: DeckRow) {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parent_id,
    moduleId: row.module_id,
    description: row.description,
    color: row.color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function cardOut(row: CardRow) {
  return {
    id: row.id,
    deckId: row.deck_id,
    front: row.front,
    back: row.back,
    type: row.type,
    tags: parseJsonArray<string>(row.tags),
    imageUrl: row.image_url,
    suspended: Boolean(row.suspended),
    due: row.due,
    stability: row.stability,
    difficulty: row.difficulty,
    elapsedDays: row.elapsed_days,
    scheduledDays: row.scheduled_days,
    reps: row.reps,
    lapses: row.lapses,
    learningSteps: row.learning_steps,
    state: row.state,
    lastReview: row.last_review,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getDecks(): DeckRow[] {
  return getDb().prepare('SELECT * FROM flashcard_decks ORDER BY created_at ASC, name COLLATE NOCASE ASC').all() as DeckRow[];
}

function getDeck(id: string): DeckRow {
  const row = getDb().prepare('SELECT * FROM flashcard_decks WHERE id = ?').get(id) as DeckRow | undefined;
  if (!row) throw notFound('Karteikarten-Stapel nicht gefunden.');
  return row;
}

function getCard(id: string): CardRow {
  const row = getDb().prepare('SELECT * FROM flashcards WHERE id = ?').get(id) as CardRow | undefined;
  if (!row) throw notFound('Karteikarte nicht gefunden.');
  return row;
}

function getSubtreeIds(rootId: string, decks: DeckRow[]): Set<string> {
  const ids = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const deck of decks) {
      if (deck.parent_id && ids.has(deck.parent_id) && !ids.has(deck.id)) {
        ids.add(deck.id);
        changed = true;
      }
    }
  }
  return ids;
}

function emptyCounts(): DeckCounts {
  return { total: 0, due: 0, new: 0, learning: 0, review: 0, suspended: 0, difficult: 0 };
}

function addCounts(target: DeckCounts, source: DeckCounts): void {
  target.total += source.total;
  target.due += source.due;
  target.new += source.new;
  target.learning += source.learning;
  target.review += source.review;
  target.suspended += source.suspended;
  target.difficult += source.difficult;
}

function normalizeTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    const tag = String(item ?? '').trim().slice(0, 40);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
    if (result.length >= 20) break;
  }
  return result;
}

function normalizeText(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function normalizeOptionalId(value: unknown): string | null {
  const v = String(value ?? '').trim();
  return v ? v : null;
}

function isDue(due: string, nowMs: number): boolean {
  const ms = Date.parse(due);
  return Number.isFinite(ms) && ms <= nowMs;
}

function isDifficult(row: { lapses: number; reps: number; difficulty: number }): boolean {
  return row.lapses >= 2 || (row.reps > 0 && row.difficulty >= 7);
}

/* ------------------------------------------------------------------ */
/* CSV-Helfer                                                          */
/* ------------------------------------------------------------------ */

export function detectDelimiter(text: string): string {
  const firstLine = text.replace(/^\uFEFF/, '').split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
  let inQuotes = false;
  const counts: Record<string, number> = { ';': 0, ',': 0, '\t': 0 };
  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i];
    if (ch === '"') {
      if (inQuotes && firstLine[i + 1] === '"') i += 1;
      else inQuotes = !inQuotes;
    } else if (!inQuotes && ch in counts) {
      counts[ch] += 1;
    }
  }
  if (counts[';'] > 0) return ';';
  if (counts['\t'] > 0) return '\t';
  return ',';
}

export function parseCsv(text: string, delimiter?: string): string[][] {
  const input = text.replace(/^\uFEFF/, '');
  const delim = delimiter ?? detectDelimiter(input);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim().length > 0)) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim().length > 0)) rows.push(row);
  }
  return rows;
}

export function csvEscape(value: string): string {
  const text = String(value ?? '');
  if (/[",;\n\r\t]/.test(text) || text.startsWith(' ') || text.endsWith(' ')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function splitTags(value: string): string[] {
  return normalizeTags(value.split(/[|,]/).map((tag) => tag.trim()));
}

function looksLikeHeader(row: string[]): boolean {
  const first = (row[0] ?? '').trim().toLowerCase();
  const second = (row[1] ?? '').trim().toLowerCase();
  return ['front', 'vorderseite', 'frage', 'question'].includes(first) && ['back', 'rückseite', 'antwort', 'answer'].includes(second);
}

/* ------------------------------------------------------------------ */
/* FSRS                                                                */
/* ------------------------------------------------------------------ */

const scheduler = fsrs(generatorParameters({ enable_fuzz: true, enable_short_term: true }));

function toFsrsCard(row: CardRow): FsrsCardLike {
  const card: FsrsCardLike = {
    due: new Date(row.due),
    stability: Number(row.stability) || 0,
    difficulty: Number(row.difficulty) || 0,
    scheduled_days: Number(row.scheduled_days) || 0,
    reps: Number(row.reps) || 0,
    lapses: Number(row.lapses) || 0,
    learning_steps: Number(row.learning_steps) || 0,
    state: Number(row.state) || 0,
  };
  if (row.last_review) {
    const last = new Date(row.last_review);
    if (Number.isFinite(last.getTime())) card.last_review = last;
  }
  if (!Number.isFinite(card.due.getTime())) card.due = new Date();
  return card;
}

function scheduleReview(row: CardRow, rating: number, now: Date): { next: FsrsNextCard; logScheduledDays: number } {
  const current = toFsrsCard(row);
  const result = scheduler.repeat(current as never, now) as unknown as Record<number, { card: FsrsNextCard; log?: { scheduled_days?: number } }>;
  const entry = result[rating];
  if (!entry || !entry.card) throw badRequest('Die Bewertung konnte nicht berechnet werden.');
  return { next: entry.card, logScheduledDays: Number(entry.log?.scheduled_days ?? entry.card.scheduled_days ?? 0) };
}

/* ------------------------------------------------------------------ */
/* Routen                                                              */
/* ------------------------------------------------------------------ */

const flashcardRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/flashcards/overview', async () => {
    const db = getDb();
    const decks = getDecks();
    const now = new Date();
    const nowMs = now.getTime();
    const todayKey = dateKey(now);

    const cardRows = db
      .prepare('SELECT id, deck_id, front, back, type, tags, suspended, due, stability, difficulty, elapsed_days, scheduled_days, reps, lapses, learning_steps, state, last_review, image_url, created_at, updated_at FROM flashcards')
      .all() as CardRow[];

    const stats = {
      totalCards: 0,
      dueToday: 0,
      newCards: 0,
      learnedCards: 0,
      difficultCards: 0,
      suspendedCards: 0,
      reviewedToday: 0,
      flashcardMinutesToday: 0,
      flashcardMinutesWeek: 0,
      totalReviews: 0,
    };

    const direct = new Map<string, DeckCounts>();
    for (const deck of decks) direct.set(deck.id, emptyCounts());

    const forecastMap = new Map<string, number>();
    const forecast: { date: string; count: number }[] = [];
    for (let i = 0; i < 14; i += 1) {
      const key = addDaysKey(todayKey, i);
      forecastMap.set(key, 0);
      forecast.push({ date: key, count: 0 });
    }

    const difficultList: { id: string; front: string; deckId: string; deckName: string; lapses: number; difficulty: number; due: string }[] = [];
    const deckNameMap = new Map(decks.map((d) => [d.id, d.name]));

    for (const card of cardRows) {
      stats.totalCards += 1;
      const suspended = Boolean(card.suspended);
      const dueNow = isDue(card.due, nowMs);
      const counts = direct.get(card.deck_id);
      if (counts) counts.total += 1;

      if (suspended) {
        stats.suspendedCards += 1;
        if (counts) counts.suspended += 1;
        continue;
      }
      if (dueNow) {
        stats.dueToday += 1;
        if (counts) counts.due += 1;
        const key = dateKey(card.due);
        if (forecastMap.has(key)) forecastMap.set(key, (forecastMap.get(key) ?? 0) + 1);
        else forecastMap.set(todayKey, (forecastMap.get(todayKey) ?? 0) + 1);
      } else {
        const diff = daysBetween(todayKey, dateKey(card.due));
        if (diff >= 0 && diff < 14) {
          const key = addDaysKey(todayKey, diff);
          if (forecastMap.has(key)) forecastMap.set(key, (forecastMap.get(key) ?? 0) + 1);
        }
      }
      if (Number(card.state) === 0) {
        stats.newCards += 1;
        if (counts) counts.new += 1;
      }
      if (Number(card.state) === 1 || Number(card.state) === 3) {
        if (counts) counts.learning += 1;
      }
      if (Number(card.state) === 2) {
        if (counts) counts.review += 1;
      }
      if (Number(card.reps) > 0) stats.learnedCards += 1;
      if (isDifficult({ lapses: Number(card.lapses), reps: Number(card.reps), difficulty: Number(card.difficulty) })) {
        stats.difficultCards += 1;
        if (counts) counts.difficult += 1;
        difficultList.push({
          id: card.id,
          front: card.front.slice(0, 140),
          deckId: card.deck_id,
          deckName: deckNameMap.get(card.deck_id) ?? 'Unbekannter Stapel',
          lapses: Number(card.lapses),
          difficulty: round(Number(card.difficulty) || 0, 1),
          due: card.due,
        });
      }
    }

    for (const item of forecast) item.count = forecastMap.get(item.date) ?? 0;

    // Aggregierte Zähler inkl. Unterdecks
    const decksOut = decks.map((deck) => {
      const aggregate = emptyCounts();
      for (const id of getSubtreeIds(deck.id, decks)) {
        const own = direct.get(id);
        if (own) addCounts(aggregate, own);
      }
      return { ...deckOut(deck), counts: aggregate };
    });

    // Wiederholungen heute / Woche
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const weekStart = parseDateKey(startOfWeekKey(now));
    const reviewRows = db
      .prepare('SELECT rating, reviewed_at, elapsed_ms FROM card_reviews WHERE reviewed_at >= ?')
      .all(weekStart.toISOString()) as { rating: number; reviewed_at: string; elapsed_ms: number }[];
    let todayMs = 0;
    let weekMs = 0;
    for (const review of reviewRows) {
      const ms = clamp(Number(review.elapsed_ms) || 0, 0, 120000);
      weekMs += ms;
      if (Date.parse(review.reviewed_at) >= todayStart.getTime()) {
        stats.reviewedToday += 1;
        todayMs += ms;
      }
    }
    const totalReviewsRow = db.prepare('SELECT COUNT(*) AS c FROM card_reviews').get() as { c: number };
    stats.totalReviews = totalReviewsRow.c;
    stats.flashcardMinutesToday = round(todayMs / 60000, 1);
    stats.flashcardMinutesWeek = round(weekMs / 60000, 1);

    const modules = db
      .prepare('SELECT id, name, color FROM modules WHERE archived = 0 ORDER BY name COLLATE NOCASE')
      .all() as { id: string; name: string; color: string }[];

    const recentReviews = db
      .prepare(
        `SELECT r.reviewed_at AS reviewedAt, r.rating AS rating, c.front AS cardFront, d.name AS deckName
         FROM card_reviews r
         JOIN flashcards c ON c.id = r.card_id
         JOIN flashcard_decks d ON d.id = c.deck_id
         ORDER BY r.reviewed_at DESC LIMIT 10`,
      )
      .all() as { reviewedAt: string; rating: number; cardFront: string; deckName: string }[];

    difficultList.sort((a, b) => b.lapses - a.lapses || b.difficulty - a.difficulty);
    const difficultCardsList = difficultList.slice(0, 12).map((item) => ({
      ...item,
      front: item.front.replace(/\s+/g, ' '),
    }));

    return {
      decks: decksOut,
      stats,
      forecast,
      modules,
      recentReviews: recentReviews.map((r) => ({ ...r, cardFront: r.cardFront.replace(/\s+/g, ' ').slice(0, 120) })),
      difficultCardsList,
    };
  });

  /* ---------------------------- Decks ---------------------------- */

  fastify.get('/flashcards/decks', async () => {
    const decks = getDecks();
    return { decks: decks.map(deckOut) };
  });

  fastify.post('/flashcards/decks', async (request, reply) => {
    const db = getDb();
    const body = (request.body ?? {}) as Record<string, unknown>;
    const name = normalizeText(body.name, 120);
    if (!name) throw badRequest('Bitte einen Namen für den Stapel eingeben.');
    const parentId = normalizeOptionalId(body.parentId);
    if (parentId) getDeck(parentId);
    const moduleId = normalizeOptionalId(body.moduleId);
    if (moduleId) {
      const moduleExists = db.prepare('SELECT id FROM modules WHERE id = ?').get(moduleId);
      if (!moduleExists) throw badRequest('Das gewählte Studienfach existiert nicht.');
    }
    const color = /^#[0-9a-fA-F]{6}$/.test(String(body.color ?? '')) ? String(body.color) : COLOR_PALETTE[0];
    const now = nowIso();
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO flashcard_decks (id, name, parent_id, module_id, description, color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, name, parentId, moduleId, normalizeText(body.description, 1000), color, now, now);
    return reply.code(201).send({ deck: deckOut(getDeck(id)) });
  });

  fastify.patch('/flashcards/decks/:id', async (request) => {
    const db = getDb();
    const { id } = request.params as { id: string };
    const existing = getDeck(id);
    const body = (request.body ?? {}) as Record<string, unknown>;

    const name = body.name !== undefined ? normalizeText(body.name, 120) : existing.name;
    if (!name) throw badRequest('Bitte einen Namen für den Stapel eingeben.');

    let parentId = existing.parent_id;
    if (body.parentId !== undefined) {
      parentId = normalizeOptionalId(body.parentId);
      if (parentId === id) throw badRequest('Ein Stapel kann nicht sein eigener Überstapel sein.');
      if (parentId) {
        getDeck(parentId);
        const subtree = getSubtreeIds(id, getDecks());
        if (subtree.has(parentId)) throw badRequest('Ein Stapel kann nicht unter einem eigenen Unterstapel einsortiert werden.');
      }
    }

    let moduleId = existing.module_id;
    if (body.moduleId !== undefined) {
      moduleId = normalizeOptionalId(body.moduleId);
      if (moduleId && !db.prepare('SELECT id FROM modules WHERE id = ?').get(moduleId)) {
        throw badRequest('Das gewählte Studienfach existiert nicht.');
      }
    }

    const description = body.description !== undefined ? normalizeText(body.description, 1000) : existing.description;
    const color = body.color !== undefined && /^#[0-9a-fA-F]{6}$/.test(String(body.color)) ? String(body.color) : existing.color;

    db.prepare(
      `UPDATE flashcard_decks SET name = ?, parent_id = ?, module_id = ?, description = ?, color = ?, updated_at = ? WHERE id = ?`,
    ).run(name, parentId, moduleId, description, color, nowIso(), id);
    return { deck: deckOut(getDeck(id)) };
  });

  fastify.delete('/flashcards/decks/:id', async (request) => {
    const { id } = request.params as { id: string };
    getDeck(id);
    getDb().prepare('DELETE FROM flashcard_decks WHERE id = ?').run(id);
    return { ok: true };
  });

  /* ---------------------------- Karten --------------------------- */

  fastify.get('/flashcards/cards', async (request) => {
    const db = getDb();
    const query = request.query as {
      deckId?: string;
      search?: string;
      tag?: string;
      due?: string;
      suspended?: string;
      limit?: string;
    };
    const decks = getDecks();
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (query.deckId) {
      const deck = getDeck(query.deckId);
      const ids = [...getSubtreeIds(deck.id, decks)];
      conditions.push(`deck_id IN (${ids.map(() => '?').join(',')})`);
      params.push(...ids);
    }
    if (query.search && query.search.trim()) {
      const escaped = `%${query.search.trim().replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
      conditions.push("(front LIKE ? ESCAPE '\\' OR back LIKE ? ESCAPE '\\' OR tags LIKE ? ESCAPE '\\')");
      params.push(escaped, escaped, escaped);
    }
    if (query.due === '1' || query.due === 'true') {
      conditions.push('due <= ? AND suspended = 0');
      params.push(nowIso());
    }
    if (query.suspended === '1' || query.suspended === 'true') conditions.push('suspended = 1');
    if (query.suspended === '0' || query.suspended === 'false') conditions.push('suspended = 0');

    const limit = clamp(Math.round(Number(query.limit ?? 500)) || 500, 1, 2000);
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM flashcards ${where} ORDER BY due ASC, created_at DESC LIMIT ?`)
      .all(...params, limit) as CardRow[];

    let cards = rows.map(cardOut);
    if (query.tag && query.tag.trim()) {
      const wanted = query.tag.trim().toLowerCase();
      cards = cards.filter((card) => card.tags.some((tag) => tag.toLowerCase() === wanted));
    }
    return { cards };
  });

  fastify.get('/flashcards/cards/:id', async (request) => {
    const { id } = request.params as { id: string };
    return { card: cardOut(getCard(id)) };
  });

  fastify.post('/flashcards/cards', async (request, reply) => {
    const db = getDb();
    const body = (request.body ?? {}) as Record<string, unknown>;
    const deckId = normalizeOptionalId(body.deckId);
    if (!deckId) throw badRequest('Bitte einen Stapel auswählen.');
    getDeck(deckId);
    const front = String(body.front ?? '').trim().slice(0, 20000);
    const back = String(body.back ?? '').trim().slice(0, 20000);
    if (!front) throw badRequest('Die Vorderseite darf nicht leer sein.');
    const type = VALID_TYPES.has(String(body.type)) ? String(body.type) : /{{c\d+::/.test(front) ? 'cloze' : 'basic';
    if (type === 'basic' && !back) throw badRequest('Die Rückseite darf nicht leer sein.');
    const tags = normalizeTags(body.tags);
    const imageUrl = normalizeText(body.imageUrl, 2000);
    const now = new Date();
    const empty = createEmptyCard(now);
    const id = crypto.randomUUID();
    const nowString = now.toISOString();
    db.prepare(
      `INSERT INTO flashcards (
        id, deck_id, front, back, type, tags, image_url, suspended, due, stability, difficulty,
        elapsed_days, scheduled_days, reps, lapses, learning_steps, state, last_review, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?, ?, ?, ?, ?, NULL, ?, ?)`,
    ).run(
      id,
      deckId,
      front,
      back,
      type,
      JSON.stringify(tags),
      imageUrl,
      empty.due.toISOString(),
      Number(empty.stability) || 0,
      Number(empty.difficulty) || 0,
      Number(empty.scheduled_days) || 0,
      Number(empty.reps) || 0,
      Number(empty.lapses) || 0,
      Number(empty.learning_steps) || 0,
      Number(empty.state) || 0,
      nowString,
      nowString,
    );
    return reply.code(201).send({ card: cardOut(getCard(id)) });
  });

  fastify.patch('/flashcards/cards/:id', async (request) => {
    const db = getDb();
    const { id } = request.params as { id: string };
    const existing = getCard(id);
    const body = (request.body ?? {}) as Record<string, unknown>;

    const deckId = body.deckId !== undefined ? normalizeOptionalId(body.deckId) : existing.deck_id;
    if (!deckId) throw badRequest('Bitte einen Stapel auswählen.');
    getDeck(deckId);

    const front = body.front !== undefined ? String(body.front).trim().slice(0, 20000) : existing.front;
    const back = body.back !== undefined ? String(body.back).trim().slice(0, 20000) : existing.back;
    if (!front) throw badRequest('Die Vorderseite darf nicht leer sein.');
    let type = existing.type;
    if (body.type !== undefined) type = VALID_TYPES.has(String(body.type)) ? String(body.type) : 'basic';
    if (type === 'basic' && !back) throw badRequest('Die Rückseite darf nicht leer sein.');
    const tags = body.tags !== undefined ? normalizeTags(body.tags) : parseJsonArray<string>(existing.tags);
    const imageUrl = body.imageUrl !== undefined ? normalizeText(body.imageUrl, 2000) : existing.image_url;
    const suspended = body.suspended !== undefined ? (body.suspended ? 1 : 0) : existing.suspended;

    db.prepare(
      `UPDATE flashcards SET deck_id = ?, front = ?, back = ?, type = ?, tags = ?, image_url = ?, suspended = ?, updated_at = ? WHERE id = ?`,
    ).run(deckId, front, back, type, JSON.stringify(tags), imageUrl, suspended, nowIso(), id);
    return { card: cardOut(getCard(id)) };
  });

  fastify.delete('/flashcards/cards/:id', async (request) => {
    const { id } = request.params as { id: string };
    getCard(id);
    getDb().prepare('DELETE FROM flashcards WHERE id = ?').run(id);
    return { ok: true };
  });

  /* --------------------------- Bewerten -------------------------- */

  fastify.post('/flashcards/cards/:id/review', async (request) => {
    const db = getDb();
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { rating?: unknown; elapsedMs?: unknown };
    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 4) {
      throw badRequest('Ungültige Bewertung. Erlaubt sind 1 (Vergessen) bis 4 (Einfach).');
    }
    const row = getCard(id);
    const now = new Date();
    const { next, logScheduledDays } = scheduleReview(row, rating, now);
    const nowString = now.toISOString();
    const elapsedMs = Math.round(clamp(Number(body.elapsedMs) || 0, 0, 120000));
    const lastReview = row.last_review ? new Date(row.last_review) : null;
    const elapsedDays = lastReview && Number.isFinite(lastReview.getTime()) ? Math.max(0, (now.getTime() - lastReview.getTime()) / 86400000) : 0;
    const dueDate = next.due instanceof Date && Number.isFinite(next.due.getTime()) ? next.due : now;
    const nextLastReview = next.last_review instanceof Date && Number.isFinite(next.last_review.getTime()) ? next.last_review : now;
    const stateBefore = Number(row.state) || 0;
    const stateAfter = Number(next.state) || 0;
    const reviewId = crypto.randomUUID();

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE flashcards SET
          due = ?, stability = ?, difficulty = ?, elapsed_days = ?, scheduled_days = ?,
          reps = ?, lapses = ?, learning_steps = ?, state = ?, last_review = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        dueDate.toISOString(),
        Number(next.stability) || 0,
        Number(next.difficulty) || 0,
        round(elapsedDays, 4),
        Number(next.scheduled_days) || 0,
        Math.max(0, Number(next.reps) || 0),
        Math.max(0, Number(next.lapses) || 0),
        Math.max(0, Number(next.learning_steps) || 0),
        stateAfter,
        nextLastReview.toISOString(),
        nowString,
        id,
      );
      db.prepare(
        `INSERT INTO card_reviews (id, card_id, rating, reviewed_at, scheduled_days, elapsed_ms, state_before, state_after)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(reviewId, id, rating, nowString, Number(logScheduledDays) || 0, elapsedMs, stateBefore, stateAfter);
    });
    tx();

    try {
      const settings = getSettings();
      awardXp({
        amount: settings.gamification.xpPerCardReview,
        reason: 'Karteikarte wiederholt',
        sourceType: 'card_review',
        sourceId: reviewId,
      });
      checkAchievements();
    } catch (error) {
      console.error('[flashcards] Belohnung konnte nicht verbucht werden:', error);
    }

    const updated = getCard(id);
    return {
      card: cardOut(updated),
      review: {
        id: reviewId,
        rating,
        reviewedAt: nowString,
        scheduledDays: Number(logScheduledDays) || 0,
        elapsedMs,
      },
      nextDue: dueDate.toISOString(),
    };
  });

  /* ------------------------ Review-Verlauf ----------------------- */

  fastify.get('/flashcards/reviews', async (request) => {
    const days = clamp(Math.round(Number((request.query as { days?: string }).days ?? 30)) || 30, 1, 365);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const fromKey = addDaysKey(dateKey(today), -(days - 1));
    const fromDate = parseDateKey(fromKey);
    const rows = getDb()
      .prepare('SELECT rating, reviewed_at FROM card_reviews WHERE reviewed_at >= ? ORDER BY reviewed_at ASC')
      .all(fromDate.toISOString()) as { rating: number; reviewed_at: string }[];
    const map = new Map<string, { count: number; ratingSum: number }>();
    for (const row of rows) {
      const key = dateKey(row.reviewed_at);
      const entry = map.get(key) ?? { count: 0, ratingSum: 0 };
      entry.count += 1;
      entry.ratingSum += Number(row.rating) || 0;
      map.set(key, entry);
    }
    const reviews: { date: string; count: number; avgRating: number }[] = [];
    for (let i = 0; i < days; i += 1) {
      const key = addDaysKey(fromKey, i);
      const entry = map.get(key);
      reviews.push({
        date: key,
        count: entry?.count ?? 0,
        avgRating: entry && entry.count > 0 ? round(entry.ratingSum / entry.count, 2) : 0,
      });
    }
    return { reviews };
  });

  /* --------------------------- Import ---------------------------- */

  fastify.post('/flashcards/import', async (request, reply) => {
    const db = getDb();
    const body = (request.body ?? {}) as { deckId?: unknown; deckName?: unknown; csv?: unknown };
    const csvText = String(body.csv ?? '');
    if (!csvText.trim()) throw badRequest('Die CSV-Datei ist leer.');
    if (csvText.length > 20 * 1024 * 1024) throw badRequest('Die CSV-Datei ist zu groß (maximal 20 MB).');

    const rows = parseCsv(csvText);
    if (rows.length === 0) throw badRequest('In der CSV-Datei wurden keine Zeilen gefunden.');

    let deckId = normalizeOptionalId(body.deckId);
    if (!deckId) {
      const deckName = normalizeText(body.deckName, 120) || 'Importierter Stapel';
      const now = nowIso();
      deckId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO flashcard_decks (id, name, parent_id, module_id, description, color, created_at, updated_at)
         VALUES (?, ?, NULL, NULL, ?, ?, ?, ?)`,
      ).run(deckId, deckName, 'Per CSV importiert', COLOR_PALETTE[2], now, now);
    } else {
      getDeck(deckId);
    }

    let startIndex = 0;
    let frontIdx = 0;
    let backIdx = 1;
    let typeIdx = 2;
    let tagsIdx = 3;
    if (looksLikeHeader(rows[0])) {
      const header = rows[0].map((cell) => cell.trim().toLowerCase());
      const find = (names: string[], fallback: number) => {
        const idx = header.findIndex((cell) => names.includes(cell));
        return idx >= 0 ? idx : fallback;
      };
      frontIdx = find(['front', 'vorderseite', 'frage', 'question'], 0);
      backIdx = find(['back', 'rückseite', 'antwort', 'answer'], 1);
      typeIdx = find(['type', 'typ'], 2);
      tagsIdx = find(['tags', 'tag', 'schlagwörter'], 3);
      startIndex = 1;
    }

    const now = new Date();
    const nowString = now.toISOString();
    const insert = db.prepare(
      `INSERT INTO flashcards (
        id, deck_id, front, back, type, tags, image_url, suspended, due, stability, difficulty,
        elapsed_days, scheduled_days, reps, lapses, learning_steps, state, last_review, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, '', 0, ?, 0, 0, 0, 0, 0, 0, 0, 0, NULL, ?, ?)`,
    );

    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];
    const seen = new Set<string>();
    const toInsert: { front: string; back: string; type: string; tags: string[] }[] = [];
    for (let i = startIndex; i < rows.length; i += 1) {
      const row = rows[i];
      const lineNumber = i + 1;
      const front = String(row[frontIdx] ?? '').trim().slice(0, 20000);
      const back = String(row[backIdx] ?? '').trim().slice(0, 20000);
      if (!front) {
        skipped += 1;
        if (errors.length < 20) errors.push(`Zeile ${lineNumber}: Vorderseite fehlt.`);
        continue;
      }
      const rawType = String(row[typeIdx] ?? '').trim().toLowerCase();
      const type = rawType === 'cloze' || /{{c\d+::/.test(front) ? 'cloze' : 'basic';
      if (type === 'basic' && !back) {
        skipped += 1;
        if (errors.length < 20) errors.push(`Zeile ${lineNumber}: Rückseite fehlt.`);
        continue;
      }
      const tags = splitTags(String(row[tagsIdx] ?? ''));
      const key = `${front}\u0000${back}`;
      if (seen.has(key)) {
        skipped += 1;
        continue;
      }
      seen.add(key);
      toInsert.push({ front, back, type, tags });
    }

    const runInsert = db.transaction(() => {
      for (const entry of toInsert) {
        insert.run(
          crypto.randomUUID(),
          deckId,
          entry.front,
          entry.back,
          entry.type,
          JSON.stringify(entry.tags),
          nowString,
          nowString,
          nowString,
        );
        imported += 1;
      }
    });
    runInsert();

    return reply.code(201).send({ imported, skipped, deckId, errors });
  });

  /* --------------------------- Export ---------------------------- */

  fastify.get('/flashcards/export', async (request, reply) => {
    const db = getDb();
    const query = request.query as { deckId?: string };
    let rows: CardRow[];
    if (query.deckId) {
      const deck = getDeck(query.deckId);
      const decks = getDecks();
      const ids = [...getSubtreeIds(deck.id, decks)];
      rows = db
        .prepare(`SELECT * FROM flashcards WHERE deck_id IN (${ids.map(() => '?').join(',')}) ORDER BY deck_id, created_at ASC`)
        .all(...ids) as CardRow[];
    } else {
      rows = db.prepare('SELECT * FROM flashcards ORDER BY deck_id, created_at ASC').all() as CardRow[];
    }
    const lines = ['front,back,type,tags'];
    for (const row of rows) {
      const tags = parseJsonArray<string>(row.tags).join('|');
      lines.push([csvEscape(row.front), csvEscape(row.back), csvEscape(row.type), csvEscape(tags)].join(','));
    }
    const csv = `${lines.join('\r\n')}\r\n`;
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="focusflow-karten.csv"')
      .send(csv);
  });
};

export default flashcardRoutes;
