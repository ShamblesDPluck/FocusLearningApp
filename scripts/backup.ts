/**
 * Erstellt eine konsistente SQLite-Sicherung über die Online-Backup-API von
 * better-sqlite3. Die Sicherung landet mit Zeitstempel im Ordner "backup/".
 * Der Server darf dabei weiterlaufen.
 */
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

const root = process.cwd();
const dataDir = path.resolve(process.env.FOCUSFLOW_DATA_DIR || path.join(root, 'data'));
const dbPath = path.resolve(process.env.FOCUSFLOW_DB_PATH || path.join(dataDir, 'focusflow.db'));
const backupRoot = path.resolve(root, 'backup');

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function stamp(date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

function uniqueTarget(base: string): string {
  if (!fs.existsSync(base)) return base;
  for (let index = 2; index < 1000; index += 1) {
    const candidate = `${base}-${index}`;
    if (!fs.existsSync(candidate)) return candidate;
  }
  throw new Error('Es konnte kein freier Backup-Name gefunden werden.');
}

async function main(): Promise<void> {
  if (!fs.existsSync(dbPath)) {
    console.error(`FEHLER: Keine Datenbank unter ${dbPath} gefunden.`);
    console.error('Starte FocusFlow mindestens einmal, damit die Datenbank angelegt wird.');
    process.exitCode = 1;
    return;
  }

  fs.mkdirSync(backupRoot, { recursive: true });
  const targetDir = uniqueTarget(path.join(backupRoot, `FocusFlow-Backup-${stamp()}`));
  fs.mkdirSync(targetDir, { recursive: false });
  const targetDb = path.join(targetDir, 'focusflow.db');

  let db: Database.Database | null = null;
  try {
    db = new Database(dbPath, { readonly: true, fileMustExist: true });

    const counts: Record<string, number> = {};
    for (const table of ['semesters', 'modules', 'exams', 'tasks', 'sessions', 'flashcards', 'notes', 'calendar_events', 'habits']) {
      try {
        const row = db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as { c: number };
        counts[table] = row.c;
      } catch {
        counts[table] = 0;
      }
    }

    await db.backup(targetDb);
    db.close();
    db = null;

    const verification = new Database(targetDb, { readonly: true, fileMustExist: true });
    const result = verification.pragma('integrity_check') as Record<string, string>[];
    const integrity = result.length === 1 ? String(Object.values(result[0])[0]) : 'unbekannt';
    verification.close();
    for (const suffix of ['-wal', '-shm']) {
      const sidecar = targetDb + suffix;
      if (fs.existsSync(sidecar)) fs.rmSync(sidecar, { force: true });
    }
    if (integrity !== 'ok') {
      throw new Error(`Die Sicherung ist beschädigt (Integritätsprüfung: ${integrity}).`);
    }

    const uploadsDir = path.join(dataDir, 'uploads');
    const includesUploads = fs.existsSync(uploadsDir);
    if (includesUploads) {
      fs.cpSync(uploadsDir, path.join(targetDir, 'uploads'), { recursive: true });
    }

    const manifest = {
      app: 'FocusFlow',
      createdAt: new Date().toISOString(),
      sourceDatabase: dbPath,
      databaseFile: 'focusflow.db',
      includesUploads,
      counts,
      integrity: 'ok',
    };
    fs.writeFileSync(path.join(targetDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

    console.log('Backup erfolgreich erstellt.');
    console.log(`Ablage: ${targetDir}`);
    console.log(`Datenbank: ${counts.sessions ?? 0} Sitzungen, ${counts.tasks ?? 0} Aufgaben, ${counts.flashcards ?? 0} Karten.`);
    console.log(`Uploads: ${includesUploads ? 'enthalten' : 'keine vorhanden'}`);
  } catch (error) {
    db?.close();
    try {
      fs.rmSync(targetDir, { recursive: true, force: true });
    } catch {
      // Aufräumen ist nur ein Best-Effort-Schritt.
    }
    console.error(`FEHLER: Backup fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

void main().catch((error) => {
  console.error(`FEHLER: Backup fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
