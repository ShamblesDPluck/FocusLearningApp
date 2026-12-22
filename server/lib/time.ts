/** Zeit-Hilfsfunktionen. Alle gespeicherten Zeitstempel sind ISO-8601 in UTC. */

export function nowIso(): string {
  return new Date().toISOString();
}

export function toIso(value: Date | string | number): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/** Lokaler Tages-Schlüssel im Format YYYY-MM-DD (Zeitzone des Systems). */
export function dateKey(value: Date | string | number = new Date()): string {
  const d = value instanceof Date ? value : new Date(value);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0);
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function addDaysKey(key: string, days: number): string {
  return dateKey(addDays(parseDateKey(key), days));
}

/** Wochenstart (Montag) als lokaler Tagesschlüssel. */
export function startOfWeekKey(value: Date | string = new Date(), weekStartsOn = 1): string {
  const d = value instanceof Date ? new Date(value) : parseDateKey(value);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = (day - weekStartsOn + 7) % 7;
  d.setDate(d.getDate() - diff);
  return dateKey(d);
}

export function startOfMonthKey(value: Date | string = new Date()): string {
  const d = value instanceof Date ? new Date(value) : parseDateKey(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function endOfMonthKey(value: Date | string = new Date()): string {
  const d = value instanceof Date ? new Date(value) : parseDateKey(value);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return dateKey(end);
}

export function daysBetween(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey).getTime();
  const b = parseDateKey(toKey).getTime();
  return Math.floor((b - a) / 86400000);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round(value: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

export function safeJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

export function parseJsonArray<T = unknown>(text: string | null | undefined): T[] {
  const parsed = safeJson<unknown>(text, []);
  return Array.isArray(parsed) ? (parsed as T[]) : [];
}

export function minutesToLabel(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} Min.`;
  if (m === 0) return `${h} Std.`;
  return `${h} Std. ${m} Min.`;
}
