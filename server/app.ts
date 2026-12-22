import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { ZodError } from 'zod';
import { resolveConfig, type FocusFlowConfig } from './config';
import { initDb, getDb } from './db';
import { HttpError } from './lib/errors';
import { nowIso } from './lib/time';

import settingsRoutes from './routes/settings';
import backupsRoutes from './routes/backups';
import timerRoutes from './routes/timer';
import modulesRoutes from './routes/modules';
import examsRoutes from './routes/exams';
import mockExamsRoutes from './routes/mockExams';
import tasksRoutes from './routes/tasks';
import plannerRoutes from './routes/planner';
import calendarRoutes from './routes/calendar';
import statsRoutes from './routes/stats';
import habitsRoutes from './routes/habits';
import journalRoutes from './routes/journal';
import flashcardsRoutes from './routes/flashcards';
import notesRoutes from './routes/notes';
import filesRoutes from './routes/files';
import pdfRoutes from './routes/pdf';
import gamificationRoutes from './routes/gamification';
import roomRoutes from './routes/room';
import soundsRoutes from './routes/sounds';
import dashboardRoutes from './routes/dashboard';
import extensionRoutes from './routes/extension';

export interface BuildAppOptions {
  config?: FocusFlowConfig;
  initDatabase?: boolean;
  serveStatic?: boolean;
  logger?: boolean;
}

function isAllowedOrigin(origin: string): boolean {
  if (!origin) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  if (/^(chrome|moz|edge)-extension:\/\//i.test(origin)) return true;
  const extra = process.env.FOCUSFLOW_ALLOWED_ORIGIN;
  if (extra && origin === extra) return true;
  if (/^https:\/\/[a-z0-9-]+\.agent37\.app$/i.test(origin)) return true;
  return false;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const config = options.config ?? resolveConfig();
  if (options.initDatabase !== false) {
    initDb({
      dataDir: config.dataDir,
      dbPath: config.dbPath,
      uploadsDir: config.uploadsDir,
      backupsDir: config.backupsDir,
    });
  }

  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: 35 * 1024 * 1024,
    trustProxy: false,
  });

  await app.register(cors, {
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin ?? '')),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Extension-Token'],
    maxAge: 600,
  });

  await app.register(multipart, {
    limits: {
      fileSize: 120 * 1024 * 1024,
      files: 1,
      fields: 20,
    },
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.status).send({ error: error.message, code: error.code });
    }
    if (error instanceof ZodError) {
      const first = error.issues[0];
      return reply.code(400).send({
        error: first ? `Ungültige Eingabe: ${first.path.join('.') || 'Wert'} – ${first.message}` : 'Ungültige Eingabe.',
        code: 'VALIDATION_ERROR',
      });
    }
    const err = error as Error & { code?: string; statusCode?: number };
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE' || err.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
      return reply.code(409).send({ error: 'Dieser Eintrag existiert bereits.', code: 'DUPLICATE' });
    }
    if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      return reply.code(400).send({ error: 'Der Eintrag verweist auf einen nicht vorhandenen Datensatz.', code: 'FK_ERROR' });
    }
    if (err.code === 'SQLITE_CONSTRAINT_NOTNULL') {
      return reply.code(400).send({ error: 'Ein Pflichtfeld wurde nicht ausgefüllt.', code: 'NOT_NULL' });
    }
    if (err.code?.startsWith('SQLITE_CONSTRAINT')) {
      return reply.code(400).send({ error: 'Die Eingabe verletzt eine Datenbankregel.', code: 'CONSTRAINT' });
    }
    if (err.code === 'FST_REQ_FILE_TOO_LARGE') {
      return reply.code(413).send({ error: 'Die Datei ist zu groß (maximal 120 MB).', code: 'FILE_TOO_LARGE' });
    }
    if (err.code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE') {
      return reply.code(415).send({ error: 'Nicht unterstützter Inhaltstyp.', code: 'MEDIA_TYPE' });
    }
    if (typeof err.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 500) {
      const message =
        err.code === 'FST_ERR_CTP_INVALID_JSON_BODY' || err.code === 'FST_ERR_CTP_EMPTY_JSON_BODY'
          ? 'Ungültige JSON-Anfrage.'
          : err.message || 'Ungültige Anfrage.';
      return reply.code(err.statusCode).send({ error: message, code: err.code ?? 'REQUEST_ERROR' });
    }
    request.log.error(error);
    console.error(`[api] Unbehandelter Fehler bei ${request.method} ${request.url}:`, error);
    return reply.code(500).send({
      error: 'Es ist ein interner Fehler aufgetreten. Bitte versuche es erneut.',
      code: 'INTERNAL_ERROR',
    });
  });

  app.get('/api/health', async () => {
    try {
      getDb().prepare('SELECT 1').get();
      return { status: 'ok', version: '1.0.0', time: nowIso(), database: 'ok' };
    } catch {
      return { status: 'degraded', version: '1.0.0', time: nowIso(), database: 'error' };
    }
  });

  const plugins = [
    settingsRoutes,
    backupsRoutes,
    timerRoutes,
    modulesRoutes,
    examsRoutes,
    mockExamsRoutes,
    tasksRoutes,
    plannerRoutes,
    calendarRoutes,
    statsRoutes,
    habitsRoutes,
    journalRoutes,
    flashcardsRoutes,
    notesRoutes,
    filesRoutes,
    pdfRoutes,
    gamificationRoutes,
    roomRoutes,
    soundsRoutes,
    dashboardRoutes,
    extensionRoutes,
  ];
  for (const plugin of plugins) {
    await app.register(plugin, { prefix: '/api' });
  }

  let staticAvailable = false;
  const indexPath = path.join(config.publicDir, 'index.html');
  if (options.serveStatic !== false && fs.existsSync(indexPath)) {
    staticAvailable = true;
    await app.register(fastifyStatic, {
      root: config.publicDir,
      prefix: '/',
      wildcard: false,
      index: false,
      serve: true,
      cacheControl: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('sw.js') || filePath.endsWith('index.html') || filePath.endsWith('manifest.webmanifest')) {
          res.header('Cache-Control', 'no-cache');
        } else if (/\/assets\//.test(filePath)) {
          res.header('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    });
  }

  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api')) {
      return reply.code(404).send({ error: 'API-Endpunkt nicht gefunden.', code: 'NOT_FOUND' });
    }
    const acceptsHtml = (request.headers.accept ?? '').includes('text/html');
    if (staticAvailable && request.method === 'GET' && acceptsHtml) {
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    }
    return reply.code(404).send({ error: 'Nicht gefunden.' });
  });

  return app;
}
