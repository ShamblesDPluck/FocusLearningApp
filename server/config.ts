import path from 'node:path';

export interface FocusFlowConfig {
  dataDir: string;
  dbPath: string;
  uploadsDir: string;
  backupsDir: string;
  publicDir: string;
  port: number;
  host: string;
  production: boolean;
}

export interface ConfigOverrides {
  dataDir?: string;
  dbPath?: string;
  port?: number;
  host?: string;
  publicDir?: string;
  production?: boolean;
}

export function resolveConfig(overrides: ConfigOverrides = {}): FocusFlowConfig {
  const production = overrides.production ?? process.env.NODE_ENV === 'production';
  const dataDir = overrides.dataDir ?? process.env.FOCUSFLOW_DATA_DIR ?? path.resolve(process.cwd(), 'data');
  const port = overrides.port ?? Number(process.env.PORT ?? (production ? 3000 : 3001));
  return {
    dataDir,
    dbPath: overrides.dbPath ?? process.env.FOCUSFLOW_DB_PATH ?? path.join(dataDir, 'focusflow.db'),
    uploadsDir: path.join(dataDir, 'uploads'),
    backupsDir: path.join(dataDir, 'backups'),
    publicDir: overrides.publicDir ?? path.resolve(process.cwd(), 'dist'),
    port,
    host: overrides.host ?? '127.0.0.1',
    production,
  };
}
