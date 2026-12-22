import type { FastifyPluginAsync } from 'fastify';
import {
  buildReports,
  computeOverview,
  getTimeline,
  loadInsights,
  type StatsQuery,
} from '../services/stats';

function statsQuery(query: Record<string, unknown>): StatsQuery {
  return {
    from: query.from ? String(query.from) : undefined,
    to: query.to ? String(query.to) : undefined,
    moduleId: query.moduleId ? String(query.moduleId) : undefined,
    taskId: query.taskId ? String(query.taskId) : undefined,
    topicId: query.topicId ? String(query.topicId) : undefined,
  };
}

const statsRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/stats/overview', async (request) => {
    return computeOverview(statsQuery(request.query as Record<string, unknown>));
  });

  fastify.get('/stats/timeline', async (request) => {
    const q = request.query as { date?: string; moduleId?: string };
    return getTimeline(q.date, q.moduleId || undefined);
  });

  fastify.get('/stats/insights', async (request) => {
    const q = statsQuery(request.query as Record<string, unknown>);
    const overview = computeOverview(q);
    return loadInsights(q, overview);
  });

  fastify.get('/stats/reports', async () => {
    return buildReports();
  });
};

export default statsRoutes;
