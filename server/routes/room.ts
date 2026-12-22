import type { FastifyPluginAsync } from 'fastify';
import { ROOM_CATEGORIES } from '../data/roomItems';
import { buyRoomItem, getRoomView, saveRoomState } from '../services/room';
import { badRequest } from '../lib/errors';

const roomRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/room', async () => {
    const room = getRoomView();
    return { ...room, categories: ROOM_CATEGORIES };
  });

  fastify.put('/room/state', async (request) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw badRequest('Ungültiger Raumzustand.');
    const room = saveRoomState(body as Record<string, unknown>);
    return { ok: true, room: { ...room, categories: ROOM_CATEGORIES } };
  });

  fastify.post('/room/buy', async (request) => {
    const body = (request.body ?? {}) as { itemId?: unknown };
    const result = buyRoomItem(body.itemId);
    return { ok: true, ...result };
  });
};

export default roomRoutes;
