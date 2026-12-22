import type { FastifyPluginAsync } from 'fastify';
import {
  createModule,
  createSemester,
  createTopic,
  deleteModule,
  deleteSemester,
  deleteTopic,
  getModuleDetail,
  importTemplates,
  listModules,
  listSemesters,
  listTemplates,
  listTopics,
  updateModule,
  updateSemester,
  updateTopic,
} from '../services/modules';

const moduleRoutes: FastifyPluginAsync = async (fastify) => {
  /* Semester */
  fastify.get('/semesters', async () => ({ semesters: listSemesters() }));

  fastify.post('/semesters', async (request, reply) => {
    const semester = createSemester(request.body ?? {});
    return reply.code(201).send({ semester });
  });

  fastify.patch('/semesters/:id', async (request) => {
    const { id } = request.params as { id: string };
    return { semester: updateSemester(id, request.body ?? {}) };
  });

  fastify.delete('/semesters/:id', async (request) => {
    const { id } = request.params as { id: string };
    deleteSemester(id);
    return { ok: true };
  });

  /* Modulvorlagen – statische Routen müssen vor /modules/:id stehen. */
  fastify.get('/modules/templates', async () => ({ templates: listTemplates() }));

  fastify.post('/modules/import-templates', async (request, reply) => {
    const result = importTemplates(request.body ?? {});
    return reply.code(201).send(result);
  });

  /* Module */
  fastify.get('/modules', async (request) => {
    const query = (request.query ?? {}) as { semesterId?: string; includeArchived?: string };
    return listModules({
      semesterId: query.semesterId || null,
      includeArchived: query.includeArchived === 'true' || query.includeArchived === '1',
    });
  });

  fastify.get('/modules/:id', async (request) => {
    const { id } = request.params as { id: string };
    return getModuleDetail(id);
  });

  fastify.post('/modules', async (request, reply) => {
    const module = createModule(request.body ?? {});
    return reply.code(201).send({ module });
  });

  fastify.patch('/modules/:id', async (request) => {
    const { id } = request.params as { id: string };
    return { module: updateModule(id, request.body ?? {}) };
  });

  fastify.delete('/modules/:id', async (request) => {
    const { id } = request.params as { id: string };
    deleteModule(id);
    return { ok: true };
  });

  /* Themen */
  fastify.get('/topics', async (request) => {
    const query = (request.query ?? {}) as { moduleId?: string };
    return { topics: listTopics(query.moduleId || null) };
  });

  fastify.post('/topics', async (request, reply) => {
    const topic = createTopic(request.body ?? {});
    return reply.code(201).send({ topic });
  });

  fastify.patch('/topics/:id', async (request) => {
    const { id } = request.params as { id: string };
    return { topic: updateTopic(id, request.body ?? {}) };
  });

  fastify.delete('/topics/:id', async (request) => {
    const { id } = request.params as { id: string };
    deleteTopic(id);
    return { ok: true };
  });
};

export default moduleRoutes;
