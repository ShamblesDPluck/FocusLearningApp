import type { FastifyPluginAsync } from 'fastify';
import { askOllama, getAdvice, getDashboardData, getOllamaStatus, getWhatNow } from '../services/assistant';
import { HttpError } from '../lib/errors';

const dashboardRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/dashboard', async () => getDashboardData());

  fastify.get('/assistant/advice', async () => getAdvice());

  fastify.get('/assistant/what-now', async (request) => {
    const query = request.query as { availableMinutes?: string };
    const available = Number(query.availableMinutes ?? 50);
    if (!Number.isFinite(available)) {
      throw new HttpError(400, 'Die verfügbare Zeit muss eine Zahl sein.');
    }
    return getWhatNow(available);
  });

  fastify.get('/assistant/ollama/status', async () => getOllamaStatus());

  fastify.post('/assistant/ollama', async (request) => {
    const body = request.body as { prompt?: unknown } | null;
    try {
      const answer = await askOllama(body?.prompt);
      return { answer };
    } catch (error) {
      const err = error as Error & { status?: number };
      throw new HttpError(err.status === 400 ? 400 : 502, err.message || 'Lokale KI nicht erreichbar.');
    }
  });
};

export default dashboardRoutes;
