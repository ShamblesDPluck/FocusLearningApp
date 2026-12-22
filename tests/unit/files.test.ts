import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../server/app';
import { resolveConfig } from '../../server/config';
import { closeDb } from '../../server/db';

function multipartBody(filename: string, contentType: string, content: Buffer) {
  const boundary = `----FocusFlowTest${Date.now()}`;
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
    'utf8',
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  return { payload: Buffer.concat([head, content, tail]), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

const MINIMAL_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  'latin1',
);

describe('Notizen, Dateien und PDF-Annotationen', () => {
  let app: FastifyInstance;
  let dataDir: string;

  beforeAll(async () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'focusflow-notes-'));
    const config = resolveConfig({ dataDir, production: false });
    app = await buildApp({ config, serveStatic: false });
  });

  afterAll(async () => {
    await app.close();
    closeDb();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it('weist ungültige Uploads ab', async () => {
    const body = multipartBody('schadcode.exe', 'application/octet-stream', Buffer.from('MZ'));
    const res = await app.inject({
      method: 'POST',
      url: '/api/files/upload?kind=image',
      payload: body.payload,
      headers: body.headers,
    });
    expect(res.statusCode).toBe(400);
  });

  it('lädt ein PDF hoch und liefert es aus', async () => {
    const body = multipartBody('vorlesung.pdf', 'application/pdf', MINIMAL_PDF);
    const res = await app.inject({
      method: 'POST',
      url: '/api/files/upload?kind=pdf',
      payload: body.payload,
      headers: body.headers,
    });
    expect(res.statusCode).toBe(201);
    const data = res.json() as { file: { id: string; url: string }; pdf: { id: string; uploadId: string; name: string; lastPage: number } };
    expect(data.pdf.uploadId).toBe(data.file.id);
    expect(data.pdf.name).toBe('vorlesung.pdf');
    const raw = await app.inject({ method: 'GET', url: data.file.url });
    expect(raw.statusCode).toBe(200);
    expect(raw.headers['content-type']).toContain('application/pdf');
    expect(raw.rawPayload.equals(MINIMAL_PDF)).toBe(true);

    const pdfs = await app.inject({ method: 'GET', url: '/api/pdfs' });
    expect((pdfs.json() as { pdfs: unknown[] }).pdfs.length).toBe(1);
  });

  it('speichert PDF-Zustand und Annotationen inklusive Bearbeiten und Löschen', async () => {
    const list = (await app.inject({ method: 'GET', url: '/api/pdfs' })).json() as { pdfs: { id: string }[] };
    const pdfId = list.pdfs[0].id;

    const stateUpdate = await app.inject({ method: 'PUT', url: `/api/pdf/${pdfId}/state`, payload: { lastPage: 1, numPages: 1 } });
    expect(stateUpdate.statusCode).toBe(200);

    const created = await app.inject({
      method: 'POST',
      url: `/api/pdf/${pdfId}/annotations`,
      payload: { page: 1, type: 'highlight', content: 'Satz der Vorlesung', color: '#FBBF24', rect: { x: 0.1, y: 0.2 } },
    });
    expect(created.statusCode).toBe(201);
    const annotation = (created.json() as { annotation: { id: string; type: string } }).annotation;
    expect(annotation.type).toBe('highlight');

    const patched = await app.inject({
      method: 'PATCH',
      url: `/api/pdf/${pdfId}/annotations/${annotation.id}`,
      payload: { content: 'Korrigierter Text' },
    });
    expect(patched.statusCode).toBe(200);
    expect((patched.json() as { annotation: { content: string } }).annotation.content).toBe('Korrigierter Text');

    const empty = await app.inject({
      method: 'POST',
      url: `/api/pdf/${pdfId}/annotations`,
      payload: { page: 1, type: 'note', content: '   ' },
    });
    expect(empty.statusCode).toBe(400);

    const state = (await app.inject({ method: 'GET', url: `/api/pdf/${pdfId}/state` })).json() as {
      annotations: { id: string }[];
      bookmarks: unknown[];
    };
    expect(state.annotations.length).toBe(1);
    expect(state.bookmarks.length).toBe(0);

    const del = await app.inject({ method: 'DELETE', url: `/api/pdf/${pdfId}/annotations/${annotation.id}` });
    expect(del.statusCode).toBe(200);
  });

  it('verwaltet Ordner und Notizen mit Suche, Tags und Favoriten', async () => {
    const folderRes = await app.inject({ method: 'POST', url: '/api/notes/folders', payload: { name: 'Algorithmen' } });
    expect(folderRes.statusCode).toBe(201);
    const folder = (folderRes.json() as { folder: { id: string } }).folder;

    const noteRes = await app.inject({
      method: 'POST',
      url: '/api/notes',
      payload: {
        title: 'Dijkstra',
        content: 'Kürzeste Wege mit $O((V+E)\\log V)$.\n\n- [ ] Übung rechnen',
        folderId: folder.id,
        tags: ['Mathe', 'mathe', ' Klausur '],
      },
    });
    expect(noteRes.statusCode).toBe(201);
    const note = (noteRes.json() as { note: { id: string; tags: string[]; title: string } }).note;
    expect(note.tags).toEqual(['Mathe', 'Klausur']);

    const patched = await app.inject({
      method: 'PATCH',
      url: `/api/notes/${note.id}`,
      payload: { title: 'Dijkstra-Algorithmus', favorite: true, tags: ['Graphen'] },
    });
    expect(patched.statusCode).toBe(200);
    const updated = (patched.json() as { note: { favorite: boolean; title: string; tags: string[] } }).note;
    expect(updated.favorite).toBe(true);
    expect(updated.title).toBe('Dijkstra-Algorithmus');

    const search = await app.inject({ method: 'GET', url: '/api/notes/search?q=Kürzeste' });
    expect((search.json() as { notes: unknown[] }).notes.length).toBe(1);

    const filtered = await app.inject({ method: 'GET', url: '/api/notes?favorite=1&tag=Graphen&folderId=' + folder.id });
    expect((filtered.json() as { notes: unknown[] }).notes.length).toBe(1);

    const folderList = (await app.inject({ method: 'GET', url: '/api/notes/folders' })).json() as {
      folders: { id: string; noteCount: number }[];
    };
    expect(folderList.folders[0].noteCount).toBe(1);

    // Zyklische Ordnerstruktur verhindern
    const cycle = await app.inject({ method: 'PATCH', url: `/api/notes/folders/${folder.id}`, payload: { parentId: folder.id } });
    expect(cycle.statusCode).toBe(400);

    // Ordner löschen: Notiz bleibt erhalten
    const delFolder = await app.inject({ method: 'DELETE', url: `/api/notes/folders/${folder.id}` });
    expect(delFolder.statusCode).toBe(200);
    const after = (await app.inject({ method: 'GET', url: `/api/notes/${note.id}` })).json() as {
      note: { folderId: string | null };
    };
    expect(after.note.folderId).toBeNull();
  });

  it('unterstützt Bild-Uploads und löscht Dateien kaskadierend', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
    const body = multipartBody('bild.png', 'image/png', png);
    const res = await app.inject({
      method: 'POST',
      url: '/api/files/upload?kind=image',
      payload: body.payload,
      headers: body.headers,
    });
    expect(res.statusCode).toBe(201);
    const file = (res.json() as { file: { id: string } }).file;
    const del = await app.inject({ method: 'DELETE', url: `/api/files/${file.id}` });
    expect(del.statusCode).toBe(200);
    const raw = await app.inject({ method: 'GET', url: `/api/files/${file.id}/raw` });
    expect(raw.statusCode).toBe(404);
  });
});
