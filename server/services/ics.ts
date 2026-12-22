/** Lokaler ICS-Export und -Import ohne externe Abhängigkeiten. */

export type IcsRecurrenceFreq = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface IcsEventInput {
  uid: string;
  start: Date;
  end: Date;
  allDay: boolean;
  summary: string;
  description?: string;
  location?: string;
  recurrence?: {
    freq: IcsRecurrenceFreq;
    until?: string | null;
    byDay?: number[];
  } | null;
}

export interface ParsedIcsEvent {
  uid: string;
  summary: string;
  description: string;
  location: string;
  start: Date;
  end: Date;
  allDay: boolean;
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly';
  recurrenceUntil: string | null;
  recurrenceDays: number[];
}

const BYDAY_TO_ISO: Record<string, number> = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };
const ISO_TO_BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatIcsDateUtc(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function formatIcsDateOnly(date: Date): string {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

export function escapeIcsText(value: string): string {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function unescapeIcsText(value: string): string {
  return String(value ?? '')
    .replace(/\\N/gi, '\n')
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

/** Faltet eine Inhaltszeile nach RFC 5545 auf höchstens 75 Oktette pro Zeile. */
export function foldIcsLine(line: string): string {
  if (Buffer.byteLength(line, 'utf8') <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = 75;
  for (const char of line) {
    const charBytes = Buffer.byteLength(char, 'utf8');
    if (currentBytes + charBytes > limit && current.length > 0) {
      parts.push(current);
      current = ` ${char}`;
      currentBytes = 1 + charBytes;
      limit = 75;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }
  if (current.length > 0) parts.push(current);
  return parts.join('\r\n');
}

function parseUntilForRule(until: string | null | undefined, allDay: boolean): string | null {
  if (!until) return null;
  const raw = until.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    if (allDay) return raw.replace(/-/g, '');
    const d = new Date(`${raw}T23:59:59`);
    return Number.isNaN(d.getTime()) ? null : formatIcsDateUtc(d);
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  if (allDay) return formatIcsDateOnly(parsed);
  return formatIcsDateUtc(parsed);
}

/** Erzeugt einen vollständigen VCALENDAR-String mit CRLF und Zeilenfaltung. */
export function buildIcs(events: IcsEventInput[], calendarName = 'FocusFlow'): string {
  const now = formatIcsDateUtc(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FocusFlow//Lernkalender//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const event of events) {
    const start = event.start instanceof Date ? event.start : new Date(event.start);
    const end = event.end instanceof Date ? event.end : new Date(event.end);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) continue;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeIcsText(event.uid)}@focusflow.local`);
    lines.push(`DTSTAMP:${now}`);
    if (event.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDateOnly(start)}`);
      lines.push(`DTEND;VALUE=DATE:${formatIcsDateOnly(end)}`);
    } else {
      lines.push(`DTSTART:${formatIcsDateUtc(start)}`);
      lines.push(`DTEND:${formatIcsDateUtc(end)}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(event.summary)}`);
    if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
    if (event.location) lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    if (event.recurrence) {
      const ruleParts = [`FREQ=${event.recurrence.freq}`];
      if (event.recurrence.freq === 'WEEKLY' && event.recurrence.byDay?.length) {
        const days = Array.from(new Set(event.recurrence.byDay.filter((d) => d >= 1 && d <= 7)))
          .sort((a, b) => a - b)
          .map((d) => ISO_TO_BYDAY[d - 1]);
        if (days.length > 0) ruleParts.push(`BYDAY=${days.join(',')}`);
      }
      const until = parseUntilForRule(event.recurrence.until, event.allDay);
      if (until) ruleParts.push(`UNTIL=${until}`);
      lines.push(`RRULE:${ruleParts.join(';')}`);
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

export function parseIcsDate(value: string, valueIsDate = false): { date: Date; allDay: boolean } | null {
  const raw = value.trim().replace(/^"|"$/g, '');
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(raw);
  if (valueIsDate || dateOnly) {
    const m = dateOnly ?? /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(raw);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
    return Number.isNaN(d.getTime()) ? null : { date: d, allDay: true };
  }
  const dateTime = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(raw);
  if (!dateTime) {
    const fallback = new Date(raw);
    return Number.isNaN(fallback.getTime()) ? null : { date: fallback, allDay: false };
  }
  const [, y, mo, d, h, mi, s, utc] = dateTime;
  const date = utc
    ? new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)))
    : new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s), 0);
  return Number.isNaN(date.getTime()) ? null : { date, allDay: false };
}

function parseProperty(line: string): { name: string; params: Record<string, string>; value: string } | null {
  const colon = line.indexOf(':');
  if (colon <= 0) return null;
  const left = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const [rawName, ...rawParams] = left.split(';');
  const params: Record<string, string> = {};
  for (const param of rawParams) {
    const eq = param.indexOf('=');
    if (eq > 0) params[param.slice(0, eq).toUpperCase()] = param.slice(eq + 1);
  }
  return { name: rawName.toUpperCase(), params, value };
}

function parseRecurrence(rule: string): {
  recurrence: ParsedIcsEvent['recurrence'];
  until: string | null;
  days: number[];
} {
  const parts: Record<string, string> = {};
  for (const chunk of rule.split(';')) {
    const eq = chunk.indexOf('=');
    if (eq > 0) parts[chunk.slice(0, eq).toUpperCase()] = chunk.slice(eq + 1);
  }
  const freq = (parts.FREQ ?? '').toUpperCase();
  const recurrence: ParsedIcsEvent['recurrence'] =
    freq === 'DAILY' ? 'daily' : freq === 'WEEKLY' ? 'weekly' : freq === 'MONTHLY' ? 'monthly' : 'none';
  let until: string | null = null;
  if (parts.UNTIL) {
    const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(parts.UNTIL);
    if (dateOnly) {
      until = `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`;
    } else {
      const parsed = parseIcsDate(parts.UNTIL);
      if (parsed) until = parsed.date.toISOString();
    }
  }
  const days = (parts.BYDAY ?? '')
    .split(',')
    .map((d) => BYDAY_TO_ISO[d.trim().slice(-2).toUpperCase()])
    .filter((d): d is number => typeof d === 'number');
  return { recurrence, until, days };
}

/** Liest VEVENT-Blöcke aus einem ICS-Text. Fehlerhafte Blöcke werden übersprungen und gemeldet. */
export function parseIcsEvents(text: string): { events: ParsedIcsEvent[]; errors: string[] } {
  const events: ParsedIcsEvent[] = [];
  const errors: string[] = [];
  if (!text || typeof text !== 'string') return { events, errors: ['Kein ICS-Inhalt vorhanden.'] };
  const unfolded = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '');
  const lines = unfolded.split('\n');
  let inEvent = false;
  let inAlarm = false;
  let block: string[] = [];
  let eventIndex = 0;

  const finishBlock = () => {
    eventIndex += 1;
    const props: { name: string; params: Record<string, string>; value: string }[] = [];
    for (const line of block) {
      const prop = parseProperty(line.trim());
      if (prop) props.push(prop);
    }
    const get = (name: string) => props.find((p) => p.name === name);
    const summaryProp = get('SUMMARY');
    const startProp = get('DTSTART');
    if (!summaryProp || !startProp) {
      errors.push(`Ereignis ${eventIndex}: SUMMARY oder DTSTART fehlt.`);
      return;
    }
    const startParsed = parseIcsDate(startProp.value, /DATE/i.test(startProp.params.VALUE ?? ''));
    if (!startParsed) {
      errors.push(`Ereignis ${eventIndex} („${summaryProp.value}“): DTSTART ist ungültig.`);
      return;
    }
    const endProp = get('DTEND');
    let endParsed = endProp ? parseIcsDate(endProp.value, /DATE/i.test(endProp.params.VALUE ?? '')) : null;
    if (!endParsed) {
      endParsed = {
        date: new Date(startParsed.date.getTime() + (startParsed.allDay ? 86_400_000 : 3_600_000)),
        allDay: startParsed.allDay,
      };
    }
    if (endParsed.date.getTime() <= startParsed.date.getTime()) {
      endParsed = {
        date: new Date(startParsed.date.getTime() + (startParsed.allDay ? 86_400_000 : 3_600_000)),
        allDay: startParsed.allDay,
      };
    }
    const rrule = get('RRULE');
    const rec = rrule ? parseRecurrence(rrule.value) : { recurrence: 'none' as const, until: null, days: [] };
    events.push({
      uid: get('UID')?.value ?? `ics-${eventIndex}`,
      summary: unescapeIcsText(summaryProp.value).trim() || 'Unbenannter Termin',
      description: unescapeIcsText(get('DESCRIPTION')?.value ?? ''),
      location: unescapeIcsText(get('LOCATION')?.value ?? ''),
      start: startParsed.date,
      end: endParsed.date,
      allDay: startParsed.allDay,
      recurrence: rec.recurrence,
      recurrenceUntil: rec.until,
      recurrenceDays: rec.days,
    });
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const upper = line.toUpperCase();
    if (upper === 'BEGIN:VEVENT') {
      inEvent = true;
      inAlarm = false;
      block = [];
      continue;
    }
    if (!inEvent) continue;
    if (upper === 'BEGIN:VALARM') {
      inAlarm = true;
      continue;
    }
    if (upper === 'END:VALARM') {
      inAlarm = false;
      continue;
    }
    if (upper === 'END:VEVENT') {
      inEvent = false;
      inAlarm = false;
      finishBlock();
      block = [];
      continue;
    }
    if (!inAlarm) block.push(line);
  }
  if (inEvent) errors.push('Die Datei endet mitten in einem Ereignis (END:VEVENT fehlt).');
  if (events.length === 0 && errors.length === 0) errors.push('Keine Termine in der ICS-Datei gefunden.');
  return { events, errors };
}

/** Leitet aus einer Terminbeschreibung einen Kalendertyp ab. */
export function inferEventType(summary: string): 'study' | 'lecture' | 'deadline' | 'break' | 'private' {
  const text = summary.toLowerCase();
  if (/(lernen|lernblock|lernzeit|study|üben|ueben|klausurvorbereitung)/.test(text)) return 'study';
  if (/(vorlesung|lecture|seminar|übung|uebung)/.test(text)) return 'lecture';
  if (/(abgabe|deadline|fällig|faellig|einreichen)/.test(text)) return 'deadline';
  if (/(pause|break|mittagspause)/.test(text)) return 'break';
  return 'private';
}
