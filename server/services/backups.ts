import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Database from 'better-sqlite3';
import AdmZip from 'adm-zip';
import { initDb, closeDb, getDb, getDataDir, getDbPath, getUploadsDir, getBackupsDir } from '../db';
import { badRequest, notFound } from '../lib/errors';
import { dateKey, nowIso } from '../lib/time';
import { getSettings, setSetting } from './settings';

export type BackupType = 'manual' | 'auto' | 'pre-migration' | 'pre-restore' | 'import';

export interface BackupManifest {
  appVersion: string;
  createdAt: string;
  type: BackupType;
  counts: Record<string, number>;
  includesUploads: boolean;
}

export interface BackupInfo {
  id: string;
  filename: string;
  type: BackupType | 'db';
  createdAt: string;
  size: number;
  kind: 'folder' | 'db';
  counts?: Record<string, number>;
  includesUploads?: boolean;
}

const APP_VERSION = '1.0.0';
const COUNT_TABLES = ['semesters', 'modules', 'exams', 'tasks', 'sessions', 'flashcards', 'notes', 'calendar_events', 'habits'];

function fileStamp(date = new Date()): string {
  return date.toISOString().replace(/[:.]/g, '-');
}

function safeName(name: string): string {
  if (!/^[A-Za-z0-9._-]+$/.test(name) || name.includes('..')) {
    throw badRequest('Ungültiger Backup-Name.');
  }
  return name;
}

function dirSize(dir: string): number {
  let total = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) total += dirSize(p);
    else if (entry.isFile()) total += fs.statSync(p).size;
  }
  return total;
}

function tableCounts(db: Database.Database): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const table of COUNT_TABLES) {
    try {
      const row = db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as { c: number };
      counts[table] = row.c;
    } catch {
      counts[table] = 0;
    }
  }
  return counts;
}

function readManifest(dir: string): BackupManifest | null {
  try {
    const manifestPath = path.join(dir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) return null;
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as BackupManifest;
  } catch {
    return null;
  }
}

function readManifestFromDbFile(file: string, type: BackupType): BackupManifest | null {
  try {
    const db = new Database(file, { readonly: true });
    const counts = tableCounts(db);
    db.close();
    const stat = fs.statSync(file);
    return {
      appVersion: APP_VERSION,
      createdAt: stat.mtime.toISOString(),
      type,
      counts,
      includesUploads: false,
    };
  } catch {
    return null;
  }
}

export function listBackups(): BackupInfo[] {
  const dir = getBackupsDir();
  fs.mkdirSync(dir, { recursive: true });
  const items: BackupInfo[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const manifest = readManifest(full);
      const dbFile = path.join(full, 'focusflow.db');
      if (!manifest && !fs.existsSync(dbFile)) continue;
      let type: BackupInfo['type'] = manifest?.type ?? 'manual';
      if (entry.name.includes('-auto-') || entry.name.startsWith('auto-')) type = 'auto';
      else if (entry.name.includes('-pre-restore-')) type = 'pre-restore';
      else if (entry.name.includes('-manual-')) type = 'manual';
      else if (entry.name.startsWith('import-')) type = 'import';
      items.push({
        id: entry.name,
        filename: entry.name,
        type,
        createdAt: manifest?.createdAt ?? fs.statSync(full).mtime.toISOString(),
        size: dirSize(full),
        kind: 'folder',
        counts: manifest?.counts,
        includesUploads: manifest?.includesUploads ?? fs.existsSync(path.join(full, 'uploads')),
      });
    } else if (entry.isFile() && entry.name.endsWith('.db')) {
      const fileType: BackupType = entry.name.startsWith('pre-migration') ? 'pre-migration' : 'manual';
      const manifest = readManifestFromDbFile(full, fileType);
      const stat = fs.statSync(full);
      items.push({
        id: entry.name,
        filename: entry.name,
        type: fileType,
        createdAt: stat.mtime.toISOString(),
        size: stat.size,
        kind: 'db',
        counts: manifest?.counts,
        includesUploads: false,
      });
    }
  }
  return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function createBackup(type: BackupType = 'manual'): BackupInfo {
  const db = getDb();
  const dbPath = getDbPath();
  const backupsDir = getBackupsDir();
  if (dbPath === ':memory:') throw badRequest('In-Memory-Datenbanken können nicht gesichert werden.');
  fs.mkdirSync(backupsDir, { recursive: true });
  const createdAt = new Date();
  const id = `backup-${fileStamp(createdAt)}-${type}`;
  const targetDir = path.join(backupsDir, id);
  fs.mkdirSync(targetDir, { recursive: true });

  db.pragma('wal_checkpoint(TRUNCATE)');
  fs.copyFileSync(dbPath, path.join(targetDir, 'focusflow.db'));

  const uploadsDir = getUploadsDir();
  let includesUploads = false;
  if (fs.existsSync(uploadsDir)) {
    fs.cpSync(uploadsDir, path.join(targetDir, 'uploads'), { recursive: true });
    includesUploads = true;
  }

  const manifest: BackupManifest = {
    appVersion: APP_VERSION,
    createdAt: createdAt.toISOString(),
    type,
    counts: tableCounts(db),
    includesUploads,
  };
  fs.writeFileSync(path.join(targetDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

  const size = dirSize(targetDir);
  db.prepare('INSERT INTO backup_log (id, filename, type, size, created_at) VALUES (?, ?, ?, ?, ?)').run(
    crypto.randomUUID(),
    id,
    type,
    size,
    createdAt.toISOString(),
  );
  if (type !== 'pre-migration' && type !== 'pre-restore') {
    setSetting('backups', { lastBackupAt: createdAt.toISOString() });
  }
  if (type === 'auto') pruneAutoBackups();

  return {
    id,
    filename: id,
    type,
    createdAt: createdAt.toISOString(),
    size,
    kind: 'folder',
    counts: manifest.counts,
    includesUploads,
  };
}

function pruneAutoBackups(): void {
  const keep = Math.max(1, Number(getSettings().backups.keepCount ?? 14));
  const autos = listBackups()
    .filter((b) => b.type === 'auto' || b.type === 'pre-restore')
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  for (const old of autos.slice(keep)) {
    try {
      deleteBackup(old.id);
    } catch (error) {
      console.error('[backup] Altes Backup konnte nicht entfernt werden:', error);
    }
  }
}

function validateSqlite(file: string): { ok: boolean; messages: string[] } {
  let db: Database.Database | null = null;
  try {
    db = new Database(file, { readonly: true, fileMustExist: true });
    const rows = db.pragma('integrity_check') as { integrity_check: string }[];
    const messages = rows.map((r) => r.integrity_check ?? Object.values(r)[0]);
    return { ok: messages.length === 1 && messages[0] === 'ok', messages };
  } catch (error) {
    return { ok: false, messages: [error instanceof Error ? error.message : 'Unbekannter Datenbankfehler'] };
  } finally {
    db?.close();
  }
}

export function restoreBackup(nameInput: string): { ok: true; restoredFrom: string; safetyBackup: string | null } {
  const name = safeName(nameInput);
  const backupsDir = getBackupsDir();
  const sourcePath = path.join(backupsDir, name);
  if (!fs.existsSync(sourcePath)) throw notFound('Backup nicht gefunden.');

  const isDir = fs.statSync(sourcePath).isDirectory();
  const sourceDb = isDir ? path.join(sourcePath, 'focusflow.db') : sourcePath;
  if (!fs.existsSync(sourceDb)) throw badRequest('Backup enthält keine Datenbankdatei.');
  const validation = validateSqlite(sourceDb);
  if (!validation.ok) throw badRequest(`Backup ist beschädigt: ${validation.messages.join('; ')}`);

  const dataDir = getDataDir();
  const dbPath = getDbPath();
  const uploadsDir = getUploadsDir();
  const backupsDirCurrent = getBackupsDir();
  if (dbPath === ':memory:') throw badRequest('Wiederherstellung ist mit In-Memory-Datenbanken nicht möglich.');

  const safety = createBackup('pre-restore');

  try {
    getDb().pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    // ignorieren
  }
  closeDb();

  try {
    for (const suffix of ['-wal', '-shm']) {
      if (fs.existsSync(dbPath + suffix)) fs.rmSync(dbPath + suffix, { force: true });
    }
    fs.copyFileSync(sourceDb, dbPath);

    if (isDir && fs.existsSync(path.join(sourcePath, 'uploads'))) {
      if (fs.existsSync(uploadsDir)) fs.rmSync(uploadsDir, { recursive: true, force: true });
      fs.mkdirSync(uploadsDir, { recursive: true });
      fs.cpSync(path.join(sourcePath, 'uploads'), uploadsDir, { recursive: true });
    }
  } finally {
    initDb({ dataDir, dbPath, uploadsDir, backupsDir: backupsDirCurrent });
  }

  return { ok: true, restoredFrom: name, safetyBackup: safety.id };
}

export function deleteBackup(nameInput: string): void {
  const name = safeName(nameInput);
  const target = path.join(getBackupsDir(), name);
  if (!fs.existsSync(target)) throw notFound('Backup nicht gefunden.');
  fs.rmSync(target, { recursive: true, force: true });
}

export function exportBackupZip(nameInput?: string): { filename: string; buffer: Buffer } {
  let name = nameInput?.trim();
  if (!name) {
    name = createBackup('manual').id;
  }
  const safe = safeName(name);
  const source = path.join(getBackupsDir(), safe);
  if (!fs.existsSync(source)) throw notFound('Backup nicht gefunden.');
  const zip = new AdmZip();
  if (fs.statSync(source).isDirectory()) {
    zip.addLocalFolder(source, '');
  } else {
    zip.addLocalFile(source, '', 'focusflow.db');
  }
  const buffer = zip.toBuffer();
  const filename = `${safe}.zip`;
  return { filename, buffer };
}

export function importBackupZip(zipBuffer: Buffer, originalName = 'backup.zip'): BackupInfo {
  if (!zipBuffer || zipBuffer.length < 22) throw badRequest('Die Backupdatei ist leer oder ungültig.');
  let zip: AdmZip;
  try {
    zip = new AdmZip(zipBuffer);
  } catch {
    throw badRequest('Die Backupdatei konnte nicht gelesen werden.');
  }
  const entries = zip.getEntries();
  const dbEntry = entries.find((e) => !e.isDirectory && e.entryName.replace(/\\/g, '/').endsWith('focusflow.db'));
  if (!dbEntry) throw badRequest('Das Archiv enthält keine FocusFlow-Datenbank (focusflow.db).');

  const dbEntryPath = dbEntry.entryName.replace(/\\/g, '/');
  const prefix = dbEntryPath.slice(0, dbEntryPath.length - 'focusflow.db'.length);

  const backupsDir = getBackupsDir();
  fs.mkdirSync(backupsDir, { recursive: true });
  const id = `import-${fileStamp()}`;
  const targetDir = path.join(backupsDir, id);
  fs.mkdirSync(targetDir, { recursive: true });

  const extractFile = (entry: AdmZip.IZipEntry, dest: string) => {
    const data = entry.getData();
    fs.writeFileSync(dest, data);
  };

  try {
    for (const entry of entries) {
      if (entry.isDirectory) continue;
      const normalized = entry.entryName.replace(/\\/g, '/');
      if (!normalized.startsWith(prefix)) continue;
      const relative = normalized.slice(prefix.length);
      if (!relative || relative.includes('..') || path.isAbsolute(relative)) {
        throw badRequest('Das Archiv enthält ungültige Pfade.');
      }
      if (relative !== 'focusflow.db' && relative !== 'manifest.json' && !relative.startsWith('uploads/')) {
        continue;
      }
      const dest = path.join(targetDir, relative);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      extractFile(entry, dest);
    }
    const dbFile = path.join(targetDir, 'focusflow.db');
    if (!fs.existsSync(dbFile)) throw badRequest('Die Datenbank im Archiv fehlt.');
    const validation = validateSqlite(dbFile);
    if (!validation.ok) throw badRequest(`Die Datenbank im Archiv ist beschädigt: ${validation.messages.join('; ')}`);

    let manifest = readManifest(targetDir);
    if (!manifest) {
      const db = new Database(dbFile, { readonly: true });
      const counts = tableCounts(db);
      db.close();
      manifest = {
        appVersion: APP_VERSION,
        createdAt: new Date().toISOString(),
        type: 'import',
        counts,
        includesUploads: fs.existsSync(path.join(targetDir, 'uploads')),
      };
      fs.writeFileSync(path.join(targetDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
    } else {
      manifest.type = 'import';
    }
    const size = dirSize(targetDir);
    getDb()
      .prepare('INSERT INTO backup_log (id, filename, type, size, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(crypto.randomUUID(), id, 'import', size, nowIso());
    return {
      id,
      filename: id,
      type: 'import',
      createdAt: manifest.createdAt,
      size,
      kind: 'folder',
      counts: manifest.counts,
      includesUploads: manifest.includesUploads,
    };
  } catch (error) {
    fs.rmSync(targetDir, { recursive: true, force: true });
    if (error instanceof Error && (error.name === 'HttpError' || /Archiv|Datenbank/.test(error.message))) throw error;
    console.error('[backup] Import fehlgeschlagen:', error, originalName);
    throw badRequest('Backup-Import fehlgeschlagen. Die Datei ist möglicherweise beschädigt.');
  }
}

export function integrityReport(): {
  ok: boolean;
  integrity: string[];
  foreignKeys: { table: string; rowid: number; parent: string; fkid: number }[];
  counts: Record<string, number>;
  dbSize: number;
  uploadsSize: number;
  checkedAt: string;
} {
  const db = getDb();
  const integrity = (db.pragma('integrity_check') as Record<string, string>[]).map((r) => String(Object.values(r)[0]));
  const foreignKeys = db.pragma('foreign_key_check') as { table: string; rowid: number; parent: string; fkid: number }[];
  const counts = tableCounts(db);
  const dbSize = getDbPath() !== ':memory:' && fs.existsSync(getDbPath()) ? fs.statSync(getDbPath()).size : 0;
  return {
    ok: integrity.length === 1 && integrity[0] === 'ok' && foreignKeys.length === 0,
    integrity,
    foreignKeys,
    counts,
    dbSize,
    uploadsSize: dirSize(getUploadsDir()),
    checkedAt: nowIso(),
  };
}

/** Erstellt höchstens einmal pro Kalendertag automatisch ein Backup. */
export function maybeRunAutoBackup(): BackupInfo | null {
  const settings = getSettings();
  if (!settings.backups.autoDaily) return null;
  if (getDbPath() === ':memory:') return null;
  const today = dateKey();
  const backups = listBackups();
  const hasToday = backups.some((b) => b.type === 'auto' && dateKey(b.createdAt) === today);
  if (hasToday) return null;
  return createBackup('auto');
}

let scheduler: NodeJS.Timeout | null = null;

export function startBackupScheduler(): void {
  if (scheduler) return;
  const run = () => {
    try {
      const created = maybeRunAutoBackup();
      if (created) console.log(`[backup] Automatisches Backup erstellt: ${created.id}`);
    } catch (error) {
      console.error('[backup] Automatisches Backup fehlgeschlagen:', error);
    }
  };
  setTimeout(run, 4000).unref();
  scheduler = setInterval(run, 30 * 60 * 1000);
  scheduler.unref();
}

export function stopBackupScheduler(): void {
  if (scheduler) {
    clearInterval(scheduler);
    scheduler = null;
  }
}
