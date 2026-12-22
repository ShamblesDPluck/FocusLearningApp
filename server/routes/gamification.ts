import type { FastifyPluginAsync } from 'fastify';
import {
  checkAchievements,
  getProfile,
  listAchievements,
  markAchievementsSeen,
  updateProfile,
} from '../services/gamification';
import { badRequest } from '../lib/errors';

const gamificationRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/gamification/profile', async () => getProfile());

  fastify.put('/gamification/profile', async (request) => {
    const body = (request.body ?? {}) as { name?: unknown; title?: unknown; avatar?: unknown };
    if (typeof body !== 'object' || Array.isArray(body)) throw badRequest('Ungültige Profildaten.');
    const profile = updateProfile({
      name: body.name !== undefined ? String(body.name) : undefined,
      title: body.title !== undefined ? String(body.title) : undefined,
      avatar: body.avatar !== undefined ? String(body.avatar) : undefined,
    });
    return { ok: true, profile };
  });

  fastify.get('/gamification/achievements', async () => {
    // Neue Erfolge werden auch beim reinen Laden der Liste geprüft und freigeschaltet.
    try {
      checkAchievements();
    } catch (error) {
      console.error('[gamification] Erfolgsprüfung fehlgeschlagen:', error);
    }
    return listAchievements();
  });

  fastify.post('/gamification/seen', async (request) => {
    const body = (request.body ?? {}) as { ids?: unknown };
    const ids = Array.isArray(body.ids) ? body.ids.map((id) => String(id)) : undefined;
    const updated = markAchievementsSeen(ids);
    return { ok: true, updated };
  });

  fastify.post('/gamification/check', async () => {
    const newUnlocked = checkAchievements();
    return { ok: true, newUnlocked };
  });
};

export default gamificationRoutes;
