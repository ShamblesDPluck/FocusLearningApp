import fs from 'node:fs';
import path from 'node:path';
import { buildApp } from './app';
import { resolveConfig } from './config';
import { closeDb, initDb } from './db';
import { startBackupScheduler, stopBackupScheduler } from './services/backups';

async function main(): Promise<void> {
  const config = resolveConfig();
  fs.mkdirSync(config.dataDir, { recursive: true });
  initDb({
    dataDir: config.dataDir,
    dbPath: config.dbPath,
    uploadsDir: config.uploadsDir,
    backupsDir: config.backupsDir,
  });

  const app = await buildApp({ config, initDatabase: false, logger: false });
  const pidFile = path.join(config.dataDir, 'focusflow.pid');

  const cleanup = () => {
    try {
      stopBackupScheduler();
      if (fs.existsSync(pidFile)) {
        const pid = Number(fs.readFileSync(pidFile, 'utf8').trim());
        if (pid === process.pid) fs.rmSync(pidFile, { force: true });
      }
    } catch {
      // Beim Beenden ignorieren
    }
  };

  try {
    await app.listen({ port: config.port, host: config.host });
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err.code === 'EADDRINUSE') {
      console.error(
        `[server] Port ${config.port} ist bereits belegt. Läuft FocusFlow schon? Nutze stop.bat oder beende den anderen Prozess.`,
      );
    } else {
      console.error('[server] Start fehlgeschlagen:', error);
    }
    closeDb();
    process.exit(1);
  }

  fs.writeFileSync(pidFile, String(process.pid), 'utf8');
  startBackupScheduler();
  console.log('');
  console.log('  FocusFlow läuft lokal.');
  console.log(`  Adresse: http://localhost:${config.port}`);
  console.log(`  Daten:   ${config.dataDir}`);
  console.log('  Beenden: stop.bat oder Strg+C');
  console.log('');

  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    console.log(`\n[server] ${signal} empfangen – FocusFlow wird beendet …`);
    cleanup();
    try {
      await app.close();
    } catch {
      // ignorieren
    }
    closeDb();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGBREAK', () => void shutdown('SIGBREAK'));
  process.on('uncaughtException', (error) => {
    console.error('[server] Unbehandelte Ausnahme:', error);
  });
  process.on('unhandledRejection', (reason) => {
    console.error('[server] Unbehandelte Promise-Ablehnung:', reason);
  });
}

main().catch((error) => {
  console.error('[server] Kritischer Startfehler:', error);
  process.exit(1);
});
