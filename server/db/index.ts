import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { migrations } from './migrations';

export type DB = Database.Database;

interface DbState {
  db: DB | null;
  dbPath: string;
  dataDir: string;
  uploadsDir: string;
  backupsDir: string;
}

const state: DbState = {
  db: null,
  dbPath: '',
  dataDir: '',
  uploadsDir: '',
  backupsDir: '',
};

export interface InitDbOptions {
  dataDir: string;
  dbPath?: string;
  uploadsDir?: string;
  backupsDir?: string;
}

function timestampForFile(date = new Date()): string {
  return date.toISOString().replace(/[:.]/g, '-');
}

function runMigrations(db: DB, dbPath: string, backupsDir: string): void {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );`);
  const appliedRows = db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[];
  const applied = new Set(appliedRows.map((r) => r.version));
  const pending = migrations.filter((m) => !applied.has(m.version)).sort((a, b) => a.version - b.version);
  if (pending.length === 0) return;

  if (dbPath !== ':memory:' && fs.existsSync(dbPath) && applied.size > 0) {
    try {
      db.pragma('wal_checkpoint(TRUNCATE)');
      fs.mkdirSync(backupsDir, { recursive: true });
      const backupName = `pre-migration-v${pending[0].version}-${timestampForFile()}.db`;
      fs.copyFileSync(dbPath, path.join(backupsDir, backupName));
    } catch (error) {
      console.error('[db] Backup vor Migration fehlgeschlagen:', error);
      throw new Error('Migration abgebrochen: Sicherung vor der Migration konnte nicht erstellt werden.');
    }
  }

  for (const migration of pending) {
    const tx = db.transaction(() => {
      db.exec(migration.sql);
      db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
        migration.version,
        migration.name,
        new Date().toISOString(),
      );
    });
    try {
      tx();
      console.log(`[db] Migration v${migration.version} (${migration.name}) angewendet.`);
    } catch (error) {
      console.error(`[db] Migration v${migration.version} fehlgeschlagen:`, error);
      throw error;
    }
  }
}

export function initDb(options: InitDbOptions): DB {
  closeDb();
  const dataDir = path.resolve(options.dataDir);
  const dbPath = options.dbPath ?? path.join(dataDir, 'focusflow.db');
  const uploadsDir = options.uploadsDir ?? path.join(dataDir, 'uploads');
  const backupsDir = options.backupsDir ?? path.join(dataDir, 'backups');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    fs.mkdirSync(backupsDir, { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('synchronous = NORMAL');
  runMigrations(db, dbPath, backupsDir);
  state.db = db;
  state.dbPath = dbPath;
  state.dataDir = dataDir;
  state.uploadsDir = uploadsDir;
  state.backupsDir = backupsDir;
  return db;
}

export function getDb(): DB {
  if (!state.db) {
    throw new Error('Datenbank wurde nicht initialisiert.');
  }
  return state.db;
}

export function closeDb(): void {
  if (state.db) {
    try {
      state.db.pragma('wal_checkpoint(TRUNCATE)');
    } catch {
      // Ignorieren, falls die DB bereits geschlossen oder schreibgeschützt ist.
    }
    state.db.close();
    state.db = null;
  }
}

export function getDataDir(): string {
  if (!state.dataDir) throw new Error('Datenverzeichnis nicht initialisiert.');
  return state.dataDir;
}

export function getUploadsDir(): string {
  if (!state.uploadsDir) throw new Error('Upload-Verzeichnis nicht initialisiert.');
  return state.uploadsDir;
}

export function getBackupsDir(): string {
  if (!state.backupsDir) throw new Error('Backup-Verzeichnis nicht initialisiert.');
  return state.backupsDir;
}

export function getDbPath(): string {
  return state.dbPath;
}

export function resetDbForTests(): void {
  closeDb();
}
