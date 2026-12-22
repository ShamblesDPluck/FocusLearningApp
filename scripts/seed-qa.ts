/**
 * Nur für lokale QA/visuelle Tests: erzeugt realistische Beispieldaten in einer
 * separaten Datenbank (niemals in der produktiven Datenbank).
 *
 * Aufruf: FOCUSFLOW_DATA_DIR=/tmp/focusflow-qa npx tsx scripts/seed-qa.ts
 */
import crypto from 'node:crypto';
import { initDb, getDb, closeDb, getDataDir } from '../server/db';
import { addDaysKey, dateKey, nowIso, parseDateKey } from '../server/lib/time';

if (process.env.FOCUSFLOW_SEED_ALLOW !== '1' && !getDataDirSafe().includes('/tmp/')) {
  console.error('QA-Seed abgebrochen: Zielordner muss unter /tmp liegen oder FOCUSFLOW_SEED_ALLOW=1 gesetzt sein.');
  process.exit(1);
}

function getDataDirSafe(): string {
  return process.env.FOCUSFLOW_DATA_DIR ?? '';
}

const dataDir = process.env.FOCUSFLOW_DATA_DIR ?? '/tmp/focusflow-qa';
initDb({ dataDir });
const db = getDb();
const iso = (date: Date) => date.toISOString();
const at = (dayKey: string, hour: number, minute = 0) => {
  const d = parseDateKey(dayKey);
  d.setHours(hour, minute, 0, 0);
  return d;
};
const id = () => crypto.randomUUID();

const today = dateKey();
const semesterStart = addDaysKey(today, -82);
const semesterEnd = addDaysKey(today, 100);

const tables = [
  'card_reviews', 'flashcards', 'flashcard_decks', 'subtasks', 'tasks', 'topics', 'mock_exams',
  'sessions', 'calendar_events', 'notes', 'note_folders', 'pdf_annotations', 'pdf_files', 'uploads',
  'habit_completions', 'habits', 'goals', 'xp_events', 'wallet_transactions', 'achievements',
  'inventory', 'room_state', 'timer_templates', 'sound_mixes', 'distraction_parking',
  'plan_history', 'backup_log', 'blocked_attempts', 'exams', 'modules', 'semesters',
];
db.pragma('foreign_keys = OFF');
const clear = db.transaction(() => {
  for (const table of tables) {
    try { db.prepare(`DELETE FROM ${table}`).run(); } catch { /* Tabelle ggf. nicht vorhanden */ }
  }
});
clear();
db.pragma('foreign_keys = ON');

const semesterId = id();
db.prepare('INSERT INTO semesters (id,name,start_date,end_date,exam_start,exam_end,archived,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
  .run(semesterId, 'Wintersemester 2026/27', semesterStart, semesterEnd, addDaysKey(today, 35), addDaysKey(today, 55), 0, nowIso(), nowIso());

const moduleSeed = [
  { name: 'Algorithmen und Datenstrukturen', color: '#818CF8', icon: 'Binary', ects: 8, difficulty: 8, priority: 5, target: 18000, knowledge: 62, desc: 'Graphen, Sortierverfahren, Komplexität und dynamische Programmierung.' },
  { name: 'Datenbanksysteme', color: '#34D399', icon: 'Database', ects: 6, difficulty: 7, priority: 5, target: 14400, knowledge: 71, desc: 'Relationale Modelle, SQL, Normalformen, Transaktionen und Indexstrukturen.' },
  { name: 'Betriebssysteme', color: '#FBBF24', icon: 'Cpu', ects: 6, difficulty: 7, priority: 4, target: 12600, knowledge: 48, desc: 'Prozesse, Scheduling, Speicherverwaltung, Dateisysteme und Synchronisation.' },
  { name: 'Webtechnologien', color: '#38BDF8', icon: 'Globe2', ects: 5, difficulty: 5, priority: 3, target: 9000, knowledge: 78, desc: 'HTTP, REST, TypeScript, React, Sicherheit und responsive Oberflächen.' },
  { name: 'Software Engineering', color: '#F472B6', icon: 'GitBranch', ects: 6, difficulty: 5, priority: 3, target: 10800, knowledge: 66, desc: 'Anforderungsanalyse, Architektur, Testverfahren und agile Vorgehensmodelle.' },
  { name: 'Mathematik', color: '#A78BFA', icon: 'Sigma', ects: 8, difficulty: 9, priority: 4, target: 14400, knowledge: 40, desc: 'Lineare Algebra, Analysis und diskrete Strukturen für die Informatik.' },
];
const modules: { id: string; name: string; color: string }[] = [];
const insertModule = db.prepare('INSERT INTO modules (id,semester_id,name,color,icon,description,ects,difficulty,priority,target_minutes,knowledge,archived,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
for (const m of moduleSeed) {
  const mid = id();
  insertModule.run(mid, semesterId, m.name, m.color, m.icon, m.desc, m.ects, m.difficulty, m.priority, m.target, m.knowledge, 0, nowIso(), nowIso());
  modules.push({ id: mid, name: m.name, color: m.color });
}

const examSeed = [
  { module: 1, name: 'Datenbanksysteme – Klausur', days: 36, time: '09:00', room: 'Hörsaal 2A', difficulty: 7, priority: 5, knowledge: 71, hours: 32 },
  { module: 0, name: 'Algorithmen – Klausur', days: 42, time: '14:00', room: 'Hörsaal 1', difficulty: 8, priority: 5, knowledge: 62, hours: 46 },
  { module: 2, name: 'Betriebssysteme – Klausur', days: 49, time: '09:00', room: 'R 204', difficulty: 7, priority: 4, knowledge: 48, hours: 30 },
  { module: 3, name: 'Webtechnologien – Projektabnahme', days: 21, time: '11:00', room: 'Labor 3', difficulty: 5, priority: 3, knowledge: 78, hours: 12 },
];
const exams: { id: string; name: string; date: string; moduleId: string }[] = [];
const insertExam = db.prepare('INSERT INTO exams (id,semester_id,module_id,name,date,time,room,difficulty,priority,knowledge,estimated_hours,goal_grade,repeat_days,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
for (const e of examSeed) {
  const eid = id();
  const m = modules[e.module];
  const date = addDaysKey(today, e.days);
  insertExam.run(eid, semesterId, m.id, e.name, date, e.time, e.room, e.difficulty, e.priority, e.knowledge, e.hours, 1.7, '[1,3,7,14]', '', nowIso(), nowIso());
  exams.push({ id: eid, name: e.name, date, moduleId: m.id });
}

const topicNames = [
  ['Graphen & Traversierung', 'Dynamische Programmierung', 'Komplexitätsanalyse', 'Sortierverfahren', 'Greedy-Algorithmen'],
  ['Normalformen', 'Transaktionen & ACID', 'Indexstrukturen', 'SQL-Optimierung', 'NoSQL-Grundlagen'],
  ['Scheduling', 'Prozesssynchronisation', 'Speicherverwaltung', 'Dateisysteme'],
];
for (let i = 0; i < 3; i += 1) {
  const insertTopic = db.prepare('INSERT INTO topics (id,module_id,exam_id,name,difficulty,estimated_minutes,knowledge,status,last_reviewed_at,next_review_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
  topicNames[i].forEach((name, index) => {
    const knowledge = Math.max(5, 80 - index * 14 - i * 5);
    const status = knowledge >= 80 ? 'erledigt' : knowledge >= 50 ? 'wiederholen' : 'offen';
    const last = iso(at(addDaysKey(today, -3 - index * 4), 17, 30));
    const next = iso(at(addDaysKey(today, index - 1), 18));
    insertTopic.run(id(), modules[i].id, exams[i].id, name, 5 + (index % 4), 45 + index * 15, knowledge, status, last, next, nowIso(), nowIso());
  });
}

const taskSeed = [
  { title: 'Übungsblatt 8 – Algorithmen', module: 0, due: today, priority: 'urgent', minutes: 90, status: 'open', important: 1, urgent: 1, tags: ['Übung', 'Abgabe'] },
  { title: 'SQL-Abfragen für Kapitel 6 wiederholen', module: 1, due: today, priority: 'high', minutes: 50, status: 'in_progress', important: 1, urgent: 1, tags: ['Klausur'] },
  { title: 'Zusammenfassung Betriebssysteme: Scheduling', module: 2, due: addDaysKey(today, 1), priority: 'high', minutes: 60, status: 'planned', important: 1, urgent: 0, tags: ['Zusammenfassung'] },
  { title: 'Projektabnahme: Präsentation vorbereiten', module: 3, due: addDaysKey(today, 2), priority: 'high', minutes: 75, status: 'open', important: 1, urgent: 1, tags: ['Projekt'] },
  { title: 'Probeklausur Datenbanken schreiben', module: 1, due: addDaysKey(today, 3), priority: 'medium', minutes: 120, status: 'open', important: 1, urgent: 0, tags: ['Probeklausur'] },
  { title: 'Karteikarten zu Normalformen wiederholen', module: 1, due: addDaysKey(today, -2), priority: 'medium', minutes: 25, status: 'open', important: 0, urgent: 1, tags: ['Karten'] },
  { title: 'Vorlesung Webtechnologien nachbereiten', module: 3, due: addDaysKey(today, -1), priority: 'medium', minutes: 45, status: 'open', important: 0, urgent: 1, tags: ['Vorlesung'] },
  { title: 'Mathe: Eigenwerte üben', module: 5, due: addDaysKey(today, 4), priority: 'medium', minutes: 60, status: 'open', important: 1, urgent: 0, tags: ['Übung'] },
  { title: 'Software-Engineering-Zusammenfassung erstellen', module: 4, due: addDaysKey(today, 7), priority: 'low', minutes: 90, status: 'open', important: 0, urgent: 0, tags: [] },
  { title: 'Literaturverzeichnis prüfen', module: 4, due: addDaysKey(today, -4), priority: 'low', minutes: 20, status: 'done', important: 0, urgent: 0, tags: [] },
  { title: 'REST-API Übung abschließen', module: 3, due: addDaysKey(today, -3), priority: 'medium', minutes: 50, status: 'done', important: 0, urgent: 0, tags: [] },
  { title: 'Betriebssysteme: Deadlocks wiederholen', module: 2, due: addDaysKey(today, 5), priority: 'medium', minutes: 40, status: 'review', important: 1, urgent: 0, tags: ['Wiederholung'] },
];
const tasks: { id: string; title: string; moduleId: string }[] = [];
const insertTask = db.prepare('INSERT INTO tasks (id,title,description,module_id,topic_id,priority,due_date,estimated_minutes,actual_minutes,status,tags,notes,recurrence,recurrence_config,important,urgent,completed_at,sort_order,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
const insertSub = db.prepare('INSERT INTO subtasks (id,task_id,title,done,estimated_minutes,created_at) VALUES (?,?,?,?,?,?)');
for (const t of taskSeed) {
  const tid = id();
  const m = modules[t.module];
  const due = t.due ? iso(at(t.due, 18, 0)) : null;
  insertTask.run(tid, t.title, '', m.id, null, t.priority, due, t.minutes, t.status === 'done' ? t.minutes : 0, t.status, JSON.stringify(t.tags), '', 'none', '{}', t.important, t.urgent, t.status === 'done' ? iso(at(t.due, 16)) : null, 0, nowIso(), nowIso());
  if (['Übungsblatt 8 – Algorithmen', 'Projektabnahme: Präsentation vorbereiten', 'Probeklausur Datenbanken schreiben'].includes(t.title)) {
    insertSub.run(id(), tid, 'Aufgabenstellung lesen', 1, 10, nowIso());
    insertSub.run(id(), tid, 'Bearbeiten und prüfen', 0, t.minutes - 10, nowIso());
  }
  tasks.push({ id: tid, title: t.title, moduleId: m.id });
}

const methods = ['Aktives Erinnern', 'Spaced Repetition', 'Zusammenfassen', 'Übungen rechnen', 'Feynman-Methode', 'Vorlesung nachbereiten'];
const modes = ['pomodoro', 'countdown', 'stopwatch', 'flowtime', 'deep_work'];
const insertSession = db.prepare(`INSERT INTO sessions (id,mode,status,phase,module_id,topic_id,task_id,method,goal,tags,planned_seconds,phase_started_at,phase_ends_at,remaining_seconds,focus_seconds,break_seconds,pause_seconds,rounds_planned,rounds_completed,pomodoro_config,auto_advance,awaiting_phase_switch,started_at,ended_at,last_seen_at,pause_started_at,owner_token,client_id,pending_gap,laps,distractions,ended_early,notes,concentration,success,difficulty,satisfaction,learned,repeat_text,distraction_text,next_step,journaled_at,sound_mix,environment,created_at,updated_at) VALUES (@id,@mode,'completed','focus',@module_id,NULL,@task_id,@method,@goal,@tags,@planned,NULL,NULL,NULL,@focus,@break,@pause,1,1,'{}',1,0,@started,@ended,@ended,NULL,NULL,NULL,NULL,'[]',@distractions,0,'',@concentration,@success,@difficulty,@satisfaction,@learned,@repeat,@distraction,@next,@journaled,'','minimal-dark',@started,@ended)`);
let randomState = 42;
const random = () => {
  randomState = (randomState * 1664525 + 1013904223) % 4294967296;
  return randomState / 4294967296;
};
let totalFocusMinutes = 0;
const sessionRows: { day: string; minutes: number; moduleIndex: number; focusSeconds: number }[] = [];
for (let dayOffset = -74; dayOffset <= 0; dayOffset += 1) {
  const day = addDaysKey(today, dayOffset);
  const weekday = parseDateKey(day).getDay();
  const sessionsToday = dayOffset === 0 ? 2 : dayOffset === -1 ? 3 : weekday === 0 ? (random() > 0.6 ? 1 : 0) : random() > 0.2 ? (random() > 0.6 ? 2 : 1) : 0;
  for (let s = 0; s < sessionsToday; s += 1) {
    const moduleIndex = Math.floor(random() * modules.length);
    const m = modules[moduleIndex];
    const task = tasks.find((t) => t.moduleId === m.id) ?? tasks[0];
    const duration = [25, 30, 45, 50, 60, 75, 90][Math.floor(random() * 7)];
    const startHour = 8 + Math.floor(random() * 12);
    const started = at(day, startHour, Math.floor(random() * 4) * 15);
    const ended = new Date(started.getTime() + duration * 60000 + (duration > 40 ? 5 * 60000 : 0));
    const focusSeconds = duration * 60;
    const concentration = 2 + Math.round(random() * 3);
    const journaled = random() > 0.45;
    insertSession.run({
      id: id(), mode: modes[Math.floor(random() * modes.length)], task_id: random() > 0.35 ? task.id : null,
      module_id: m.id, method: methods[Math.floor(random() * methods.length)],
      goal: random() > 0.5 ? `${m.name}: Kapitel vertiefen` : '', tags: '[]', planned: duration * 60,
      focus: focusSeconds, break: duration > 40 ? 300 : 0, pause: 0,
      started: iso(started), ended: iso(ended), concentration, success: 2 + Math.round(random() * 3),
      difficulty: 2 + Math.round(random() * 3), satisfaction: 2 + Math.round(random() * 3),
      learned: journaled ? 'Wichtige Konzepte wiederholt und offene Fragen notiert.' : '',
      repeat: journaled && random() > 0.5 ? 'Definitionen und Beweisideen erneut ansehen.' : '',
      distraction: journaled && random() > 0.75 ? 'Kurze Unterbrechung durch Nachrichten.' : '',
      next: journaled ? 'Nächste Übungsaufgaben bearbeiten.' : '',
      journaled: journaled ? iso(ended) : null, distractions: random() > 0.8 ? 1 : 0,
    });
    totalFocusMinutes += duration;
    sessionRows.push({ day, minutes: duration, moduleIndex, focusSeconds });
  }
}

// XPs und Münzen aus den QA-Sitzungen (nur Testdatenbank).
const xp = totalFocusMinutes * 2;
db.prepare('INSERT INTO xp_events (id,amount,reason,source_type,source_id,created_at) VALUES (?,?,?,?,?,?)')
  .run(id(), xp, 'QA-Testdaten Lernzeit', 'qa-seed', 'focus', nowIso());
db.prepare('INSERT INTO wallet_transactions (id,amount,reason,source_type,source_id,created_at) VALUES (?,?,?,?,?,?)')
  .run(id(), Math.floor(totalFocusMinutes / 10), 'QA-Testdaten Lernzeit', 'qa-seed', 'coins', nowIso());

// Kalender: geplante Lernblöcke, Vorlesungen, Privates, freie Tage
const insertEvent = db.prepare('INSERT INTO calendar_events (id,title,description,start_at,end_at,all_day,type,module_id,topic_id,task_id,exam_id,session_id,recurrence,recurrence_until,recurrence_config,fixed,completed,source,plan_history_id,color,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
for (let d = 0; d <= 6; d += 1) {
  const day = addDaysKey(today, d);
  const weekday = parseDateKey(day).getDay();
  if (weekday === 0) continue;
  for (let block = 0; block < (d % 2 === 0 ? 2 : 1); block += 1) {
    const m = modules[(d + block) % modules.length];
    const start = at(day, 10 + block * 2, 0);
    const end = new Date(start.getTime() + 50 * 60000);
    insertEvent.run(id(), `${m.name}: Lernblock`, 'Geplanter Fokusblock', iso(start), iso(end), 0, 'study', m.id, null, null, null, null, 'none', null, '{}', block === 0 && d === 1 ? 1 : 0, 0, 'plan', null, m.color, nowIso(), nowIso());
  }
}
for (let d = 0; d < 5; d += 1) {
  const day = addDaysKey(today, d);
  const start = at(day, 8, 15);
  const end = at(day, 9, 45);
  insertEvent.run(id(), 'Vorlesung Algorithmen', 'Hörsaal 1', iso(start), iso(end), 0, 'lecture', modules[0].id, null, null, null, null, 'weekly', addDaysKey(today, 70), '{}', 0, 0, 'local', null, '#38BDF8', nowIso(), nowIso());
}
insertEvent.run(id(), 'Mittagspause & Spaziergang', '', iso(at(today, 12, 30)), iso(at(today, 13, 15)), 0, 'break', null, null, null, null, null, 'none', null, '{}', 0, 0, 'local', null, '#94A3B8', nowIso(), nowIso());
insertEvent.run(id(), 'Sonntag – frei', 'Bewusst keine Lernplanung.', iso(at(addDaysKey(today, 3), 0, 0)), iso(at(addDaysKey(today, 3), 23, 59)), 1, 'free', null, null, null, null, null, 'none', null, '{}', 0, 0, 'local', null, '#34D399', nowIso(), nowIso());

// Notizen
const noteFolderId = id();
db.prepare('INSERT INTO note_folders (id,name,parent_id,created_at) VALUES (?,?,?,?)').run(noteFolderId, 'Prüfungsvorbereitung', null, nowIso());
const notes = [
  ['Datenbanken – Transaktionen', `# Transaktionen & ACID\n\n- **Atomicity**: Alles oder nichts.\n- **Consistency**: Konsistente Zustände.\n- **Isolation**: Nebenläufigkeit kontrollieren.\n- **Durability**: Persistente Speicherung.\n\n> Wiederholen: Sperrprotokolle und Isolation-Level.`],
  ['Algorithmen – Graphen', '# Graphen\n\n## BFS\n\n```ts\nconst queue = [start];\n```\n\nKomplexität: $O(V + E)$.\n\n- [x] Adjazenzliste wiederholen\n- [ ] Dijkstra üben'],
  ['Lernplan diese Woche', '## Ziele\n\n| Tag | Fokus | Zeit |\n|---|---|---|\n| Montag | Datenbanken | 2 h |\n| Dienstag | Algorithmen | 2 h |\n| Mittwoch | Betriebssysteme | 1,5 h |\n\n**Wichtig:** Puffer am Freitag einplanen.'],
  ['Betriebssysteme – Scheduling', '# Scheduling\n\nFCFS, SJF, Round Robin, Priority Scheduling.\n\nFormeln und Vor-/Nachteile in der Klausur sicher erklären können.'],
  ['Projektideen', '## FocusFlow\n\nIdeen für später:\n\n- Kalender-Export\n- Mehr Statistiken\n- Lokale KI-Unterstützung'],
];
for (const [title, content] of notes) {
  db.prepare('INSERT INTO notes (id,folder_id,title,content,tags,favorite,module_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id(), noteFolderId, title, content, JSON.stringify(['Klausur', 'Wichtig']), title.includes('Transaktionen') ? 1 : 0, modules[Math.floor(random() * modules.length)].id, nowIso(), nowIso());
}

// Karteikarten
const deckId = id();
const subDeckId = id();
db.prepare('INSERT INTO flashcard_decks (id,name,parent_id,module_id,description,color,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
  .run(deckId, 'Datenbanksysteme', null, modules[1].id, 'Klausurrelevante Grundlagen', '#34D399', nowIso(), nowIso());
db.prepare('INSERT INTO flashcard_decks (id,name,parent_id,module_id,description,color,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
  .run(subDeckId, 'Normalformen', deckId, modules[1].id, '1NF bis BCNF', '#38BDF8', nowIso(), nowIso());
const cards = [
  ['Was garantiert die **Atomicity** einer Transaktion?', 'Eine Transaktion wird vollständig oder gar nicht ausgeführt.'],
  ['Nenne die vier ACID-Eigenschaften.', 'Atomicity, Consistency, Isolation, Durability.'],
  ['Welche Normalform beseitigt transitive Abhängigkeiten?', 'Die dritte Normalform (3NF).'],
  ['Was beschreibt ein Index?', 'Eine zusätzliche Datenstruktur zur Beschleunigung von Lesezugriffen.'],
  ['Erkläre einen Deadlock.', 'Zwei Transaktionen warten wechselseitig auf Sperren, die die jeweils andere hält.'],
  ['SQL: Alle Studierenden mit Note besser als 2,0', 'SELECT * FROM studierende WHERE note < 2.0;'],
  ['Was ist ein Full Table Scan?', 'Das Lesen aller Zeilen einer Tabelle ohne Indexnutzung.'],
  ['1NF – Definition', 'Alle Attribute sind atomar; keine Wiederholungsgruppen.'],
  ['2NF – Definition', '1NF und jedes Nichtschlüsselattribut ist voll funktional abhängig vom Primärschlüssel.'],
  ['BCNF – Definition', 'Jede Determinante ist ein Superschlüssel.'],
  ['Was macht `EXPLAIN`?', 'Es zeigt den Ausführungsplan einer SQL-Abfrage.'],
  ['Wofür steht MVCC?', 'Multi-Version Concurrency Control.'],
];
const insertCard = db.prepare('INSERT INTO flashcards (id,deck_id,front,back,type,tags,image_url,suspended,due,stability,difficulty,elapsed_days,scheduled_days,reps,lapses,learning_steps,state,last_review,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
let cardCount = 0;
for (const [front, back] of cards) {
  const seededState = cardCount < 8 ? 0 : 2;
  const due = iso(new Date(Date.now() + (cardCount < 8 ? -1 : cardCount) * 86400000));
  insertCard.run(id(), cardCount >= 8 ? subDeckId : deckId, front, back, 'basic', JSON.stringify(['SQL', 'Klausur']), '', 0, due, seededState === 2 ? 4.2 : 0, seededState === 2 ? 5.1 : 0, seededState === 2 ? 3 : 0, seededState === 2 ? 5 : 0, seededState === 2 ? 2 : 0, 0, 0, seededState, null, nowIso(), nowIso());
  cardCount += 1;
}

// Gewohnheiten
const habitSeed = [
  { name: 'Täglich zwei Stunden lernen', type: 'study_minutes', target: 120, period: 'daily', color: '#818CF8', icon: 'Clock', targetDays: [1,2,3,4,5,6] },
  { name: 'Zehn Aufgaben pro Woche', type: 'tasks_done', target: 10, period: 'weekly', color: '#34D399', icon: 'ListChecks', targetDays: [1,2,3,4,5,6,7] },
  { name: 'Karteikarten wiederholen', type: 'cards_reviewed', target: 20, period: 'daily', color: '#FBBF24', icon: 'Layers', targetDays: [1,2,3,4,5] },
  { name: 'Vorlesungen nachbereiten', type: 'manual', target: 1, period: 'daily', color: '#38BDF8', icon: 'NotebookPen', targetDays: [1,2,3,4,5] },
];
for (const h of habitSeed) {
  db.prepare('INSERT INTO habits (id,name,description,type,target_value,period,module_id,weekdays,color,icon,active,rest_days,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(id(), h.name, '', h.type, h.target, h.period, null, JSON.stringify(h.targetDays), h.color, h.icon, 1, '[6,7]', nowIso(), nowIso());
}

// Eine Probeklausur und eine geplante Prüfungsvorbereitung
db.prepare('INSERT INTO mock_exams (id,title,module_id,exam_id,pdf_file_id,solution_pdf_file_id,duration_minutes,started_at,completed_at,status,points,max_points,grade,grade_scale,time_warnings,task_marks,error_topics,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
  .run(id(), 'Probeklausur Datenbanken – Herbst', modules[1].id, exams[0].id, null, null, 90, iso(at(addDaysKey(today, -10), 10)), iso(at(addDaysKey(today, -10), 11, 15)), 'completed', 29, 40, 2.3, JSON.stringify([{ grade: 1, minPercent: 92 }, { grade: 2.3, minPercent: 72 }, { grade: 3, minPercent: 60 }, { grade: 4, minPercent: 50 }, { grade: 5, minPercent: 0 }]), '[10,5]', JSON.stringify([{ no: 1, maxPoints: 10, earnedPoints: 8, status: 'erledigt' }, { no: 2, maxPoints: 10, earnedPoints: 7, status: 'erledigt' }, { no: 3, maxPoints: 20, earnedPoints: 14, status: 'schwer' }]), JSON.stringify([{ topic: 'Transaktionen & ACID', errors: 2, note: 'Isolation-Level wiederholen' }]), '', nowIso(), nowIso());

// Plan-Historie für Undo
db.prepare('INSERT INTO plan_history (id,description,before_json,after_json,created_at) VALUES (?,?,?,?,?)')
  .run(id(), 'QA-Beispielplan', '[]', '[]', nowIso());

closeDb();
console.log(`QA-Datenbank befüllt: ${dataDir}`);
console.log(`Module: ${modules.length}, Prüfungen: ${exams.length}, Aufgaben: ${tasks.length}, Sitzungen: ${sessionRows.length}, Karten: ${cards.length}, Lernminuten: ${totalFocusMinutes}`);
