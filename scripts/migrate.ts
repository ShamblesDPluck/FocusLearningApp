import { initDb, getDb, closeDb } from '../server/db';
import { resolveConfig } from '../server/config';

const config = resolveConfig();
initDb({
  dataDir: config.dataDir,
  dbPath: config.dbPath,
  uploadsDir: config.uploadsDir,
  backupsDir: config.backupsDir,
});
const rows = getDb().prepare('SELECT version, name, applied_at FROM schema_migrations ORDER BY version').all() as {
  version: number;
  name: string;
  applied_at: string;
}[];
console.log(`Datenbank bereit: ${config.dbPath}`);
for (const row of rows) console.log(`  v${row.version} ${row.name} (${row.applied_at})`);
closeDb();
