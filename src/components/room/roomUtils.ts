import { clamp, uid } from '@/lib/utils';
import type { RoomCategory, RoomItem, RoomPlacement } from './types';

/** Farbhelfer: positive Prozent hellt auf, negative dunkelt ab. */
export function shade(hex: string, percent: number): string {
  const clean = (hex || '#888888').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return hex || '#888888';
  const num = parseInt(full, 16);
  let r = (num >> 16) & 0xff;
  let g = (num >> 8) & 0xff;
  let b = num & 0xff;
  const target = percent >= 0 ? 255 : 0;
  const ratio = Math.min(1, Math.abs(percent));
  r = Math.round(r + (target - r) * ratio);
  g = Math.round(g + (target - g) * ratio);
  b = Math.round(b + (target - b) * ratio);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function withAlpha(hex: string, alpha: number): string {
  const clean = (hex || '#888888').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return hex;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/* ── Isometrische Projektion des Bodens ─────────────────────────────
 * Raute: oben (500,250), rechts (860,430), unten (500,610), links (140,430).
 * Logische Koordinaten x,y ∈ [0,100] spannen den Boden auf.
 */
export const SCENE_WIDTH = 1000;
export const SCENE_HEIGHT = 660;
export const FLOOR_TOP = { x: 500, y: 250 };
export const FLOOR_RIGHT = { x: 860, y: 430 };
export const FLOOR_BOTTOM = { x: 500, y: 610 };
export const FLOOR_LEFT = { x: 140, y: 430 };
export const WALL_HEIGHT = 220;

export function floorPoint(x: number, y: number): { x: number; y: number } {
  return {
    x: FLOOR_TOP.x + 3.6 * (x - y),
    y: FLOOR_TOP.y + 1.8 * (x + y),
  };
}

export function pointToFloor(px: number, py: number): { x: number; y: number } {
  const a = (px - FLOOR_TOP.x) / 3.6;
  const b = (py - FLOOR_TOP.y) / 1.8;
  return {
    x: clamp((a + b) / 2, 0, 100),
    y: clamp((b - a) / 2, 0, 100),
  };
}

/** Punkt auf der linken Rückwand: t entlang der Wand (0..1), h Höhe (0..1). */
export function wallPoint(xPercent: number, heightPercent: number): { x: number; y: number } {
  const t = clamp(xPercent, 0, 100) / 100;
  const h = clamp(heightPercent, 0, 100) / 100;
  return {
    x: FLOOR_LEFT.x + (FLOOR_TOP.x - FLOOR_LEFT.x) * t,
    y: FLOOR_LEFT.y + (FLOOR_TOP.y - FLOOR_LEFT.y) * t - WALL_HEIGHT * h,
  };
}

export function pointToWall(px: number, py: number): { x: number; y: number } {
  const t = clamp((px - FLOOR_LEFT.x) / (FLOOR_TOP.x - FLOOR_LEFT.x), 0, 1);
  const baseY = FLOOR_LEFT.y + (FLOOR_TOP.y - FLOOR_LEFT.y) * t;
  const h = clamp((baseY - py) / WALL_HEIGHT, 0, 1);
  return { x: t * 100, y: h * 100 };
}

/** Punkt auf der rechten Rückwand (für Fensterdekoration / Licht). */
export function rightWallPoint(xPercent: number, heightPercent: number): { x: number; y: number } {
  const t = clamp(xPercent, 0, 100) / 100;
  const h = clamp(heightPercent, 0, 100) / 100;
  return {
    x: FLOOR_TOP.x + (FLOOR_RIGHT.x - FLOOR_TOP.x) * t,
    y: FLOOR_TOP.y + (FLOOR_RIGHT.y - FLOOR_TOP.y) * t - WALL_HEIGHT * h,
  };
}

/* ── Fenster auf der linken Wand ─────────────────────────────────── */
export const WINDOW_T0 = 0.36;
export const WINDOW_T1 = 0.72;
export const WINDOW_H0 = 0.2;
export const WINDOW_H1 = 0.86;

export function windowPoint(t: number, h: number): { x: number; y: number } {
  return wallPoint(t * 100, h * 100);
}

/* ── Gegenstandskategorien ───────────────────────────────────────── */
export const TABLETOP_CATEGORIES: RoomCategory[] = ['monitor', 'keyboard', 'lamp', 'books', 'computer', 'decor'];
export const WALL_MOUNT_CATEGORIES: RoomCategory[] = ['poster'];
export const WINDOW_CATEGORIES: RoomCategory[] = ['window'];

export function isTabletopCategory(category: RoomCategory): boolean {
  return TABLETOP_CATEGORIES.includes(category);
}

export function isWallMounted(category: RoomCategory): boolean {
  return WALL_MOUNT_CATEGORIES.includes(category) || WINDOW_CATEGORIES.includes(category);
}

export const DESK_TOP_Z = 60;

export function defaultLayerFor(item: RoomItem): number {
  switch (item.category) {
    case 'rug':
      return 0;
    case 'poster':
    case 'window':
      return 1;
    case 'desk':
    case 'bookshelf':
    case 'plant':
    case 'chair':
    case 'decor':
      return 2;
    case 'monitor':
      return 3;
    case 'computer':
      return 3;
    case 'lamp':
      return 3;
    case 'books':
      return 3;
    case 'keyboard':
      return 4;
    default:
      return 2;
  }
}

export function shadowRadiusFor(category: RoomCategory): number {
  switch (category) {
    case 'rug':
      return 0;
    case 'desk':
      return 78;
    case 'bookshelf':
      return 46;
    case 'chair':
      return 34;
    case 'plant':
      return 28;
    case 'lamp':
    case 'monitor':
    case 'computer':
    case 'books':
    case 'keyboard':
    case 'decor':
      return 20;
    default:
      return 24;
  }
}

/** Findet eine sinnvolle, möglichst freie Position für einen neu platzierten Gegenstand. */
export function findPlacementSpot(
  item: RoomItem,
  placements: RoomPlacement[],
  items: RoomItem[],
): { x: number; y: number } {
  const byId = new Map(items.map((entry) => [entry.id, entry]));
  const placedItems = placements
    .map((placement) => ({ placement, item: byId.get(placement.itemId) }))
    .filter((entry): entry is { placement: RoomPlacement; item: RoomItem } => Boolean(entry.item));

  const isOccupied = (x: number, y: number, threshold = 8): boolean =>
    placements.some((placement) => {
      const other = byId.get(placement.itemId);
      if (!other || isWallMounted(other.category)) return false;
      if (placement.itemId === item.id) return true;
      return Math.hypot(placement.x - x, placement.y - y) < threshold;
    });

  if (isWallMounted(item.category)) {
    if (item.category === 'window') return { x: 50, y: 50 };
    const posterCandidates = [
      { x: 18, y: 54 },
      { x: 28, y: 42 },
      { x: 38, y: 62 },
      { x: 55, y: 58 },
      { x: 74, y: 66 },
      { x: 86, y: 52 },
    ];
    for (const candidate of posterCandidates) {
      const used = placements.some((p) => {
        const other = byId.get(p.itemId);
        return other?.category === 'poster' && Math.hypot(p.x - candidate.x, p.y - candidate.y) < 14;
      });
      if (!used) return candidate;
    }
    return { x: 30, y: 50 };
  }

  if (isTabletopCategory(item.category)) {
    const desk = placedItems
      .filter((entry) => entry.item.category === 'desk')
      .sort((a, b) => b.placement.layer - a.placement.layer)[0];
    if (desk) {
      const offsets: Record<string, { x: number; y: number }> = {
        monitor: { x: 0, y: -4 },
        keyboard: { x: 1, y: 4 },
        lamp: { x: -13, y: -2 },
        books: { x: 12, y: 1 },
        computer: { x: 15, y: -1 },
        decor: { x: 9, y: 5 },
      };
      const base = offsets[item.category] ?? { x: 0, y: 0 };
      const shifts = [
        [0, 0],
        [-5, 4],
        [5, 4],
        [-12, 2],
        [12, 5],
        [0, -8],
        [-8, -4],
      ];
      for (const [dx, dy] of shifts) {
        const candidate = {
          x: clamp(desk.placement.x + base.x + dx, 6, 94),
          y: clamp(desk.placement.y + base.y + dy, 6, 94),
        };
        const collision = placements.some((p) => {
          const other = byId.get(p.itemId);
          if (!other || p.itemId === item.id) return false;
          if (isWallMounted(other.category) || other.category === 'desk' || other.category === 'rug') return false;
          if (!isTabletopCategory(other.category)) return false;
          const d = Math.hypot(p.x - candidate.x, p.y - candidate.y);
          return d < (other.category === 'keyboard' ? 6 : 7);
        });
        if (!collision) return candidate;
      }
      return { x: clamp(desk.placement.x + base.x, 6, 94), y: clamp(desk.placement.y + base.y, 6, 94) };
    }
  }

  const bases: Partial<Record<RoomCategory, { x: number; y: number; threshold?: number }>> = {
    rug: { x: 50, y: 64, threshold: 20 },
    desk: { x: 36, y: 23, threshold: 30 },
    chair: { x: 44, y: 49, threshold: 16 },
    bookshelf: { x: 82, y: 20, threshold: 26 },
    plant: { x: 16, y: 72, threshold: 12 },
    lamp: { x: 22, y: 36, threshold: 10 },
    monitor: { x: 42, y: 48, threshold: 12 },
    keyboard: { x: 44, y: 52, threshold: 10 },
    computer: { x: 26, y: 56, threshold: 14 },
    books: { x: 60, y: 48, threshold: 10 },
    decor: { x: 64, y: 58, threshold: 9 },
  };
  const base = bases[item.category] ?? { x: 50, y: 55, threshold: 10 };
  const threshold = base.threshold ?? 10;
  const rings = [0, 1, 2, 3, 4];
  const steps: [number, number][] = [
    [0, 0], [9, 0], [-9, 0], [0, 9], [0, -9],
    [8, 8], [-8, 8], [8, -8], [-8, -8], [16, 0], [-16, 0], [0, 16], [0, -16],
  ];
  for (const ring of rings) {
    for (const [dx, dy] of steps) {
      const candidate = {
        x: clamp(base.x + dx * (1 + ring * 0.4), 5, 95),
        y: clamp(base.y + dy * (1 + ring * 0.4), 5, 95),
      };
      if (!isOccupied(candidate.x, candidate.y, threshold) && candidate.x > 3 && candidate.y > 3 && candidate.x < 97 && candidate.y < 97) {
        return candidate;
      }
    }
  }
  return { x: base.x, y: base.y };
}

export function makePlacement(item: RoomItem, placements: RoomPlacement[], items: RoomItem[]): RoomPlacement {
  const spot = findPlacementSpot(item, placements, items);
  return {
    instanceId: uid(),
    itemId: item.id,
    x: Math.round(spot.x * 10) / 10,
    y: Math.round(spot.y * 10) / 10,
    rotation: 0,
    flip: false,
    layer: defaultLayerFor(item),
  };
}

export function formatCoins(value: number): string {
  return `${Math.round(value).toLocaleString('de-DE')} ${Math.abs(value) === 1 ? 'Münze' : 'Münzen'}`;
}
