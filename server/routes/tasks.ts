import type { FastifyPluginAsync } from 'fastify';
import {
  addSubtask,
  createTask,
  deleteSubtask,
  deleteTask,
  getTask,
  getTaskMeta,
  listTasks,
  toggleTask,
  updateSubtask,
  updateTask,
} from '../services/tasks';

const taskRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/tasks', async (request) => {
    const query = (request.query ?? {}) as Record<string, string | undefined>;
    const tasks = listTasks({
      view: query.view,
      moduleId: query.moduleId,
      status: query.status,
      priority: query.priority,
      search: query.search,
    });
    return { tasks };
  });

  fastify.get('/tasks/meta', async () => getTaskMeta());

  fastify.get('/tasks/:id', async (request) => {
    const { id } = request.params as { id: string };
    return { task: getTask(id) };
  });

  fastify.post('/tasks', async (request, reply) => {
    const task = createTask(request.body ?? {});
    return reply.code(201).send({ task });
  });

  fastify.patch('/tasks/:id', async (request) => {
    return updateTask((request.params as { id: string }).id, request.body ?? {});
  });

  fastify.delete('/tasks/:id', async (request) => {
    deleteTask((request.params as { id: string }).id);
    return { ok: true };
  });

  fastify.post('/tasks/:id/toggle', async (request) => {
    return toggleTask((request.params as { id: string }).id);
  });

  fastify.post('/tasks/:id/subtasks', async (request, reply) => {
    const { id } = request.params as { id: string };
    const subtask = addSubtask(id, request.body ?? {});
    return reply.code(201).send({ subtask });
  });

  fastify.patch('/tasks/subtasks/:id', async (request) => {
    const { id } = request.params as { id: string };
    return { subtask: updateSubtask(id, request.body ?? {}) };
  });

  fastify.delete('/tasks/subtasks/:id', async (request) => {
    deleteSubtask((request.params as { id: string }).id);
    return { ok: true };
  });
};

export default taskRoutes;
