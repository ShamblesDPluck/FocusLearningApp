import type { FastifyPluginAsync } from 'fastify';
import {
  createExampleHabits,
  createGoal,
  createHabit,
  deleteGoal,
  deleteHabit,
  getHabitsOverview,
  getStandardGoalProgress,
  listGoals,
  setVacation,
  toggleHabit,
  updateGoal,
  updateHabit,
} from '../services/habits';

const habitRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/habits', async (request) => {
    const query = request.query as { month?: string };
    return getHabitsOverview(query.month);
  });

  fastify.post('/habits', async (request, reply) => {
    const habit = createHabit((request.body ?? {}) as Record<string, unknown>);
    return reply.code(201).send({ habit });
  });

  fastify.post('/habits/examples', async (request, reply) => {
    const result = createExampleHabits();
    return reply.code(201).send(result);
  });

  fastify.put('/habits/vacation', async (request) => {
    const vacation = setVacation((request.body ?? {}) as Record<string, unknown>);
    return { ok: true, vacation };
  });

  // Lernziele (goals-Tabelle)
  fastify.get('/habits/goals', async () => ({ goals: listGoals(), standardProgress: getStandardGoalProgress() }));

  fastify.post('/habits/goals', async (request, reply) => {
    const goal = createGoal((request.body ?? {}) as Record<string, unknown>);
    return reply.code(201).send({ goal });
  });

  fastify.patch('/habits/goals/:id', async (request) => {
    const { id } = request.params as { id: string };
    const goal = updateGoal(id, (request.body ?? {}) as Record<string, unknown>);
    return { goal };
  });

  fastify.delete('/habits/goals/:id', async (request) => {
    const { id } = request.params as { id: string };
    deleteGoal(id);
    return { ok: true };
  });

  fastify.post('/habits/:id/toggle', async (request) => {
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { date?: string };
    return toggleHabit(id, body.date);
  });

  fastify.patch('/habits/:id', async (request) => {
    const { id } = request.params as { id: string };
    const habit = updateHabit(id, (request.body ?? {}) as Record<string, unknown>);
    return { habit };
  });

  fastify.delete('/habits/:id', async (request) => {
    const { id } = request.params as { id: string };
    deleteHabit(id);
    return { ok: true };
  });
};

export default habitRoutes;
