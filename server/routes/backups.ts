import type { FastifyPluginAsync } from 'fastify';
import {
  createBackup,
  deleteBackup,
  exportBackupZip,
  importBackupZip,
  integrityReport,
  listBackups,
  restoreBackup,
} from '../services/backups';
import { getBackupsDir } from '../db';
import { getSettings } from '../services/settings';
import { badRequest } from '../lib/errors';

const backupRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/backups', async () => {
    const settings = getSettings();
    return {
      backups: listBackups(),
      directory: getBackupsDir(),
      config: settings.backups,
    };
  });

  fastify.get('/backups/integrity', async () => integrityReport());

  fastify.post('/backups', async (request, reply) => {
    const backup = createBackup('manual');
    return reply.code(201).send({ backup });
  });

  fastify.get('/backups/download', async (request, reply) => {
    const query = request.query as { name?: string };
    const { filename, buffer } = exportBackupZip(query.name);
    return reply
      .header('Content-Type', 'application/zip')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .send(buffer);
  });

  fastify.post('/backups/import', async (request, reply) => {
    const file = await request.file();
    if (!file) throw badRequest('Keine Backupdatei übermittelt.');
    const buffer = await file.toBuffer();
    if (buffer.length > 300 * 1024 * 1024) throw badRequest('Die Backupdatei ist zu groß (maximal 300 MB).');
    const backup = importBackupZip(buffer, file.filename);
    return reply.code(201).send({ backup });
  });

  fastify.post('/backups/:name/restore', async (request) => {
    const { name } = request.params as { name: string };
    return restoreBackup(name);
  });

  fastify.delete('/backups/:name', async (request) => {
    const { name } = request.params as { name: string };
    deleteBackup(name);
    return { ok: true };
  });
};

export default backupRoutes;
