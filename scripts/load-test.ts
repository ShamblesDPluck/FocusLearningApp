/**
 * FocusFlow Volumen-/Lasttest.
 *
 * Erzeugt eine isolierte temporäre SQLite-Datenbank mit
 *   50 Modulen, 1.000 Aufgaben, 5.000 Karteikarten und 10.000 Sitzungen
 * und misst echte Fastify-API-Antworten (Injection, keine Netzwerk-Ports).
 *
 * Aufruf: npx tsx scripts/load-test.ts
 *
 * Die produktive Datenbank (data/) und die QA-Datenbank (/tmp/focusflow-qa)
 * werden ausdrücklich nicht angefasst.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { buildApp } from '../server/app';
import { closeDb, getDb, initDb } from '../server/db';
import { resolveConfig } from '../server/config';
import { addDaysKey, dateKey, nowIso } from '../server/lib/time';

const COUNTS = {
  modules: 50,
  tasks: 1000,
  cards: 5000,
  sessions: 10000,
  exams: 20,
  topics: 200,
} as const;

interface ApiMeasurement {
  name: string;
  path: string;
  ms: number;
  status: number;
  result: string;
}

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'focusflow-load-'));
  const resolved = path.resolve(dir);
  const forbidden = [path.resolve(process.cwd(), 'data'), path.resolve('/tmp/focusflow-qa')];
  if (forbidden.some((item) => resolved === item || resolved.startsWith(`${item}${path.sep}`))) {
    throw new Error(`Unsicherer Testpfad: ${resolved}`);
  }
  return resolved;
}

function id(prefix: string, index: number): string {
  return `${prefix}-${String(index).padStart(5, '0')}`;
}

function seed(db: ReturnType<typeof getDb>): void {
  const now = new Date();
  const iso = now.toISOString();
  const today = dateKey(now);
  const semesterId = id('semester', 1);

  const moduleIds: string[] = [];
  const deckIds: string[] = [];
  const examIds: string[] = [];

  const insertSemester = db.prepare(
    'INSERT INTO semesters (id,name,start_date,end_date,exam_start,exam_end,archived,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
  );
  const insertModule = db.prepare(
    'INSERT INTO modules (id,semester_id,name,color,icon,description,ects,difficulty,priority,target_minutes,knowledge,archived,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  );
  const insertTask = db.prepare(
    'INSERT INTO tasks (id,title,description,module_id,priority,due_date,estimated_minutes,actual_minutes,status,tags,important,urgent,completed_at,sort_order,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  );
  const insertExam = db.prepare(
    'INSERT INTO exams (id,semester_id,module_id,name,date,time,room,difficulty,priority,knowledge,estimated_hours,goal_grade,repeat_days,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  );
  const insertTopic = db.prepare(
    'INSERT INTO topics (id,module_id,exam_id,name,difficulty,estimated_minutes,knowledge,status,last_reviewed_at,next_review_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
  );
  const insertDeck = db.prepare(
    'INSERT INTO flashcard_decks (id,name,parent_id,module_id,description,color,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',
  );
  const insertCard = db.prepare(
    'INSERT INTO flashcards (id,deck_id,front,back,type,tags,image_url,suspended,due,stability,difficulty,elapsed_days,scheduled_days,reps,lapses,learning_steps,state,last_review,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  );
  const insertSession = db.prepare(
    `INSERT INTO sessions (id,mode,status,phase,module_id,method,goal,tags,planned_seconds,focus_seconds,break_seconds,pause_seconds,rounds_planned,rounds_completed,pomodoro_config,auto_advance,awaiting_phase_switch,started_at,ended_at,last_seen_at,laps,distractions,ended_early,notes,concentration,success,difficulty,satisfaction,sound_mix,environment,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  );

  const seedTx = db.transaction(() => {
    insertSemester.run(semesterId, 'Lasttest-Semester', addDaysKey(today, -365), addDaysKey(today, 200), null, null, 0, iso, iso);

    for (let i = 0; i < COUNTS.modules; i += 1) {
      const moduleId = id('module', i);
      moduleIds.push(moduleId);
      insertModule.run(
        moduleId,
        semesterId,
        `Lasttest-Fach ${String(i + 1).padStart(2, '0')}`,
        ['#818CF8', '#34D399', '#FBBF24', '#38BDF8', '#F472B6'][i % 5],
        'BookOpen',
        'Isoliertes Volumen-Testmodul',
        5,
        5,
        3,
        6000,
        50,
        0,
        iso,
        iso,
      );
    }

    for (let i = 0; i < COUNTS.exams; i += 1) {
      const examId = id('exam', i);
      examIds.push(examId);
      insertExam.run(
        examId,
        semesterId,
        moduleIds[i % moduleIds.length],
        `Lasttest-Prüfung ${i + 1}`,
        addDaysKey(today, 20 + i),
        '09:00',
        'Raum L1',
        6,
        4,
        55,
        30,
        2,
        '[1,3,7,14]',
        '',
        iso,
        iso,
      );
    }

    for (let i = 0; i < COUNTS.topics; i += 1) {
      insertTopic.run(
        id('topic', i),
        moduleIds[i % moduleIds.length],
        examIds[i % examIds.length],
        `Lasttest-Thema ${i + 1}`,
        (i % 9) + 1,
        45,
        50,
        'offen',
        iso,
        iso,
        iso,
        iso,
      );
    }

    for (let i = 0; i < COUNTS.tasks; i += 1) {
      const taskId = id('task', i);
      const done = i % 4 === 0;
      insertTask.run(
        taskId,
        `Lasttest-Aufgabe ${i + 1}`,
        '',
        moduleIds[i % moduleIds.length],
        ['low', 'medium', 'high', 'urgent'][i % 4],
        new Date(now.getTime() + ((i % 30) - 10) * 86_400_000).toISOString(),
        30 + (i % 120),
        done ? 30 : 0,
        done ? 'done' : i % 3 === 0 ? 'in_progress' : 'open',
        '["Lasttest"]',
        i % 2,
        i % 5 === 0 ? 1 : 0,
        done ? iso : null,
        i,
        iso,
        iso,
      );
    }

    for (let i = 0; i < COUNTS.modules; i += 1) {
      const deckId = id('deck', i);
      deckIds.push(deckId);
      insertDeck.run(
        deckId,
        `Lasttest-Stapel ${i + 1}`,
        null,
        moduleIds[i],
        'Volumen-Testkarten',
        '#818CF8',
        iso,
        iso,
      );
    }

    for (let i = 0; i < COUNTS.cards; i += 1) {
      const reps = i % 3 === 0 ? 0 : 3;
      insertCard.run(
        id('card', i),
        deckIds[i % deckIds.length],
        `Lasttest-Frage ${i + 1} – Was ist der Merksatz?`,
        `Lasttest-Antwort ${i + 1}`,
        'basic',
        '["Lasttest","Volumen"]',
        '',
        i % 50 === 0 ? 1 : 0,
        new Date(now.getTime() + ((i % 21) - 7) * 86_400_000).toISOString(),
        reps > 0 ? 4.2 : 0,
        reps > 0 ? 5.1 : 0,
        reps > 0 ? 3 : 0,
        reps > 0 ? 5 : 0,
        reps,
        i % 17 === 0 ? 2 : 0,
        0,
        reps > 0 ? 2 : 0,
        reps > 0 ? iso : null,
        iso,
        iso,
      );
    }

    for (let i = 0; i < COUNTS.sessions; i += 1) {
      const started = new Date(now.getTime() - (i % 365) * 86_400_000 - (i % 20) * 60_000);
      const focusSeconds = (25 + (i % 6) * 10) * 60;
      insertSession.run(
        id('session', i),
        ['pomodoro', 'countdown', 'stopwatch', 'flowtime', 'deep_work'][i % 5],
        'completed',
        'focus',
        moduleIds[i % moduleIds.length],
        ['Aktives Erinnern', 'Spaced Repetition', 'Üben'][i % 3],
        'Lasttest-Sitzung',
        '[]',
        focusSeconds,
        focusSeconds,
        i % 2 === 0 ? 300 : 0,
        0,
        1,
        1,
        '{}',
        1,
        0,
        started.toISOString(),
        new Date(started.getTime() + focusSeconds * 1000).toISOString(),
        new Date(started.getTime() + focusSeconds * 1000).toISOString(),
        '[]',
        i % 7 === 0 ? 1 : 0,
        0,
        '',
        2 + (i % 4),
        3,
        2,
        3,
        '',
        'minimal-dark',
        started.toISOString(),
        started.toISOString(),
      );
    }
  });

  seedTx();
}

async function main(): Promise<void> {
  const startedAt = performance.now();
  const dataDir = makeTempDir();
  process.env.FOCUSFLOW_DATA_DIR = dataDir;
  let app: Awaited<ReturnType<typeof buildApp>> | null = null;
  const measurements: ApiMeasurement[] = [];
  let succeeded = false;

  try {
    const db = initDb({ dataDir });

    const seedStart = performance.now();
    seed(db);
    const seedMs = performance.now() - seedStart;

    const counts = {
      modules: (db.prepare('SELECT COUNT(*) AS c FROM modules').get() as { c: number }).c,
      tasks: (db.prepare('SELECT COUNT(*) AS c FROM tasks').get() as { c: number }).c,
      cards: (db.prepare('SELECT COUNT(*) AS c FROM flashcards').get() as { c: number }).c,
      sessions: (db.prepare('SELECT COUNT(*) AS c FROM sessions').get() as { c: number }).c,
      exams: (db.prepare('SELECT COUNT(*) AS c FROM exams').get() as { c: number }).c,
    };

    if (
      counts.modules !== COUNTS.modules ||
      counts.tasks !== COUNTS.tasks ||
      counts.cards !== COUNTS.cards ||
      counts.sessions !== COUNTS.sessions ||
      counts.exams !== COUNTS.exams
    ) {
      throw new Error(`Seed-Zahlen stimmen nicht: ${JSON.stringify(counts)}`);
    }

    const config = resolveConfig({ dataDir, production: false });
    app = await buildApp({ config, initDatabase: false, serveStatic: false, logger: false });

    const now = new Date();
    const from = addDaysKey(dateKey(now), -364);
    const to = dateKey(now);

    const queries: { name: string; path: string; check: (payload: any) => string }[] = [
      {
        name: 'Health',
        path: '/api/health',
        check: (payload) => {
          if (payload.status !== 'ok') throw new Error(`Health-Status: ${payload.status}`);
          return 'Datenbank ok';
        },
      },
      {
        name: 'Statistik-Übersicht',
        path: `/api/stats/overview?from=${from}&to=${to}`,
        check: (payload) => {
          const sessionCount = Number(payload.metrics?.sessionCount ?? 0);
          if (sessionCount < COUNTS.sessions * 0.95) {
            throw new Error(`Unerwartete Sitzungszahl: ${sessionCount}`);
          }
          return `${sessionCount} Sitzungen, ${Math.round(Number(payload.metrics?.focusMinutes ?? 0))} Min.`;
        },
      },
      {
        name: 'Aufgabenliste',
        path: '/api/tasks',
        check: (payload) => {
          const length = Array.isArray(payload.tasks) ? payload.tasks.length : -1;
          if (length !== COUNTS.tasks) throw new Error(`Unerwartete Aufgabenanzahl: ${length}`);
          return `${length} Aufgaben`;
        },
      },
      {
        name: 'Karteikarten-Übersicht',
        path: '/api/flashcards/overview',
        check: (payload) => {
          const total = Number(payload.stats?.totalCards ?? -1);
          if (total !== COUNTS.cards) throw new Error(`Unerwartete Kartenanzahl: ${total}`);
          return `${total} Karten in ${Array.isArray(payload.decks) ? payload.decks.length : 0} Stapeln`;
        },
      },
      {
        name: 'Lernplaner-Übersicht',
        path: '/api/planner/overview',
        check: (payload) => {
          const exams = Array.isArray(payload.exams) ? payload.exams.length : -1;
          if (exams !== COUNTS.exams) throw new Error(`Unerwartete Prüfungsanzahl: ${exams}`);
          return `${exams} Prüfungen`;
        },
      },
      {
        name: 'Dashboard/Automatik',
        path: '/api/dashboard',
        check: (payload) => {
          if (!payload || typeof payload !== 'object' || !payload.stats) {
            throw new Error('Dashboard-Antwort unvollständig.');
          }
          return `${Number(payload.stats.totalMinutes ?? 0)} Lernminuten gesamt`;
        },
      },
    ];

    // Aufwärmen, damit die Messung nicht nur den ersten JIT-/SQLite-Pfad bewertet.
    await app.inject({ method: 'GET', url: '/api/health' });

    for (const query of queries) {
      const start = performance.now();
      const response = await app.inject({ method: 'GET', url: query.path });
      const ms = performance.now() - start;
      if (response.statusCode !== 200) {
        throw new Error(`${query.name} lieferte HTTP ${response.statusCode}: ${response.body.slice(0, 300)}`);
      }
      const payload = JSON.parse(response.body) as any;
      const result = query.check(payload);
      measurements.push({ name: query.name, path: query.path.split('?')[0], ms, status: response.statusCode, result });
      if (ms > 5000) throw new Error(`${query.name} dauerte ${ms.toFixed(0)} ms (Grenze 5000 ms).`);
    }

    const totalMs = performance.now() - startedAt;
    console.log('');
    console.log('FocusFlow Volumentest');
    console.log(`Isolierte DB: ${dataDir}`);
    console.log(`Seed: ${seedMs.toFixed(0)} ms · Gesamt: ${totalMs.toFixed(0)} ms`);
    console.log(`Bestand: ${counts.modules} Module, ${counts.exams} Prüfungen, ${counts.tasks} Aufgaben, ${counts.cards} Karten, ${counts.sessions} Sitzungen`);
    console.log('');
    console.log('Messungen');
    for (const item of measurements) {
      console.log(`  ${item.name.padEnd(22)} ${item.ms.toFixed(1).padStart(8)} ms  HTTP ${item.status}  ${item.result}`);
    }
    console.log('');

    if (totalMs > 240_000) {
      throw new Error(`Volumentest überschreitet das Zeitbudget: ${(totalMs / 1000).toFixed(0)} s.`);
    }
    succeeded = true;
  } finally {
    try {
      await app?.close();
    } catch {
      // App war ggf. nicht vollständig gestartet.
    }
    closeDb();
    if (!succeeded && fs.existsSync(dataDir)) {
      console.error(`Testdaten für die Fehlersuche behalten: ${dataDir}`);
    } else {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  }
}

main().catch((error) => {
  console.error('');
  console.error('Volumentest fehlgeschlagen:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
