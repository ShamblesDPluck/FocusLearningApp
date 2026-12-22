import type { FastifyPluginAsync } from 'fastify';
import { badRequest } from '../lib/errors';
import {
  applyPlan,
  generatePlanPreview,
  getPlannerOverview,
  getStoredPlannerConfig,
  savePlannerConfig,
  undoPlan,
  type PlannerConfig,
} from '../services/planner';

const plannerRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/planner/config', async () => ({ config: getStoredPlannerConfig() }));

  fastify.put('/planner/config', async (request) => {
    const body = (request.body ?? {}) as { config?: Partial<PlannerConfig> } & Partial<PlannerConfig>;
    const patch = body.config && typeof body.config === 'object' ? body.config : (body as Partial<PlannerConfig>);
    if (!patch || typeof patch !== 'object') throw badRequest('Ungültige Planungskonfiguration.');
    const config = savePlannerConfig(patch);
    return { config };
  });

  fastify.get('/planner/overview', async () => getPlannerOverview());

  fastify.post('/planner/generate', async (request) => {
    const body = (request.body ?? {}) as { config?: Partial<PlannerConfig> } & Record<string, unknown>;
    const configPatch =
      body.config && typeof body.config === 'object'
        ? body.config
        : Object.keys(body).length > 0
          ? (body as Partial<PlannerConfig>)
          : undefined;
    return generatePlanPreview(configPatch);
  });

  fastify.post('/planner/apply', async (request) => {
    const body = (request.body ?? {}) as { blocks?: unknown };
    if (!Array.isArray(body.blocks)) throw badRequest('Es wurden keine Planblöcke übermittelt.');
    return applyPlan(body.blocks);
  });

  fastify.post('/planner/undo', async (request) => {
    const body = (request.body ?? {}) as { historyId?: string };
    const historyId = typeof body.historyId === 'string' && body.historyId.trim() ? body.historyId.trim() : undefined;
    return undoPlan(historyId);
  });
};

export default plannerRoutes;
