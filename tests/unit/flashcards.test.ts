import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initDb, closeDb, getDb } from '../../server/db';
import flashcardRoutes, { csvEscape, detectDelimiter, parseCsv } from '../../server/routes/flashcards';

let app: FastifyInstance;
let tempDir: string;

beforeEach(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'focusflow-flashcards-'));
  initDb({ dataDir: tempDir });
  app = Fastify();
  await app.register(flashcardRoutes, { prefix: '/api' });
  await app.ready();
});

afterEach(async () => {
  await app.close();
  closeDb();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

async function createDeck(payload: Record<string, unknown>) {
  const res = await app.inject({ method: 'POST', url: '/api/flashcards/decks', payload });
  expect(res.statusCode).toBe(201);
  return res.json().deck as { id: string; name: string; parentId: string | null };
}

async function createCard(payload: Record<string, unknown>) {
  const res = await app.inject({ method: 'POST', url: '/api/flashcards/cards', payload });
  expect(res.statusCode).toBe(201);
  return res.json().card as {
    id: string;
    deckId: string;
    type: string;
    tags: string[];
    state: number;
    reps: number;
    due: string;
    stability: number;
  };
}

describe('CSV-Helfer', () => {
  it('erkennt Trennzeichen und parst Anführungszeichen, Kommas und Zeilenumbrüche', () => {
    expect(detectDelimiter('front;back;type;tags\nA;B;basic;x')).toBe(';');
    expect(detectDelimiter('front\tback\ttype\ttags\nA\tB\tbasic\tx')).toBe('\t');
    expect(detectDelimiter('front,back,type,tags\n"A, B",C,basic,"x|y"')).toBe(',');

    const rows = parseCsv('front,back,type,tags\r\n"Was ist ""ACID""?","Atomicity,\nConsistency",basic,"db|sql"\r\nA,B,basic,');
    expect(rows).toHaveLength(3);
    expect(rows[1][0]).toBe('Was ist "ACID"?');
    expect(rows[1][1]).toBe('Atomicity,\nConsistency');
    expect(rows[1][3]).toBe('db|sql');

    expect(csvEscape('einfach')).toBe('einfach');
    expect(csvEscape('mit, Komma')).toBe('"mit, Komma"');
    expect(csvEscape('mit "Zitat"')).toBe('"mit ""Zitat"""');
  });
});

describe('Karteikarten-API', () => {
  it('legt Stapel und Karten an und aggregiert Zähler inklusive Unterdecks', async () => {
    const parent = await createDeck({ name: 'Datenbanken', color: '#34D399' });
    const child = await createDeck({ name: 'Normalformen', parentId: parent.id });
    const card1 = await createCard({
      deckId: parent.id,
      front: 'Was ist die 3. Normalform?',
      back: 'Keine transitiven Abhängigkeiten.',
      tags: ['db', 'normalisierung', 'DB'],
    });
    expect(card1.tags).toEqual(['db', 'normalisierung']);
    expect(card1.state).toBe(0);
    expect(card1.reps).toBe(0);

    const cloze = await createCard({
      deckId: child.id,
      front: 'Die 1. Normalform fordert {{c1::Atomarität::Eigenschaft}}.',
      back: '',
      type: 'cloze',
    });
    expect(cloze.type).toBe('cloze');

    const overview = (await app.inject({ method: 'GET', url: '/api/flashcards/overview' })).json();
    expect(overview.stats.totalCards).toBe(2);
    expect(overview.stats.dueToday).toBe(2);
    expect(overview.stats.newCards).toBe(2);
    const parentDeck = overview.decks.find((d: { id: string }) => d.id === parent.id);
    expect(parentDeck.counts.total).toBe(2);
    expect(parentDeck.counts.due).toBe(2);
    expect(parentDeck.counts.new).toBe(2);
    const childDeck = overview.decks.find((d: { id: string }) => d.id === child.id);
    expect(childDeck.counts.total).toBe(1);
    expect(overview.forecast).toHaveLength(14);
    expect(overview.forecast[0].count).toBe(2);

    // Unterdeck-Karten werden beim Elternstapel mitgeliefert
    const cards = (await app.inject({ method: 'GET', url: `/api/flashcards/cards?deckId=${parent.id}&due=1` })).json();
    expect(cards.cards).toHaveLength(2);
    // Suche und Tag-Filter
    const search = (await app.inject({ method: 'GET', url: '/api/flashcards/cards?search=Atomarit%C3%A4t' })).json();
    expect(search.cards).toHaveLength(1);
    const tag = (await app.inject({ method: 'GET', url: '/api/flashcards/cards?tag=db' })).json();
    expect(tag.cards).toHaveLength(1);

    // Zyklusschutz
    const cycle = await app.inject({ method: 'PATCH', url: `/api/flashcards/decks/${parent.id}`, payload: { parentId: child.id } });
    expect(cycle.statusCode).toBe(400);
  });

  it('bewertet Karten mit FSRS, verbucht XP idempotent und aktualisiert die Übersicht', async () => {
    const deck = await createDeck({ name: 'Algorithmen' });
    const card = await createCard({ deckId: deck.id, front: 'Komplexität Binary Search', back: 'O(log n)' });
    const before = Date.now();

    const res = await app.inject({
      method: 'POST',
      url: `/api/flashcards/cards/${card.id}/review`,
      payload: { rating: 3, elapsedMs: 4200 },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.review.rating).toBe(3);
    expect(body.review.elapsedMs).toBe(4200);
    expect(body.card.reps).toBe(1);
    expect(body.card.lastReview).toBeTruthy();
    expect(Date.parse(body.nextDue)).toBeGreaterThanOrEqual(before);

    const xp = getDb().prepare("SELECT * FROM xp_events WHERE source_type = 'card_review'").all();
    expect(xp).toHaveLength(1);

    const overview = (await app.inject({ method: 'GET', url: '/api/flashcards/overview' })).json();
    expect(overview.stats.totalReviews).toBe(1);
    expect(overview.stats.reviewedToday).toBe(1);
    expect(overview.stats.learnedCards).toBe(1);
    expect(overview.stats.flashcardMinutesToday).toBeGreaterThan(0);
    expect(overview.stats.dueToday + overview.stats.newCards).toBeGreaterThanOrEqual(0);
    expect(overview.recentReviews).toHaveLength(1);

    // Nochmalige Bewertung „Vergessen“ erhöht Lapses und erzeugt einen zweiten Review-Eintrag
    const again = await app.inject({
      method: 'POST',
      url: `/api/flashcards/cards/${card.id}/review`,
      payload: { rating: 1, elapsedMs: 3000 },
    });
    expect(again.statusCode).toBe(200);
    expect((getDb().prepare('SELECT COUNT(*) AS c FROM card_reviews').get() as { c: number }).c).toBe(2);

    const history = (await app.inject({ method: 'GET', url: '/api/flashcards/reviews?days=7' })).json();
    expect(history.reviews).toHaveLength(7);
    expect(history.reviews[6].count).toBe(2);

    // Ungültige Bewertung
    const invalid = await app.inject({
      method: 'POST',
      url: `/api/flashcards/cards/${card.id}/review`,
      payload: { rating: 9 },
    });
    expect(invalid.statusCode).toBe(400);

    // Liste fälliger Karten berücksichtigt die neue Planung
    const due = (
      await app.inject({ method: 'GET', url: `/api/flashcards/cards?deckId=${deck.id}&due=1` })
    ).json();
    expect(Array.isArray(due.cards)).toBe(true);
  });

  it('importiert CSV, exportiert CSV und löscht Stapel samt Karten', async () => {
    const csv = [
      'front;back;type;tags',
      'Hauptstadt von Frankreich?;Paris;basic;geo|hauptstadt',
      'Die Erde ist {{c1::rund::Form}}.;;cloze;geo',
      ';fehlende Vorderseite;basic;x',
      'Ohne Rückseite;;basic;x',
      'Hauptstadt von Frankreich?;Paris;basic;geo|hauptstadt',
    ].join('\n');
    const imp = await app.inject({
      method: 'POST',
      url: '/api/flashcards/import',
      payload: { deckName: 'Import', csv },
    });
    expect(imp.statusCode).toBe(201);
    const result = imp.json();
    expect(result.imported).toBe(2);
    expect(result.skipped).toBe(3);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.deckId).toBeTruthy();

    const list = (await app.inject({ method: 'GET', url: `/api/flashcards/cards?deckId=${result.deckId}` })).json();
    expect(list.cards).toHaveLength(2);
    expect(list.cards.some((c: { type: string }) => c.type === 'cloze')).toBe(true);

    // CSV-Export enthält Kopfzeile, gequotete Felder und alle Karten
    await createCard({
      deckId: result.deckId,
      front: 'Frage mit "Zitat", Komma',
      back: 'Antwort\nmit Zeilenumbruch',
      tags: ['a', 'b'],
    });
    const exp = await app.inject({ method: 'GET', url: `/api/flashcards/export?deckId=${result.deckId}` });
    expect(exp.statusCode).toBe(200);
    expect(exp.headers['content-type']).toContain('text/csv');
    expect(exp.body.startsWith('front,back,type,tags')).toBe(true);
    expect(exp.body).toContain('"Frage mit ""Zitat"", Komma"');
    expect(exp.body).toContain('a|b');

    // Import in bestehenden Stapel
    const imp2 = await app.inject({
      method: 'POST',
      url: '/api/flashcards/import',
      payload: { deckId: result.deckId, csv: 'Frage,Antwort\nNeue Frage,Neue Antwort' },
    });
    expect(imp2.json().imported).toBe(1);
    expect(imp2.json().skipped).toBe(0);

    // Löschen kaskadiert Karten
    const del = await app.inject({ method: 'DELETE', url: `/api/flashcards/decks/${result.deckId}` });
    expect(del.statusCode).toBe(200);
    const remaining = getDb().prepare('SELECT COUNT(*) AS c FROM flashcards WHERE deck_id = ?').get(result.deckId) as { c: number };
    expect(remaining.c).toBe(0);
    const missing = await app.inject({ method: 'GET', url: `/api/flashcards/cards?deckId=${result.deckId}` });
    expect(missing.statusCode).toBe(404);
  });

  it('validiert Eingaben und setzt Karten aus bzw. wieder aktiv', async () => {
    const deck = await createDeck({ name: 'Test' });
    const empty = await app.inject({ method: 'POST', url: '/api/flashcards/cards', payload: { deckId: deck.id, front: '  ' } });
    expect(empty.statusCode).toBe(400);
    const noBack = await app.inject({ method: 'POST', url: '/api/flashcards/cards', payload: { deckId: deck.id, front: 'Frage', back: '' } });
    expect(noBack.statusCode).toBe(400);
    const noDeck = await app.inject({ method: 'POST', url: '/api/flashcards/cards', payload: { deckId: 'fehlt', front: 'Frage', back: 'Antwort' } });
    expect(noDeck.statusCode).toBe(404);

    const card = await createCard({ deckId: deck.id, front: 'Frage', back: 'Antwort' });
    const suspended = await app.inject({ method: 'PATCH', url: `/api/flashcards/cards/${card.id}`, payload: { suspended: true } });
    expect(suspended.statusCode).toBe(200);
    expect(suspended.json().card.suspended).toBe(true);
    const overview = (await app.inject({ method: 'GET', url: '/api/flashcards/overview' })).json();
    expect(overview.stats.suspendedCards).toBe(1);
    expect(overview.stats.dueToday).toBe(0);

    const del = await app.inject({ method: 'DELETE', url: `/api/flashcards/cards/${card.id}` });
    expect(del.statusCode).toBe(200);
    const missing = await app.inject({ method: 'PATCH', url: `/api/flashcards/cards/${card.id}`, payload: { front: 'X' } });
    expect(missing.statusCode).toBe(404);
  });
});
