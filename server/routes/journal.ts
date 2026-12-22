import type { FastifyPluginAsync } from 'fastify';
import { getDb } from '../db';
import { badRequest } from '../lib/errors';
import { localRangeBounds, isValidDateKey } from '../services/stats';

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`);
}

function mapEntry(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    moduleId: row.module_id ? String(row.module_id) : null,
    moduleName: row.module_name ? String(row.module_name) : null,
    moduleColor: row.module_color ? String(row.module_color) : null,
    taskId: row.task_id ? String(row.task_id) : null,
    taskTitle: row.task_title ? String(row.task_title) : null,
    mode: String(row.mode ?? ''),
    method: String(row.method ?? ''),
    goal: String(row.goal ?? ''),
    note: String(row.notes ?? ''),
    focusSeconds: Number(row.focus_seconds) || 0,
    breakSeconds: Number(row.break_seconds) || 0,
    pauseSeconds: Number(row.pause_seconds) || 0,
    concentration: row.concentration === null || row.concentration === undefined ? null : Number(row.concentration),
    success: row.success === null || row.success === undefined ? null : Number(row.success),
    difficulty: row.difficulty === null || row.difficulty === undefined ? null : Number(row.difficulty),
    satisfaction: row.satisfaction === null || row.satisfaction === undefined ? null : Number(row.satisfaction),
    learned: String(row.learned ?? ''),
    repeatText: String(row.repeat_text ?? ''),
    distractionText: String(row.distraction_text ?? ''),
    nextStep: String(row.next_step ?? ''),
    startedAt: String(row.started_at),
    endedAt: row.ended_at ? String(row.ended_at) : null,
    journaledAt: row.journaled_at ? String(row.journaled_at) : null,
  };
}

const journalRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/journal', async (request) => {
    const query = request.query as {
      scope?: string;
      q?: string;
      from?: string;
      to?: string;
      limit?: string;
      offset?: string;
    };
    const db = getDb();
    const scope = query.scope === 'history' ? 'history' : 'journal';
    const q = String(query.q ?? '').trim();
    const limit = Math.min(100, Math.max(1, Math.round(Number(query.limit) || 30)));
    const offset = Math.max(0, Math.round(Number(query.offset) || 0));

    const baseWhere: string[] = ["s.status = 'completed'"];
    const baseParams: unknown[] = [];

    if (query.from || query.to) {
      const to = query.to?.trim() || new Date().toISOString().slice(0, 10);
      const from = query.from?.trim() || '1970-01-01';
      if (!isValidDateKey(from) || !isValidDateKey(to)) {
        throw badRequest('Ungültiger Zeitraum für das Lernjournal.');
      }
      const [a, b] = from <= to ? [from, to] : [to, from];
      const bounds = localRangeBounds(a, b);
      baseWhere.push('s.started_at >= ? AND s.started_at <= ?');
      baseParams.push(bounds.startIso, bounds.endIso);
    }
    if (scope === 'journal') {
      baseWhere.push('s.journaled_at IS NOT NULL');
    }

    const searchWhere: string[] = [];
    const searchParams: unknown[] = [];
    if (q) {
      const pattern = `%${escapeLike(q)}%`;
      const cols = [
        's.learned',
        's.repeat_text',
        's.next_step',
        's.distraction_text',
        's.notes',
        's.goal',
        "COALESCE(m.name, '')",
        "COALESCE(t.title, '')",
      ];
      for (const col of cols) {
        searchWhere.push(`${col} LIKE ? ESCAPE '\\'`);
        searchParams.push(pattern);
      }
    }

    const fullWhere = [...baseWhere, ...(searchWhere.length > 0 ? [`(${searchWhere.join(' OR ')})`] : [])];
    const fullParams = [...baseParams, ...searchParams];

    const total = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM sessions s
           LEFT JOIN modules m ON m.id = s.module_id
           LEFT JOIN tasks t ON t.id = s.task_id
           WHERE ${fullWhere.join(' AND ')}`,
        )
        .get(...fullParams) as { c: number }
    ).c;

    const rows = db
      .prepare(
        `SELECT s.id, s.module_id, s.task_id, s.mode, s.method, s.goal, s.notes, s.focus_seconds,
                s.break_seconds, s.pause_seconds, s.concentration, s.success, s.difficulty, s.satisfaction,
                s.learned, s.repeat_text, s.distraction_text, s.next_step, s.started_at, s.ended_at, s.journaled_at,
                m.name AS module_name, m.color AS module_color, t.title AS task_title
         FROM sessions s
         LEFT JOIN modules m ON m.id = s.module_id
         LEFT JOIN tasks t ON t.id = s.task_id
         WHERE ${fullWhere.join(' AND ')}
         ORDER BY s.started_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...fullParams, limit, offset) as Record<string, unknown>[];

    const statRow = db
      .prepare(
        `SELECT
           SUM(CASE WHEN s.journaled_at IS NOT NULL THEN 1 ELSE 0 END) AS journal_count,
           AVG(s.concentration) AS avg_concentration,
           AVG(s.satisfaction) AS avg_satisfaction,
           AVG(s.success) AS avg_success
         FROM sessions s WHERE ${baseWhere.join(' AND ')}`,
      )
      .get(...baseParams) as Record<string, unknown>;

    const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Math.round(Number(v) * 100) / 100);

    return {
      entries: rows.map(mapEntry),
      total,
      limit,
      offset,
      stats: {
        journalCount: Number(statRow.journal_count) || 0,
        avgConcentration: numOrNull(statRow.avg_concentration),
        avgSatisfaction: numOrNull(statRow.avg_satisfaction),
        avgSuccess: numOrNull(statRow.avg_success),
      },
    };
  });
};

export default journalRoutes;
