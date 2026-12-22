import { describe, expect, it } from 'vitest';
import {
  buildIcs,
  escapeIcsText,
  foldIcsLine,
  inferEventType,
  parseIcsEvents,
} from '../../server/services/ics';

describe('ICS-Helfer', () => {
  it('maskiert Sonderzeichen korrekt', () => {
    expect(escapeIcsText('Lernen; Mathe, Physik\nZeile 2 \\Test')).toBe('Lernen\\; Mathe\\, Physik\\nZeile 2 \\\\Test');
  });

  it('faltet lange Zeilen auf höchstens 75 Oktette', () => {
    const line = `SUMMARY:${'äöüß'.repeat(40)}`;
    const folded = foldIcsLine(line);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) {
      expect(Buffer.byteLength(part, 'utf8')).toBeLessThanOrEqual(75);
    }
    // Beim Entfalten entsteht wieder die Originalzeile.
    expect(folded.replace(/\r\n /g, '')).toBe(line);
  });

  it('erzeugt und liest einen wiederkehrenden Termin inklusive Ganztagstermin', () => {
    const ics = buildIcs([
      {
        uid: 'series-1',
        start: new Date(2026, 11, 21, 10, 0, 0),
        end: new Date(2026, 11, 21, 11, 30, 0),
        allDay: false,
        summary: 'Lernblock: Analysis; Übung',
        description: 'Themen, wiederholen',
        recurrence: { freq: 'WEEKLY', until: '2027-01-31', byDay: [1, 3] },
      },
      {
        uid: 'day-1',
        start: new Date(2027, 0, 5, 0, 0, 0),
        end: new Date(2027, 0, 6, 0, 0, 0),
        allDay: true,
        summary: 'Abgabe: Übungsblatt 5',
      },
    ]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toMatch(/RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270131T\d{6}Z/);
    expect(ics).toContain('DTSTART;VALUE=DATE:20270105');

    const parsed = parseIcsEvents(ics);
    expect(parsed.errors).toEqual([]);
    expect(parsed.events).toHaveLength(2);
    const series = parsed.events.find((e) => e.uid.startsWith('series-1'))!;
    expect(series.summary).toBe('Lernblock: Analysis; Übung');
    expect(series.recurrence).toBe('weekly');
    expect(series.recurrenceDays).toEqual([1, 3]);
    expect(series.start.getHours()).toBe(10);
    expect(series.start.getMinutes()).toBe(0);
    expect(series.end.getHours()).toBe(11);
    expect(series.end.getMinutes()).toBe(30);
    const allDay = parsed.events.find((e) => e.uid.startsWith('day-1'))!;
    expect(allDay.allDay).toBe(true);
    expect(allDay.summary).toBe('Abgabe: Übungsblatt 5');
    expect(allDay.recurrence).toBe('none');
  });

  it('liest gefaltete Zeilen, UTC-Zeiten und mehrere VEVENTs', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:abc@test',
      'DTSTART:20261221T090000Z',
      'DTEND:20261221T103000Z',
      'SUMMARY:Vorlesung Rechnerarchitektur mit sehr langem Titel der',
      '  gefaltet werden muss',
      'DESCRIPTION:Raum\\, Gebäude B\\nZweite Zeile',
      'RRULE:FREQ=DAILY;UNTIL=20261224T235959Z',
      'BEGIN:VALARM',
      'TRIGGER:-PT10M',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const parsed = parseIcsEvents(ics);
    expect(parsed.errors).toEqual([]);
    expect(parsed.events).toHaveLength(1);
    const event = parsed.events[0];
    expect(event.summary).toBe('Vorlesung Rechnerarchitektur mit sehr langem Titel der gefaltet werden muss');
    expect(event.description).toBe('Raum, Gebäude B\nZweite Zeile');
    expect(event.start.toISOString()).toBe('2026-12-21T09:00:00.000Z');
    expect(event.end.toISOString()).toBe('2026-12-21T10:30:00.000Z');
    expect(event.recurrence).toBe('daily');
    expect(event.recurrenceUntil).toBe('2026-12-24T23:59:59.000Z');
    expect(inferEventType(event.summary)).toBe('lecture');
  });

  it('meldet fehlerhafte Blöcke, ohne gültige Termine zu verlieren', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'SUMMARY:Ohne Start',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'DTSTART:20261221T090000Z',
      'SUMMARY:Privater Termin',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n');
    const parsed = parseIcsEvents(ics);
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0].summary).toBe('Privater Termin');
    expect(parsed.events[0].end.getTime() - parsed.events[0].start.getTime()).toBe(3_600_000);
    expect(parsed.errors.length).toBe(1);
    expect(inferEventType('Studium Lernen')).toBe('study');
    expect(inferEventType('Mittagspause')).toBe('break');
    expect(inferEventType('Abgabe Projekt')).toBe('deadline');
  });
});
