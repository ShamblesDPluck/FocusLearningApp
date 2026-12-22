import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { getDb, getUploadsDir } from '../db';
import { badRequest, notFound } from '../lib/errors';
import { nowIso } from '../lib/time';

type FileKind = 'pdf' | 'image' | 'background' | 'avatar';

const IMAGE_EXTENSIONS: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const ALLOWED_KINDS: FileKind[] = ['pdf', 'image', 'background', 'avatar'];
const MAX_FILE_SIZE = 120 * 1024 * 1024;

interface UploadRow {
  id: string;
  kind: string;
  original_name: string;
  stored_name: string;
  mime: string;
  size: number;
  created_at: string;
}

interface PdfRow {
  id: string;
  upload_id: string;
  name: string;
  module_id: string | null;
  num_pages: number;
  last_page: number;
  created_at: string;
  updated_at: string;
  module_name?: string | null;
  module_color?: string | null;
}

export function mapUpload(row: UploadRow) {
  return {
    id: row.id,
    kind: row.kind,
    originalName: row.original_name,
    mime: row.mime,
    size: row.size,
    createdAt: row.created_at,
    url: `/api/files/${row.id}/raw`,
  };
}

export function mapPdf(row: PdfRow) {
  return {
    id: row.id,
    uploadId: row.upload_id,
    name: row.name,
    moduleId: row.module_id,
    numPages: row.num_pages,
    lastPage: row.last_page,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    moduleName: row.module_name ?? null,
    moduleColor: row.module_color ?? null,
    uploadUrl: `/api/files/${row.upload_id}/raw`,
  };
}

function getPdfRows(moduleId?: string): PdfRow[] {
  const db = getDb();
  const base = `SELECT pf.*, m.name AS module_name, m.color AS module_color
    FROM pdf_files pf
    LEFT JOIN modules m ON m.id = pf.module_id`;
  if (moduleId) {
    return db.prepare(`${base} WHERE pf.module_id = ? ORDER BY pf.created_at DESC`).all(moduleId) as PdfRow[];
  }
  return db.prepare(`${base} ORDER BY pf.created_at DESC`).all() as PdfRow[];
}

function fieldValue(
  request: { query: unknown },
  file: { fields?: unknown } | null,
  name: string,
): string {
  const query = (request.query ?? {}) as Record<string, unknown>;
  const fromQuery = query[name];
  if (typeof fromQuery === 'string' && fromQuery.trim() !== '') return fromQuery.trim();
  const fields = (file?.fields ?? {}) as Record<string, { value?: unknown } | undefined>;
  const field = fields[name];
  if (field && field.value !== undefined && field.value !== null) {
    return String(field.value).trim();
  }
  return '';
}

const fileRoutes: FastifyPluginAsync = async (fastify) => {
  /** Datei-Upload (multipart/form-data, Feld "file"). kind per Query oder Formularfeld. */
  fastify.post('/files/upload', async (request, reply) => {
    const part = await request.file();
    if (!part) throw badRequest('Keine Datei übermittelt.');

    let buffer: Buffer;
    try {
      buffer = await part.toBuffer();
    } catch (error) {
      const err = error as Error & { code?: string };
      if (err.code === 'FST_REQ_FILE_TOO_LARGE') {
        throw badRequest('Die Datei ist zu groß (maximal 120 MB).');
      }
      throw error;
    }
    if (!buffer || buffer.length === 0) throw badRequest('Die Datei ist leer.');

    const kindRaw = fieldValue(request, part, 'kind') || (request.query as { kind?: string }).kind || '';
    if (!ALLOWED_KINDS.includes(kindRaw as FileKind)) {
      throw badRequest('Ungültiger Dateityp-Bereich. Erlaubt: pdf, image, background, avatar.');
    }
    const kind = kindRaw as FileKind;

    const originalName = path.basename(part.filename || 'datei').slice(0, 255);
    const ext = path.extname(originalName).toLowerCase();

    let mime: string;
    if (kind === 'pdf') {
      if (ext !== '.pdf') throw badRequest('Für PDFs sind nur Dateien mit der Endung .pdf erlaubt.');
      mime = 'application/pdf';
    } else {
      const imageMime = IMAGE_EXTENSIONS[ext];
      if (!imageMime) {
        throw badRequest('Nicht unterstütztes Bildformat. Erlaubt sind PNG, JPG, JPEG, WEBP und GIF.');
      }
      mime = imageMime;
    }

    const db = getDb();
    const uploadsDir = getUploadsDir();
    fs.mkdirSync(uploadsDir, { recursive: true });

    let moduleId: string | null = null;
    if (kind === 'pdf') {
      const rawModuleId = fieldValue(request, part, 'moduleId');
      if (rawModuleId) {
        const module = db.prepare('SELECT id FROM modules WHERE id = ?').get(rawModuleId) as { id: string } | undefined;
        if (!module) throw badRequest('Das ausgewählte Studienfach wurde nicht gefunden.');
        moduleId = rawModuleId;
      }
    }

    const uploadId = crypto.randomUUID();
    const storedName = `${uploadId}${ext}`;
    const targetPath = path.join(uploadsDir, storedName);
    const createdAt = nowIso();
    const displayName = (fieldValue(request, part, 'name') || originalName).slice(0, 255);

    fs.writeFileSync(targetPath, buffer);

    try {
      const pdfId = crypto.randomUUID();
      const tx = db.transaction(() => {
        db.prepare(
          `INSERT INTO uploads (id, kind, original_name, stored_name, mime, size, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ).run(uploadId, kind, originalName, storedName, mime, buffer.length, createdAt);

        if (kind === 'pdf') {
          db.prepare(
            `INSERT INTO pdf_files (id, upload_id, name, module_id, num_pages, last_page, created_at, updated_at)
             VALUES (?, ?, ?, ?, 0, 1, ?, ?)`,
          ).run(pdfId, uploadId, displayName, moduleId, createdAt, createdAt);
        }
      });
      tx();

      const uploadRow: UploadRow = {
        id: uploadId,
        kind,
        original_name: originalName,
        stored_name: storedName,
        mime,
        size: buffer.length,
        created_at: createdAt,
      };
      const file = mapUpload(uploadRow);

      if (kind === 'pdf') {
        const pdfRow: PdfRow = {
          id: pdfId,
          upload_id: uploadId,
          name: displayName,
          module_id: moduleId,
          num_pages: 0,
          last_page: 1,
          created_at: createdAt,
          updated_at: createdAt,
        };
        return reply.code(201).send({ file, pdf: mapPdf(pdfRow) });
      }
      return reply.code(201).send({ file });
    } catch (error) {
      try {
        fs.rmSync(targetPath, { force: true });
      } catch {
        // Datei-Aufräumen ignorieren
      }
      throw error;
    }
  });

  fastify.get('/files', async (request) => {
    const { kind } = (request.query ?? {}) as { kind?: string };
    const db = getDb();
    const rows = kind
      ? (db.prepare('SELECT * FROM uploads WHERE kind = ? ORDER BY created_at DESC').all(kind) as UploadRow[])
      : (db.prepare('SELECT * FROM uploads ORDER BY created_at DESC').all() as UploadRow[]);
    return { files: rows.map(mapUpload) };
  });

  fastify.get('/files/:id/raw', async (request, reply) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const row = db.prepare('SELECT * FROM uploads WHERE id = ?').get(id) as UploadRow | undefined;
    if (!row) throw notFound('Datei nicht gefunden.');
    const storedName = path.basename(row.stored_name);
    const filePath = path.join(getUploadsDir(), storedName);
    if (!fs.existsSync(filePath)) throw notFound('Die Datei fehlt im lokalen Speicher.');

    const encodedName = encodeURIComponent(row.original_name);
    return reply
      .header('Content-Type', row.mime)
      .header('Content-Length', String(fs.statSync(filePath).size))
      .header('Content-Disposition', `inline; filename="datei${path.extname(storedName)}"; filename*=UTF-8''${encodedName}`)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Cache-Control', 'private, max-age=300')
      .send(fs.createReadStream(filePath));
  });

  fastify.get('/files/:id', async (request) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const row = db.prepare('SELECT * FROM uploads WHERE id = ?').get(id) as UploadRow | undefined;
    if (!row) throw notFound('Datei nicht gefunden.');
    return { file: mapUpload(row) };
  });

  fastify.delete('/files/:id', async (request) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const row = db.prepare('SELECT * FROM uploads WHERE id = ?').get(id) as UploadRow | undefined;
    if (!row) throw notFound('Datei nicht gefunden.');
    db.prepare('DELETE FROM uploads WHERE id = ?').run(id);
    const filePath = path.join(getUploadsDir(), path.basename(row.stored_name));
    try {
      fs.rmSync(filePath, { force: true });
    } catch {
      // Metadaten sind gelöscht; verwaiste Datei ist unkritisch.
    }
    return { ok: true };
  });

  fastify.get('/pdfs', async (request) => {
    const { moduleId } = (request.query ?? {}) as { moduleId?: string };
    return { pdfs: getPdfRows(moduleId).map(mapPdf) };
  });
};

export default fileRoutes;
