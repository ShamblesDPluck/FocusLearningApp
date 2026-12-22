import { useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import './room.css';
import {
  DESK_TOP_Z,
  FLOOR_BOTTOM,
  FLOOR_LEFT,
  FLOOR_RIGHT,
  FLOOR_TOP,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  WINDOW_H0,
  WINDOW_H1,
  WINDOW_T0,
  WINDOW_T1,
  floorPoint,
  isTabletopCategory,
  pointToFloor,
  pointToWall,
  shade,
  shadowRadiusFor,
  wallPoint,
  windowPoint,
  withAlpha,
} from './roomUtils';
import { ItemRenderer, WallPosterGraphic, WindowDecorGraphic } from './ItemGraphics';
import type { RoomCategory, RoomItem, RoomPlacement, RoomResponse } from './types';
import { clamp } from '@/lib/utils';

interface RoomSceneProps {
  room: RoomResponse;
  selectedId: string | null;
  onSelect: (instanceId: string | null) => void;
  onMove: (instanceId: string, x: number, y: number) => void;
  animated?: boolean;
}

interface DragState {
  instanceId: string;
  itemId: string;
  category: RoomCategory;
  pointerId: number;
  offsetX: number;
  offsetY: number;
}

const FLOOR_POLYGON = `${FLOOR_LEFT.x},${FLOOR_LEFT.y} ${FLOOR_TOP.x},${FLOOR_TOP.y} ${FLOOR_RIGHT.x},${FLOOR_RIGHT.y} ${FLOOR_BOTTOM.x},${FLOOR_BOTTOM.y}`;

function pts(points: [number, number][]): string {
  return points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

function windowPoly(t0: number, h0: number, t1: number, h1: number): string {
  return pts([
    [windowPoint(t0, h1).x, windowPoint(t0, h1).y],
    [windowPoint(t1, h1).x, windowPoint(t1, h1).y],
    [windowPoint(t1, h0).x, windowPoint(t1, h0).y],
    [windowPoint(t0, h0).x, windowPoint(t0, h0).y],
  ]);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function RoomScene({ room, selectedId, onSelect, onMove, animated = true }: RoomSceneProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<DragState | null>(null);

  const itemMap = useMemo(() => new Map(room.items.map((item) => [item.id, item])), [room.items]);
  const wallItem = room.items.find((item) => item.id === room.wall);
  const floorItem = room.items.find((item) => item.id === room.floor);
  const wallColor = wallItem?.color ?? '#394252';
  const floorColor = floorItem?.color ?? '#b9865b';
  const floorVariant = floorItem?.variant ?? 'oak';
  const isDay = room.dayMode;
  const frameColor = shade(wallColor, isDay ? 0.34 : 0.2);

  const posters = useMemo(
    () =>
      room.placements
        .map((placement) => ({ placement, item: itemMap.get(placement.itemId) }))
        .filter((entry): entry is { placement: RoomPlacement; item: RoomItem } => entry.item?.category === 'poster'),
    [room.placements, itemMap],
  );
  const windowDecor = useMemo(
    () =>
      room.placements
        .map((placement) => ({ placement, item: itemMap.get(placement.itemId) }))
        .filter((entry): entry is { placement: RoomPlacement; item: RoomItem } => entry.item?.category === 'window'),
    [room.placements, itemMap],
  );
  const floorPlacements = useMemo(
    () =>
      room.placements
        .map((placement) => ({ placement, item: itemMap.get(placement.itemId) }))
        .filter(
          (entry): entry is { placement: RoomPlacement; item: RoomItem } =>
            Boolean(entry.item) && entry.item!.category !== 'poster' && entry.item!.category !== 'window' && entry.item!.category !== 'wall' && entry.item!.category !== 'floor',
        )
        .sort((a, b) => a.placement.layer - b.placement.layer || a.placement.y - b.placement.y || a.placement.x - b.placement.x),
    [room.placements, itemMap],
  );
  const desks = useMemo(() => floorPlacements.filter((entry) => entry.item.category === 'desk'), [floorPlacements]);

  /* Fenster-Geometrie */
  const framePoly = windowPoly(WINDOW_T0 - 0.016, WINDOW_H0 - 0.03, WINDOW_T1 + 0.016, WINDOW_H1 + 0.034);
  const innerPoly = windowPoly(WINDOW_T0, WINDOW_H0, WINDOW_T1, WINDOW_H1);
  const topLeft = windowPoint(WINDOW_T0, WINDOW_H1);
  const topRight = windowPoint(WINDOW_T1, WINDOW_H1);
  const bottomLeft = windowPoint(WINDOW_T0, WINDOW_H0);
  const bottomRight = windowPoint(WINDOW_T1, WINDOW_H0);
  const winMinX = Math.min(topLeft.x, bottomLeft.x) - 6;
  const winMaxX = Math.max(topRight.x, bottomRight.x) + 6;
  const winMinY = Math.min(topLeft.y, topRight.y) - 6;
  const winMaxY = Math.max(bottomLeft.y, bottomRight.y) + 6;
  const midT = (WINDOW_T0 + WINDOW_T1) / 2;
  const midH = (WINDOW_H0 + WINDOW_H1) / 2;

  const buildings = [
    { dx: 4, w: 30, h: 72 },
    { dx: 28, w: 22, h: 112 },
    { dx: 48, w: 28, h: 86 },
    { dx: 74, w: 24, h: 128 },
    { dx: 96, w: 32, h: 98 },
    { dx: 124, w: 20, h: 66 },
  ];
  const stars = [
    [14, 20], [38, 12], [62, 28], [86, 16], [112, 32], [24, 44], [74, 48], [128, 38], [46, 58], [102, 54], [140, 22], [8, 64],
  ];

  function toScene(clientX: number, clientY: number): { x: number; y: number } {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 500, y: 430 };
    return {
      x: ((clientX - rect.left) / rect.width) * SCENE_WIDTH,
      y: ((clientY - rect.top) / rect.height) * SCENE_HEIGHT,
    };
  }

  function handleItemPointerDown(event: ReactPointerEvent<SVGGElement>, placement: RoomPlacement, item: RoomItem) {
    event.stopPropagation();
    onSelect(placement.instanceId);
    if (item.category === 'window') return;
    const scene = toScene(event.clientX, event.clientY);
    const raw = item.category === 'poster' ? pointToWall(scene.x, scene.y) : pointToFloor(scene.x, scene.y);
    dragRef.current = {
      instanceId: placement.instanceId,
      itemId: item.id,
      category: item.category,
      pointerId: event.pointerId,
      offsetX: placement.x - raw.x,
      offsetY: placement.y - raw.y,
    };
    try {
      svgRef.current?.setPointerCapture(event.pointerId);
    } catch {
      // Pointer Capture ist in älteren Browsern eventuell nicht verfügbar.
    }
  }

  function handlePointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const scene = toScene(event.clientX, event.clientY);
    const raw = drag.category === 'poster' ? pointToWall(scene.x, scene.y) : pointToFloor(scene.x, scene.y);
    const nextX = clamp(raw.x + drag.offsetX, 0, 100);
    const nextY = clamp(raw.y + drag.offsetY, 0, 100);
    onMove(drag.instanceId, round1(nextX), round1(nextY));
  }

  function endDrag(event: ReactPointerEvent<SVGSVGElement>) {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      try {
        svgRef.current?.releasePointerCapture(event.pointerId);
      } catch {
        // ignorieren
      }
    }
  }

  const hasLamp = floorPlacements.some((entry) => entry.item.category === 'lamp');
  const monitorEntry = floorPlacements.find((entry) => entry.item.category === 'monitor');
  const deskCenter = desks.length > 0 ? floorPoint(desks[0].placement.x, desks[0].placement.y) : floorPoint(38, 28);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`}
      className="room-scene block h-auto w-full select-none overflow-visible"
      role="img"
      aria-label="Isometrische Ansicht deines virtuellen Lernzimmers"
      onPointerDown={() => onSelect(null)}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      style={{ touchAction: 'none' }}
    >
      <defs>
        <linearGradient id="roomSkyDay" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="55%" stopColor="#bae6fd" />
          <stop offset="100%" stopColor="#fef3c7" />
        </linearGradient>
        <linearGradient id="roomSkyNight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#070b1c" />
          <stop offset="58%" stopColor="#1b2552" />
          <stop offset="100%" stopColor="#3b3a72" />
        </linearGradient>
        <radialGradient id="roomWarmGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffd98a" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#ffd98a" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#ffd98a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="roomCoolGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.42" />
          <stop offset="60%" stopColor="#93c5fd" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#93c5fd" stopOpacity="0" />
        </radialGradient>
        <clipPath id="roomWindowClip">
          <polygon points={innerPoly} />
        </clipPath>
        <clipPath id="roomFloorClip">
          <polygon points={FLOOR_POLYGON} />
        </clipPath>
      </defs>

      {/* Bodenloser Schatten unter dem Raum */}
      <ellipse cx={500} cy={604} rx={392} ry={34} fill="#000000" opacity={0.28} />

      {/* Wände */}
      <polygon
        points={`${FLOOR_LEFT.x},${FLOOR_LEFT.y} ${FLOOR_TOP.x},${FLOOR_TOP.y} ${FLOOR_TOP.x},${FLOOR_TOP.y - 220} ${FLOOR_LEFT.x},${FLOOR_LEFT.y - 220}`}
        fill={wallColor}
      />
      <polygon
        points={`${FLOOR_TOP.x},${FLOOR_TOP.y} ${FLOOR_RIGHT.x},${FLOOR_RIGHT.y} ${FLOOR_RIGHT.x},${FLOOR_RIGHT.y - 220} ${FLOOR_TOP.x},${FLOOR_TOP.y - 220}`}
        fill={shade(wallColor, -0.17)}
      />
      {/* Wandstruktur: dezente vertikale Paneele */}
      <g opacity={0.2} clipPath="url(#roomWindowClip)" />
      <g opacity={0.14}>
        <line x1={FLOOR_LEFT.x + 40} y1={FLOOR_LEFT.y - 30} x2={FLOOR_LEFT.x + 40} y2={FLOOR_LEFT.y - 205} stroke={shade(wallColor, 0.45)} strokeWidth={1} />
        <line x1={FLOOR_LEFT.x + 84} y1={FLOOR_LEFT.y - 52} x2={FLOOR_LEFT.x + 84} y2={FLOOR_LEFT.y - 222} stroke={shade(wallColor, 0.45)} strokeWidth={1} />
        <line x1={FLOOR_RIGHT.x - 60} y1={FLOOR_RIGHT.y - 30} x2={FLOOR_RIGHT.x - 60} y2={FLOOR_RIGHT.y - 205} stroke={shade(wallColor, -0.35)} strokeWidth={1} />
        <line x1={FLOOR_RIGHT.x - 120} y1={FLOOR_RIGHT.y - 60} x2={FLOOR_RIGHT.x - 120} y2={FLOOR_RIGHT.y - 228} stroke={shade(wallColor, -0.35)} strokeWidth={1} />
      </g>

      {/* Wangen-Abschluss oben */}
      <polygon points="140,210 500,30 500,20 146,199" fill={shade(wallColor, 0.2)} />
      <polygon points="500,30 860,210 854,199 500,20" fill={shade(wallColor, -0.02)} />

      {/* Sockelleisten */}
      <polygon points="140,430 500,250 500,238 140,417" fill={shade(wallColor, 0.18)} />
      <polygon points="500,250 860,430 860,417 500,238" fill={shade(wallColor, -0.02)} />

      {/* Fenster auf der linken Wand */}
      <g>
        <polygon points={framePoly} fill={frameColor} stroke={shade(wallColor, -0.25)} strokeWidth={1.4} />
        <g clipPath="url(#roomWindowClip)">
          <rect x={winMinX} y={winMinY} width={winMaxX - winMinX} height={winMaxY - winMinY} fill={isDay ? 'url(#roomSkyDay)' : 'url(#roomSkyNight)'} />
          {isDay ? (
            <g>
              <circle cx={winMaxX - 34} cy={winMinY + 46} r={17} fill="#fef08a" opacity={0.95} />
              <circle cx={winMaxX - 34} cy={winMinY + 46} r={27} fill="#fef08a" opacity={0.18} />
              <g fill="#ffffff" opacity={0.82}>
                <ellipse cx={winMinX + 48} cy={winMinY + 74} rx={26} ry={9} />
                <ellipse cx={winMinX + 66} cy={winMinY + 68} rx={17} ry={8} />
                <ellipse cx={winMinX + 104} cy={winMinY + 108} rx={22} ry={7} opacity={0.65} />
              </g>
              {buildings.map((b, i) => (
                <g key={i}>
                  <rect x={winMinX + b.dx} y={winMaxY - b.h} width={b.w} height={b.h} fill={i % 2 ? '#94a3b8' : '#64748b'} opacity={0.5} />
                  {Array.from({ length: 4 }).map((_, row) =>
                    Array.from({ length: 2 }).map((__, col) => (
                      <rect
                        key={`${row}-${col}`}
                        x={winMinX + b.dx + 5 + col * 10}
                        y={winMaxY - b.h + 10 + row * 13}
                        width={5}
                        height={6}
                        fill="#e0f2fe"
                        opacity={0.45}
                      />
                    )),
                  )}
                </g>
              ))}
            </g>
          ) : (
            <g>
              {stars.map(([sx, sy], i) => (
                <circle
                  key={i}
                  cx={winMinX + sx}
                  cy={winMinY + sy}
                  r={i % 4 === 0 ? 1.8 : 1.1}
                  fill="#fef9c3"
                  opacity={0.85}
                  className={animated ? 'room-twinkle' : undefined}
                  style={{ animationDelay: `${(i % 5) * 0.45}s` }}
                />
              ))}
              <circle cx={winMaxX - 36} cy={winMinY + 44} r={16} fill="#fef3c7" />
              <circle cx={winMaxX - 42} cy={winMinY + 39} r={14} fill="#1b2552" opacity={0.9} />
              <circle cx={winMaxX - 36} cy={winMinY + 44} r={26} fill="#fef3c7" opacity={0.1} />
              {buildings.map((b, i) => (
                <g key={i}>
                  <rect x={winMinX + b.dx} y={winMaxY - b.h} width={b.w} height={b.h} fill={i % 2 ? '#141b36' : '#0b1226'} />
                  {Array.from({ length: Math.floor(b.h / 16) }).map((_, row) =>
                    Array.from({ length: 2 }).map((__, col) => {
                      const lit = (i * 7 + row * 3 + col * 5) % 3 !== 0;
                      return lit ? (
                        <rect
                          key={`${row}-${col}`}
                          x={winMinX + b.dx + 5 + col * ((b.w - 12) / 2 + 1)}
                          y={winMaxY - b.h + 9 + row * 15}
                          width={5}
                          height={6}
                          fill={(i + row) % 4 === 0 ? '#fde68a' : '#93c5fd'}
                          opacity={0.82}
                        />
                      ) : null;
                    }),
                  )}
                </g>
              ))}
              {animated
                ? Array.from({ length: 9 }).map((_, i) => (
                    <line
                      key={i}
                      x1={winMinX + 18 + i * 16}
                      y1={winMinY + 20 + (i % 3) * 16}
                      x2={winMinX + 14 + i * 16}
                      y2={winMinY + 34 + (i % 3) * 16}
                      stroke="#bcd6ff"
                      strokeWidth={1.3}
                      strokeLinecap="round"
                      opacity={0.4}
                      className="room-rain"
                      style={{ animationDelay: `${(i % 5) * -0.23}s`, animationDuration: `${1.05 + (i % 3) * 0.14}s` }}
                    />
                  ))
                : null}
            </g>
          )}
        </g>
        {/* Fensterkreuz */}
        <line
          x1={windowPoint(midT, WINDOW_H1).x}
          y1={windowPoint(midT, WINDOW_H1).y}
          x2={windowPoint(midT, WINDOW_H0).x}
          y2={windowPoint(midT, WINDOW_H0).y}
          stroke={frameColor}
          strokeWidth={5.5}
        />
        <line
          x1={windowPoint(WINDOW_T0, midH).x}
          y1={windowPoint(WINDOW_T0, midH).y}
          x2={windowPoint(WINDOW_T1, midH).x}
          y2={windowPoint(WINDOW_T1, midH).y}
          stroke={frameColor}
          strokeWidth={5.5}
        />
        {/* Fensterbank */}
        <polygon
          points={pts([
            [windowPoint(WINDOW_T0 - 0.03, WINDOW_H0 - 0.025).x, windowPoint(WINDOW_T0 - 0.03, WINDOW_H0 - 0.025).y],
            [windowPoint(WINDOW_T1 + 0.03, WINDOW_H0 - 0.025).x, windowPoint(WINDOW_T1 + 0.03, WINDOW_H0 - 0.025).y],
            [windowPoint(WINDOW_T1 + 0.035, WINDOW_H0 - 0.045).x, windowPoint(WINDOW_T1 + 0.035, WINDOW_H0 - 0.045).y],
            [windowPoint(WINDOW_T0 - 0.035, WINDOW_H0 - 0.045).x, windowPoint(WINDOW_T0 - 0.035, WINDOW_H0 - 0.045).y],
          ])}
          fill={shade(frameColor, 0.16)}
          stroke={shade(wallColor, -0.2)}
          strokeWidth={1}
        />
        <polygon points={innerPoly} fill="none" stroke={shade(wallColor, -0.3)} strokeWidth={2} />
      </g>

      {/* Fensterdekoration */}
      <g onPointerDown={(event) => {
        const first = windowDecor[0];
        if (first) handleItemPointerDown(event, first.placement, first.item);
      }} style={{ cursor: windowDecor.length > 0 ? 'pointer' : 'default' }}>
        <WindowDecorGraphic items={windowDecor.map((entry) => entry.item)} animated={animated} />
      </g>

      {/* Boden */}
      <polygon points={FLOOR_POLYGON} fill={floorColor} />
      <g clipPath="url(#roomFloorClip)">
        {floorVariant === 'concrete' ? (
          <g opacity={0.25}>
            <ellipse cx={360} cy={400} rx={70} ry={24} fill={shade(floorColor, 0.16)} />
            <ellipse cx={610} cy={480} rx={90} ry={26} fill={shade(floorColor, -0.14)} />
            <ellipse cx={520} cy={340} rx={60} ry={18} fill={shade(floorColor, 0.14)} />
          </g>
        ) : floorVariant === 'blue' ? (
          <g opacity={0.3}>
            {Array.from({ length: 11 }).map((_, i) => (
              <line key={i} x1={floorPoint(8 + i * 9, 4).x} y1={floorPoint(8 + i * 9, 4).y} x2={floorPoint(8 + i * 9, 96).x} y2={floorPoint(8 + i * 9, 96).y} stroke={shade(floorColor, 0.2)} strokeWidth={0.9} />
            ))}
          </g>
        ) : (
          <g>
            {Array.from({ length: 10 }).map((_, i) => {
              const u = 5 + i * 10.5;
              const a = floorPoint(u, 0);
              const b = floorPoint(u, 100);
              return <line key={`u-${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={shade(floorColor, -0.22)} strokeWidth={1.2} opacity={0.42} />;
            })}
            {Array.from({ length: 8 }).map((_, i) => {
              const v = 8 + i * 13;
              const a = floorPoint(0, v);
              const b = floorPoint(100, v);
              return <line key={`v-${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={shade(floorColor, -0.18)} strokeWidth={0.8} opacity={0.28} />;
            })}
            {floorVariant === 'herringbone' && (
              <g opacity={0.3}>
                {Array.from({ length: 16 }).map((_, i) => {
                  const u = 4 + i * 6;
                  const a = floorPoint(u, 20 + (i % 3) * 18);
                  const b = floorPoint(u + 7, 30 + (i % 3) * 18);
                  return <line key={`h-${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={shade(floorColor, -0.3)} strokeWidth={1.2} />;
                })}
              </g>
            )}
            {floorVariant === 'oak' && (
              <g opacity={0.24}>
                {Array.from({ length: 5 }).map((_, i) => {
                  const v = 14 + i * 17;
                  const a = floorPoint(18 + (i % 3) * 14, v);
                  const b = floorPoint(38 + (i % 3) * 14, v);
                  return <line key={`o-${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={shade(floorColor, 0.25)} strokeWidth={1} />;
                })}
              </g>
            )}
          </g>
        )}
        {/* Fensterlicht auf dem Boden */}
        <polygon
          points={pts([
            [floorPoint(26, 6).x, floorPoint(26, 6).y],
            [floorPoint(66, 6).x, floorPoint(66, 6).y],
            [floorPoint(56, 58).x, floorPoint(56, 58).y],
            [floorPoint(18, 58).x, floorPoint(18, 58).y],
          ])}
          fill={isDay ? '#fff7d6' : '#a5b4fc'}
          opacity={isDay ? 0.12 : 0.055}
        />
        {/* Vignette an den Rändern */}
        <polygon points={FLOOR_POLYGON} fill="none" stroke={shade(floorColor, -0.4)} strokeWidth={14} opacity={0.16} />
      </g>
      {/* Bodenkanten (Dicke) */}
      <polygon points="140,430 500,610 500,624 140,444" fill={shade(floorColor, -0.3)} />
      <polygon points="500,610 860,430 860,444 500,624" fill={shade(floorColor, -0.42)} />
      <line x1={140} y1={430} x2={500} y2={610} stroke={shade(floorColor, 0.22)} strokeWidth={1.2} opacity={0.5} />
      <line x1={500} y1={610} x2={860} y2={430} stroke={shade(floorColor, 0.12)} strokeWidth={1.2} opacity={0.4} />

      {/* Poster an der linken Wand */}
      {posters.map(({ placement, item }) => {
        const pos = wallPoint(placement.x, placement.y);
        const selected = selectedId === placement.instanceId;
        return (
          <g
            key={placement.instanceId}
            onPointerDown={(event) => handleItemPointerDown(event, placement, item)}
            style={{ cursor: 'grab' }}
          >
            {selected ? (
              <polygon
                points="-38,20 38,-18 38,-60 -38,-22"
                transform={`translate(${pos.x} ${pos.y})`}
                fill="none"
                stroke="var(--primary)"
                strokeWidth={2.4}
                strokeDasharray="6 4"
                strokeLinejoin="round"
              />
            ) : null}
            <WallPosterGraphic item={item} cx={pos.x} cy={pos.y} />
          </g>
        );
      })}

      {/* Boden-Gegenstände in Ebenen-Reihenfolge */}
      {floorPlacements.map(({ placement, item }) => {
        const base = floorPoint(placement.x, placement.y);
        const isTabletop = isTabletopCategory(item.category);
        const onDesk =
          isTabletop &&
          desks.some((desk) => Math.hypot(desk.placement.x - placement.x, desk.placement.y - placement.y) <= 40);
        const baseZ = onDesk ? DESK_TOP_Z : 0;
        const selected = selectedId === placement.instanceId;
        const isRug = item.category === 'rug';
        const shadowRadius = shadowRadiusFor(item.category);
        const anchorY = base.y - baseZ;

        return (
          <g key={placement.instanceId}>
            {!isRug && shadowRadius > 0 ? (
              <ellipse
                cx={base.x + 4}
                cy={base.y + 5}
                rx={shadowRadius}
                ry={shadowRadius * 0.42}
                fill="#000000"
                opacity={0.24}
                pointerEvents="none"
              />
            ) : null}
            {selected ? (
              <ellipse
                cx={base.x}
                cy={anchorY + 3}
                rx={Math.max(30, shadowRadius + 10)}
                ry={Math.max(15, (shadowRadius + 10) * 0.42)}
                fill={withAlpha('#818cf8', 0.08)}
                stroke="var(--primary)"
                strokeWidth={2.2}
                strokeDasharray="6 4"
                pointerEvents="none"
              />
            ) : null}
            <g
              transform={`translate(${base.x} ${anchorY}) rotate(${placement.rotation * 90}) scale(${placement.flip ? -1 : 1}, 1)`}
              onPointerDown={(event) => handleItemPointerDown(event, placement, item)}
              style={{ cursor: 'grab' }}
            >
              <ItemRenderer item={item} animated={animated} />
            </g>
          </g>
        );
      })}

      {/* Nachtstimmung: warmes Lampenlicht und kühles Bildschirmlicht */}
      {!isDay && hasLamp ? (
        <ellipse
          cx={deskCenter.x}
          cy={deskCenter.y - 30}
          rx={250}
          ry={130}
          fill="url(#roomWarmGlow)"
          opacity={0.62}
          pointerEvents="none"
          style={{ mixBlendMode: 'screen' }}
        />
      ) : null}
      {!isDay && monitorEntry ? (
        <ellipse
          cx={floorPoint(monitorEntry.placement.x, monitorEntry.placement.y).x}
          cy={floorPoint(monitorEntry.placement.x, monitorEntry.placement.y).y - 74}
          rx={150}
          ry={84}
          fill="url(#roomCoolGlow)"
          opacity={0.5}
          pointerEvents="none"
          style={{ mixBlendMode: 'screen' }}
        />
      ) : null}

      {/* Schwebende Staubpartikel im Tageslicht */}
      {animated ? (
        <g pointerEvents="none">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <circle
              key={i}
              cx={318 + i * 24}
              cy={250 + (i % 4) * 24 + (i % 3) * 8}
              r={1.3 + (i % 3) * 0.55}
              fill={isDay ? '#fff7d6' : '#c7d2fe'}
              opacity={0.45}
              className="room-dust"
              style={{ animationDelay: `${i * -1.05}s`, animationDuration: `${8 + (i % 4) * 1.3}s` }}
            />
          ))}
        </g>
      ) : null}
    </svg>
  );
}
