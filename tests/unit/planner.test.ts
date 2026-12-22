import { describe, expect, it } from 'vitest';
import {
  buildPlan,
  expandEventOccurrences,
  normalizePlannerConfig,
  unitizeDemand,
  type BuildPlanInput,
  type PlannerConfig,
  type PlannerExamInput,
} from '../../server/services/planner';

const NOW = new Date(2026, 11, 21, 9, 0, 0); // Montag, 21.12.2026, 09:00 lokal

function makeConfig(patch: Partial<PlannerConfig> = {}): PlannerConfig {
  return normalizePlannerConfig({
    weekdayMinutes: { '1': 120, '2': 120, '3': 120, '4': 120, '5': 120, '6': 0, '7': 0 },
    earliestHour: 10,
    latestHour: 12,
    sessionMinutes: 50,
    breakMinutes: 10,
    bufferDays: 1,
    bufferRatio: 0,
    freeDays: [],
    ...patch,
  });
}

function exam(patch: Partial<PlannerExamInput> = {}): PlannerExamInput {
  return {
    id: 'exam-1',
    name: 'Mathematik',
    date: '2026-12-28',
    moduleId: 'mod-1',
    moduleName: 'Mathematik',
    moduleColor: '#818CF8',
    difficulty: 7,
    priority: 4,
    knowledge: 0,
    estimatedHours: 4,
    repeatDays: [],
    ...patch,
  };
}

function input(patch: Partial<BuildPlanInput> = {}): BuildPlanInput {
  return {
    now: NOW,
    config: makeConfig(),
    exams: [exam()],
    topics: [],
    busy: [],
    investedMinutesByExam: {},
    ...patch,
  };
}

function minutesOfDay(iso: string): number {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
}

describe('normalizePlannerConfig', () => {
  it('begrenzt Werte und bereinigt freie Tage', () => {
    const config = normalizePlannerConfig({
      weekdayMinutes: { '1': -20, '2': 9999, '3': 100, '4': 100, '5': 100, '6': 100, '7': 100 },
      earliestHour: 23,
      latestHour: 5,
      sessionMinutes: 12,
      breakMinutes: 999,
      bufferDays: -3,
      bufferRatio: 2,
      freeDays: ['2026-12-24', '2026-12-24', 'quatsch', '2026-13-40'],
    });
    expect(config.weekdayMinutes['1']).toBe(0);
    expect(config.weekdayMinutes['2']).toBe(1440);
    expect(config.sessionMinutes).toBe(15);
    expect(config.earliestHour).toBe(23);
    expect(config.latestHour).toBe(24);
    expect(config.breakMinutes).toBe(60);
    expect(config.bufferDays).toBe(0);
    expect(config.bufferRatio).toBe(0.8);
    expect(config.freeDays).toEqual(['2026-12-24']);
  });

  it('rundet die Sitzungsdauer auf 5 Minuten und hält das Zeitfenster gültig', () => {
    const config = normalizePlannerConfig({ sessionMinutes: 52, earliestHour: 12, latestHour: 12 });
    expect(config.sessionMinutes).toBe(50);
    expect(config.latestHour).toBe(13);
  });
});

describe('unitizeDemand', () => {
  it('teilt 240 Minuten bei 50-Minuten-Sitzungen in gleichmäßige Einheiten', () => {
    const units = unitizeDemand(240, 50);
    expect(units.reduce((a, b) => a + b, 0)).toBe(240);
    expect(units.length).toBe(5);
    for (const unit of units) {
      expect(unit).toBeGreaterThanOrEqual(15);
      expect(unit).toBeLessThanOrEqual(50);
    }
  });

  it('erzeugt keine unnötig kurzen Restblöcke', () => {
    expect(unitizeDemand(55, 50)).toEqual([30, 25]);
    expect(unitizeDemand(100, 50)).toEqual([50, 50]);
    expect(unitizeDemand(37, 50)).toEqual([37]);
    expect(unitizeDemand(20, 50)).toEqual([20]);
  });

  it('respektiert kurze Sitzungen und kleine Summen', () => {
    const units = unitizeDemand(45, 15);
    expect(units.reduce((a, b) => a + b, 0)).toBe(45);
    for (const unit of units) {
      expect(unit).toBeGreaterThanOrEqual(15);
      expect(unit).toBeLessThanOrEqual(15);
    }
    expect(unitizeDemand(10, 50)).toEqual([10]);
  });
});

describe('buildPlan – Grundfälle', () => {
  it('plant den gesamten Bedarf innerhalb der Tageslimits und des Zeitfensters', () => {
    const result = buildPlan(input());
    expect(result.blocks.length).toBeGreaterThan(0);
    expect(result.summary.totalRequiredHours).toBe(4);
    expect(result.summary.totalScheduledHours).toBe(4);
    expect(result.summary.totalUnscheduledHours).toBe(0);
    expect(result.unscheduled).toEqual([]);

    const perDay = new Map<string, number>();
    for (const block of result.blocks) {
      const start = new Date(block.startAt);
      const end = new Date(block.endAt);
      expect(minutesOfDay(block.startAt)).toBeGreaterThanOrEqual(10 * 60);
      expect(minutesOfDay(block.endAt)).toBeLessThanOrEqual(12 * 60);
      expect(block.endAt > block.startAt).toBe(true);
      expect(block.minutes).toBeGreaterThanOrEqual(15);
      expect(block.minutes).toBeLessThanOrEqual(50);
      // Puffer: Prüfung 28.12., 1 Puffertag => letzter Lernblock spätestens 26.12.
      expect(start.getTime()).toBeLessThan(new Date(2026, 11, 27).getTime());
      expect(end.getTime()).toBeLessThanOrEqual(new Date(2026, 11, 27).getTime());
      const key = `${start.getFullYear()}-${start.getMonth() + 1}-${start.getDate()}`;
      perDay.set(key, (perDay.get(key) ?? 0) + block.minutes);
    }
    for (const minutes of perDay.values()) expect(minutes).toBeLessThanOrEqual(120);

    // Blöcke dürfen sich nicht überschneiden.
    const sorted = [...result.blocks].sort((a, b) => a.startAt.localeCompare(b.startAt));
    for (let i = 1; i < sorted.length; i += 1) {
      expect(Date.parse(sorted[i].startAt)).toBeGreaterThanOrEqual(Date.parse(sorted[i - 1].endAt));
    }
    expect(result.warnings.some((w) => w.includes('Tageslimit'))).toBe(false);
  });

  it('überschreitet keine belegten Zeiten aus Kalender oder fixierten Blöcken', () => {
    const busy = [
      { startMs: new Date(2026, 11, 21, 10, 30).getTime(), endMs: new Date(2026, 11, 21, 11, 0).getTime() },
      { startMs: new Date(2026, 11, 22, 10, 0).getTime(), endMs: new Date(2026, 11, 22, 11, 30).getTime() },
    ];
    const result = buildPlan(input({ busy }));
    expect(result.summary.totalScheduledHours).toBe(4);
    for (const block of result.blocks) {
      const start = Date.parse(block.startAt);
      const end = Date.parse(block.endAt);
      for (const interval of busy) {
        expect(start < interval.endMs && end > interval.startMs).toBe(false);
      }
    }
  });

  it('respektiert freie Tage vollständig', () => {
    const config = makeConfig({ freeDays: ['2026-12-21', '2026-12-22'] });
    const result = buildPlan(input({ config }));
    expect(result.summary.totalScheduledHours).toBe(4);
    expect(result.summary.totalUnscheduledHours).toBe(0);
    for (const block of result.blocks) {
      const start = new Date(block.startAt);
      expect([21, 22]).not.toContain(start.getDate());
    }
  });

  it('plant heute keine Blöcke in der Vergangenheit', () => {
    const lateNow = new Date(2026, 11, 21, 11, 40, 0);
    const result = buildPlan(input({ now: lateNow }));
    const todayBlocks = result.blocks.filter((b) => new Date(b.startAt).getDate() === 21);
    expect(todayBlocks.length).toBe(0);
    for (const block of result.blocks) {
      expect(Date.parse(block.startAt)).toBeGreaterThanOrEqual(lateNow.getTime() + 15 * 60_000);
    }
  });

  it('startet heute frühestens 15 Minuten nach jetzt', () => {
    const now = new Date(2026, 11, 21, 10, 0, 0);
    const result = buildPlan(input({ now }));
    const todayBlocks = result.blocks.filter((b) => new Date(b.startAt).getDate() === 21);
    expect(todayBlocks.length).toBeGreaterThan(0);
    for (const block of todayBlocks) {
      expect(Date.parse(block.startAt)).toBeGreaterThanOrEqual(now.getTime() + 15 * 60_000);
    }
  });
});

describe('buildPlan – Bedarf, Überlast und Prüfungen', () => {
  it('weist fehlende Lernzeit transparent aus, ohne Zeit zu erfinden', () => {
    const exams = [exam({ id: 'exam-tight', date: '2026-12-24', estimatedHours: 10 })];
    const result = buildPlan(input({ exams }));
    // Lernbar: Montag 21.12. und Dienstag 22.12. (23.12. ist Puffertag) => max. 2×100 Min.
    expect(result.summary.totalScheduledHours).toBeCloseTo(200 / 60, 2);
    expect(result.summary.totalUnscheduledHours).toBeCloseTo((600 - 200) / 60, 2);
    expect(result.summary.totalRequiredHours).toBe(10);
    expect(result.unscheduled).toHaveLength(1);
    expect(result.unscheduled[0].hours).toBeCloseTo((600 - 200) / 60, 2);
    expect(result.warnings.some((w) => w.includes('fehlen') && w.includes('Mathematik'))).toBe(true);
    expect(result.perExam[0].unscheduledHours).toBeCloseTo((600 - 200) / 60, 2);

    const perDay = new Map<string, number>();
    for (const block of result.blocks) {
      const start = new Date(block.startAt);
      const key = `${start.getFullYear()}-${start.getMonth() + 1}-${start.getDate()}`;
      perDay.set(key, (perDay.get(key) ?? 0) + block.minutes);
      expect(start.getDate()).toBeLessThan(23);
    }
    for (const minutes of perDay.values()) expect(minutes).toBeLessThanOrEqual(120);
    expect(result.blocks.some((b) => b.startAt.startsWith('2026-12-23'))).toBe(false);
  });

  it('berücksichtigt mehrere Prüfungen gleichzeitig und verteilt sie fair', () => {
    const config = makeConfig({
      weekdayMinutes: { '1': 120, '2': 120, '3': 120, '4': 120, '5': 120, '6': 120, '7': 0 },
      bufferDays: 0,
    });
    const exams = [
      exam({ id: 'math', name: 'Mathematik', date: '2026-12-24', moduleId: 'm1', estimatedHours: 3, priority: 4 }),
      exam({ id: 'phys', name: 'Physik', date: '2026-12-31', moduleId: 'm2', estimatedHours: 4, priority: 3, moduleColor: '#34D399' }),
    ];
    const result = buildPlan(input({ config, exams }));
    const mathBlocks = result.blocks.filter((b) => b.examId === 'math');
    const physBlocks = result.blocks.filter((b) => b.examId === 'phys');
    expect(mathBlocks.length).toBeGreaterThan(0);
    expect(physBlocks.length).toBeGreaterThan(0);
    expect(result.summary.totalScheduledHours).toBe(7);
    expect(result.summary.totalUnscheduledHours).toBe(0);
    expect(result.perExam).toHaveLength(2);
    expect(result.perExam.find((e) => e.examId === 'math')?.scheduledHours).toBe(3);
    expect(result.perExam.find((e) => e.examId === 'phys')?.scheduledHours).toBe(4);

    // Beide Prüfungen werden über mehrere Tage verteilt und die dringendere zuerst bedient.
    const daysByExam = new Map<string, Set<number>>();
    for (const block of result.blocks) {
      const set = daysByExam.get(block.examId) ?? new Set<number>();
      set.add(new Date(block.startAt).getDate());
      daysByExam.set(block.examId, set);
    }
    expect(daysByExam.get('math')?.size ?? 0).toBeGreaterThanOrEqual(2);
    expect(daysByExam.get('phys')?.size ?? 0).toBeGreaterThanOrEqual(2);
    const lastMathStart = Math.max(
      ...mathBlocks.map((b) => new Date(b.startAt).getTime()),
    );
    expect(lastMathStart).toBeLessThan(new Date(2026, 11, 24).getTime());
    const firstPhysStart = Math.min(...physBlocks.map((b) => new Date(b.startAt).getTime()));
    expect(firstPhysStart).toBeLessThan(new Date(2026, 11, 24).getTime());

    const perDay = new Map<string, number>();
    for (const block of result.blocks) {
      const key = block.startAt.slice(0, 10);
      perDay.set(key, (perDay.get(key) ?? 0) + block.minutes);
    }
    for (const minutes of perDay.values()) expect(minutes).toBeLessThanOrEqual(120);
  });

  it('respektiert fixierte Planblöcke und reduziert den Restbedarf', () => {
    const busy = [
      {
        startMs: new Date(2026, 11, 21, 10, 0).getTime(),
        endMs: new Date(2026, 11, 21, 11, 0).getTime(),
        fixedPlanExamId: 'exam-1',
      },
    ];
    const result = buildPlan(input({ exams: [exam({ estimatedHours: 3 })], busy, fixedPreserved: 1 }));
    expect(result.perExam[0].fixedHours).toBe(1);
    expect(result.summary.totalFixedFutureHours).toBe(1);
    expect(result.summary.totalScheduledHours).toBe(2);
    expect(result.summary.totalUnscheduledHours).toBe(0);
    expect(result.warnings.some((w) => w.includes('fixiert'))).toBe(true);
    for (const block of result.blocks) {
      const start = Date.parse(block.startAt);
      const end = Date.parse(block.endAt);
      expect(start < busy[0].endMs && end > busy[0].startMs).toBe(false);
    }
  });

  it('plant Wiederholungen an den gewünschten Tagen vor der Prüfung ein', () => {
    const config = makeConfig({
      weekdayMinutes: { '1': 240, '2': 240, '3': 240, '4': 240, '5': 240, '6': 240, '7': 0 },
      bufferDays: 0,
      sessionMinutes: 50,
    });
    const exams = [exam({ date: '2026-12-29', estimatedHours: 1, repeatDays: [1, 3] })];
    const result = buildPlan(input({ config, exams }));
    const reviews = result.blocks.filter((b) => b.kind === 'review');
    expect(reviews).toHaveLength(2);
    const reviewDates = reviews.map((r) => r.startAt.slice(0, 10)).sort();
    // 3 Tage vorher = 26.12., 1 Tag vorher = 28.12. (jeweils lokal)
    for (const r of reviews) {
      const localKey = `${new Date(r.startAt).getFullYear()}-${String(new Date(r.startAt).getMonth() + 1).padStart(2, '0')}-${String(
        new Date(r.startAt).getDate(),
      ).padStart(2, '0')}`;
      expect(['2026-12-26', '2026-12-28']).toContain(localKey);
      expect(r.title).toContain('Wiederholung: Mathematik');
    }
    expect(new Set(reviewDates).size).toBe(2);
    expect(result.summary.reviewBlocks).toBe(2);
    expect(result.summary.totalUnscheduledHours).toBe(0);
    expect(result.perExam[0].scheduledHours).toBeCloseTo(1 + 100 / 60, 2);
  });

  it('meldet nicht einplanbare Wiederholungen als Warnung', () => {
    const config = makeConfig({ weekdayMinutes: { '1': 120, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0, '7': 0 }, bufferDays: 0 });
    const exams = [exam({ date: '2026-12-27', estimatedHours: 2, repeatDays: [1] })];
    const result = buildPlan(input({ config, exams }));
    // Wiederholung am 26.12. (Samstag) ist nicht möglich, weil Samstag 0 Kapazität hat.
    expect(result.blocks.filter((b) => b.kind === 'review')).toHaveLength(0);
    expect(result.warnings.some((w) => w.includes('Wiederholung'))).toBe(true);
  });

  it('meldet vergangene verpasste Planblöcke als Hinweis', () => {
    const result = buildPlan(input({ missedPastBlocks: 3 }));
    expect(result.summary.missedPastBlocks).toBe(3);
    expect(result.warnings.some((w) => w.includes('3 vergangene'))).toBe(true);
  });

  it('gibt bei fehlenden Prüfungen einen leeren Plan mit Hinweis zurück', () => {
    const result = buildPlan(input({ exams: [] }));
    expect(result.blocks).toEqual([]);
    expect(result.warnings).toHaveLength(1);
    expect(result.summary.blockCount).toBe(0);
  });
});

describe('expandEventOccurrences', () => {
  it('expandiert tägliche Wiederholungen im Zeitfenster', () => {
    const occurrences = expandEventOccurrences(
      {
        start_at: new Date(2026, 11, 21, 10, 0).toISOString(),
        end_at: new Date(2026, 11, 21, 11, 0).toISOString(),
        recurrence: 'daily',
        recurrence_until: null,
        recurrence_config: '{}',
      },
      new Date(2026, 11, 21, 0, 0).getTime(),
      new Date(2026, 11, 23, 23, 59).getTime(),
    );
    expect(occurrences).toHaveLength(3);
    expect(occurrences[2].startMs).toBe(new Date(2026, 11, 23, 10, 0).getTime());
  });

  it('unterstützt wöchentliche Regeln mit Wochentagen und Enddatum', () => {
    const occurrences = expandEventOccurrences(
      {
        start_at: new Date(2026, 11, 21, 8, 0).toISOString(),
        end_at: new Date(2026, 11, 21, 9, 30).toISOString(),
        recurrence: 'weekly',
        recurrence_until: '2026-12-31',
        recurrence_config: JSON.stringify({ days: [1, 3] }),
      },
      new Date(2026, 11, 21, 0, 0).getTime(),
      new Date(2027, 0, 10, 0, 0).getTime(),
    );
    // Mo 21., Mi 23., Mo 28., Mi 30.12. – danach nicht mehr wegen until.
    expect(occurrences).toHaveLength(4);
    expect(occurrences.every((o) => o.endMs - o.startMs === 90 * 60_000)).toBe(true);
  });
});
