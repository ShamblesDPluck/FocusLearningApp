import { colorWithAlpha } from './utils';
import type { AppSettings } from './settings';

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function luminance(hex: string): number | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Wendet Theme, Akzentfarbe, Schriftgröße und Animationssetting auf das Dokument an. */
export function applyAppearance(appearance: AppSettings['appearance']): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const theme = ['dark', 'light', 'amoled'].includes(appearance.theme) ? appearance.theme : 'dark';
  root.dataset.theme = theme;
  root.dataset.scheme = appearance.colorScheme || 'indigo';
  root.dataset.reducedMotion = appearance.reducedMotion ? 'true' : 'false';
  const scale = Math.min(135, Math.max(85, Number(appearance.fontScale) || 100));
  root.style.fontSize = `${scale}%`;
  const accent = /^#[0-9a-fA-F]{6}$/.test(appearance.accent) ? appearance.accent : '#818CF8';
  root.style.setProperty('--primary', accent);
  root.style.setProperty('--ring', colorWithAlpha(accent, 0.45));
  const lum = luminance(accent) ?? 0.4;
  root.style.setProperty('--primary-foreground', lum > 0.25 ? '#0B0D12' : '#FFFFFF');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f3f5fa' : theme === 'amoled' ? '#000000' : '#0B0D12');
}

/** Hintergrundbild-URL aus Einstellungen (Upload-Pfad oder Data-URL). */
export function resolveBackgroundUrl(value: string): string {
  if (!value) return '';
  if (value.startsWith('data:') || value.startsWith('blob:') || value.startsWith('/api/') || /^https?:\/\//.test(value)) return value;
  return `/api/files/${value}/raw`;
}
