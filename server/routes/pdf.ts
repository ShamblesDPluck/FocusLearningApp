import crypto from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { getDb } from '../db';
import { badRequest, notFound } from '../lib/errors';
import { nowIso, round } from '../lib/time';
import { mapPdf } from './files';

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

interface AnnotationRow {
  id: string;
  pdf_id: string;
  page: number;
  type: string;
  content: string;
  color: string;
  rect: string;
  created_at: string;
  updated_at: string;
}

const ANNOTATION_TYPES = ['note', 'highlight', 'bookmark'] as const;
type AnnotationType = (typeof ANNOTATION_TYPES)[number];

function parseRect(text: string | null | undefined): Record<string, number> {
  try {
    const parsed = JSON.parse(text ?? '{}') as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (['x', 'y', 'w', 'h'].includes(key) && typeof value === 'number' && Number.isFinite(value)) {
        result[key] = round(Math.min(1, Math.max(0, value)), 4);
      }
    }
    return result;
  } catch {
    return {};
  }
}

function normalizeRect(input: unknown): string {
  return JSON.stringify(parseRect(typeof input === 'string' ? input : JSON.stringify(input ?? {})));
}

function mapAnnotation(row: AnnotationRow) {
  return {
    id: row.id,
    pdfId: row.pdf_id,
    page: row.page,
    type: row.type,
    content: row.content,
    color: row.color,
    rect: parseRect(row.rect),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getPdf(id: string): PdfRow {
  const row = getDb()
    .prepare(
      `SELECT pf.*, m.name AS module_name, m.color AS module_color
       FROM pdf_files pf LEFT JOIN modules m ON m.id = pf.module_id WHERE pf.id = ?`,
    )
    .get(id) as PdfRow | undefined;
  if (!row) throw notFound('PDF nicht gefunden.');
  return row;
}

function getAnnotation(pdfId: string, annotationId: string): AnnotationRow {
  const row = getDb()
    .prepare('SELECT * FROM pdf_annotations WHERE id = ? AND pdf_id = ?')
    .get(annotationId, pdfId) as AnnotationRow | undefined;
  if (!row) throw notFound('Anmerkung nicht gefunden.');
  return row;
}

const pdfRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/pdf/:id/state', async (request) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const pdf = getPdf(id);
    const annotations = (db
      .prepare('SELECT * FROM pdf_annotations WHERE pdf_id = ? ORDER BY page ASC, created_at ASC')
      .all(id) as AnnotationRow[]).map(mapAnnotation);
    return {
      pdf: mapPdf(pdf),
      annotations,
      bookmarks: annotations.filter((a) => a.type === 'bookmark'),
    };
  });

  fastify.put('/pdf/:id/state', async (request) => {
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { lastPage?: unknown; numPages?: unknown };
    const db = getDb();
    const pdf = getPdf(id);

    let numPages = pdf.num_pages;
    if (body.numPages !== undefined && body.numPages !== null) {
      const parsed = Number(body.numPages);
      if (!Number.isFinite(parsed) || parsed < 0) throw badRequest('Ungültige Seitenanzahl.');
      numPages = Math.floor(parsed);
    }

    let lastPage = pdf.last_page;
    if (body.lastPage !== undefined && body.lastPage !== null) {
      const parsed = Number(body.lastPage);
      if (!Number.isFinite(parsed) || parsed < 1) throw badRequest('Ungültige Seitenzahl.');
      lastPage = Math.floor(parsed);
    }
    if (numPages > 0) lastPage = Math.min(lastPage, numPages);

    db.prepare('UPDATE pdf_files SET last_page = ?, num_pages = ?, updated_at = ? WHERE id = ?').run(
      lastPage,
      numPages,
      nowIso(),
      id,
    );
    return { pdf: mapPdf(getPdf(id)) };
  });

  fastify.get('/pdf/:id/annotations', async (request) => {
    const { id } = request.params as { id: string };
    const query = (request.query ?? {}) as { page?: string; type?: string };
    getPdf(id);
    const db = getDb();
    let rows: AnnotationRow[];
    if (query.page || query.type) {
      const conditions = ['pdf_id = ?'];
      const params: (string | number)[] = [id];
      if (query.page) {
        const page = Number(query.page);
        if (!Number.isFinite(page) || page < 1) throw badRequest('Ungültige Seitenzahl.');
        conditions.push('page = ?');
        params.push(Math.floor(page));
      }
      if (query.type) {
        if (!ANNOTATION_TYPES.includes(query.type as AnnotationType)) throw badRequest('Ungültiger Anmerkungstyp.');
        conditions.push('type = ?');
        params.push(query.type);
      }
      rows = db
        .prepare(`SELECT * FROM pdf_annotations WHERE ${conditions.join(' AND ')} ORDER BY page ASC, created_at ASC`)
        .all(...params) as AnnotationRow[];
    } else {
      rows = db
        .prepare('SELECT * FROM pdf_annotations WHERE pdf_id = ? ORDER BY page ASC, created_at ASC')
        .all(id) as AnnotationRow[];
    }
    return { annotations: rows.map(mapAnnotation) };
  });

  fastify.post('/pdf/:id/annotations', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as Record<string, unknown>;
    getPdf(id);
    const page = Number(body.page);
    if (!Number.isFinite(page) || page < 1 || !Number.isInteger(page)) {
      throw badRequest('Die Seitenzahl muss eine positive ganze Zahl sein.');
    }
    const type = String(body.type ?? 'note') as AnnotationType;
    if (!ANNOTATION_TYPES.includes(type)) throw badRequest('Ungültiger Anmerkungstyp.');
    const content = String(body.content ?? '').trim().slice(0, 5000);
    if (type !== 'bookmark' && !content) {
      throw badRequest('Der Inhalt der Anmerkung darf nicht leer sein.');
    }
    const color = /^#[0-9a-fA-F]{6}$/.test(String(body.color ?? '')) ? String(body.color) : '#FBBF24';
    const rect = normalizeRect(body.rect);
    const now = nowIso();
    const annotationId = crypto.randomUUID();
    getDb()
      .prepare(
        `INSERT INTO pdf_annotations (id, pdf_id, page, type, content, color, rect, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(annotationId, id, Math.floor(page), type, content || `Seite ${Math.floor(page)}`, color, rect, now, now);
    return reply.code(201).send({ annotation: mapAnnotation(getAnnotation(id, annotationId)) });
  });

  fastify.patch('/pdf/:id/annotations/:annotationId', async (request) => {
    const { id, annotationId } = request.params as { id: string; annotationId: string };
    getPdf(id);
    const existing = getAnnotation(id, annotationId);
    const body = (request.body ?? {}) as Record<string, unknown>;

    let page = existing.page;
    if (body.page !== undefined) {
      const parsed = Number(body.page);
      if (!Number.isFinite(parsed) || parsed < 1 || !Number.isInteger(parsed)) throw badRequest('Ungültige Seitenzahl.');
      page = parsed;
    }
    let type = existing.type as AnnotationType;
    if (body.type !== undefined) {
      if (!ANNOTATION_TYPES.includes(body.type as AnnotationType)) throw badRequest('Ungültiger Anmerkungstyp.');
      type = body.type as AnnotationType;
    }
    const content = body.content !== undefined ? String(body.content).trim().slice(0, 5000) : existing.content;
    if (type !== 'bookmark' && !content) throw badRequest('Der Inhalt der Anmerkung darf nicht leer sein.');
    const color =
      body.color !== undefined && /^#[0-9a-fA-F]{6}$/.test(String(body.color)) ? String(body.color) : existing.color;
    const rect = body.rect !== undefined ? normalizeRect(body.rect) : existing.rect;

    getDb()
      .prepare(
        `UPDATE pdf_annotations SET page = ?, type = ?, content = ?, color = ?, rect = ?, updated_at = ?
         WHERE id = ? AND pdf_id = ?`,
      )
      .run(page, type, content || `Seite ${page}`, color, rect, nowIso(), annotationId, id);
    return { annotation: mapAnnotation(getAnnotation(id, annotationId)) };
  });

  fastify.delete('/pdf/:id/annotations/:annotationId', async (request) => {
    const { id, annotationId } = request.params as { id: string; annotationId: string };
    getPdf(id);
    getAnnotation(id, annotationId);
    getDb().prepare('DELETE FROM pdf_annotations WHERE id = ? AND pdf_id = ?').run(annotationId, id);
    return { ok: true };
  });
};

export default pdfRoutes;
