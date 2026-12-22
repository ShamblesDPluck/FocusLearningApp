import type { CSSProperties } from 'react';
import { resolveBackgroundUrl } from '@/lib/theme';
import { cn } from '@/lib/utils';
import './focus.css';

export type FocusEnvironmentId =
  | 'minimal-dark'
  | 'cozy-room'
  | 'rainy-city'
  | 'library'
  | 'mountain-cabin'
  | 'japan-night'
  | 'sunset'
  | 'space'
  | 'custom';

export interface FocusEnvironmentDef {
  id: FocusEnvironmentId;
  name: string;
  tagline: string;
  swatch: string;
}

export const FOCUS_ENVIRONMENTS: FocusEnvironmentDef[] = [
  { id: 'minimal-dark', name: 'Minimalistisch dunkel', tagline: 'Ruhiger dunkler Raum mit weichem Lichtschein', swatch: 'radial-gradient(circle at 72% 22%, #384078 0%, #111420 45%, #06080d 100%)' },
  { id: 'cozy-room', name: 'Gemütliches Lernzimmer', tagline: 'Warmes Lampenlicht, Bücher und Nachtfenster', swatch: 'linear-gradient(140deg, #2c1f16 0%, #110e0e 58%, #e0a05a 140%)' },
  { id: 'rainy-city', name: 'Regnerische Großstadt', tagline: 'Skyline, Regentropfen und Lichtspiegelungen', swatch: 'linear-gradient(155deg, #0c1c3d 0%, #060b17 58%, #38bdf8 145%)' },
  { id: 'library', name: 'Bibliothek', tagline: 'Hohe Regale und warmes Leselicht', swatch: 'linear-gradient(135deg, #2c1e12 0%, #0d0a08 60%, #d6a05c 145%)' },
  { id: 'mountain-cabin', name: 'Berghütte', tagline: 'Sternenhimmel, Berge und eine Hütte im Schnee', swatch: 'linear-gradient(160deg, #0c1e3a 0%, #0a1322 55%, #f3b64d 135%)' },
  { id: 'japan-night', name: 'Japanische Stadt bei Nacht', tagline: 'Mond, Torii und sanft fallende Blüten', swatch: 'linear-gradient(150deg, #24113c 0%, #321233 55%, #f6a5b6 140%)' },
  { id: 'sunset', name: 'Sonnenuntergang', tagline: 'Warmer Himmel über fernen Hügeln', swatch: 'linear-gradient(165deg, #2b1b4d 0%, #b54e5a 52%, #fbbf24 100%)' },
  { id: 'space', name: 'Weltraum', tagline: 'Stiller Blick auf einen fernen Planeten', swatch: 'radial-gradient(circle at 70% 36%, #5850d8 0%, #151a4d 35%, #03040a 75%)' },
  { id: 'custom', name: 'Eigenes Hintergrundbild', tagline: 'Dein Bild aus den Erscheinungs-Einstellungen', swatch: 'linear-gradient(135deg, #181c28 0%, #0a0c12 100%)' },
];

export function isFocusEnvironmentId(value: string): value is FocusEnvironmentId {
  return FOCUS_ENVIRONMENTS.some((env) => env.id === value);
}

export function environmentName(value: string): string {
  return FOCUS_ENVIRONMENTS.find((env) => env.id === value)?.name ?? 'Minimalistisch dunkel';
}

const STARS = Array.from({ length: 86 }, (_, i) => ({
  x: (i * 37 + 11) % 100,
  y: (i * 53 + 7) % 58,
  r: 0.6 + ((i * 13) % 10) / 9,
  o: 0.3 + ((i * 7) % 9) / 14,
  delay: ((i * 5) % 13) * 0.45,
  duration: 3.2 + ((i * 3) % 8) * 0.5,
}));

const RAIN = Array.from({ length: 54 }, (_, i) => ({
  left: (i * 19 + 3) % 100,
  delay: ((i * 0.37) % 2.4).toFixed(2),
  duration: (0.95 + (i % 5) * 0.16).toFixed(2),
  height: 44 + (i % 4) * 18,
  opacity: 0.18 + ((i * 7) % 10) * 0.035,
}));

const PETALS = Array.from({ length: 16 }, (_, i) => ({
  left: (i * 23 + 5) % 96,
  delay: ((i * 0.83) % 9).toFixed(2),
  duration: (9 + (i % 5) * 2.2).toFixed(2),
  size: 5 + (i % 4) * 2,
  drift: (i % 2 === 0 ? 1 : -1) * (20 + (i % 3) * 25),
}));

const MOTES = Array.from({ length: 16 }, (_, i) => ({
  left: 8 + ((i * 29) % 84),
  top: 28 + ((i * 19) % 58),
  delay: ((i * 1.3) % 8).toFixed(2),
  duration: (8 + (i % 4) * 2.5).toFixed(2),
  size: 2 + (i % 3),
}));

function Stars({ count = 70, maxY = 58 }: { count?: number; maxY?: number }) {
  return (
    <g>
      {STARS.slice(0, count).map((star, index) => (
        <circle
          key={index}
          cx={(star.x / 100) * 1600}
          cy={(star.y / Math.max(1, maxY)) * 520}
          r={star.r}
          fill="#e8efff"
          opacity={star.o}
          className="env-twinkle"
          style={{ animationDelay: `${star.delay}s`, animationDuration: `${star.duration}s` }}
        />
      ))}
    </g>
  );
}

function RainOverlay({ opacity = 1 }: { opacity?: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ opacity }}>
      {RAIN.map((drop, index) => (
        <span
          key={index}
          className="env-rain-line"
          style={{
            left: `${drop.left}%`,
            height: `${drop.height}px`,
            opacity: drop.opacity,
            animationDelay: `${drop.delay}s`,
            animationDuration: `${drop.duration}s`,
          }}
        />
      ))}
    </div>
  );
}

function Motes() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {MOTES.map((mote, index) => (
        <span
          key={index}
          className="env-mote"
          style={{
            left: `${mote.left}%`,
            top: `${mote.top}%`,
            width: `${mote.size}px`,
            height: `${mote.size}px`,
            animationDelay: `${mote.delay}s`,
            animationDuration: `${mote.duration}s`,
          }}
        />
      ))}
    </div>
  );
}

function MinimalDark() {
  return (
    <>
      <div className="absolute inset-0 bg-[#06080d]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_74%_16%,rgba(105,116,224,0.30),transparent_52%),radial-gradient(ellipse_at_14%_88%,rgba(40,120,170,0.16),transparent_50%)]" />
      <div className="env-grid absolute inset-0 opacity-40" />
      <div className="env-float absolute -right-24 top-[-12%] h-[430px] w-[430px] rounded-full bg-[#6f7cf0]/12 blur-[110px]" />
      <div className="absolute bottom-[-18%] left-[22%] h-[360px] w-[560px] rounded-full bg-[#2e4c7a]/10 blur-[100px]" />
    </>
  );
}

function CozyRoom() {
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="cozy-room-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2a1d15" />
          <stop offset="0.5" stopColor="#151112" />
          <stop offset="1" stopColor="#090b11" />
        </linearGradient>
        <linearGradient id="cozy-window" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#0b1730" />
          <stop offset="0.65" stopColor="#18284a" />
          <stop offset="1" stopColor="#263a5b" />
        </linearGradient>
        <radialGradient id="cozy-lamp-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffc777" stopOpacity="0.72" />
          <stop offset="0.45" stopColor="#f59e4b" stopOpacity="0.24" />
          <stop offset="1" stopColor="#f59e4b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cozy-curtain" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#593a2b" />
          <stop offset="1" stopColor="#2a1a14" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#cozy-room-bg)" />
      <rect y="675" width="1600" height="225" fill="#0b0908" />
      <rect y="675" width="1600" height="5" fill="#3e2d21" opacity="0.65" />
      {/* Fenster */}
      <rect x="170" y="96" width="360" height="440" rx="10" fill="url(#cozy-window)" stroke="#3e2e22" strokeWidth="16" />
      <rect x="344" y="104" width="12" height="424" fill="#3e2e22" />
      <rect x="178" y="308" width="344" height="12" fill="#3e2e22" />
      <circle cx="448" cy="196" r="34" fill="#f7e8bd" opacity="0.92" />
      <circle cx="436" cy="186" r="7" fill="#e4d4a7" opacity="0.45" />
      <g fill="#e8efff">
        <circle cx="232" cy="168" r="1.8" opacity="0.85" />
        <circle cx="290" cy="142" r="1.4" opacity="0.7" />
        <circle cx="404" cy="260" r="1.7" opacity="0.8" />
        <circle cx="256" cy="392" r="1.5" opacity="0.55" />
        <circle cx="462" cy="362" r="1.4" opacity="0.65" />
        <circle cx="210" cy="248" r="1.2" opacity="0.6" />
      </g>
      <polygon points="190,520 510,520 560,570 140,570" fill="#3b2a1f" opacity="0.9" />
      <rect x="140" y="556" width="430" height="22" rx="5" fill="#4b3627" />
      <path d="M118 84 C166 150 138 310 156 536 L236 536 C214 360 218 190 196 84 Z" fill="url(#cozy-curtain)" opacity="0.92" />
      <path d="M584 84 C540 160 566 340 540 536 L462 536 C488 350 486 190 506 84 Z" fill="url(#cozy-curtain)" opacity="0.92" />
      {/* Bücherregal rechts */}
      <rect x="1080" y="210" width="410" height="465" rx="8" fill="#1b1410" stroke="#32251b" strokeWidth="8" />
      {[326, 438, 550, 662].map((y) => (
        <rect key={y} x="1088" y={y} width="394" height="9" fill="#3c2b20" />
      ))}
      {[0, 1, 2, 3].map((row) => (
        <g key={row}>
          {Array.from({ length: 13 }, (_, i) => {
            const colors = ['#6c4a38', '#4e5f68', '#7a5b3a', '#51405a', '#8a6a4e', '#3e5a52', '#7c4b43', '#5a6478'];
            const h = 72 + ((i * 7 + row * 11) % 28);
            const w = 15 + ((i * 5 + row) % 9);
            const x = 1102 + i * 28 + ((i * 3) % 4);
            const y = 326 + row * 112 - h;
            return <rect key={i} x={x} y={y} width={w} height={h} rx="2" fill={colors[(i + row * 3) % colors.length]} opacity="0.9" />;
          })}
          <rect x="1280" y={326 + row * 112 - 12} width="42" height="12" fill="#2a1f18" opacity="0.8" />
        </g>
      ))}
      <rect x="1310" y="238" width="52" height="62" rx="5" fill="#2d241c" />
      <path d="M1346 300 C1328 268 1324 252 1318 226" stroke="#4d7a5f" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M1336 278 C1312 276 1304 260 1302 248 C1320 250 1330 260 1336 278 Z" fill="#4f7d60" />
      <path d="M1342 262 C1360 252 1366 240 1368 226 C1352 232 1344 244 1342 262 Z" fill="#5b8c6a" />
      {/* Schreibtisch + Lampe */}
      <rect x="790" y="676" width="440" height="20" rx="5" fill="#3d2c20" />
      <rect x="818" y="696" width="16" height="150" fill="#241a14" />
      <rect x="1176" y="696" width="16" height="150" fill="#241a14" />
      <ellipse cx="1130" cy="560" rx="330" ry="260" fill="url(#cozy-lamp-glow)" className="env-static-keep" />
      <rect x="1172" y="560" width="9" height="118" rx="4" fill="#8a6c4c" />
      <ellipse cx="1176" cy="682" rx="34" ry="8" fill="#9a7751" />
      <path d="M1134 562 C1132 520 1166 498 1204 512 C1236 524 1242 548 1208 560 Z" fill="#3d2d20" />
      <ellipse cx="1176" cy="562" rx="38" ry="9" fill="#ffd08a" opacity="0.92" />
      <rect x="1120" y="600" width="70" height="14" rx="3" fill="#c08a4f" opacity="0.8" />
      <rect x="1124" y="614" width="62" height="7" rx="2" fill="#8f6a45" opacity="0.8" />
      <rect x="870" y="640" width="96" height="36" rx="4" fill="#2a303c" />
      <rect x="878" y="646" width="80" height="24" rx="2" fill="#7aa2c4" opacity="0.28" />
      {/* Sessel */}
      <path d="M300 900 L300 700 C300 640 360 610 440 610 C530 610 590 648 590 710 L590 900 Z" fill="#2a2028" />
      <path d="M330 900 L330 730 C330 690 376 668 438 668 C506 668 552 694 552 736 L552 900 Z" fill="#392a31" />
      <rect x="342" y="744" width="58" height="80" rx="18" fill="#4b3740" opacity="0.7" />
      {/* Pflanze */}
      <path d="M700 880 L720 780 L804 780 L824 880 Z" fill="#3a2a21" />
      <g fill="#3d6c54">
        <ellipse cx="752" cy="724" rx="24" ry="58" transform="rotate(-24 752 724)" />
        <ellipse cx="790" cy="742" rx="20" ry="52" transform="rotate(28 790 742)" />
        <ellipse cx="762" cy="690" rx="17" ry="48" transform="rotate(4 762 690)" fill="#4b7d61" />
      </g>
    </svg>
  );
}

function RainyCity() {
  const buildings = [
    { x: 0, w: 120, h: 360, c: '#0c1930' },
    { x: 104, w: 86, h: 470, c: '#0b1730' },
    { x: 178, w: 134, h: 300, c: '#0e1b36' },
    { x: 292, w: 96, h: 420, c: '#0b162c' },
    { x: 378, w: 150, h: 350, c: '#0c1932' },
    { x: 512, w: 100, h: 510, c: '#081327' },
    { x: 600, w: 128, h: 390, c: '#0d1a34' },
    { x: 714, w: 90, h: 300, c: '#0a152b' },
    { x: 792, w: 150, h: 450, c: '#0a1730' },
    { x: 930, w: 112, h: 340, c: '#0c1933' },
    { x: 1030, w: 140, h: 520, c: '#081428' },
    { x: 1156, w: 100, h: 380, c: '#0c1a34' },
    { x: 1248, w: 160, h: 430, c: '#0a1731' },
    { x: 1396, w: 120, h: 330, c: '#0c1a35' },
    { x: 1500, w: 100, h: 460, c: '#08142a' },
  ];
  const windows: { x: number; y: number; c: string; o: number }[] = [];
  buildings.forEach((b, bi) => {
    const cols = Math.floor((b.w - 20) / 22);
    const rows = Math.floor((b.h - 30) / 30);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const seed = bi * 31 + r * 17 + c * 7;
        if (seed % 5 === 0 || seed % 7 === 0) {
          windows.push({
            x: b.x + 14 + c * 22,
            y: 760 - b.h + 26 + r * 30,
            c: seed % 3 === 0 ? '#ffd58a' : seed % 4 === 0 ? '#9bd8ff' : '#ffe6b0',
            o: 0.35 + ((seed % 6) / 10),
          });
        }
      }
    }
  });
  return (
    <>
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="city-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#050a18" />
            <stop offset="0.55" stopColor="#0c1a36" />
            <stop offset="1" stopColor="#142746" />
          </linearGradient>
          <linearGradient id="city-street" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0a1325" />
            <stop offset="1" stopColor="#03060d" />
          </linearGradient>
          <radialGradient id="city-haze" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#4c6ea8" stopOpacity="0.36" />
            <stop offset="1" stopColor="#4c6ea8" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1600" height="900" fill="url(#city-sky)" />
        <ellipse cx="800" cy="660" rx="720" ry="280" fill="url(#city-haze)" />
        <Stars count={34} maxY={38} />
        {buildings.map((b, i) => (
          <rect key={i} x={b.x} y={760 - b.h} width={b.w} height={b.h} fill={b.c} />
        ))}
        {windows.map((w, i) => (
          <rect key={i} x={w.x} y={w.y} width="9" height="14" rx="1" fill={w.c} opacity={w.o} />
        ))}
        <rect y="760" width="1600" height="140" fill="url(#city-street)" />
        {buildings.slice(0, 8).map((b, i) => (
          <rect
            key={`ref-${i}`}
            x={b.x + b.w * 0.2}
            y="766"
            width={b.w * 0.55}
            height={70 + (i % 3) * 22}
            fill={i % 2 === 0 ? '#f6b96b' : '#6fb7e8'}
            opacity="0.08"
          />
        ))}
        <g className="env-bokeh">
          <circle cx="240" cy="700" r="46" fill="#ffbf75" opacity="0.10" />
          <circle cx="640" cy="680" r="30" fill="#7dd3fc" opacity="0.10" />
          <circle cx="1010" cy="712" r="54" fill="#ffb86b" opacity="0.09" />
          <circle cx="1360" cy="690" r="38" fill="#c4b5fd" opacity="0.10" />
        </g>
      </svg>
      <RainOverlay opacity={0.85} />
    </>
  );
}

function LibraryScene() {
  const bookshelfRows = [170, 280, 390, 500, 610, 720];
  const palette = ['#6b4a36', '#4c5e66', '#7a5938', '#52425c', '#876547', '#3e5b51', '#74453e', '#586173', '#8c6f4f'];
  return (
    <>
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="lib-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#261a11" />
            <stop offset="0.5" stopColor="#120e0b" />
            <stop offset="1" stopColor="#080706" />
          </linearGradient>
          <linearGradient id="lib-window" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0a1731" />
            <stop offset="1" stopColor="#1d335b" />
          </linearGradient>
          <radialGradient id="lib-lamp" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ffd692" stopOpacity="0.75" />
            <stop offset="0.4" stopColor="#e5a75d" stopOpacity="0.22" />
            <stop offset="1" stopColor="#e5a75d" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1600" height="900" fill="url(#lib-bg)" />
        {/* Seitliche Regale */}
        {[0, 1].map((side) => (
          <g key={side} transform={side === 0 ? 'translate(0,0)' : 'translate(1600,0) scale(-1,1)'}>
            <rect x="0" y="80" width="370" height="760" fill="#1a120d" />
            <rect x="356" y="80" width="16" height="760" fill="#35251a" />
            {bookshelfRows.map((y, row) => (
              <g key={y}>
                <rect x="12" y={y} width="340" height="10" fill="#3b291d" />
                {Array.from({ length: 12 }, (_, i) => {
                  const h = 66 + ((i * 9 + row * 13) % 30);
                  const w = 16 + ((i * 3 + row) % 10);
                  return (
                    <rect
                      key={i}
                      x={24 + i * 27 + ((i * 5) % 4)}
                      y={y + 100 - h}
                      width={w}
                      height={h}
                      rx="2"
                      fill={palette[(i + row * 2 + (side ? 3 : 0)) % palette.length]}
                      opacity="0.9"
                    />
                  );
                })}
              </g>
            ))}
          </g>
        ))}
        {/* Bogfenster */}
        <path d="M640 520 L640 290 C640 170 960 170 960 290 L960 520 Z" fill="url(#lib-window)" stroke="#3b2a1d" strokeWidth="14" />
        <rect x="794" y="210" width="10" height="310" fill="#3b2a1d" />
        <rect x="648" y="380" width="304" height="10" fill="#3b2a1d" />
        <circle cx="890" cy="290" r="30" fill="#f6e9c1" opacity="0.88" />
        <g fill="#e8efff">
          <circle cx="700" cy="280" r="1.8" opacity="0.7" />
          <circle cx="760" cy="330" r="1.4" opacity="0.6" />
          <circle cx="858" cy="252" r="1.5" opacity="0.7" />
          <circle cx="720" cy="430" r="1.5" opacity="0.5" />
        </g>
        <rect x="620" y="520" width="360" height="20" rx="5" fill="#3b2a1d" />
        {/* Hängelampe */}
        <rect x="797" y="0" width="6" height="180" fill="#2e2219" />
        <path d="M752 214 C752 182 798 164 838 182 C862 194 862 208 842 214 Z" fill="#2c2018" />
        <ellipse cx="800" cy="216" rx="40" ry="9" fill="#ffd48a" opacity="0.95" />
        <ellipse cx="800" cy="420" rx="420" ry="300" fill="url(#lib-lamp)" />
        {/* Lesetisch */}
        <rect x="500" y="690" width="600" height="22" rx="6" fill="#33241a" />
        <rect x="556" y="712" width="18" height="150" fill="#211710" />
        <rect x="1026" y="712" width="18" height="150" fill="#211710" />
        <path d="M728 690 L780 660 L832 690 Z" fill="#4a3a2a" opacity="0" />
        <rect x="704" y="662" width="110" height="28" rx="4" fill="#5a4632" />
        <rect x="712" y="640" width="98" height="22" rx="4" fill="#74604a" />
        <rect x="860" y="652" width="80" height="38" rx="4" fill="#2e3847" />
        <rect x="868" y="658" width="64" height="26" rx="2" fill="#8ab3d4" opacity="0.25" />
        <rect y="862" width="1600" height="38" fill="#070605" />
        <ellipse cx="800" cy="858" rx="440" ry="46" fill="#3a1f20" opacity="0.55" />
      </svg>
      <Motes />
    </>
  );
}

function MountainCabin() {
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="cabin-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#061021" />
          <stop offset="0.55" stopColor="#0f223d" />
          <stop offset="1" stopColor="#213a58" />
        </linearGradient>
        <radialGradient id="cabin-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffcb7a" stopOpacity="0.8" />
          <stop offset="0.5" stopColor="#f3a54a" stopOpacity="0.2" />
          <stop offset="1" stopColor="#f3a54a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cabin-peak" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dbe7f7" />
          <stop offset="1" stopColor="#314967" />
        </linearGradient>
        <linearGradient id="cabin-snow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#415a78" />
          <stop offset="1" stopColor="#182a42" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#cabin-sky)" />
      <Stars count={80} maxY={52} />
      <circle cx="330" cy="170" r="46" fill="#f6edd2" opacity="0.92" />
      <circle cx="316" cy="160" r="10" fill="#e1d6b7" opacity="0.4" />
      <circle cx="346" cy="188" r="6" fill="#e1d6b7" opacity="0.35" />
      {/* ferne Berge */}
      <polygon points="0,560 230,300 420,470 610,260 830,520 1040,320 1280,500 1470,360 1600,470 1600,900 0,900" fill="#132238" opacity="0.9" />
      <polygon points="530,365 610,260 690,365 640,350 610,390 580,350" fill="url(#cabin-peak)" opacity="0.85" />
      <polygon points="1180,400 1280,270 1380,400 1320,385 1280,420 1240,385" fill="url(#cabin-peak)" opacity="0.7" />
      {/* vordere Berge */}
      <polygon points="0,650 190,470 390,620 520,500 760,690 930,540 1120,660 1330,470 1600,640 1600,900 0,900" fill="#0d1a2c" />
      <polygon points="190,470 390,620 300,640 210,560" fill="#1d3350" opacity="0.6" />
      <polygon points="1330,470 1600,640 1480,680 1350,560" fill="#1d3350" opacity="0.55" />
      {/* Schneefläche */}
      <path d="M0 710 C280 650 520 700 820 675 C1080 655 1350 690 1600 665 L1600 900 L0 900 Z" fill="url(#cabin-snow)" />
      {/* Hütte */}
      <ellipse cx="980" cy="690" rx="300" ry="170" fill="url(#cabin-glow)" />
      <rect x="890" y="600" width="180" height="112" fill="#1b130e" />
      <polygon points="860,606 980,520 1100,606" fill="#2b1e16" />
      <polygon points="860,606 980,520 996,534 884,612" fill="#403026" opacity="0.85" />
      <rect x="1028" y="530" width="24" height="58" fill="#231913" />
      <circle cx="1040" cy="514" r="14" fill="#cbd5e1" opacity="0.14" className="env-smoke" />
      <circle cx="1050" cy="486" r="20" fill="#cbd5e1" opacity="0.1" className="env-smoke env-delay-1" />
      <rect x="928" y="636" width="44" height="48" rx="3" fill="#ffd489" />
      <rect x="950" y="636" width="4" height="48" fill="#6b4a2a" />
      <rect x="928" y="658" width="44" height="4" fill="#6b4a2a" />
      <rect x="1004" y="648" width="36" height="64" rx="2" fill="#38261a" />
      <rect x="930" y="632" width="40" height="5" fill="#4e3826" />
      {/* Schnee auf Dach */}
      <path d="M864 602 L980 522 L1096 602 L1080 610 L980 540 L880 610 Z" fill="#e2ebf7" opacity="0.82" />
      {/* Tannen */}
      {[180, 310, 470, 1260, 1400, 1520, 700].map((x, i) => {
        const s = 0.75 + (i % 3) * 0.22;
        return (
          <g key={x} transform={`translate(${x}, ${760 - i * 8}) scale(${s})`}>
            <rect x="-5" y="0" width="10" height="60" fill="#131a20" />
            <polygon points="0,-150 -48,-48 48,-48" fill="#0b1c1c" />
            <polygon points="0,-108 -60,10 60,10" fill="#0b1c1c" />
            <polygon points="0,-92 -34,-22 0,-40 34,-22" fill="#dbe7f5" opacity="0.55" />
          </g>
        );
      })}
    </svg>
  );
}

function JapanNight() {
  return (
    <>
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="japan-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#130a26" />
            <stop offset="0.5" stopColor="#2b123c" />
            <stop offset="1" stopColor="#4a1d40" />
          </linearGradient>
          <radialGradient id="japan-moon-glow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ffe4ba" stopOpacity="0.42" />
            <stop offset="1" stopColor="#ffe4ba" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="japan-hill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1c1030" />
            <stop offset="1" stopColor="#090614" />
          </linearGradient>
        </defs>
        <rect width="1600" height="900" fill="url(#japan-sky)" />
        <Stars count={56} maxY={48} />
        <circle cx="1120" cy="220" r="150" fill="url(#japan-moon-glow)" />
        <circle cx="1120" cy="220" r="76" fill="#ffe8c4" />
        <circle cx="1096" cy="200" r="13" fill="#ecd5ae" opacity="0.45" />
        <circle cx="1142" cy="242" r="9" fill="#ecd5ae" opacity="0.35" />
        <circle cx="1128" cy="186" r="5" fill="#ecd5ae" opacity="0.3" />
        {/* ferne Berge */}
        <path d="M0 590 C180 500 300 540 450 470 C600 400 720 520 880 470 C1040 420 1180 520 1330 470 C1450 430 1530 480 1600 450 L1600 900 L0 900 Z" fill="#1d1133" opacity="0.9" />
        <path d="M0 660 C240 570 420 640 640 580 C840 526 1040 620 1240 560 C1420 506 1520 560 1600 540 L1600 900 L0 900 Z" fill="url(#japan-hill)" />
        {/* Pagode */}
        <g transform="translate(980, 360)">
          {[0, 1, 2, 3, 4].map((i) => {
            const w = 180 - i * 26;
            const y = 150 - i * 78;
            return (
              <g key={i}>
                <path d={`M${-w / 2 - 24} ${y + 14} Q ${-w / 4} ${y - 4} 0 ${y - 22} Q ${w / 4} ${y - 4} ${w / 2 + 24} ${y + 14} L ${w / 2 - 6} ${y + 24} L ${-w / 2 + 6} ${y + 24} Z`} fill="#140d22" />
                <rect x={-w / 2 + 20} y={y + 24} width={w - 40} height="54" fill="#1c122d" />
                <rect x={-12} y={y + 38} width="24" height="26" rx="2" fill="#ffca7a" opacity="0.8" />
              </g>
            );
          })}
          <rect x="-3" y="-300" width="6" height="90" fill="#140d22" />
        </g>
        {/* Torii */}
        <g transform="translate(330, 0)">
          <rect x="60" y="390" width="34" height="360" fill="#5c1329" />
          <rect x="310" y="390" width="34" height="360" fill="#5c1329" />
          <path d="M0 380 Q 200 352 404 380 L404 414 Q 200 386 0 414 Z" fill="#721a34" />
          <rect x="30" y="446" width="344" height="28" rx="4" fill="#61162c" />
          <rect x="186" y="400" width="30" height="66" fill="#7c1d38" />
          <rect x="0" y="370" width="404" height="14" rx="7" fill="#140d22" opacity="0.65" />
        </g>
        {/* Lampions */}
        {[130, 760, 1420].map((x, i) => (
          <g key={x}>
            <rect x={x} y={i === 1 ? 70 : 40} width="2" height="70" fill="#2a1634" opacity="0.7" />
            <ellipse cx={x + 1} cy={i === 1 ? 160 : 130} rx="19" ry="25" fill="#ffb36b" opacity="0.85" />
            <ellipse cx={x + 1} cy={i === 1 ? 160 : 130} rx="40" ry="46" fill="#ffb36b" opacity="0.14" />
          </g>
        ))}
        {/* Kirschzweig */}
        <path d="M0 90 C130 120 230 180 360 190 C300 210 220 200 140 160 C80 130 30 110 0 120 Z" fill="#1b1024" />
        <path d="M220 166 C290 240 340 260 420 280" stroke="#1b1024" strokeWidth="9" fill="none" strokeLinecap="round" />
        <g fill="#f7b4c8" opacity="0.85">
          {[[120, 130, 10], [170, 150, 8], [240, 150, 11], [300, 190, 9], [350, 204, 8], [400, 270, 10], [330, 268, 8], [260, 220, 7], [70, 110, 7], [450, 286, 7]].map(([cx, cy, r], i) => (
            <circle key={i} cx={cx} cy={cy} r={r} />
          ))}
        </g>
      </svg>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {PETALS.map((petal, index) => (
          <span
            key={index}
            className="env-petal"
            style={
              {
                left: `${petal.left}%`,
                width: `${petal.size}px`,
                height: `${petal.size * 0.72}px`,
                animationDelay: `${petal.delay}s`,
                animationDuration: `${petal.duration}s`,
                '--petal-drift': `${petal.drift}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </>
  );
}

function Sunset() {
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="sunset-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#221a4a" />
          <stop offset="0.35" stopColor="#733168" />
          <stop offset="0.62" stopColor="#d55d5a" />
          <stop offset="0.82" stopColor="#f59a58" />
          <stop offset="1" stopColor="#fbd38d" />
        </linearGradient>
        <radialGradient id="sunset-sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff2c4" />
          <stop offset="0.55" stopColor="#ffd27a" />
          <stop offset="1" stopColor="#ffb35c" stopOpacity="0.1" />
        </radialGradient>
        <linearGradient id="sunset-hill1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a335f" />
          <stop offset="1" stopColor="#2a1a3b" />
        </linearGradient>
        <linearGradient id="sunset-hill2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f1d42" />
          <stop offset="1" stopColor="#120c20" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sunset-sky)" />
      <circle cx="1080" cy="560" r="250" fill="url(#sunset-sun)" opacity="0.5" />
      <circle cx="1080" cy="560" r="96" fill="url(#sunset-sun)" />
      <g className="env-cloud">
        <ellipse cx="360" cy="250" rx="190" ry="24" fill="#f7a8a8" opacity="0.24" />
        <ellipse cx="520" cy="300" rx="150" ry="18" fill="#ffc08f" opacity="0.22" />
        <ellipse cx="1230" cy="230" rx="220" ry="26" fill="#f2a0b4" opacity="0.2" />
        <ellipse cx="900" cy="360" rx="140" ry="16" fill="#ffd3a1" opacity="0.2" />
        <ellipse cx="180" cy="390" rx="170" ry="20" fill="#e88fa3" opacity="0.16" />
      </g>
      <g stroke="#2a183f" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.7">
        <path d="M530 240 q 18 -18 36 0 q 18 -18 36 0" />
        <path d="M640 290 q 14 -14 28 0 q 14 -14 28 0" />
        <path d="M460 320 q 12 -12 24 0 q 12 -12 24 0" />
      </g>
      <path d="M0 690 C180 610 360 610 560 670 C720 718 900 640 1080 660 C1260 680 1440 600 1600 640 L1600 900 L0 900 Z" fill="url(#sunset-hill1)" opacity="0.9" />
      <path d="M0 760 C240 680 430 740 640 720 C840 700 1000 770 1200 730 C1380 694 1500 730 1600 710 L1600 900 L0 900 Z" fill="url(#sunset-hill2)" />
      <path d="M0 830 C300 790 620 830 900 808 C1180 786 1420 826 1600 800 L1600 900 L0 900 Z" fill="#0d0918" />
      <g fill="#0e0a1b">
        <path d="M300 760 l 16 -54 l 16 54 z" />
        <path d="M280 740 l 14 -44 l 14 44 z" opacity="0.8" />
        <path d="M1310 742 l 18 -60 l 18 60 z" />
        <path d="M1290 724 l 14 -42 l 14 42 z" opacity="0.8" />
      </g>
    </svg>
  );
}

function SpaceScene() {
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="space-nebula1" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#6366f1" stopOpacity="0.4" />
          <stop offset="0.5" stopColor="#3730a3" stopOpacity="0.14" />
          <stop offset="1" stopColor="#3730a3" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="space-nebula2" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#0ea5e9" stopOpacity="0.24" />
          <stop offset="1" stopColor="#0ea5e9" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="space-nebula3" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#c084fc" stopOpacity="0.22" />
          <stop offset="1" stopColor="#c084fc" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="space-planet" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#7c8ff5" />
          <stop offset="0.45" stopColor="#3b4ba8" />
          <stop offset="0.8" stopColor="#161d4d" />
          <stop offset="1" stopColor="#070a20" />
        </radialGradient>
        <linearGradient id="space-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9fb3ff" stopOpacity="0.8" />
          <stop offset="1" stopColor="#6d7fe0" stopOpacity="0.15" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="#02030a" />
      <ellipse cx="420" cy="300" rx="520" ry="380" fill="url(#space-nebula1)" />
      <ellipse cx="1320" cy="690" rx="440" ry="340" fill="url(#space-nebula2)" />
      <ellipse cx="850" cy="160" rx="380" ry="240" fill="url(#space-nebula3)" />
      <Stars count={86} maxY={60} />
      <g className="env-float">
        <ellipse cx="1180" cy="350" rx="310" ry="66" fill="none" stroke="url(#space-ring)" strokeWidth="12" transform="rotate(-18 1180 350)" opacity="0.8" />
        <circle cx="1180" cy="350" r="148" fill="url(#space-planet)" />
        <path d="M1180 202 A148 148 0 0 1 1180 498 A182 148 0 0 0 1180 202 Z" fill="#050718" opacity="0.38" />
        <ellipse cx="1140" cy="300" rx="52" ry="18" fill="#a7b4ff" opacity="0.16" transform="rotate(-16 1140 300)" />
        <ellipse cx="1222" cy="402" rx="38" ry="12" fill="#a7b4ff" opacity="0.12" transform="rotate(-16 1222 402)" />
        <path d="M870 350 A310 66 -18 0 1 1180 274" fill="none" stroke="url(#space-ring)" strokeWidth="12" transform="rotate(-18 1180 350)" opacity="0.55" />
      </g>
      <circle cx="360" cy="580" r="22" fill="#9ca3af" opacity="0.55" />
      <circle cx="354" cy="574" r="6" fill="#6b7280" opacity="0.5" />
      <path d="M250 150 L360 120" stroke="#dbeafe" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
      <path d="M190 400 L192 404 L196 406 L192 408 L190 412 L188 408 L184 406 L188 404 Z" fill="#fff" opacity="0.8" />
    </svg>
  );
}

export function EnvironmentScene({
  environment,
  animated = true,
  customImage = '',
  className,
}: {
  environment: string;
  animated?: boolean;
  customImage?: string;
  className?: string;
}) {
  const id = isFocusEnvironmentId(environment) ? environment : 'minimal-dark';
  let scene: React.ReactNode;
  switch (id) {
    case 'cozy-room':
      scene = (
        <>
          <CozyRoom />
          <Motes />
        </>
      );
      break;
    case 'rainy-city':
      scene = <RainyCity />;
      break;
    case 'library':
      scene = <LibraryScene />;
      break;
    case 'mountain-cabin':
      scene = <MountainCabin />;
      break;
    case 'japan-night':
      scene = <JapanNight />;
      break;
    case 'sunset':
      scene = <Sunset />;
      break;
    case 'space':
      scene = <SpaceScene />;
      break;
    case 'custom':
      scene = customImage ? (
        <img src={resolveBackgroundUrl(customImage)} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <div className="absolute inset-0 bg-[#070a12]" />
          <div className="env-grid absolute inset-0 opacity-35" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_20%,rgba(129,140,248,0.24),transparent_55%)]" />
        </>
      );
      break;
    case 'minimal-dark':
    default:
      scene = <MinimalDark />;
  }
  return (
    <div className={cn('pointer-events-none absolute inset-0 overflow-hidden bg-[#06080d]', !animated && 'env-static', className)} aria-hidden="true">
      {scene}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(5,7,12,0.28)_0%,rgba(5,7,12,0.56)_60%,rgba(4,6,10,0.84)_100%)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#05070c]/25 via-transparent to-[#04060a]/55" />
    </div>
  );
}

export function EnvironmentThumbnail({
  environment,
  customImage = '',
  className,
}: {
  environment: FocusEnvironmentDef;
  customImage?: string;
  className?: string;
}) {
  const image = environment.id === 'custom' && customImage ? resolveBackgroundUrl(customImage) : '';
  return (
    <div
      className={cn('relative h-[74px] w-full overflow-hidden rounded-xl border border-white/10', className)}
      style={
        image
          ? { backgroundImage: `url("${image}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
          : { background: environment.swatch }
      }
      aria-hidden="true"
    >
      {environment.id === 'minimal-dark' ? (
        <span className="absolute right-4 top-3 h-10 w-10 rounded-full bg-indigo-300/20 blur-xl" />
      ) : null}
      {environment.id === 'sunset' ? <span className="absolute bottom-3 right-5 h-6 w-6 rounded-full bg-amber-100/85 blur-[1px]" /> : null}
      {environment.id === 'japan-night' || environment.id === 'mountain-cabin' ? (
        <span className="absolute right-5 top-3 h-5 w-5 rounded-full bg-amber-50/85" />
      ) : null}
      {environment.id === 'space' ? (
        <>
          <span className="absolute right-5 top-4 h-7 w-7 rounded-full bg-indigo-400/80 shadow-[0_0_18px_rgba(129,140,248,0.6)]" />
          <span className="absolute left-4 top-3 h-0.5 w-0.5 rounded-full bg-white" />
          <span className="absolute left-12 top-7 h-0.5 w-0.5 rounded-full bg-white/80" />
          <span className="absolute left-20 top-4 h-0.5 w-0.5 rounded-full bg-white/70" />
        </>
      ) : null}
      {environment.id === 'rainy-city' ? (
        <span className="absolute inset-x-4 bottom-0 flex h-7 items-end gap-1 opacity-70">
          {[9, 14, 8, 17, 11, 15, 7, 12].map((h, i) => (
            <span key={i} className="flex-1 rounded-t-sm bg-slate-900" style={{ height: `${h * 2.2}px` }} />
          ))}
        </span>
      ) : null}
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />
    </div>
  );
}
