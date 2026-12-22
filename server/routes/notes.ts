import crypto from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { getDb } from '../db';
import { badRequest, notFound } from '../lib/errors';
import { nowIso, parseJsonArray } from '../lib/time';
import { mapPdf } from './files';

interface NoteRow {
  id: string;
  folder_id: string | null;
  title: string;
  content: string;
  tags: string;
  favorite: number;
  module_id: string | null;
  created_at: string;
  updated_at: string;
  folder_name?: string | null;
  module_name?: string | null;
  module_color?: string | null;
}

interface FolderRow {
  id: string;
  name: string;
  parent_id: string | null;
  created_at: string;
  note_count?: number;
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

function mapNote(row: NoteRow) {
  return {
    id: row.id,
    folderId: row.folder_id,
    title: row.title,
    content: row.content,
    tags: parseJsonArray<string>(row.tags).filter((t) => typeof t === 'string'),
    favorite: Boolean(row.favorite),
    moduleId: row.module_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    folderName: row.folder_name ?? null,
    moduleName: row.module_name ?? null,
    moduleColor: row.module_color ?? null,
  };
}

function mapFolder(row: FolderRow) {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parent_id,
    createdAt: row.created_at,
    noteCount: row.note_count ?? 0,
  };
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`);
}

function normalizeTags(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of input) {
    const tag = String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length >= 25) break;
  }
  return tags;
}

function getNote(id: string): NoteRow {
  const row = getDb()
    .prepare(
      `SELECT n.*, f.name AS folder_name, m.name AS module_name, m.color AS module_color
       FROM notes n
       LEFT JOIN note_folders f ON f.id = n.folder_id
       LEFT JOIN modules m ON m.id = n.module_id
       WHERE n.id = ?`,
    )
    .get(id) as NoteRow | undefined;
  if (!row) throw notFound('Notiz nicht gefunden.');
  return row;
}

function getFolder(id: string): FolderRow {
  const row = getDb().prepare('SELECT * FROM note_folders WHERE id = ?').get(id) as FolderRow | undefined;
  if (!row) throw notFound('Ordner nicht gefunden.');
  return row;
}

function isDescendant(candidateParentId: string, folderId: string): boolean {
  const db = getDb();
  let current: string | null = candidateParentId;
  let guard = 0;
  while (current && guard < 100) {
    guard += 1;
    if (current === folderId) return true;
    const row = db.prepare('SELECT parent_id FROM note_folders WHERE id = ?').get(current) as
      | { parent_id: string | null }
      | undefined;
    current = row?.parent_id ?? null;
  }
  return false;
}

const noteRoutes: FastifyPluginAsync = async (fastify) => {
  // ---------- Ordner ----------
  fastify.get('/notes/folders', async () => {
    const rows = getDb()
      .prepare(
        `SELECT f.*, (SELECT COUNT(*) FROM notes n WHERE n.folder_id = f.id) AS note_count
         FROM note_folders f ORDER BY f.name COLLATE NOCASE ASC`,
      )
      .all() as FolderRow[];
    return { folders: rows.map(mapFolder) };
  });

  fastify.post('/notes/folders', async (request, reply) => {
    const body = (request.body ?? {}) as { name?: unknown; parentId?: unknown };
    const name = String(body.name ?? '').trim().slice(0, 80);
    if (!name) throw badRequest('Der Ordnername darf nicht leer sein.');
    const parentId = body.parentId ? String(body.parentId) : null;
    if (parentId) getFolder(parentId);
    const id = crypto.randomUUID();
    const now = nowIso();
    getDb().prepare('INSERT INTO note_folders (id, name, parent_id, created_at) VALUES (?, ?, ?, ?)').run(
      id,
      name,
      parentId,
      now,
    );
    return reply.code(201).send({ folder: mapFolder(getFolder(id)) });
  });

  fastify.patch('/notes/folders/:id', async (request) => {
    const { id } = request.params as { id: string };
    const existing = getFolder(id);
    const body = (request.body ?? {}) as { name?: unknown; parentId?: unknown };
    const name = body.name !== undefined ? String(body.name).trim().slice(0, 80) : existing.name;
    if (!name) throw badRequest('Der Ordnername darf nicht leer sein.');
    let parentId = existing.parent_id;
    if (body.parentId !== undefined) {
      parentId = body.parentId ? String(body.parentId) : null;
      if (parentId) {
        if (parentId === id) throw badRequest('Ein Ordner kann nicht sein eigener Überordner sein.');
        getFolder(parentId);
        if (isDescendant(parentId, id)) {
          throw badRequest('Ein Ordner kann nicht in einen seiner Unterordner verschoben werden.');
        }
      }
    }
    getDb().prepare('UPDATE note_folders SET name = ?, parent_id = ? WHERE id = ?').run(name, parentId, id);
    const row = getDb()
      .prepare(
        `SELECT f.*, (SELECT COUNT(*) FROM notes n WHERE n.folder_id = f.id) AS note_count
         FROM note_folders f WHERE f.id = ?`,
      )
      .get(id) as FolderRow;
    return { folder: mapFolder(row) };
  });

  fastify.delete('/notes/folders/:id', async (request) => {
    const { id } = request.params as { id: string };
    getFolder(id);
    getDb().prepare('DELETE FROM note_folders WHERE id = ?').run(id);
    return { ok: true };
  });

  // ---------- Metadaten ----------
  fastify.get('/notes/meta', async () => {
    const db = getDb();
    const modules = db
      .prepare('SELECT id, name, color FROM modules WHERE archived = 0 ORDER BY name COLLATE NOCASE ASC')
      .all();
    const pdfs = db
      .prepare(
        `SELECT pf.*, m.name AS module_name, m.color AS module_color
         FROM pdf_files pf LEFT JOIN modules m ON m.id = pf.module_id ORDER BY pf.created_at DESC`,
      )
      .all() as PdfRow[];
    return { modules, pdfs: pdfs.map(mapPdf) };
  });

  // ---------- Suche & Liste ----------
  fastify.get('/notes/search', async (request) => {
    const q = String((request.query as { q?: string }).q ?? '').trim();
    if (!q) return { notes: [] };
    const pattern = `%${escapeLike(q)}%`;
    const rows = getDb()
      .prepare(
        `SELECT n.*, f.name AS folder_name, m.name AS module_name, m.color AS module_color
         FROM notes n
         LEFT JOIN note_folders f ON f.id = n.folder_id
         LEFT JOIN modules m ON m.id = n.module_id
         WHERE n.title LIKE ? ESCAPE '\\' OR n.content LIKE ? ESCAPE '\\' OR n.tags LIKE ? ESCAPE '\\'
         ORDER BY n.favorite DESC, n.updated_at DESC LIMIT 100`,
      )
      .all(pattern, pattern, pattern) as NoteRow[];
    return { notes: rows.map(mapNote) };
  });

  fastify.get('/notes', async (request) => {
    const query = (request.query ?? {}) as Record<string, string | undefined>;
    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (query.folderId) {
      if (query.folderId === 'none') {
        conditions.push('n.folder_id IS NULL');
      } else {
        conditions.push('n.folder_id = ?');
        params.push(query.folderId);
      }
    }
    if (query.moduleId) {
      if (query.moduleId === 'none') {
        conditions.push('n.module_id IS NULL');
      } else {
        conditions.push('n.module_id = ?');
        params.push(query.moduleId);
      }
    }
    if (query.favorite === '1' || query.favorite === 'true') {
      conditions.push('n.favorite = 1');
    }
    if (query.tag) {
      conditions.push("n.tags LIKE ? ESCAPE '\\'");
      params.push(`%${escapeLike(JSON.stringify(query.tag.trim()))}%`);
    }
    if (query.search) {
      const pattern = `%${escapeLike(query.search.trim())}%`;
      conditions.push("(n.title LIKE ? ESCAPE '\\' OR n.content LIKE ? ESCAPE '\\' OR n.tags LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern, pattern);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = getDb()
      .prepare(
        `SELECT n.*, f.name AS folder_name, m.name AS module_name, m.color AS module_color
         FROM notes n
         LEFT JOIN note_folders f ON f.id = n.folder_id
         LEFT JOIN modules m ON m.id = n.module_id
         ${where}
         ORDER BY n.favorite DESC, n.updated_at DESC`,
      )
      .all(...params) as NoteRow[];
    return { notes: rows.map(mapNote) };
  });

  fastify.get('/notes/:id', async (request) => {
    const { id } = request.params as { id: string };
    return { note: mapNote(getNote(id)) };
  });

  fastify.post('/notes', async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const rawTitle = String(body.title ?? '').trim().slice(0, 200);
    const title = rawTitle || 'Unbenannte Notiz';
    const content = String(body.content ?? '');
    const folderId = body.folderId ? String(body.folderId) : null;
    const moduleId = body.moduleId ? String(body.moduleId) : null;
    if (folderId) getFolder(folderId);
    if (moduleId) {
      const mod = getDb().prepare('SELECT id FROM modules WHERE id = ?').get(moduleId);
      if (!mod) throw badRequest('Das ausgewählte Studienfach wurde nicht gefunden.');
    }
    const tags = JSON.stringify(normalizeTags(body.tags));
    const favorite = body.favorite ? 1 : 0;
    const id = crypto.randomUUID();
    const now = nowIso();
    getDb()
      .prepare(
        `INSERT INTO notes (id, folder_id, title, content, tags, favorite, module_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, folderId, title, content, tags, favorite, moduleId, now, now);
    return reply.code(201).send({ note: mapNote(getNote(id)) });
  });

  fastify.patch('/notes/:id', async (request) => {
    const { id } = request.params as { id: string };
    const existing = getNote(id);
    const body = (request.body ?? {}) as Record<string, unknown>;

    let title = existing.title;
    if (body.title !== undefined) {
      title = String(body.title).trim().slice(0, 200) || 'Unbenannte Notiz';
    }
    const content = body.content !== undefined ? String(body.content ?? '') : existing.content;
    let folderId = existing.folder_id;
    if (body.folderId !== undefined) {
      folderId = body.folderId ? String(body.folderId) : null;
      if (folderId) getFolder(folderId);
    }
    let moduleId = existing.module_id;
    if (body.moduleId !== undefined) {
      moduleId = body.moduleId ? String(body.moduleId) : null;
      if (moduleId) {
        const mod = getDb().prepare('SELECT id FROM modules WHERE id = ?').get(moduleId);
        if (!mod) throw badRequest('Das ausgewählte Studienfach wurde nicht gefunden.');
      }
    }
    const tags = body.tags !== undefined ? JSON.stringify(normalizeTags(body.tags)) : existing.tags;
    const favorite = body.favorite !== undefined ? (body.favorite ? 1 : 0) : existing.favorite;

    getDb()
      .prepare(
        `UPDATE notes SET title = ?, content = ?, folder_id = ?, module_id = ?, tags = ?, favorite = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(title, content, folderId, moduleId, tags, favorite, nowIso(), id);
    return { note: mapNote(getNote(id)) };
  });

  fastify.delete('/notes/:id', async (request) => {
    const { id } = request.params as { id: string };
    getNote(id);
    getDb().prepare('DELETE FROM notes WHERE id = ?').run(id);
    return { ok: true };
  });
};

export default noteRoutes;
