import type { CSSProperties, ReactNode } from 'react';
import {
  WINDOW_H0,
  WINDOW_H1,
  WINDOW_T0,
  WINDOW_T1,
  shade,
  windowPoint,
  withAlpha,
} from './roomUtils';
import type { RoomItem } from './types';

/* ───────────────────────── Isometrische Grundformen ───────────────────────── */

export function isoLocal(x: number, y: number, z = 0): [number, number] {
  return [(x - y) * 0.866, (x + y) * 0.5 - z];
}

function pts(points: [number, number][]): string {
  return points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

interface IsoBoxProps {
  x?: number;
  y?: number;
  z?: number;
  w: number;
  d: number;
  h: number;
  color: string;
  top?: string;
  left?: string;
  right?: string;
  opacity?: number;
  stroke?: string;
}

/** Quader in isometrischer Projektion. Lokaler Ursprung ist die Mitte der Grundfläche. */
export function IsoBox({
  x = 0,
  y = 0,
  z = 0,
  w,
  d,
  h,
  color,
  top,
  left,
  right,
  opacity = 1,
  stroke = 'rgba(0,0,0,0.22)',
}: IsoBoxProps) {
  const p = (lx: number, ly: number, lz: number) => isoLocal(x + lx, y + ly, z + lz);
  const topFace: [number, number][] = [p(-w / 2, -d / 2, h), p(w / 2, -d / 2, h), p(w / 2, d / 2, h), p(-w / 2, d / 2, h)];
  const rightFace: [number, number][] = [p(w / 2, -d / 2, h), p(w / 2, d / 2, h), p(w / 2, d / 2, 0), p(w / 2, -d / 2, 0)];
  const leftFace: [number, number][] = [p(-w / 2, d / 2, h), p(w / 2, d / 2, h), p(w / 2, d / 2, 0), p(-w / 2, d / 2, 0)];
  return (
    <g opacity={opacity}>
      <polygon points={pts(topFace)} fill={top ?? shade(color, 0.2)} stroke={stroke} strokeWidth={0.7} strokeLinejoin="round" />
      <polygon points={pts(rightFace)} fill={right ?? shade(color, 0.03)} stroke={stroke} strokeWidth={0.7} strokeLinejoin="round" />
      <polygon points={pts(leftFace)} fill={left ?? shade(color, -0.17)} stroke={stroke} strokeWidth={0.7} strokeLinejoin="round" />
    </g>
  );
}

function Leaf({
  x,
  y,
  rotate = 0,
  scale = 1,
  color,
}: {
  x: number;
  y: number;
  rotate?: number;
  scale?: number;
  color: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <path d="M0 0 C 9 -15, 25 -18, 35 0 C 25 16, 9 15, 0 0 Z" fill={color} />
      <path d="M3 0 L31 0" stroke="rgba(0,0,0,0.22)" strokeWidth={1.2} fill="none" />
      <path d="M12 0 L18 -6 M18 0 L24 -5 M12 0 L18 6 M18 0 L24 5" stroke="rgba(0,0,0,0.14)" strokeWidth={0.9} fill="none" />
    </g>
  );
}

function KeyGrid({ width, depth, topZ, color, accent, rgb = false }: { width: number; depth: number; topZ: number; color: string; accent: string; rgb?: boolean }) {
  const keys: ReactNode[] = [];
  const cols = Math.max(5, Math.floor((width - 10) / 6.2));
  const startX = -((cols - 1) * 6) / 2;
  const keyColor = shade(color, -0.42);
  const rgbColors = [accent, '#f472b6', '#38bdf8', '#34d399'];
  for (let row = 0; row < 3; row += 1) {
    const rowCols = row === 2 ? cols - 2 : cols;
    const offset = row === 2 ? 3 : 0;
    for (let col = 0; col < rowCols; col += 1) {
      const cx = startX + col * 6 + offset;
      const cy = -depth / 2 + 7 + row * (depth - 12) / 2.4;
      const corners: [number, number][] = [
        isoLocal(cx, cy - 1.7, topZ + 0.4),
        isoLocal(cx + 2.1, cy, topZ + 0.4),
        isoLocal(cx, cy + 1.7, topZ + 0.4),
        isoLocal(cx - 2.1, cy, topZ + 0.4),
      ];
      keys.push(
        <polygon
          key={`${row}-${col}`}
          points={pts(corners)}
          fill={rgb ? rgbColors[(row + col) % rgbColors.length] : keyColor}
          opacity={rgb ? 0.85 : 0.8}
        />,
      );
    }
  }
  return <g pointerEvents="none">{keys}</g>;
}

/* ───────────────────────── Schreibtische ───────────────────────── */

function DeskGraphic({ variant, color, accent }: { variant: string; color: string; accent: string }) {
  const legColor = variant === 'white' || variant === 'standing' ? accent : shade(color, -0.26);
  const legPositions: [number, number][] = [
    [-58, -23],
    [58, -23],
    [-58, 23],
    [58, 23],
  ];
  return (
    <g>
      {legPositions.map(([lx, ly], index) => (
        <IsoBox key={index} x={lx} y={ly} z={0} w={variant === 'standing' ? 7 : 9} d={9} h={58} color={legColor} />
      ))}
      {variant === 'standing' && (
        <g>
          <IsoBox x={0} y={-23} z={16} w={122} d={5} h={5} color={accent} />
          <IsoBox x={0} y={23} z={16} w={122} d={5} h={5} color={accent} />
        </g>
      )}
      {variant === 'gaming' && (
        <g>
          <IsoBox x={0} y={-26} z={28} w={112} d={5} h={4} color={shade(color, 0.08)} />
          <IsoBox x={56} y={0} z={30} w={4} d={44} h={4} color={shade(color, 0.08)} />
        </g>
      )}
      {variant !== 'gaming' && variant !== 'white' && (
        <IsoBox x={36} y={4} z={35} w={46} d={44} h={19} color={shade(color, -0.05)} />
      )}
      {variant === 'white' && <IsoBox x={34} y={4} z={34} w={48} d={44} h={20} color={shade(color, -0.04)} />}
      {variant !== 'gaming' && variant !== 'white' && (
        <IsoBox x={37} y={26.6} z={42} w={16} d={2} h={3} color={shade(accent, 0.15)} />
      )}
      {variant === 'white' && <IsoBox x={35} y={26.6} z={42} w={16} d={2} h={3} color={shade(accent, 0.05)} />}
      <IsoBox
        x={0}
        y={0}
        z={58}
        w={138}
        d={64}
        h={10}
        color={color}
        top={shade(color, 0.2)}
        left={shade(color, -0.18)}
        right={shade(color, 0.02)}
      />
      {variant === 'gaming' && (
        <IsoBox x={0} y={26} z={56} w={134} d={5} h={3.5} color={accent} top={shade(accent, 0.25)} left={shade(accent, -0.25)} right={accent} />
      )}
      {variant === 'oak' && (
        <path d={`M ${isoLocal(-64, 12, 68.3)[0]} ${isoLocal(-64, 12, 68.3)[1]} L ${isoLocal(40, 12, 68.3)[0]} ${isoLocal(40, 12, 68.3)[1]}`} stroke={shade(color, -0.18)} strokeWidth={1} opacity={0.45} />
      )}
      {variant === 'walnut' && (
        <path d={`M ${isoLocal(-50, -8, 68.3)[0]} ${isoLocal(-50, -8, 68.3)[1]} L ${isoLocal(52, -8, 68.3)[0]} ${isoLocal(52, -8, 68.3)[1]}`} stroke={shade(color, 0.25)} strokeWidth={1} opacity={0.35} />
      )}
    </g>
  );
}

/* ───────────────────────── Bürostühle ───────────────────────── */

function ChairGraphic({ variant, color, accent, animated }: { variant: string; color: string; accent: string; animated: boolean }) {
  const metal = shade(accent, -0.15);
  const legAngles = [18, 92, 165, 238, 310];
  const starLines = legAngles.map((angle) => {
    const rad = (angle * Math.PI) / 180;
    return { x: Math.cos(rad) * 32, y: Math.sin(rad) * 17 + 2 };
  });
  const isStool = variant === 'stool';
  const backColor = variant === 'gaming' || variant === 'ergonomic' ? accent : shade(color, -0.08);
  return (
    <g>
      {starLines.map((point, index) => (
        <g key={index}>
          <line x1={0} y1={0} x2={point.x} y2={point.y} stroke={metal} strokeWidth={5} strokeLinecap="round" />
          <circle cx={point.x} cy={point.y + 2.5} r={3.1} fill={shade(metal, -0.35)} />
        </g>
      ))}
      <IsoBox x={0} y={0} z={4} w={8} d={8} h={20} color={metal} />
      {!isStool && variant !== 'velvet' && (
        <IsoBox x={-23} y={-3} z={32} w={8} d={44} h={variant === 'ergonomic' ? 46 : 42} color={backColor} />
      )}
      {variant === 'velvet' && (
        <g>
          <IsoBox x={-23} y={-3} z={32} w={10} d={48} h={44} color={backColor} />
          <ellipse cx={-28} cy={-62} rx={11} ry={17} fill={shade(backColor, 0.12)} />
        </g>
      )}
      {variant === 'ergonomic' && (
        <g>
          <IsoBox x={-23} y={-3} z={80} w={9} d={30} h={12} color={shade(backColor, 0.08)} />
          <IsoBox x={0} y={-20} z={40} w={5} d={5} h={14} color={metal} />
          <IsoBox x={0} y={20} z={40} w={5} d={5} h={14} color={metal} />
          <IsoBox x={0} y={-24} z={53} w={46} d={6} h={5} color={shade(metal, 0.1)} />
          <IsoBox x={0} y={24} z={53} w={46} d={6} h={5} color={shade(metal, 0.1)} />
        </g>
      )}
      {variant === 'gaming' && (
        <g>
          <IsoBox x={0} y={-24} z={53} w={46} d={6} h={5} color={shade(metal, -0.1)} />
          <IsoBox x={0} y={24} z={53} w={46} d={6} h={5} color={shade(metal, -0.1)} />
          <IsoBox x={-17} y={-25} z={32} w={1.6} d={48} h={5} color={shade(backColor, 0.35)} />
          <IsoBox x={-17} y={-25} z={57} w={1.6} d={48} h={5} color={shade(backColor, 0.35)} />
        </g>
      )}
      <IsoBox
        x={0}
        y={0}
        z={23}
        w={variant === 'gaming' ? 58 : 55}
        d={50}
        h={isStool ? 12 : 11}
        color={color}
        top={shade(color, variant === 'velvet' ? 0.24 : 0.16)}
        left={shade(color, -0.18)}
        right={shade(color, 0.02)}
      />
      {variant === 'gaming' && (
        <IsoBox x={-3} y={4} z={34} w={34} d={12} h={2} color={accent} top={accent} left={shade(accent, -0.2)} />
      )}
      {animated && variant === 'velvet' && <ellipse cx={0} cy={-70} rx={3} ry={2} fill="#fff" opacity={0.25} />}
    </g>
  );
}

/* ───────────────────────── Monitore ───────────────────────── */

function MonitorPanel({ width, color, accent, zBase = 22, height = 48 }: { width: number; color: string; accent: string; zBase?: number; height?: number }) {
  const depth = 8;
  const yFace = depth / 2 + 0.5;
  const inner: [number, number][] = [
    isoLocal(-width / 2 + 5, yFace, zBase + height - 5),
    isoLocal(width / 2 - 5, yFace, zBase + height - 5),
    isoLocal(width / 2 - 5, yFace, zBase + 5),
    isoLocal(-width / 2 + 5, yFace, zBase + 5),
  ];
  const highlight: [number, number][] = [
    isoLocal(-width / 2 + 8, yFace + 0.2, zBase + height - 9),
    isoLocal(-width / 2 + 24, yFace + 0.2, zBase + height - 9),
    isoLocal(-width / 2 + 14, yFace + 0.2, zBase + height - 18),
    isoLocal(-width / 2 + 8, yFace + 0.2, zBase + height - 18),
  ];
  return (
    <g>
      <IsoBox x={0} y={-5} z={zBase} w={width} d={depth} h={height} color={color} top={shade(color, 0.16)} />
      <polygon points={pts(inner)} fill={accent} opacity={0.82} />
      <polygon points={pts(highlight)} fill="#ffffff" opacity={0.14} />
      <path
        d={`M ${isoLocal(-width / 2 + 8, yFace + 0.3, zBase + 10)[0]} ${isoLocal(-width / 2 + 8, yFace + 0.3, zBase + 10)[1]} L ${isoLocal(width / 2 - 14, yFace + 0.3, zBase + 10)[0]} ${isoLocal(width / 2 - 14, yFace + 0.3, zBase + 10)[1]}`}
        stroke={shade(accent, 0.4)}
        strokeWidth={2}
        strokeLinecap="round"
        opacity={0.65}
      />
      <circle cx={isoLocal(0, yFace + 0.4, zBase + 2.4)[0]} cy={isoLocal(0, yFace + 0.4, zBase + 2.4)[1]} r={1.1} fill={shade(accent, 0.5)} opacity={0.85} />
    </g>
  );
}

function MonitorGraphic({ variant, color, accent }: { variant: string; color: string; accent: string }) {
  const standColor = '#2b323f';
  const baseWidth = variant === 'dual' ? 70 : variant === 'ultrawide' ? 60 : 44;
  return (
    <g>
      <ellipse cx={0} cy={2} rx={baseWidth * 0.75} ry={baseWidth * 0.26} fill="rgba(0,0,0,0.18)" />
      <IsoBox x={0} y={0} z={0} w={baseWidth} d={26} h={4} color={standColor} />
      <IsoBox x={0} y={-4} z={4} w={11} d={8} h={20} color={shade(standColor, 0.08)} />
      {variant === 'dual' ? (
        <g>
          <g transform="translate(-28, 0)">
            <MonitorPanel width={60} color={color} accent={accent} height={44} />
          </g>
          <g transform="translate(29, 0)">
            <MonitorPanel width={60} color={color} accent={shade(accent, 0.15)} height={44} />
          </g>
        </g>
      ) : (
        <MonitorPanel
          width={variant === 'ultrawide' ? 124 : variant === 'uhd' ? 94 : 84}
          color={color}
          accent={accent}
          height={variant === 'ultrawide' ? 46 : 48}
        />
      )}
    </g>
  );
}

/* ───────────────────────── Computer ───────────────────────── */

function ComputerGraphic({ variant, color, accent }: { variant: string; color: string; accent: string }) {
  if (variant === 'laptop') {
    const screenX = -26;
    const screenW = 5;
    const screenD = 40;
    const screenH = 36;
    const faceX = screenX + screenW / 2 + 0.5;
    const glow: [number, number][] = [
      isoLocal(faceX, -16, 4 + screenH - 5),
      isoLocal(faceX, 16, 4 + screenH - 5),
      isoLocal(faceX, 16, 4 + 5),
      isoLocal(faceX, -16, 4 + 5),
    ];
    return (
      <g>
        <IsoBox x={0} y={0} z={0} w={64} d={42} h={4} color={color} />
        <KeyGrid width={52} depth={28} topZ={4} color="#64748b" accent={accent} />
        <IsoBox x={screenX} y={0} z={4} w={screenW} d={screenD} h={screenH} color="#273246" />
        <polygon points={pts(glow)} fill={accent} opacity={0.82} />
        <path
          d={`M ${isoLocal(faceX + 0.2, -10, 16)[0]} ${isoLocal(faceX + 0.2, -10, 16)[1]} L ${isoLocal(faceX + 0.2, 12, 16)[0]} ${isoLocal(faceX + 0.2, 12, 16)[1]}`}
          stroke={shade(accent, 0.4)}
          strokeWidth={1.8}
          opacity={0.6}
        />
      </g>
    );
  }
  const isRgb = variant === 'rgb';
  const cx = 22;
  const cy = -12;
  const towerW = 28;
  const towerD = 32;
  const towerH = 56;
  const led: [number, number][] = [];
  for (let i = 0; i < 3; i += 1) {
    const lx = cx - 6 + i * 6;
    led.push([isoLocal(lx, cy + towerD / 2 + 0.4, 8)[0], isoLocal(lx, cy + towerD / 2 + 0.4, 8)[1]]);
  }
  return (
    <g>
      <IsoBox x={cx} y={cy} z={0} w={towerW} d={towerD} h={towerH} color={color} />
      <circle cx={isoLocal(cx - 5, cy + towerD / 2 + 0.4, towerH - 12)[0]} cy={isoLocal(cx - 5, cy + towerD / 2 + 0.4, towerH - 12)[1]} r={2.3} fill={accent} />
      {isRgb
        ? led.map(([lx, ly], index) => (
            <path
              key={index}
              d={`M ${lx} ${ly} L ${lx} ${ly - 30}`}
              stroke={index === 1 ? '#f472b6' : index === 2 ? '#38bdf8' : accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              opacity={0.9}
            />
          ))
        : [0, 1].map((index) => (
            <path
              key={index}
              d={`M ${isoLocal(cx - 2, cy + towerD / 2 + 0.4, towerH - 20 - index * 5)[0]} ${isoLocal(cx - 2, cy + towerD / 2 + 0.4, towerH - 20 - index * 5)[1]} L ${isoLocal(cx + 8, cy + towerD / 2 + 0.4, towerH - 20 - index * 5)[0]} ${isoLocal(cx + 8, cy + towerD / 2 + 0.4, towerH - 20 - index * 5)[1]}`}
              stroke={shade(color, 0.35)}
              strokeWidth={1.4}
              strokeLinecap="round"
            />
          ))}
      <ellipse cx={isoLocal(cx, cy, towerH + 0.6)[0]} cy={isoLocal(cx, cy, towerH + 0.6)[1]} rx={8} ry={4} fill="none" stroke={shade(color, 0.25)} strokeWidth={1.2} opacity={0.7} />
    </g>
  );
}

/* ───────────────────────── Tastaturen ───────────────────────── */

function KeyboardGraphic({ variant, color, accent }: { variant: string; color: string; accent: string }) {
  const width = variant === 'compact' ? 58 : variant === 'mech' ? 76 : 70;
  const height = variant === 'mech' ? 6 : 4;
  const rgb = variant === 'rgb';
  return (
    <g>
      <IsoBox x={0} y={0} z={0} w={width} d={25} h={height} color={color} top={shade(color, rgb ? -0.35 : 0.14)} />
      <KeyGrid width={width} depth={22} topZ={height} color={rgb ? '#1e2430' : color} accent={accent} rgb={rgb} />
      {rgb && <IsoBox x={0} y={12.8} z={0.5} w={width - 6} d={1.5} h={1.8} color={accent} top={accent} left={shade(accent, -0.2)} right={accent} />}
      {variant === 'mech' && <IsoBox x={0} y={12.6} z={0.4} w={width - 10} d={1} h={1.4} color={shade(accent, 0.1)} top={shade(accent, 0.2)} />}
    </g>
  );
}

/* ───────────────────────── Pflanzen ───────────────────────── */

function PlantGraphic({ variant, color, accent, animated }: { variant: string; color: string; accent: string; animated: boolean }) {
  const potColor = accent;
  const potW = variant === 'bonsai' ? 34 : variant === 'palm' ? 26 : variant === 'cactus' ? 22 : 24;
  const potH = variant === 'bonsai' ? 12 : variant === 'palm' ? 26 : 20;
  const sway = animated ? 'room-sway' : undefined;
  const top = -(potH + 4);

  const foliage = (() => {
    switch (variant) {
      case 'cactus':
        return (
          <g className={sway}>
            <IsoBox x={0} y={0} z={potH + 4} w={16} d={16} h={40} color={color} top={shade(color, 0.16)} />
            <ellipse cx={isoLocal(0, 0, potH + 44)[0]} cy={isoLocal(0, 0, potH + 44)[1]} rx={7.2} ry={4.4} fill={shade(color, 0.18)} />
            <IsoBox x={-13} y={2} z={potH + 20} w={8} d={8} h={16} color={shade(color, -0.04)} />
            <IsoBox x={-16} y={2} z={potH + 34} w={8} d={8} h={9} color={shade(color, 0.06)} />
            <IsoBox x={14} y={-2} z={potH + 25} w={7} d={7} h={14} color={shade(color, -0.02)} />
            <circle cx={-3} cy={top - 26} r={1.3} fill="#fef3c7" opacity={0.8} />
            <circle cx={4} cy={top - 12} r={1.1} fill="#fef3c7" opacity={0.7} />
          </g>
        );
      case 'bonsai':
        return (
          <g className={sway}>
            <path d={`M0 ${top} C -5 -30, 7 -44, 0 -62`} stroke="#6b4b36" strokeWidth={5} fill="none" strokeLinecap="round" />
            <path d="M-1 -44 C -12 -48, -16 -54, -20 -58 M1 -52 C 10 -56, 16 -62, 20 -64" stroke="#6b4b36" strokeWidth={3} fill="none" strokeLinecap="round" />
            <ellipse cx={-12} cy={-60} rx={19} ry={10} fill={color} />
            <ellipse cx={12} cy={-66} rx={17} ry={9} fill={shade(color, 0.1)} />
            <ellipse cx={0} cy={-75} rx={15} ry={8} fill={shade(color, 0.18)} />
            <ellipse cx={-12} cy={-64} rx={13} ry={5} fill={shade(color, -0.12)} opacity={0.55} />
          </g>
        );
      case 'palm':
        return (
          <g className={sway}>
            {[-78, -50, -22, 8, 38, 68, 96].map((angle, index) => (
              <g key={angle}>
                <line x1={0} y1={top - 2} x2={Math.cos((angle * Math.PI) / 180) * 28} y2={top - 12 + Math.sin((angle * Math.PI) / 180) * 24} stroke={shade(color, -0.15)} strokeWidth={3} strokeLinecap="round" />
                <Leaf x={Math.cos((angle * Math.PI) / 180) * 26} y={top - 12 + Math.sin((angle * Math.PI) / 180) * 22} rotate={angle} scale={1.05 + (index % 2) * 0.12} color={index % 2 ? shade(color, 0.12) : color} />
              </g>
            ))}
            <line x1={0} y1={top} x2={0} y2={top - 24} stroke={shade(color, -0.22)} strokeWidth={4} />
          </g>
        );
      case 'hanging':
        return (
          <g className={sway}>
            <path d={`M -11 ${top + 4} C -24 -12, -26 12, -20 32`} stroke={shade(color, -0.18)} strokeWidth={2.5} fill="none" />
            <path d={`M 11 ${top + 4} C 25 -10, 24 14, 18 34`} stroke={shade(color, -0.18)} strokeWidth={2.5} fill="none" />
            {[
              [-21, 4, -40, 0.55, color],
              [-23, 14, -25, 0.55, shade(color, 0.12)],
              [-20, 25, -30, 0.48, shade(color, -0.08)],
              [21, 2, 30, 0.55, shade(color, 0.1)],
              [23, 14, 20, 0.55, color],
              [19, 26, 40, 0.46, shade(color, -0.08)],
              [-9, -6, -70, 0.72, shade(color, 0.08)],
              [8, -10, -35, 0.8, color],
              [0, 2, -100, 0.7, shade(color, 0.14)],
            ].map(([x, y, rotate, scale, leafColor], index) => (
              <Leaf key={index} x={x as number} y={y as number} rotate={rotate as number} scale={scale as number} color={leafColor as string} />
            ))}
          </g>
        );
      case 'monstera':
        return (
          <g className={sway}>
            {[
              [-28, top - 18, -62, 1.28, shade(color, -0.06)],
              [-8, top - 34, -80, 1.2, color],
              [18, top - 30, -35, 1.32, shade(color, 0.12)],
              [32, top - 10, 12, 1.2, color],
              [-30, top + 2, -22, 1.15, shade(color, 0.08)],
              [6, top - 14, -55, 1.1, shade(color, -0.12)],
            ].map(([x, y, rotate, scale, leafColor], index) => (
              <g key={index}>
                <line x1={0} y1={top} x2={x as number} y2={(y as number) + 8} stroke={shade(color, -0.25)} strokeWidth={2.4} strokeLinecap="round" />
                <Leaf x={x as number} y={y as number} rotate={rotate as number} scale={scale as number} color={leafColor as string} />
              </g>
            ))}
          </g>
        );
      default:
        return (
          <g className={sway}>
            {[
              [-8, top - 24, -75, 0.95, shade(color, -0.05)],
              [10, top - 32, -45, 1.0, color],
              [22, top - 14, -8, 0.92, shade(color, 0.12)],
              [-24, top - 8, -130, 0.9, color],
              [-2, top - 12, -95, 0.82, shade(color, 0.08)],
              [4, top - 40, -25, 0.78, shade(color, 0.16)],
            ].map(([x, y, rotate, scale, leafColor], index) => (
              <g key={index}>
                <line x1={0} y1={top} x2={x as number} y2={(y as number) + 6} stroke={shade(color, -0.28)} strokeWidth={2.2} strokeLinecap="round" />
                <Leaf x={x as number} y={y as number} rotate={rotate as number} scale={scale as number} color={leafColor as string} />
              </g>
            ))}
          </g>
        );
    }
  })();

  return (
    <g>
      <IsoBox
        x={0}
        y={0}
        z={0}
        w={potW}
        d={potW}
        h={potH}
        color={potColor}
        top={shade(potColor, 0.18)}
        left={shade(potColor, -0.2)}
        right={shade(potColor, 0.02)}
      />
      <IsoBox x={0} y={0} z={potH} w={potW + 5} d={potW + 5} h={4} color={shade(potColor, 0.08)} top={shade(potColor, 0.24)} />
      <ellipse cx={0} cy={-potH - 3} rx={potW * 0.34} ry={4.2} fill="#3b2a1f" opacity={0.75} />
      {foliage}
    </g>
  );
}

/* ───────────────────────── Bücher ───────────────────────── */

function BooksGraphic({ variant, color, accent }: { variant: string; color: string; accent: string }) {
  if (variant === 'open') {
    return (
      <g>
        <IsoBox x={-12} y={0} z={0} w={24} d={32} h={3} color={color} />
        <IsoBox x={12} y={0} z={0} w={24} d={32} h={3} color={shade(color, -0.1)} />
        <IsoBox x={-12} y={0} z={3} w={21} d={28} h={3} color="#f8fafc" top="#ffffff" left="#e2e8f0" right="#f1f5f9" />
        <IsoBox x={12} y={0} z={3} w={21} d={28} h={3} color="#f8fafc" top="#ffffff" left="#e2e8f0" right="#f1f5f9" />
        <path d={`M ${isoLocal(0, -14, 7)[0]} ${isoLocal(0, -14, 7)[1]} L ${isoLocal(0, 14, 7)[0]} ${isoLocal(0, 14, 7)[1]}`} stroke={shade(accent, 0.1)} strokeWidth={2.2} strokeLinecap="round" />
        <path d={`M ${isoLocal(-18, -4, 6.2)[0]} ${isoLocal(-18, -4, 6.2)[1]} L ${isoLocal(-9, -4, 6.2)[0]} ${isoLocal(-9, -4, 6.2)[1]} M ${isoLocal(9, -4, 6.2)[0]} ${isoLocal(9, -4, 6.2)[1]} L ${isoLocal(18, -4, 6.2)[0]} ${isoLocal(18, -4, 6.2)[1]}`} stroke="#94a3b8" strokeWidth={1.1} opacity={0.65} />
      </g>
    );
  }
  const palette = [color, accent, '#fbbf24', '#f472b6', '#38bdf8'];
  return (
    <g>
      <IsoBox x={-2} y={0} z={0} w={46} d={31} h={7} color={palette[0]} />
      <IsoBox x={3} y={-1} z={7} w={41} d={28} h={6.5} color={palette[1]} />
      <IsoBox x={-1} y={2} z={13.5} w={38} d={26} h={6} color={palette[2]} />
      <IsoBox x={2} y={0} z={19.5} w={34} d={24} h={5.5} color={palette[3]} />
      {variant === 'stack' && (
        <g>
          <IsoBox x={-4} y={1} z={25} w={30} d={22} h={5} color={palette[4]} />
          <path d={`M ${isoLocal(-14, -9, 30.2)[0]} ${isoLocal(-14, -9, 30.2)[1]} L ${isoLocal(8, -9, 30.2)[0]} ${isoLocal(8, -9, 30.2)[1]}`} stroke="#ffffff" strokeWidth={2} opacity={0.45} strokeLinecap="round" />
          <path d={`M ${isoLocal(9, 23.2, 22)[0]} ${isoLocal(9, 23.2, 22)[1]} L ${isoLocal(17, 23.2, 22)[0]} ${isoLocal(17, 23.2, 22)[1]}`} stroke="#ffffff" strokeWidth={2} opacity={0.75} strokeLinecap="round" />
        </g>
      )}
      <path d={`M ${isoLocal(-15, 15.9, 3.4)[0]} ${isoLocal(-15, 15.9, 3.4)[1]} L ${isoLocal(-4, 15.9, 3.4)[0]} ${isoLocal(-4, 15.9, 3.4)[1]}`} stroke="#f8fafc" strokeWidth={2.2} opacity={0.75} strokeLinecap="round" />
    </g>
  );
}

/* ───────────────────────── Bücherregale ───────────────────────── */

function BookshelfGraphic({ variant, color, accent }: { variant: string; color: string; accent: string }) {
  const width = variant === 'cube' ? 78 : 68;
  const depth = variant === 'cube' ? 32 : 26;
  const height = variant === 'tall' ? 112 : variant === 'low' ? 64 : 96;
  const shelfCount = variant === 'cube' ? 2 : variant === 'low' ? 2 : 4;
  const shelfGap = (height - 18) / shelfCount;
  const bookPalette = [accent, '#f59e0b', '#60a5fa', '#f472b6', '#34d399', '#c084fc', '#fb7185', '#e2e8f0'];
  const rows: ReactNode[] = [];
  let seed = 7;
  const random = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  for (let shelf = 0; shelf < shelfCount; shelf += 1) {
    const zBase = 8 + shelf * shelfGap;
    const innerW = width - 16;
    if (variant === 'cube') {
      // Zwei Fächer pro Ebene
      for (let half = 0; half < 2; half += 1) {
        let cursor = -innerW / 2 + half * (innerW / 2) + 3;
        const end = -innerW / 2 + (half + 1) * (innerW / 2) - 3;
        while (cursor < end - 5) {
          const bw = 5 + Math.floor(random() * 4);
          if (cursor + bw > end) break;
          if (random() > 0.2) {
            const bh = 14 + Math.floor(random() * 7);
            rows.push(
              <IsoBox key={`b-${shelf}-${half}-${cursor}`} x={cursor + bw / 2} y={1} z={zBase + 3} w={bw} d={depth - 12} h={bh} color={bookPalette[Math.floor(random() * bookPalette.length)]} />,
            );
          }
          cursor += bw + 1.3;
        }
      }
    } else {
      let cursor = -innerW / 2 + 2;
      const end = innerW / 2 - 2;
      while (cursor < end - 4) {
        const bw = 5 + Math.floor(random() * 4);
        if (cursor + bw > end) break;
        const skip = random() < 0.13;
        if (!skip) {
          const bh = 13 + Math.floor(random() * 8);
          rows.push(
            <IsoBox key={`b-${shelf}-${cursor}`} x={cursor + bw / 2} y={1} z={zBase + 3} w={bw} d={depth - 12} h={bh} color={bookPalette[Math.floor(random() * bookPalette.length)]} />,
          );
        }
        cursor += bw + 1.2;
      }
    }
  }

  return (
    <g>
      {/* Rückwand */}
      <IsoBox x={0} y={-depth / 2 + 3} z={0} w={width - 6} d={5} h={height - 2} color={shade(color, -0.32)} top={shade(color, -0.18)} left={shade(color, -0.42)} right={shade(color, -0.28)} />
      {/* Sockel */}
      <IsoBox x={0} y={0} z={0} w={width} d={depth} h={7} color={shade(color, -0.12)} />
      {/* Fachböden */}
      {Array.from({ length: shelfCount }).map((_, index) => {
        const z = 8 + index * shelfGap;
        return <IsoBox key={`s-${index}`} x={0} y={0} z={z} w={width - 10} d={depth - 6} h={3} color={shade(color, -0.04)} />;
      })}
      {rows}
      {/* Seitenteile */}
      <IsoBox x={-(width / 2 - 3)} y={0} z={0} w={6} d={depth} h={height - 4} color={color} />
      <IsoBox x={width / 2 - 3} y={0} z={0} w={6} d={depth} h={height - 4} color={shade(color, -0.06)} />
      {variant === 'cube' && <IsoBox x={0} y={0} z={8} w={4} d={depth - 6} h={height - 14} color={shade(color, -0.04)} />}
      {/* Abschlussplatte */}
      <IsoBox x={0} y={0} z={height - 4} w={width + 4} d={depth + 2} h={5} color={color} top={shade(color, 0.18)} />
    </g>
  );
}

/* ───────────────────────── Lampen ───────────────────────── */

function LampGraphic({ variant, color, accent, animated }: { variant: string; color: string; accent: string; animated: boolean }) {
  const glowClass = animated ? 'room-glow' : undefined;
  if (variant === 'neon') {
    return (
      <g>
        <IsoBox x={0} y={0} z={0} w={44} d={22} h={4} color={accent} />
        <IsoBox x={-14} y={0} z={4} w={4} d={4} h={22} color={accent} />
        <IsoBox x={14} y={0} z={4} w={4} d={4} h={22} color={accent} />
        <circle cx={0} cy={-54} r={46} fill={color} opacity={0.16} className={glowClass} />
        <g>
          <rect x={-28} y={-70} width={56} height={30} rx={9} fill="none" stroke={color} strokeWidth={5} opacity={0.4} className={glowClass} />
          <rect x={-28} y={-70} width={56} height={30} rx={9} fill="none" stroke={shade(color, 0.3)} strokeWidth={2.4} />
          <path d="M -16 -62 L -16 -48 M -16 -62 L -4 -62 M -16 -55 L -8 -55" stroke={accent} strokeWidth={2.6} strokeLinecap="round" fill="none" />
          <path d="M 2 -58 C 8 -68, 14 -48, 20 -58" stroke={shade(color, 0.35)} strokeWidth={2.6} strokeLinecap="round" fill="none" />
        </g>
      </g>
    );
  }
  if (variant === 'arc') {
    return (
      <g>
        <circle cx={42} cy={-78} r={50} fill={color} opacity={0.17} className={glowClass} />
        <IsoBox x={-28} y={0} z={0} w={28} d={24} h={6} color={accent} />
        <path d="M -28 -6 C -34 -96, 28 -118, 44 -92" stroke={accent} strokeWidth={5} fill="none" strokeLinecap="round" />
        <path d="M 26 -86 L 58 -86 L 68 -58 L 16 -58 Z" fill={color} stroke={shade(color, -0.25)} strokeWidth={1} strokeLinejoin="round" />
        <ellipse cx={42} cy={-58} rx={26} ry={7} fill={shade(color, 0.3)} opacity={0.85} />
        <ellipse cx={42} cy={-56} rx={8} ry={3} fill="#fff8dc" opacity={0.9} />
      </g>
    );
  }
  if (variant === 'floor') {
    return (
      <g>
        <circle cx={0} cy={-116} r={56} fill={color} opacity={0.16} className={glowClass} />
        <IsoBox x={0} y={0} z={0} w={30} d={26} h={6} color={accent} />
        <IsoBox x={0} y={0} z={6} w={4} d={4} h={104} color={accent} />
        <path d="M -28 -108 L 28 -108 L 20 -144 L -20 -144 Z" fill={color} stroke={shade(color, -0.22)} strokeWidth={1} strokeLinejoin="round" />
        <ellipse cx={0} cy={-108} rx={27} ry={7} fill={shade(color, 0.32)} />
        <path d="M -15 -138 L -12 -112 M 0 -143 L 0 -111 M 15 -138 L 12 -112" stroke={shade(color, -0.12)} strokeWidth={1} opacity={0.4} />
      </g>
    );
  }
  const isDesign = variant === 'desk';
  return (
    <g>
      <circle cx={24} cy={-68} r={44} fill={color} opacity={0.17} className={glowClass} />
      <IsoBox x={0} y={0} z={0} w={28} d={22} h={4} color={accent} />
      <IsoBox x={-6} y={0} z={4} w={4.5} d={4.5} h={34} color={isDesign ? color : accent} />
      {isDesign ? (
        <path d="M -4 -38 C 2 -54, 16 -56, 24 -46" stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" />
      ) : (
        <line x1={-4} y1={-38} x2={16} y2={-52} stroke={accent} strokeWidth={4} strokeLinecap="round" />
      )}
      <path d="M 8 -50 L 34 -50 L 42 -76 L 18 -76 Z" fill={color} stroke={shade(color, -0.22)} strokeWidth={1} strokeLinejoin="round" />
      <ellipse cx={25} cy={-50} rx={13} ry={4.2} fill={shade(color, 0.34)} />
      <circle cx={25} cy={-48} r={4.2} fill="#fffbe8" opacity={0.9} />
    </g>
  );
}

/* ───────────────────────── Teppiche ───────────────────────── */

function floorDiamond(halfU: number, halfV: number, z = 1.6): [number, number][] {
  return [isoLocal(-halfU, -halfV, z), isoLocal(halfU, -halfV, z), isoLocal(halfU, halfV, z), isoLocal(-halfU, halfV, z)];
}

function RugGraphic({ variant, color, accent }: { variant: string; color: string; accent: string }) {
  if (variant === 'round') {
    return (
      <g>
        <ellipse cx={0} cy={0} rx={74} ry={33} fill={color} opacity={0.96} />
        <ellipse cx={0} cy={0} rx={62} ry={26} fill="none" stroke={accent} strokeWidth={2.5} opacity={0.65} />
        <ellipse cx={0} cy={0} rx={42} ry={17} fill="none" stroke={shade(color, 0.2)} strokeWidth={1.6} opacity={0.75} />
        <ellipse cx={0} cy={0} rx={22} ry={9} fill={accent} opacity={0.35} />
      </g>
    );
  }
  if (variant === 'fluffy') {
    const bumps = Array.from({ length: 16 }).map((_, i) => {
      const angle = (i / 16) * Math.PI * 2;
      return { cx: Math.cos(angle) * 66, cy: Math.sin(angle) * 29, r: 12 };
    });
    return (
      <g>
        {bumps.map((b, i) => (
          <ellipse key={i} cx={b.cx} cy={b.cy} rx={b.r} ry={b.r * 0.62} fill={shade(color, i % 2 ? 0.05 : 0)} />
        ))}
        <ellipse cx={0} cy={0} rx={72} ry={32} fill={color} />
        <ellipse cx={0} cy={0} rx={52} ry={22} fill={shade(color, 0.08)} opacity={0.8} />
        <ellipse cx={0} cy={0} rx={28} ry={11} fill={accent} opacity={0.32} />
      </g>
    );
  }
  const outer = floorDiamond(68, 42);
  const inner = floorDiamond(58, 34, 1.8);
  const center = floorDiamond(32, 18, 2);
  return (
    <g>
      <polygon points={pts(outer)} fill={color} opacity={0.97} stroke={shade(color, -0.25)} strokeWidth={1} />
      <polygon points={pts(inner)} fill="none" stroke={accent} strokeWidth={2.4} opacity={0.7} />
      {variant === 'pattern' && (
        <g opacity={0.65}>
          <polygon points={pts(floorDiamond(48, 27, 1.9))} fill="none" stroke={shade(color, 0.3)} strokeWidth={1.4} strokeDasharray="5 4" />
          <polygon points={pts(center)} fill={accent} opacity={0.38} />
          <polygon points={pts(floorDiamond(18, 10, 2))} fill="none" stroke={accent} strokeWidth={1.6} />
          <path d={`M ${isoLocal(-52, 0, 2)[0]} ${isoLocal(-52, 0, 2)[1]} L ${isoLocal(-36, 0, 2)[0]} ${isoLocal(-36, 0, 2)[1]} M ${isoLocal(36, 0, 2)[0]} ${isoLocal(36, 0, 2)[1]} L ${isoLocal(52, 0, 2)[0]} ${isoLocal(52, 0, 2)[1]}`} stroke={accent} strokeWidth={2} />
        </g>
      )}
      {variant !== 'pattern' && <polygon points={pts(floorDiamond(42, 24, 1.9))} fill="none" stroke={shade(color, 0.24)} strokeWidth={1.3} opacity={0.6} />}
      {/* Fransen an den kurzen Seiten */}
      {[-1, 1].map((side) =>
        Array.from({ length: 7 }).map((_, i) => {
          const v = -30 + i * 10;
          const [x1, y1] = isoLocal(side * 68, v, 1.7);
          const [x2, y2] = isoLocal(side * 74, v, 1.5);
          return <line key={`${side}-${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={shade(color, 0.3)} strokeWidth={1.5} opacity={0.75} />;
        }),
      )}
    </g>
  );
}

/* ───────────────────────── Dekorationen ───────────────────────── */

function DecorGraphic({ variant, color, accent, animated }: { variant: string; color: string; accent: string; animated: boolean }) {
  switch (variant) {
    case 'clock':
      return (
        <g>
          <ellipse cx={0} cy={2} rx={16} ry={6} fill="rgba(0,0,0,0.2)" />
          <IsoBox x={0} y={0} z={0} w={8} d={6} h={12} color={accent} />
          <circle cx={0} cy={-27} r={19} fill={accent} />
          <circle cx={0} cy={-27} r={14.5} fill={color} />
          {[0, 90, 180, 270].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return <line key={deg} x1={Math.cos(rad) * 11} y1={-27 + Math.sin(rad) * 11} x2={Math.cos(rad) * 12.8} y2={-27 + Math.sin(rad) * 12.8} stroke={accent} strokeWidth={1.6} strokeLinecap="round" />;
          })}
          <line x1={0} y1={-27} x2={0} y2={-37} stroke={shade(accent, -0.2)} strokeWidth={2.2} strokeLinecap="round" />
          <line x1={0} y1={-27} x2={8} y2={-23} stroke={shade(accent, -0.2)} strokeWidth={2.2} strokeLinecap="round" />
          <circle cx={0} cy={-27} r={2.1} fill={shade(accent, -0.3)} />
        </g>
      );
    case 'globe':
      return (
        <g>
          <ellipse cx={0} cy={2} rx={18} ry={7} fill="rgba(0,0,0,0.2)" />
          <IsoBox x={0} y={0} z={0} w={24} d={18} h={4} color={accent} />
          <path d="M -15 -4 C -22 -14, -19 -32, -8 -40" stroke={accent} strokeWidth={3.2} fill="none" strokeLinecap="round" />
          <circle cx={0} cy={-36} r={18} fill={color} />
          <path d="M -8 -46 C -2 -50, 8 -46, 7 -38 C 3 -36, -1 -39, -4 -34 C -8 -36, -7 -41, -12 -42 Z" fill={accent} opacity={0.85} />
          <path d="M 9 -30 C 14 -28, 15 -21, 9 -18 C 5 -21, 5 -27, 9 -30 Z" fill={accent} opacity={0.85} />
          <circle cx={-7} cy={-28} r={3.5} fill={accent} opacity={0.7} />
          <ellipse cx={0} cy={-36} rx={18} ry={18} fill="none" stroke={shade(accent, -0.1)} strokeWidth={1.6} />
          <path d="M -17 -36 C -6 -28, 6 -28, 17 -36" stroke={shade(accent, -0.1)} strokeWidth={1.4} fill="none" opacity={0.7} />
          <path d="M 0 -54 C 10 -44, 10 -28, 0 -18" stroke={shade(color, 0.35)} strokeWidth={1.2} fill="none" opacity={0.55} />
          <circle cx={0} cy={-18} r={2.6} fill={accent} />
        </g>
      );
    case 'mug':
      return (
        <g>
          <ellipse cx={0} cy={2} rx={17} ry={7} fill="rgba(0,0,0,0.2)" />
          <path d="M -13 -26 L 13 -26 L 11 0 C 8 5, -8 5, -11 0 Z" fill={color} stroke={shade(color, -0.25)} strokeWidth={1} />
          <ellipse cx={0} cy={-26} rx={13} ry={5.4} fill={shade(color, 0.3)} />
          <ellipse cx={0} cy={-26} rx={9.4} ry={3.4} fill="#5b3a29" />
          <path d="M 12 -21 C 25 -21, 25 -7, 11 -7" stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" />
          <path d="M -6 -18 L 0 -16 L 6 -18" stroke={accent} strokeWidth={2.6} fill="none" strokeLinecap="round" />
          {animated && (
            <g className="room-float">
              <path d="M -4 -34 C -8 -40, 0 -44, -3 -50 M 5 -34 C 1 -40, 8 -44, 5 -52" stroke="#ffffff" strokeWidth={1.6} fill="none" strokeLinecap="round" opacity={0.3} />
            </g>
          )}
        </g>
      );
    case 'speaker':
      return (
        <g>
          <IsoBox x={0} y={0} z={0} w={22} d={20} h={38} color={color} />
          <circle cx={isoLocal(0, 10.4, 26)[0]} cy={isoLocal(0, 10.4, 26)[1]} r={4.8} fill={shade(color, -0.45)} stroke={accent} strokeWidth={1.4} />
          <circle cx={isoLocal(0, 10.4, 10)[0]} cy={isoLocal(0, 10.4, 10)[1]} r={7.2} fill={shade(color, -0.45)} stroke={accent} strokeWidth={1.6} />
          <circle cx={isoLocal(0, 10.5, 10)[0]} cy={isoLocal(0, 10.5, 10)[1]} r={2.4} fill={accent} opacity={0.7} />
        </g>
      );
    case 'cat':
      return (
        <g className={animated ? 'room-float' : undefined}>
          <ellipse cx={2} cy={2} rx={30} ry={11} fill="rgba(0,0,0,0.22)" />
          <ellipse cx={4} cy={-10} rx={24} ry={13} fill={color} />
          <ellipse cx={-17} cy={-20} rx={11.5} ry={10} fill={shade(color, 0.06)} />
          <polygon points="-26,-28 -23,-40 -17,-31" fill={shade(color, -0.05)} />
          <polygon points="-13,-30 -8,-40 -5,-27" fill={shade(color, -0.05)} />
          <path d="M 24 -10 C 39 -10, 40 2, 28 2" stroke={shade(color, -0.08)} strokeWidth={6} fill="none" strokeLinecap="round" />
          <path d="M -22 -20 q 3 3 6 0 M -15 -20 q 3 3 6 0" stroke={shade(accent, -0.4)} strokeWidth={1.5} fill="none" strokeLinecap="round" />
          <polygon points="-18,-16 -16,-13 -14,-16" fill="#fca5a5" />
          <path d="M -10 -9 q 4 3 8 0" stroke={shade(accent, -0.2)} strokeWidth={1.2} fill="none" opacity={0.6} />
          <ellipse cx={8} cy={-6} rx={14} ry={5} fill={accent} opacity={0.34} />
        </g>
      );
    case 'trophy':
      return (
        <g>
          <ellipse cx={0} cy={2} rx={17} ry={7} fill="rgba(0,0,0,0.22)" />
          <IsoBox x={0} y={0} z={0} w={26} d={20} h={6} color={accent} />
          <IsoBox x={0} y={0} z={6} w={9} d={8} h={10} color={shade(color, 0.1)} />
          <path d="M -15 -40 L 15 -40 L 12 -22 C 8 -15, -8 -15, -12 -22 Z" fill={color} stroke={shade(color, -0.25)} strokeWidth={1} />
          <ellipse cx={0} cy={-40} rx={15} ry={5} fill={shade(color, 0.35)} />
          <path d="M -15 -37 C -28 -38, -27 -25, -11 -24 M 15 -37 C 28 -38, 27 -25, 11 -24" stroke={color} strokeWidth={3.4} fill="none" strokeLinecap="round" />
          <path d="M -4 -32 L -1 -28 L -4 -24 M 4 -32 L 1 -28 L 4 -24" stroke={shade(color, -0.4)} strokeWidth={1.8} fill="none" strokeLinecap="round" />
          <path d="M 12 -46 l 2 4 4 1 -3 3 1 4 -4 -2 -4 2 1 -4 -3 -3 4 -1 Z" fill={color} opacity={0.85} />
        </g>
      );
    case 'succulent':
      return (
        <g>
          <IsoBox x={0} y={0} z={0} w={20} d={20} h={14} color={accent} />
          <IsoBox x={0} y={0} z={14} w={23} d={23} h={3} color={shade(accent, 0.1)} />
          {[-62, -28, 8, 42, 78, 120].map((angle, index) => (
            <ellipse
              key={angle}
              cx={0}
              cy={-26}
              rx={4.4}
              ry={11}
              fill={index % 2 ? color : shade(color, 0.12)}
              transform={`rotate(${angle} 0 -19)`}
            />
          ))}
          <circle cx={0} cy={-20} r={4} fill={shade(color, 0.25)} />
        </g>
      );
    case 'frame':
      return (
        <g>
          <IsoBox x={0} y={0} z={0} w={30} d={6} h={34} color={color} />
          <polygon
            points={pts([
              isoLocal(-10, 3.5, 28),
              isoLocal(10, 3.5, 28),
              isoLocal(10, 3.5, 8),
              isoLocal(-10, 3.5, 8),
            ])}
            fill={shade(color, -0.45)}
          />
          <polygon
            points={pts([
              isoLocal(-9, 4, 12),
              isoLocal(-2, 4, 22),
              isoLocal(2, 4, 16),
              isoLocal(6, 4, 21),
              isoLocal(9, 4, 12),
            ])}
            fill={accent}
            opacity={0.78}
          />
          <circle cx={isoLocal(5, 4, 24)[0]} cy={isoLocal(5, 4, 24)[1]} r={2} fill="#fde68a" />
        </g>
      );
    case 'hourglass':
      return (
        <g>
          <IsoBox x={-11} y={0} z={0} w={4} d={4} h={36} color={accent} />
          <IsoBox x={11} y={0} z={0} w={4} d={4} h={36} color={accent} />
          <IsoBox x={0} y={0} z={0} w={30} d={6} h={4} color={color} />
          <IsoBox x={0} y={0} z={34} w={30} d={6} h={4} color={color} />
          <path d="M -10 -30 L 10 -30 L 2 -18 L 10 -6 L -10 -6 L -2 -18 Z" fill={withAlpha('#dbeafe', 0.35)} stroke="#e2e8f0" strokeWidth={1} />
          <path d="M -7 -30 L 7 -30 L 0 -21 Z" fill={accent} />
          <path d="M -7 -6 L 7 -6 L 0 -13 Z" fill={accent} opacity={0.85} />
          <line x1={0} y1={-19} x2={0} y2={-9} stroke={accent} strokeWidth={1.6} />
        </g>
      );
    case 'pillow':
      return (
        <g>
          <IsoBox x={0} y={0} z={0} w={40} d={28} h={11} color={color} top={shade(color, 0.2)} left={shade(color, -0.16)} />
          <IsoBox x={-12} y={0} z={10.6} w={5} d={29} h={1.4} color={accent} top={accent} />
          <IsoBox x={12} y={0} z={10.6} w={5} d={29} h={1.4} color={accent} top={accent} />
          <circle cx={isoLocal(0, 0, 11.6)[0]} cy={isoLocal(0, 0, 11.6)[1]} r={2} fill={accent} opacity={0.8} />
        </g>
      );
    default:
      return <IsoBox x={0} y={0} z={0} w={26} d={22} h={26} color={color} />;
  }
}

/* ───────────────────────── Haupt-Renderer ───────────────────────── */

export function ItemRenderer({ item, animated = false }: { item: RoomItem; animated?: boolean }) {
  const accent = item.accent ?? shade(item.color, -0.25);
  switch (item.category) {
    case 'desk':
      return <DeskGraphic variant={item.variant} color={item.color} accent={accent} />;
    case 'chair':
      return <ChairGraphic variant={item.variant} color={item.color} accent={accent} animated={animated} />;
    case 'monitor':
      return <MonitorGraphic variant={item.variant} color={item.color} accent={accent} />;
    case 'computer':
      return <ComputerGraphic variant={item.variant} color={item.color} accent={accent} />;
    case 'keyboard':
      return <KeyboardGraphic variant={item.variant} color={item.color} accent={accent} />;
    case 'plant':
      return <PlantGraphic variant={item.variant} color={item.color} accent={accent} animated={animated} />;
    case 'books':
      return <BooksGraphic variant={item.variant} color={item.color} accent={accent} />;
    case 'bookshelf':
      return <BookshelfGraphic variant={item.variant} color={item.color} accent={accent} />;
    case 'lamp':
      return <LampGraphic variant={item.variant} color={item.color} accent={accent} animated={animated} />;
    case 'rug':
      return <RugGraphic variant={item.variant} color={item.color} accent={accent} />;
    case 'decor':
      return <DecorGraphic variant={item.variant} color={item.color} accent={accent} animated={animated} />;
    default:
      return <IsoBox x={0} y={0} z={0} w={30} d={24} h={24} color={item.color} />;
  }
}

/** Kleine Vorschau für Shop/Inventar. */
export function ItemThumbnail({ item, className }: { item: RoomItem; className?: string }) {
  const isFlat = item.category === 'rug';
  const isTall = item.category === 'bookshelf' || item.category === 'lamp' || item.category === 'plant';
  const viewBox = isFlat ? '-90 -55 180 110' : isTall ? '-88 -165 176 185' : '-86 -118 172 132';
  return (
    <svg viewBox={viewBox} className={className} aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      {item.category === 'wall' || item.category === 'floor' ? (
        <g>
          <rect x={-38} y={-38} width={76} height={76} rx={16} fill={item.color} stroke="rgba(0,0,0,0.25)" strokeWidth={2} />
          {item.accent ? <rect x={-26} y={-26} width={52} height={52} rx={10} fill="none" stroke={item.accent} strokeWidth={5} opacity={0.75} /> : null}
        </g>
      ) : item.category === 'poster' ? (
        <g transform="translate(0, 8)">
          <polygon points="-34,24 34,-10 34,-58 -34,-24" fill={shade(item.color, -0.14)} stroke="rgba(0,0,0,0.25)" strokeWidth={2} />
          <polygon points="-25,14 25,-12 25,-48 -25,-22" fill={item.color} />
          <polygon points="-19,8 25,-14 25,-44 -19,-22" fill={item.accent ?? '#818cf8'} opacity={0.7} />
          <circle cx={-4} cy={-22} r={5} fill={item.color} opacity={0.9} />
        </g>
      ) : item.category === 'window' ? (
        <g>
          <polygon points="-36,18 36,-18 36,-54 -36,-18" fill="#7dd3fc" stroke="#cbd5e1" strokeWidth={4} />
          <path d="M -36 -18 L 36 -54" stroke="#cbd5e1" strokeWidth={3} />
          <path d="M -36 18 L -36 -48 M 36 -18 L 36 -74" stroke={item.color} strokeWidth={10} strokeLinecap="round" />
          <circle cx={-22} cy={-4} r={2.5} fill={item.accent ?? '#fbbf24'} />
          <circle cx={16} cy={-28} r={2.5} fill={item.accent ?? '#fbbf24'} />
        </g>
      ) : (
        <g transform={isFlat ? 'translate(0, 6)' : 'translate(0, 12)'}>
          <ellipse cx={0} cy={2} rx={isFlat ? 68 : 46} ry={isFlat ? 24 : 14} fill="rgba(0,0,0,0.16)" />
          <ItemRenderer item={item} animated={false} />
        </g>
      )}
    </svg>
  );
}

/* ───────────────────────── Poster (Wand) ───────────────────────── */

export function WallPosterGraphic({ item, cx, cy }: { item: RoomItem; cx: number; cy: number }) {
  const accent = item.accent ?? '#818cf8';
  const W = 62;
  const H = 78;
  // Wandebene: a läuft entlang der Wand (rechts = schräg nach oben), b nach unten.
  const wp = (a: number, b: number): [number, number] => [a, -0.5 * a + b];
  const quad = (hw: number, hh: number, ox = 0, oy = 0): string =>
    pts([wp(-hw + ox, -hh + oy), wp(hw + ox, -hh + oy), wp(hw + ox, hh + oy), wp(-hw + ox, hh + oy)]);
  const innerW = W * 0.4;
  const innerH = H * 0.4;
  let art: ReactNode;
  switch (item.variant) {
    case 'abstract':
      art = (
        <g>
          <polygon points={quad(innerW, innerH)} fill={shade(item.color, 0.05)} />
          <circle cx={-6} cy={-8} r={12} fill={accent} opacity={0.85} />
          <polygon points={pts([wp(-innerW, innerH), wp(4, innerH), wp(innerW, 8), wp(2, -6)])} fill="#fbbf24" opacity={0.75} />
          <polygon points={pts([wp(4, -innerH), wp(innerW, -innerH), wp(innerW, -6)])} fill="#38bdf8" opacity={0.7} />
        </g>
      );
      break;
    case 'math':
      art = (
        <g>
          <polygon points={quad(innerW, innerH)} fill="#0b1220" />
          <text x={0} y={-12} textAnchor="middle" fontFamily="Georgia, serif" fontSize={21} fill={accent} fontStyle="italic">∑ ∫ π</text>
          <text x={0} y={8} textAnchor="middle" fontFamily="Georgia, serif" fontSize={12} fill={shade(accent, 0.3)} fontStyle="italic">e^{'{iπ}'} + 1 = 0</text>
          <path d={`M -18 18 L 18 0`} stroke={shade(accent, -0.1)} strokeWidth={1.2} opacity={0.7} />
        </g>
      );
      break;
    case 'space':
      art = (
        <g>
          <polygon points={quad(innerW, innerH)} fill="#0f1035" />
          {[[-18, -20], [-6, -24], [12, -22], [20, -10], [-20, -4], [6, -8], [-12, 16], [16, 18]].map(([sx, sy], i) => (
            <circle key={i} cx={sx} cy={sy} r={i % 3 === 0 ? 1.5 : 1} fill="#fef9c3" opacity={0.9} />
          ))}
          <circle cx={4} cy={-2} r={11} fill={accent} />
          <ellipse cx={4} cy={-2} rx={19} ry={5} fill="none" stroke={shade(accent, 0.35)} strokeWidth={2} transform="rotate(-18 4 -2)" />
          <circle cx={-14} cy={-12} r={4} fill="#fb7185" opacity={0.85} />
        </g>
      );
      break;
    case 'motivation':
      art = (
        <g>
          <polygon points={quad(innerW, innerH)} fill={item.color} />
          <text x={0} y={-14} textAnchor="middle" fontFamily="Georgia, serif" fontSize={13} fontWeight="700" fill={accent}>Schritt</text>
          <text x={0} y={0} textAnchor="middle" fontFamily="Georgia, serif" fontSize={13} fontWeight="700" fill={accent}>für</text>
          <text x={0} y={14} textAnchor="middle" fontFamily="Georgia, serif" fontSize={13} fontWeight="700" fill={accent}>Schritt.</text>
          <path d={`M -14 24 L 14 6`} stroke={shade(accent, -0.1)} strokeWidth={1.4} opacity={0.7} />
        </g>
      );
      break;
    default:
      art = (
        <g>
          <polygon points={quad(innerW, innerH)} fill={shade(item.color, 0.08)} />
          <circle cx={12} cy={-18} r={7} fill="#fbbf24" />
          <polygon points={pts([wp(-innerW + 4, innerH - 2), wp(-6, -6), wp(innerW - 2, innerH - 2)])} fill={shade(accent, -0.15)} />
          <polygon points={pts([wp(-innerW + 2, innerH - 2), wp(-14, 6), wp(6, innerH - 2)])} fill={accent} opacity={0.85} />
          <path d={`M -20 -26 L -8 -20 L -14 -30 Z`} stroke={accent} strokeWidth={1.5} fill="none" />
        </g>
      );
  }
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <polygon points={quad(W * 0.44 + 3, H * 0.44 + 3, 4, 5)} fill="rgba(0,0,0,0.22)" />
      <polygon points={quad(W * 0.44, H * 0.44)} fill={shade(item.color, -0.42)} stroke="rgba(0,0,0,0.3)" strokeWidth={1.2} />
      <polygon points={quad(innerW + 2.5, innerH + 2.5)} fill={shade(item.color, -0.15)} />
      {art}
    </g>
  );
}

/* ───────────────────────── Fensterdekoration ───────────────────────── */

export function WindowDecorGraphic({ items, animated = false }: { items: RoomItem[]; animated?: boolean }) {
  return (
    <g>
      {items.map((item) => {
        const color = item.color;
        const accent = item.accent ?? '#fbbf24';
        if (item.variant === 'blinds') {
          const slats: ReactNode[] = [];
          for (let i = 0; i < 9; i += 1) {
            const hTop = WINDOW_H1 - 0.02 - i * 0.07;
            const hBottom = hTop - 0.043;
            slats.push(
              <polygon
                key={i}
                points={pts([
                  windowPoint(WINDOW_T0 + 0.006, hTop),
                  windowPoint(WINDOW_T1 - 0.006, hTop),
                  windowPoint(WINDOW_T1 - 0.006, hBottom),
                  windowPoint(WINDOW_T0 + 0.006, hBottom),
                ].map((p) => [p.x, p.y] as [number, number]))}
                fill={color}
                opacity={0.86}
                stroke={shade(color, -0.25)}
                strokeWidth={0.7}
              />,
            );
          }
          return (
            <g key={item.id}>
              {slats}
              <line
                x1={windowPoint((WINDOW_T0 + WINDOW_T1) / 2, WINDOW_H1 + 0.02).x}
                y1={windowPoint((WINDOW_T0 + WINDOW_T1) / 2, WINDOW_H1 + 0.02).y}
                x2={windowPoint((WINDOW_T0 + WINDOW_T1) / 2, WINDOW_H0 - 0.03).x}
                y2={windowPoint((WINDOW_T0 + WINDOW_T1) / 2, WINDOW_H0 - 0.03).y}
                stroke={accent}
                strokeWidth={1.6}
              />
              <circle cx={windowPoint((WINDOW_T0 + WINDOW_T1) / 2, WINDOW_H0 - 0.04).x} cy={windowPoint((WINDOW_T0 + WINDOW_T1) / 2, WINDOW_H0 - 0.04).y} r={3} fill={accent} />
            </g>
          );
        }
        if (item.variant === 'fairy') {
          const bulbs = Array.from({ length: 8 }).map((_, i) => {
            const t = WINDOW_T0 - 0.03 + ((WINDOW_T1 - WINDOW_T0 + 0.06) * i) / 7;
            const u = i / 7;
            const sag = 0.055 * Math.sin(u * Math.PI);
            return { ...windowPoint(t, WINDOW_H1 + 0.015 - sag), i };
          });
          const wire = bulbs.map((b, i) => `${i === 0 ? 'M' : 'L'} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`).join(' ');
          return (
            <g key={item.id}>
              <path d={wire} stroke={shade(color, -0.35)} strokeWidth={1.6} fill="none" />
              {bulbs.map((b) => (
                <g key={b.i}>
                  <circle cx={b.x} cy={b.y + 3} r={8} fill={color} opacity={0.18} className={animated ? 'room-twinkle' : undefined} style={{ animationDelay: `${b.i * 0.3}s` } as CSSProperties} />
                  <circle cx={b.x} cy={b.y + 3} r={3} fill={shade(color, 0.25)} stroke={shade(color, -0.2)} strokeWidth={0.8} className={animated ? 'room-twinkle' : undefined} style={{ animationDelay: `${b.i * 0.3}s` } as CSSProperties} />
                </g>
              ))}
            </g>
          );
        }
        // Vorhang (basic / linen / velvet)
        return (
          <g key={item.id}>
            {[0, 1].map((side) => {
              const tEdge = side === 0 ? WINDOW_T0 - 0.035 : WINDOW_T1 + 0.035;
              const tInner = side === 0 ? WINDOW_T0 + 0.085 : WINDOW_T1 - 0.085;
              const tOuter = side === 0 ? WINDOW_T0 - 0.035 : WINDOW_T1 + 0.035;
              const hTop = WINDOW_H1 + 0.075;
              const hBottom = WINDOW_H0 - 0.035;
              const corners = [
                windowPoint(tOuter, hTop),
                windowPoint(tInner, hTop),
                windowPoint(side === 0 ? tInner - 0.02 : tInner + 0.02, hBottom),
                windowPoint(side === 0 ? tOuter + 0.01 : tOuter - 0.01, hBottom),
              ];
              const foldLines = [0.33, 0.66].map((f) => {
                const t = tOuter + (tInner - tOuter) * f;
                return { a: windowPoint(t, hTop - 0.01), b: windowPoint(t, hBottom + 0.01) };
              });
              void tEdge;
              return (
                <g key={side}>
                  <polygon points={pts(corners.map((p) => [p.x, p.y] as [number, number]))} fill={color} opacity={0.94} stroke={shade(color, -0.28)} strokeWidth={0.9} />
                  {foldLines.map((line, i) => (
                    <line key={i} x1={line.a.x} y1={line.a.y} x2={line.b.x} y2={line.b.y} stroke={shade(color, -0.28)} strokeWidth={1.3} opacity={0.65} />
                  ))}
                </g>
              );
            })}
            <line
              x1={windowPoint(WINDOW_T0 - 0.06, WINDOW_H1 + 0.085).x}
              y1={windowPoint(WINDOW_T0 - 0.06, WINDOW_H1 + 0.085).y}
              x2={windowPoint(WINDOW_T1 + 0.06, WINDOW_H1 + 0.085).x}
              y2={windowPoint(WINDOW_T1 + 0.06, WINDOW_H1 + 0.085).y}
              stroke={shade(accent, -0.1)}
              strokeWidth={3.2}
              strokeLinecap="round"
            />
            <circle cx={windowPoint(WINDOW_T0 - 0.07, WINDOW_H1 + 0.085).x} cy={windowPoint(WINDOW_T0 - 0.07, WINDOW_H1 + 0.085).y} r={4} fill={accent} />
            <circle cx={windowPoint(WINDOW_T1 + 0.07, WINDOW_H1 + 0.085).x} cy={windowPoint(WINDOW_T1 + 0.07, WINDOW_H1 + 0.085).y} r={4} fill={accent} />
          </g>
        );
      })}
    </g>
  );
}
