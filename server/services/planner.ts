import crypto from 'node:crypto';
import { getDb } from '../db';
import { badRequest, notFound } from '../lib/errors';
import {
  addDaysKey,
  dateKey,
  daysBetween,
  nowIso,
  parseDateKey,
  parseJsonArray,
  round,
  safeJson,
} from '../lib/time';
import { DEFAULT_SETTINGS, getSettings, setSetting } from './settings';

export interface PlannerConfig {
  weekdayMinutes: Record<string, number>;
  earliestHour: number;
  latestHour: number;
  sessionMinutes: number;
  breakMinutes: number;
  bufferDays: number;
  bufferRatio: number;
  freeDays: string[];
}

export interface PlannerExamInput {
  id: string;
  name: string;
  date: string;
  time?: string;
  moduleId?: string | null;
  moduleName?: string | null;
  moduleColor?: string | null;
  difficulty: number;
  priority: number;
  knowledge: number;
  estimatedHours: number;
  repeatDays: number[];
}

export interface PlannerTopicInput {
  id: string;
  examId: string;
  moduleId?: string | null;
  name: string;
  difficulty: number;
  estimatedMinutes: number;
  knowledge: number;
  status: string;
}

export interface BusyInterval {
  startMs: number;
  endMs: number;
  /** Gesetzt, wenn das Intervall ein fixierter, automatisch geplanter Lernblock ist. */
  fixedPlanExamId?: string | null;
}

export interface BuildPlanInput {
  now: Date;
  config: PlannerConfig;
  exams: PlannerExamInput[];
  topics: PlannerTopicInput[];
  busy: BusyInterval[];
  investedMinutesByExam?: Record<string, number>;
  missedPastBlocks?: number;
  fixedPreserved?: number;
}

export interface PlanBlock {
  id: string;
  examId: string;
  moduleId: string | null;
  topicId: string | null;
  title: string;
  startAt: string;
  endAt: string;
  minutes: number;
  kind: 'study' | 'review';
}

export interface PerExamPlanSummary {
  examId: string;
  examName: string;
  requiredHours: number;
  scheduledHours: number;
  unscheduledHours: number;
  reviewScheduledHours: number;
  fixedHours: number;
  deadline: string;
  examDate: string;
  moduleColor: string;
}

export interface PlanSummary {
  totalRequiredHours: number;
  totalScheduledHours: number;
  totalUnscheduledHours: number;
  totalFixedFutureHours: number;
  capacityHours: number;
  usedCapacityHours: number;
  examCount: number;
  blockCount: number;
  reviewBlocks: number;
  missedPastBlocks: number;
  fixedPreserved: number;
  firstBlockAt: string | null;
  lastBlockAt: string | null;
}

export interface GeneratePlanResult {
  blocks: PlanBlock[];
  summary: PlanSummary;
  warnings: string[];
  unscheduled: { examId: string; examName: string; hours: number }[];
  perExam: PerExamPlanSummary[];
  overloadedDays: { date: string; plannedMinutes: number; capacityMinutes: number }[];
  missedPastBlocks: number;
  fixedPreserved: number;
}

export interface ExamOverview {
  id: string;
  name: string;
  date: string;
  time: string;
  room: string;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  semesterId: string | null;
  difficulty: number;
  priority: number;
  knowledge: number;
  estimatedHours: number;
  investedHours: number;
  remainingHours: number;
  goalGrade: number | null;
  repeatDays: number[];
  notes: string;
  topicsCount: number;
  topicsDone: number;
  topicProgressPercent: number;
  countdownDays: number;
  learningDaysRemaining: number;
  requiredHoursPerDay: number;
  availableHoursPerDay: number;
  plannedFutureHours: number;
  planFulfillmentPercent: number;
  riskLevel: 'green' | 'yellow' | 'red';
  riskLabel: 'Im Zeitplan' | 'Leichter Rückstand' | 'Erheblicher Rückstand';
  isPast: boolean;
  deadline: string;
}

export interface PlannerOverview {
  exams: ExamOverview[];
  config: PlannerConfig;
  canUndo: boolean;
  lastHistory: { id: string; createdAt: string; description: string; count: number } | null;
}

const MIN_UTIL_MINUTES = 15;
const DAY_MS = 86_400_000;

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

export function isoWeekday(date: Date): number {
  return ((date.getDay() + 6) % 7) + 1; // 1 = Montag … 7 = Sonntag
}

export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = parseDateKey(value);
  return dateKey(d) === value;
}

/** Validiert und normalisiert die Planungskonfiguration. */
export function normalizePlannerConfig(raw: Partial<PlannerConfig> | Record<string, unknown> | null | undefined): PlannerConfig {
  const base = DEFAULT_SETTINGS.planner;
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const baseWm = base.weekdayMinutes as Record<string, number>;
  const rawWm = (source.weekdayMinutes && typeof source.weekdayMinutes === 'object'
    ? source.weekdayMinutes
    : {}) as Record<string, unknown>;
  const weekdayMinutes: Record<string, number> = {};
  for (let day = 1; day <= 7; day += 1) {
    const key = String(day);
    weekdayMinutes[key] = Math.round(clampNumber(rawWm[key], 0, 1440, Number(baseWm[key] ?? 0)));
  }
  const earliestHour = Math.round(clampNumber(source.earliestHour, 0, 23, base.earliestHour));
  let latestHour = Math.round(clampNumber(source.latestHour, 1, 24, base.latestHour));
  if (latestHour <= earliestHour) latestHour = Math.min(24, earliestHour + 1);
  const sessionMinutes = Math.max(15, roundTo(clampNumber(source.sessionMinutes, 15, 180, base.sessionMinutes), 5));
  const breakMinutes = Math.round(clampNumber(source.breakMinutes, 0, 60, base.breakMinutes));
  const bufferDays = Math.round(clampNumber(source.bufferDays, 0, 30, base.bufferDays));
  const bufferRatio = Math.round(clampNumber(source.bufferRatio, 0, 0.8, base.bufferRatio) * 1000) / 1000;
  const rawFreeDays = Array.isArray(source.freeDays) ? source.freeDays : base.freeDays;
  const freeDays = Array.from(new Set(rawFreeDays.filter((d): d is string => isValidDateKey(d)))).sort();
  return { weekdayMinutes, earliestHour, latestHour, sessionMinutes, breakMinutes, bufferDays, bufferRatio, freeDays };
}

export function getStoredPlannerConfig(): PlannerConfig {
  return normalizePlannerConfig(getSettings().planner as unknown as Record<string, unknown>);
}

export function savePlannerConfig(patch: Partial<PlannerConfig> | Record<string, unknown>): PlannerConfig {
  const current = getStoredPlannerConfig();
  const next = normalizePlannerConfig({ ...current, ...(patch && typeof patch === 'object' ? patch : {}) });
  setSetting('planner', next);
  return next;
}

/** Teilt eine Minute in möglichst gleich große Sitzungseinheiten (<= sessionMinutes, >= 15 Min.). */
export function unitizeDemand(totalMinutes: number, sessionMinutes: number): number[] {
  const total = Math.max(1, Math.round(totalMinutes));
  const session = Math.max(15, roundTo(Math.max(15, Number(sessionMinutes) || 50), 5));
  let count = Math.max(1, Math.ceil(total / session));
  count = Math.min(count, Math.max(1, Math.floor(total / MIN_UTIL_MINUTES)));
  const base = Math.floor(total / count / 5) * 5;
  const units = Array.from({ length: count }, () => Math.max(MIN_UTIL_MINUTES, base));
  let remainder = total - units.reduce((sum, value) => sum + value, 0);
  if (remainder < 0) return [total];
  let index = 0;
  let guard = 0;
  while (remainder >= 5 && guard < 5000) {
    const i = index % count;
    if (units[i] + 5 <= session) {
      units[i] += 5;
      remainder -= 5;
    }
    index += 1;
    guard += 1;
  }
  let tail = count - 1;
  while (remainder > 0) {
    units[((tail % count) + count) % count] += 1;
    remainder -= 1;
    tail -= 1;
  }
  return units;
}

function mergeIntervals(intervals: { startMs: number; endMs: number }[]): { startMs: number; endMs: number }[] {
  const sorted = intervals
    .filter((i) => Number.isFinite(i.startMs) && Number.isFinite(i.endMs) && i.endMs > i.startMs)
    .sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  const merged: { startMs: number; endMs: number }[] = [];
  for (const item of sorted) {
    const last = merged[merged.length - 1];
    if (last && item.startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, item.endMs);
    } else {
      merged.push({ ...item });
    }
  }
  return merged;
}

function subtractIntervals(
  base: { startMs: number; endMs: number }[],
  busy: { startMs: number; endMs: number }[],
): { startMs: number; endMs: number }[] {
  let free = [...base];
  for (const block of busy) {
    const next: { startMs: number; endMs: number }[] = [];
    for (const interval of free) {
      if (block.endMs <= interval.startMs || block.startMs >= interval.endMs) {
        next.push(interval);
        continue;
      }
      if (block.startMs > interval.startMs) next.push({ startMs: interval.startMs, endMs: block.startMs });
      if (block.endMs < interval.endMs) next.push({ startMs: block.endMs, endMs: interval.endMs });
    }
    free = next;
  }
  return free.filter((i) => i.endMs - i.startMs >= MIN_UTIL_MINUTES * 60_000);
}

function ceilToStep(ms: number, stepMinutes: number): number {
  const step = stepMinutes * 60_000;
  return Math.ceil(ms / step) * step;
}

function formatHoursDe(hours: number): string {
  const value = Math.max(0, hours);
  const digits = Math.abs(value - Math.round(value)) < 0.005 ? 0 : 1;
  return `${value.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits })} Std.`;
}

function formatMinutesDe(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} Min.`;
  if (m === 0) return `${h} Std.`;
  return `${h} Std. ${m} Min.`;
}

function formatDayDe(key: string): string {
  const d = parseDateKey(key);
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
}

function morningDate(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function normalizeExamDateKey(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
    const key = value.slice(0, 10);
    if (isValidDateKey(key)) return key;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value.slice(0, 10) : dateKey(parsed);
}

/** Lehnt eine Bewertung ab, wenn sie nicht den Regeln entspricht (wird beim Anwenden erneut geprüft). */
export function riskFor(
  remainingHours: number,
  learningDaysRemaining: number,
  availableHoursPerDay: number,
): { riskLevel: 'green' | 'yellow' | 'red'; riskLabel: ExamOverview['riskLabel'] } {
  if (remainingHours <= 0.01) return { riskLevel: 'green', riskLabel: 'Im Zeitplan' };
  if (learningDaysRemaining <= 0 || availableHoursPerDay <= 0.01) {
    return { riskLevel: 'red', riskLabel: 'Erheblicher Rückstand' };
  }
  const required = remainingHours / learningDaysRemaining;
  const ratio = required / availableHoursPerDay;
  if (ratio <= 0.65) return { riskLevel: 'green', riskLabel: 'Im Zeitplan' };
  if (ratio <= 1.0) return { riskLevel: 'yellow', riskLabel: 'Leichter Rückstand' };
  return { riskLevel: 'red', riskLabel: 'Erheblicher Rückstand' };
}

interface PlannedDemand {
  key: string;
  examId: string;
  examName: string;
  examDate: string;
  moduleId: string | null;
  topicId: string | null;
  title: string;
  kind: 'study' | 'review';
  totalMinutes: number;
  scheduledMinutes: number;
  units: number[];
  unitIndex: number;
  deadlineKey: string;
  deadlineInclusive: boolean;
  priority: number;
  difficulty: number;
  knowledge: number;
}

interface DayPlan {
  dayKey: string;
  usableCapacity: number;
  freeIntervals: { startMs: number; endMs: number }[];
}

function remainingMinutes(demand: PlannedDemand): number {
  return demand.units.slice(demand.unitIndex).reduce((sum, value) => sum + value, 0);
}

/** Noch verfügbare Kapazität (Minuten) bis zur Deadline – Basis der Dringlichkeitsbewertung. */
function remainingCapacityFor(
  demand: PlannedDemand,
  dayIndex: number,
  dayPlans: DayPlan[],
  prefix: number[],
): number {
  if (demand.kind === 'review') return dayPlans[dayIndex]?.usableCapacity ?? 0;
  let endCount = dayPlans.length;
  for (let i = dayIndex; i < dayPlans.length; i += 1) {
    if (dayPlans[i].dayKey >= demand.deadlineKey) {
      endCount = i;
      break;
    }
  }
  return Math.max(0, prefix[endCount] - prefix[dayIndex]);
}

function demandScore(demand: PlannedDemand, dayKey: string, remainingCapacity: number): number {
  const daysLeft = Math.max(0, daysBetween(dayKey, demand.deadlineKey));
  const progress = demand.totalMinutes > 0 ? demand.scheduledMinutes / demand.totalMinutes : 1;
  const remainingRatio = Math.max(0, 1 - progress);
  const priorityFactor = 0.7 + clampNumber(demand.priority, 1, 5, 3) / 5;
  const difficultyFactor = 0.7 + clampNumber(demand.difficulty, 1, 10, 5) / 10;
  const knowledgeFactor = 1.2 - clampNumber(demand.knowledge, 0, 100, 0) / 100 * 0.4;
  const kindFactor = demand.kind === 'review' ? 1.6 : 1;
  // Verhältnis von Restbedarf zu Restkapazität bis zur Deadline: verhindert, dass
  // dringende Prüfungen durch Fairness-Rotation andere Prüfungen verdrängen.
  const pressure = Math.min(10, remainingMinutes(demand) / Math.max(1, remainingCapacity));
  const pressureFactor = pressure * pressure + 0.02;
  return (
    kindFactor *
    Math.max(remainingRatio, 0.0001) ** 1.5 *
    (1 + 8 / (daysLeft + 1) ** 2) *
    pressureFactor *
    priorityFactor *
    difficultyFactor *
    knowledgeFactor
  );
}

function isDemandEligible(demand: PlannedDemand, dayKey: string): boolean {
  if (demand.unitIndex >= demand.units.length) return false;
  // Wiederholungen finden exakt an den gewünschten Wiederholungstagen statt.
  if (demand.kind === 'review') return dayKey === demand.deadlineKey;
  return dayKey < demand.deadlineKey;
}

function pickBestDemand(
  demands: PlannedDemand[],
  dayIndex: number,
  dayPlans: DayPlan[],
  prefix: number[],
  maxAllowed: number,
): PlannedDemand | null {
  const dayKey = dayPlans[dayIndex].dayKey;
  let best: PlannedDemand | null = null;
  let bestScore = -1;
  for (const demand of demands) {
    if (!isDemandEligible(demand, dayKey)) continue;
    const unit = demand.units[demand.unitIndex];
    if (unit === undefined || unit > maxAllowed) continue;
    const score = demandScore(demand, dayKey, remainingCapacityFor(demand, dayIndex, dayPlans, prefix));
    if (score > bestScore + 1e-12) {
      best = demand;
      bestScore = score;
    } else if (best && Math.abs(score - bestScore) <= 1e-12) {
      // Deterministischer Tie-Break: frühere Prüfung, Wiederholung zuerst, dann Titel.
      const examCmp = demand.examDate.localeCompare(best.examDate);
      if (examCmp < 0) {
        best = demand;
        bestScore = score;
      } else if (examCmp === 0) {
        if (demand.kind !== best.kind) {
          if (demand.kind === 'review') {
            best = demand;
            bestScore = score;
          }
        } else if (demand.key.localeCompare(best.key) < 0) {
          best = demand;
          bestScore = score;
        }
      }
    }
  }
  return best;
}

/**
 * Reine, deterministische Planungsfunktion. Erzeugt Lernblöcke aus Prüfungsbedarf,
 * Themen, Verfügbarkeit, belegten Zeiten, Puffern und Wiederholungstagen.
 * Es wird niemals Zeit erfunden oder ein Tageslimit überschritten.
 */
export function buildPlan(input: BuildPlanInput): GeneratePlanResult {
  const config = normalizePlannerConfig(input.config as unknown as Record<string, unknown>);
  const now = input.now;
  const nowMs = now.getTime();
  const todayKey = dateKey(now);
  const missedPastBlocks = Math.max(0, input.missedPastBlocks ?? 0);
  const fixedPreserved = Math.max(0, input.fixedPreserved ?? 0);

  const exams = input.exams
    .map((exam) => ({ ...exam, date: normalizeExamDateKey(exam.date) }))
    .filter((exam) => isValidDateKey(exam.date) && exam.date >= todayKey)
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'de') || a.id.localeCompare(b.id));

  if (exams.length === 0) {
    return {
      blocks: [],
      summary: {
        totalRequiredHours: 0,
        totalScheduledHours: 0,
        totalUnscheduledHours: 0,
        totalFixedFutureHours: 0,
        capacityHours: 0,
        usedCapacityHours: 0,
        examCount: 0,
        blockCount: 0,
        reviewBlocks: 0,
        missedPastBlocks,
        fixedPreserved,
        firstBlockAt: null,
        lastBlockAt: null,
      },
      warnings: ['Keine anstehenden Prüfungen gefunden. Lege zuerst Prüfungstermine an.'],
      unscheduled: [],
      perExam: [],
      overloadedDays: [],
      missedPastBlocks,
      fixedPreserved,
    };
  }

  const maxExamDateKey = exams[exams.length - 1].date;
  const horizonStartMs = parseDateKey(todayKey).getTime();
  const horizonEndMs = parseDateKey(addDaysKey(maxExamDateKey, 1)).getTime();

  // Fixierte Planblöcke reduzieren den noch zu planenden Bedarf der jeweiligen Prüfung.
  const fixedMinutesByExam = new Map<string, number>();
  for (const interval of input.busy) {
    if (interval.fixedPlanExamId) {
      const minutes = Math.max(0, Math.round((interval.endMs - interval.startMs) / 60_000));
      fixedMinutesByExam.set(interval.fixedPlanExamId, (fixedMinutesByExam.get(interval.fixedPlanExamId) ?? 0) + minutes);
    }
  }

  const mergedBusy = mergeIntervals(
    input.busy
      .filter((b) => b.endMs > horizonStartMs && b.startMs < horizonEndMs)
      .map((b) => ({ startMs: Math.max(b.startMs, horizonStartMs), endMs: Math.min(b.endMs, horizonEndMs) })),
  );

  const topicsByExam = new Map<string, PlannerTopicInput[]>();
  for (const topic of input.topics) {
    if (!topic.examId) continue;
    const list = topicsByExam.get(topic.examId) ?? [];
    list.push(topic);
    topicsByExam.set(topic.examId, list);
  }

  const demands: PlannedDemand[] = [];
  const perExamMap = new Map<
    string,
    {
      examId: string;
      examName: string;
      requiredMinutes: number;
      scheduledMinutes: number;
      studyScheduledMinutes: number;
      reviewScheduledMinutes: number;
      fixedMinutes: number;
      deadline: string;
      examDate: string;
      moduleColor: string;
    }
  >();
  const examOrder: string[] = [];

  for (const exam of exams) {
    const examDateKey = exam.date;
    const bufferDays = Math.max(0, Math.round(config.bufferDays));
    const deadlineExclusiveKey = addDaysKey(examDateKey, -bufferDays);
    const investedMinutes = Math.max(0, Number(input.investedMinutesByExam?.[exam.id] ?? 0));
    const remainingHours = Math.max(0, Number(exam.estimatedHours || 0) - investedMinutes / 60);
    const baseRemainingMinutes = Math.max(0, Math.round(remainingHours * 60));
    const fixedMinutes = fixedMinutesByExam.get(exam.id) ?? 0;
    const demandMinutes = Math.max(0, baseRemainingMinutes - fixedMinutes);

    examOrder.push(exam.id);
    perExamMap.set(exam.id, {
      examId: exam.id,
      examName: exam.name,
      requiredMinutes: baseRemainingMinutes,
      scheduledMinutes: 0,
      studyScheduledMinutes: 0,
      reviewScheduledMinutes: 0,
      fixedMinutes,
      deadline: deadlineExclusiveKey,
      examDate: examDateKey,
      moduleColor: exam.moduleColor || '',
    });

    if (baseRemainingMinutes <= 0) continue;

    // 1) Lernbedarf auf Themen verteilen.
    if (demandMinutes > 0) {
      const examTopics = topicsByExam.get(exam.id) ?? [];
      interface Allocation {
        topicId: string | null;
        name: string;
        minutes: number;
        difficulty: number;
        knowledge: number;
        status: string;
        order: number;
      }
      let allocations: Allocation[] = [];

      if (examTopics.length === 0) {
        allocations = [
          {
            topicId: null,
            name: 'Prüfungsvorbereitung',
            minutes: demandMinutes,
            difficulty: clampNumber(exam.difficulty, 1, 10, 5),
            knowledge: clampNumber(exam.knowledge, 0, 100, 0),
            status: 'offen',
            order: 0,
          },
        ];
      } else {
        const weights = examTopics.map((topic) => {
          const done = topic.status === 'erledigt' || Number(topic.knowledge) >= 100;
          const knowledge = clampNumber(topic.knowledge, 0, 100, 0);
          const difficulty = clampNumber(topic.difficulty, 1, 10, 5);
          const base = Math.max(1, Number(topic.estimatedMinutes) || 60);
          const effective = done ? 0.1 : Math.max(0.1, 1 - knowledge / 100);
          return base * effective * (0.6 + difficulty / 10);
        });
        const weightSum = weights.reduce((sum, value) => sum + value, 0) || 1;
        const raw = examTopics.map((topic, index) => ({
          topicId: topic.id,
          name: topic.name,
          raw: (demandMinutes * weights[index]) / weightSum,
          difficulty: clampNumber(topic.difficulty, 1, 10, 5),
          knowledge: clampNumber(topic.knowledge, 0, 100, 0),
          status: topic.status,
          order: index,
        }));
        const rounded = raw.map((item) => Math.floor(item.raw / 5) * 5);
        let rest = demandMinutes - rounded.reduce((sum, value) => sum + value, 0);
        // Rest bevorzugt an die größten Posten (deterministisch über Reihenfolge).
        const byRemainder = raw
          .map((item, index) => ({ index, fraction: item.raw - Math.floor(item.raw / 5) * 5 }))
          .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
        let cursor = 0;
        while (rest >= 5 && byRemainder.length > 0) {
          rounded[byRemainder[cursor % byRemainder.length].index] += 5;
          rest -= 5;
          cursor += 1;
        }
        if (rest > 0) {
          let largest = 0;
          for (let i = 1; i < rounded.length; i += 1) if (rounded[i] > rounded[largest]) largest = i;
          rounded[largest] += rest;
        }
        allocations = raw.map((item, index) => ({
          topicId: item.topicId,
          name: item.name,
          minutes: rounded[index],
          difficulty: item.difficulty,
          knowledge: item.knowledge,
          status: item.status,
          order: item.order,
        }));
        // Sehr kleine Anteile (< 15 Min.) dem größten Thema zuschlagen, damit keine Mini-Blöcke entstehen.
        if (allocations.length > 1) {
          let largest = 0;
          for (let i = 1; i < allocations.length; i += 1) {
            if (allocations[i].minutes > allocations[largest].minutes) largest = i;
          }
          for (let i = 0; i < allocations.length; i += 1) {
            if (i !== largest && allocations[i].minutes > 0 && allocations[i].minutes < MIN_UTIL_MINUTES) {
              allocations[largest].minutes += allocations[i].minutes;
              allocations[i].minutes = 0;
            }
          }
        }
        allocations = allocations.filter((item) => item.minutes > 0);
      }

      for (const allocation of allocations) {
        const units = unitizeDemand(allocation.minutes, config.sessionMinutes);
        demands.push({
          key: `study:${exam.id}:${allocation.topicId ?? 'synthetic'}:${allocation.order}`,
          examId: exam.id,
          examName: exam.name,
          examDate: examDateKey,
          moduleId: exam.moduleId ?? null,
          topicId: allocation.topicId,
          title: `${exam.name}: ${allocation.name}`,
          kind: 'study',
          totalMinutes: allocation.minutes,
          scheduledMinutes: 0,
          units,
          unitIndex: 0,
          deadlineKey: deadlineExclusiveKey,
          deadlineInclusive: false,
          priority: clampNumber(exam.priority, 1, 5, 3),
          difficulty: allocation.difficulty,
          knowledge: allocation.knowledge,
        });
      }
    }

    // 2) Wiederholungen an den gewünschten Tagen vor der Prüfung.
    const repeatDays = Array.from(
      new Set(
        (exam.repeatDays ?? [])
          .map((d) => Math.round(Number(d)))
          .filter((d) => Number.isFinite(d) && d >= 0 && d <= 365),
      ),
    ).sort((a, b) => b - a);
    for (const offset of repeatDays) {
      const targetKey = addDaysKey(examDateKey, -offset);
      const inclusiveKey = targetKey < examDateKey ? targetKey : addDaysKey(examDateKey, -1);
      if (inclusiveKey < todayKey) continue;
      const reviewMinutes = Math.max(MIN_UTIL_MINUTES, config.sessionMinutes);
      demands.push({
        key: `review:${exam.id}:${offset}`,
        examId: exam.id,
        examName: exam.name,
        examDate: examDateKey,
        moduleId: exam.moduleId ?? null,
        topicId: null,
        title: `Wiederholung: ${exam.name}`,
        kind: 'review',
        totalMinutes: reviewMinutes,
        scheduledMinutes: 0,
        units: unitizeDemand(reviewMinutes, config.sessionMinutes),
        unitIndex: 0,
        deadlineKey: inclusiveKey,
        deadlineInclusive: true,
        priority: clampNumber(exam.priority, 1, 5, 3),
        difficulty: clampNumber(exam.difficulty, 1, 10, 5),
        knowledge: clampNumber(exam.knowledge, 0, 100, 0),
      });
    }
  }

  const blocks: PlanBlock[] = [];
  const overloadedDays: { date: string; plannedMinutes: number; capacityMinutes: number }[] = [];
  let totalCapacityMinutes = 0;

  // 1) Verfügbare Tageskapazitäten und freie Zeitfenster vorberechnen.
  const dayPlans: DayPlan[] = [];
  for (let dayKey = todayKey; dayKey < maxExamDateKey; dayKey = addDaysKey(dayKey, 1)) {
    const dayDate = parseDateKey(dayKey);
    const weekday = isoWeekday(dayDate);
    let capacity = Math.round(clampNumber(config.weekdayMinutes[String(weekday)], 0, 1440, 0));
    if (config.freeDays.includes(dayKey)) capacity = 0;
    const windowMinutes = (config.latestHour - config.earliestHour) * 60;
    const usableCapacityBase = Math.floor(Math.min(capacity, windowMinutes) * (1 - config.bufferRatio));
    if (usableCapacityBase < MIN_UTIL_MINUTES) continue;

    const dayStart = dayDate.getTime();
    const windowEnd = dayStart + Math.min(24, config.latestHour) * 3_600_000;
    let windowStart = dayStart + config.earliestHour * 3_600_000;
    if (dayKey === todayKey) {
      const earliestFromNow = ceilToStep(nowMs + 15 * 60_000, 5);
      windowStart = Math.max(windowStart, earliestFromNow);
    }
    if (windowStart + MIN_UTIL_MINUTES * 60_000 > windowEnd) continue;

    const freeIntervals = subtractIntervals([{ startMs: windowStart, endMs: windowEnd }], mergedBusy);
    const freeMinutes = freeIntervals.reduce((sum, interval) => sum + Math.floor((interval.endMs - interval.startMs) / 60_000), 0);
    const usableCapacity = Math.min(usableCapacityBase, freeMinutes);
    if (usableCapacity < MIN_UTIL_MINUTES) continue;
    dayPlans.push({ dayKey, usableCapacity, freeIntervals });
    totalCapacityMinutes += usableCapacity;
  }
  const capacityPrefix: number[] = [0];
  for (const plan of dayPlans) capacityPrefix.push(capacityPrefix[capacityPrefix.length - 1] + plan.usableCapacity);

  // 2) Tag für Tag planen – nie über das Tageslimit, nie in belegte Zeiten, nie in die Vergangenheit.
  for (let dayIndex = 0; dayIndex < dayPlans.length; dayIndex += 1) {
    const { dayKey, usableCapacity, freeIntervals } = dayPlans[dayIndex];
    let remainingCapacity = usableCapacity;
    let plannedMinutes = 0;

    for (const interval of freeIntervals) {
      if (remainingCapacity < MIN_UTIL_MINUTES) break;
      let cursor = Math.max(interval.startMs, ceilToStep(interval.startMs, 1));
      while (remainingCapacity >= MIN_UTIL_MINUTES) {
        const maxAllowed = Math.min(
          config.sessionMinutes,
          remainingCapacity,
          Math.floor((interval.endMs - cursor) / 60_000),
        );
        if (maxAllowed < MIN_UTIL_MINUTES) break;
        const chosen = pickBestDemand(demands, dayIndex, dayPlans, capacityPrefix, maxAllowed);
        if (!chosen) break;
        const unitMinutes = chosen.units[chosen.unitIndex];
        if (unitMinutes === undefined) break;
        const startMs = cursor;
        const endMs = cursor + unitMinutes * 60_000;
        if (endMs > interval.endMs) break;

        blocks.push({
          id: crypto.randomUUID(),
          examId: chosen.examId,
          moduleId: chosen.moduleId,
          topicId: chosen.topicId,
          title: chosen.title,
          startAt: new Date(startMs).toISOString(),
          endAt: new Date(endMs).toISOString(),
          minutes: unitMinutes,
          kind: chosen.kind,
        });
        chosen.unitIndex += 1;
        chosen.scheduledMinutes += unitMinutes;
        remainingCapacity -= unitMinutes;
        plannedMinutes += unitMinutes;
        const info = perExamMap.get(chosen.examId);
        if (info) {
          info.scheduledMinutes += unitMinutes;
          if (chosen.kind === 'review') info.reviewScheduledMinutes += unitMinutes;
          else info.studyScheduledMinutes += unitMinutes;
        }
        cursor = endMs + config.breakMinutes * 60_000;
        if (cursor >= interval.endMs) break;
      }
    }

    if (usableCapacity > 0 && plannedMinutes > 0 && plannedMinutes >= Math.floor(usableCapacity * 0.95)) {
      overloadedDays.push({ date: dayKey, plannedMinutes, capacityMinutes: usableCapacity });
    }
  }

  // Nicht platzierte Bedarfe transparent ausweisen.
  const unscheduledMap = new Map<string, number>();
  const missedReviewMap = new Map<string, number>();
  const missedReviewDates = new Map<string, Set<string>>();
  for (const demand of demands) {
    const leftover = demand.units.slice(demand.unitIndex).reduce((sum, value) => sum + value, 0);
    if (leftover <= 0) continue;
    if (demand.kind === 'study') {
      unscheduledMap.set(demand.examId, (unscheduledMap.get(demand.examId) ?? 0) + leftover);
    } else {
      missedReviewMap.set(demand.examId, (missedReviewMap.get(demand.examId) ?? 0) + leftover);
      const dates = missedReviewDates.get(demand.examId) ?? new Set<string>();
      dates.add(demand.deadlineKey);
      missedReviewDates.set(demand.examId, dates);
    }
  }

  const perExam: PerExamPlanSummary[] = examOrder.map((examId) => {
    const info = perExamMap.get(examId)!;
    return {
      examId,
      examName: info.examName,
      requiredHours: round(info.requiredMinutes / 60, 2),
      scheduledHours: round(info.scheduledMinutes / 60, 2),
      unscheduledHours: round((unscheduledMap.get(examId) ?? 0) / 60, 2),
      reviewScheduledHours: round(info.reviewScheduledMinutes / 60, 2),
      fixedHours: round(info.fixedMinutes / 60, 2),
      deadline: info.deadline,
      examDate: info.examDate,
      moduleColor: info.moduleColor,
    };
  });

  const unscheduled = Array.from(unscheduledMap.entries())
    .filter(([, minutes]) => minutes > 0)
    .map(([examId, minutes]) => {
      const info = perExamMap.get(examId);
      return { examId, examName: info?.examName ?? 'Prüfung', hours: round(minutes / 60, 2) };
    })
    .sort((a, b) => b.hours - a.hours || a.examName.localeCompare(b.examName, 'de'));

  const warnings: string[] = [];
  for (const entry of unscheduled) {
    warnings.push(
      `Für „${entry.examName}“ fehlen ${formatHoursDe(entry.hours)} Lernzeit – die verfügbare Zeit reicht nicht aus.`,
    );
  }
  for (const [examId, minutes] of missedReviewMap.entries()) {
    const info = perExamMap.get(examId);
    const dates = Array.from(missedReviewDates.get(examId) ?? []).sort();
    warnings.push(
      `Wiederholung für „${info?.examName ?? 'Prüfung'}“ konnte nicht vollständig eingeplant werden (${formatMinutesDe(
        minutes,
      )} offen${dates.length ? `, Zieltag ${dates.map(formatDayDe).join(', ')}` : ''}).`,
    );
  }
  if (overloadedDays.length > 0) {
    const sample = overloadedDays
      .slice(0, 5)
      .map((d) => `${formatDayDe(d.date)} (${formatMinutesDe(d.plannedMinutes)}/${formatMinutesDe(d.capacityMinutes)})`)
      .join(', ');
    warnings.push(
      `Tageslimit nahezu ausgelastet an ${overloadedDays.length} ${overloadedDays.length === 1 ? 'Tag' : 'Tagen'}: ${sample}${
        overloadedDays.length > 5 ? ' …' : ''
      }. Plane bewusst Pausen ein.`,
    );
  }
  if (missedPastBlocks > 0) {
    warnings.push(
      `${missedPastBlocks} vergangene${
        missedPastBlocks === 1 ? 'r Planblock wurde' : ' Planblöcke wurden'
      } nicht abgeschlossen und ${missedPastBlocks === 1 ? 'wird' : 'werden'} bei der Übernahme durch den neuen Plan ersetzt.`,
    );
  }
  if (fixedPreserved > 0) {
    warnings.push(
      `${fixedPreserved} fixierte${
        fixedPreserved === 1 ? 'r Planblock bleibt' : ' Planblöcke bleiben'
      } erhalten und ${fixedPreserved === 1 ? 'wurde' : 'wurden'} in der Kapazitätsplanung berücksichtigt.`,
    );
  }

  const totalRequiredHours = round(perExam.reduce((sum, item) => sum + item.requiredHours, 0), 2);
  const totalScheduledMinutes = blocks.reduce((sum, block) => sum + block.minutes, 0);
  const totalUnscheduledHours = round(unscheduled.reduce((sum, item) => sum + item.hours, 0), 2);
  const totalFixedFutureMinutes = Array.from(fixedMinutesByExam.values()).reduce((sum, value) => sum + value, 0);

  return {
    blocks,
    summary: {
      totalRequiredHours,
      totalScheduledHours: round(totalScheduledMinutes / 60, 2),
      totalUnscheduledHours,
      totalFixedFutureHours: round(totalFixedFutureMinutes / 60, 2),
      capacityHours: round(totalCapacityMinutes / 60, 2),
      usedCapacityHours: round(totalScheduledMinutes / 60, 2),
      examCount: exams.length,
      blockCount: blocks.length,
      reviewBlocks: blocks.filter((block) => block.kind === 'review').length,
      missedPastBlocks,
      fixedPreserved,
      firstBlockAt: blocks[0]?.startAt ?? null,
      lastBlockAt: blocks[blocks.length - 1]?.endAt ?? null,
    },
    warnings,
    unscheduled,
    perExam,
    overloadedDays,
    missedPastBlocks,
    fixedPreserved,
  };
}

/* ------------------------------------------------------------------ */
/* Datenbankgestützte Funktionen                                       */
/* ------------------------------------------------------------------ */

export interface CalendarEventRow {
  id: string;
  title: string;
  start_at: string;
  end_at: string;
  all_day: number;
  type: string;
  fixed: number;
  source: string;
  exam_id: string | null;
  recurrence: string;
  recurrence_until: string | null;
  recurrence_config: string;
  module_id: string | null;
  topic_id: string | null;
  [key: string]: unknown;
}

interface ExamDbRow {
  id: string;
  semester_id: string | null;
  module_id: string | null;
  name: string;
  date: string;
  time: string;
  room: string;
  difficulty: number;
  priority: number;
  knowledge: number;
  estimated_hours: number;
  goal_grade: number | null;
  repeat_days: string;
  notes: string;
  module_name: string | null;
  module_color: string | null;
  created_at: string;
  updated_at: string;
}

interface TopicDbRow {
  id: string;
  module_id: string | null;
  exam_id: string | null;
  name: string;
  difficulty: number;
  estimated_minutes: number;
  knowledge: number;
  status: string;
  last_reviewed_at: string | null;
  next_review_at: string | null;
}

/**
 * Expandiert einen Kalendertermin (inkl. einfacher Wiederholungsregeln) in ein Zeitfenster.
 * Unterstützt daily, weekly (optional recurrence_config.days als ISO-Wochentage 1–7) und monthly.
 */
export function expandEventOccurrences(
  event: Pick<CalendarEventRow, 'start_at' | 'end_at' | 'recurrence' | 'recurrence_until' | 'recurrence_config'>,
  rangeStartMs: number,
  rangeEndMs: number,
): { startMs: number; endMs: number }[] {
  const start = new Date(event.start_at);
  const end = new Date(event.end_at);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) return [];
  const duration = end.getTime() - start.getTime();
  const recurrence = String(event.recurrence || 'none').toLowerCase();
  let untilMs = Number.POSITIVE_INFINITY;
  if (event.recurrence_until) {
    const raw = String(event.recurrence_until);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const d = parseDateKey(raw);
      d.setHours(23, 59, 59, 999);
      untilMs = d.getTime();
    } else {
      const parsed = Date.parse(raw);
      if (Number.isFinite(parsed)) untilMs = parsed;
    }
  }
  const limit = Math.min(rangeEndMs, untilMs);

  if (!['daily', 'weekly', 'monthly', 'yearly'].includes(recurrence)) {
    return start.getTime() <= rangeEndMs && end.getTime() >= rangeStartMs ? [{ startMs: start.getTime(), endMs: end.getTime() }] : [];
  }

  const config = safeJson<{ days?: number[] }>(event.recurrence_config, {});
  const weekdaySet =
    Array.isArray(config.days) && config.days.length > 0
      ? new Set(config.days.map((d) => Math.round(Number(d))).filter((d) => d >= 1 && d <= 7))
      : null;
  const startDay = morningDate(start);
  const startWeekday = isoWeekday(startDay);
  const cursor = new Date(startDay);
  const results: { startMs: number; endMs: number }[] = [];
  let guard = 0;

  while (cursor.getTime() <= limit && guard < 20_000) {
    guard += 1;
    let matches = false;
    if (recurrence === 'daily') matches = true;
    else if (recurrence === 'weekly') {
      const weekday = isoWeekday(cursor);
      matches = weekdaySet ? weekdaySet.has(weekday) : weekday === startWeekday;
    } else if (recurrence === 'monthly') matches = cursor.getDate() === start.getDate();
    else if (recurrence === 'yearly') matches = cursor.getDate() === start.getDate() && cursor.getMonth() === start.getMonth();

    if (matches && cursor.getTime() >= startDay.getTime()) {
      const occStart = new Date(
        cursor.getFullYear(),
        cursor.getMonth(),
        cursor.getDate(),
        start.getHours(),
        start.getMinutes(),
        start.getSeconds(),
        start.getMilliseconds(),
      ).getTime();
      if (occStart > untilMs) break;
      const occEnd = occStart + duration;
      if (occEnd >= rangeStartMs && occStart <= rangeEndMs) results.push({ startMs: occStart, endMs: occEnd });
      if (results.length >= 2500) break;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return results;
}

function startOfLocalDayMs(value: Date | string | number): number {
  const d = value instanceof Date ? value : new Date(value);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Wandelt Kalenderzeilen in belegte Zeitintervalle um (ohne nicht-fixierte Planblöcke). */
export function collectBusyIntervals(
  rows: CalendarEventRow[],
  exams: { id: string; date: string; time?: string }[],
  rangeStartMs: number,
  rangeEndMs: number,
): { startMs: number; endMs: number; fixedPlanExamId?: string | null }[] {
  const busy: { startMs: number; endMs: number; fixedPlanExamId?: string | null }[] = [];
  for (const row of rows) {
    const isPlan = row.source === 'plan';
    const isFixed = Boolean(row.fixed);
    if (isPlan && !isFixed) continue; // wird neu erzeugt
    if (row.type === 'deadline' && row.all_day) continue; // Fristen belegen keinen Zeitraum

    if (row.all_day) {
      const dayStart = startOfLocalDayMs(row.start_at);
      const nextDay = new Date(dayStart);
      nextDay.setDate(nextDay.getDate() + 1);
      const probe: Pick<CalendarEventRow, 'start_at' | 'end_at' | 'recurrence' | 'recurrence_until' | 'recurrence_config'> = {
        start_at: new Date(dayStart).toISOString(),
        end_at: nextDay.toISOString(),
        recurrence: row.recurrence || 'none',
        recurrence_until: row.recurrence_until,
        recurrence_config: row.recurrence_config,
      };
      // Ganztägige Termine: Wiederholung anhand des Tages, volle lokale Tage belegen.
      const recurrence = String(row.recurrence || 'none').toLowerCase();
      if (recurrence === 'none' || !['daily', 'weekly', 'monthly', 'yearly'].includes(recurrence)) {
        const occEnd = nextDay.getTime();
        if (occEnd >= rangeStartMs && dayStart <= rangeEndMs) {
          busy.push({ startMs: dayStart, endMs: occEnd, fixedPlanExamId: isPlan ? row.exam_id : null });
        }
      } else {
        const occurrences = expandEventOccurrences(probe, rangeStartMs, rangeEndMs);
        for (const occ of occurrences) {
          const occDayStart = startOfLocalDayMs(occ.startMs);
          const occNext = new Date(occDayStart);
          occNext.setDate(occNext.getDate() + 1);
          busy.push({ startMs: occDayStart, endMs: occNext.getTime(), fixedPlanExamId: isPlan ? row.exam_id : null });
        }
      }
      continue;
    }

    const occurrences = expandEventOccurrences(row, rangeStartMs, rangeEndMs);
    for (const occ of occurrences) {
      busy.push({ ...occ, fixedPlanExamId: isPlan ? row.exam_id : null });
    }
  }

  // Prüfungstermine selbst als belegte Zeit reservieren (2,5 Stunden inkl. Anfahrt/Nachbereitung).
  for (const exam of exams) {
    const key = normalizeExamDateKey(exam.date);
    if (!isValidDateKey(key)) continue;
    const [hour, minute] = String(exam.time || '09:00').split(':').map(Number);
    const d = parseDateKey(key);
    d.setHours(Number.isFinite(hour) ? hour : 9, Number.isFinite(minute) ? minute : 0, 0, 0);
    const startMs = d.getTime();
    const endMs = startMs + 150 * 60_000;
    if (endMs >= rangeStartMs && startMs <= rangeEndMs) busy.push({ startMs, endMs });
  }

  return busy;
}

function examTimeRange(exams: ExamDbRow[]): { startMs: number; endMs: number } | null {
  if (exams.length === 0) return null;
  const dates = exams.map((e) => normalizeExamDateKey(e.date)).filter(isValidDateKey).sort();
  if (dates.length === 0) return null;
  return {
    startMs: parseDateKey(dates[0]).getTime(),
    endMs: parseDateKey(addDaysKey(dates[dates.length - 1], 1)).getTime(),
  };
}

function parseRepeatDays(raw: string): number[] {
  return parseJsonArray<number>(raw)
    .map((d) => Math.round(Number(d)))
    .filter((d) => Number.isFinite(d) && d >= 0 && d <= 365)
    .sort((a, b) => a - b);
}

export function getPlannerOverview(now: Date = new Date()): PlannerOverview {
  const db = getDb();
  const config = getStoredPlannerConfig();
  const todayKey = dateKey(now);
  const nowMs = now.getTime();

  const examRows = db
    .prepare(
      `SELECT e.*, m.name AS module_name, m.color AS module_color
       FROM exams e LEFT JOIN modules m ON m.id = e.module_id
       ORDER BY e.date ASC, e.name COLLATE NOCASE ASC`,
    )
    .all() as ExamDbRow[];

  const topicRows = db.prepare('SELECT * FROM topics ORDER BY created_at ASC').all() as TopicDbRow[];
  const topicsByExam = new Map<string, TopicDbRow[]>();
  for (const topic of topicRows) {
    if (!topic.exam_id) continue;
    const list = topicsByExam.get(topic.exam_id) ?? [];
    list.push(topic);
    topicsByExam.set(topic.exam_id, list);
  }

  const investedRows = db
    .prepare(
      `SELECT module_id, COALESCE(SUM(focus_seconds), 0) AS seconds
       FROM sessions WHERE status = 'completed' AND module_id IS NOT NULL GROUP BY module_id`,
    )
    .all() as { module_id: string; seconds: number }[];
  const investedSecondsByModule = new Map<string, number>();
  for (const row of investedRows) investedSecondsByModule.set(row.module_id, Number(row.seconds) || 0);

  const futurePlanRows = db
    .prepare(
      `SELECT exam_id, start_at, end_at FROM calendar_events
       WHERE source = 'plan' AND exam_id IS NOT NULL AND end_at >= ?`,
    )
    .all(nowIso()) as { exam_id: string; start_at: string; end_at: string }[];
  const plannedMinutesByExam = new Map<string, number>();
  for (const row of futurePlanRows) {
    const minutes = Math.max(0, Math.round((Date.parse(row.end_at) - Date.parse(row.start_at)) / 60_000));
    if (!Number.isFinite(minutes)) continue;
    plannedMinutesByExam.set(row.exam_id, (plannedMinutesByExam.get(row.exam_id) ?? 0) + minutes);
  }

  const exams: ExamOverview[] = examRows
    .filter((row) => isValidDateKey(normalizeExamDateKey(row.date)))
    .map((row) => {
      const examDateKey = normalizeExamDateKey(row.date);
      const countdownDays = daysBetween(todayKey, examDateKey);
      const bufferDays = config.bufferDays;
      const deadlineExclusiveKey = addDaysKey(examDateKey, -bufferDays);

      let learningDaysRemaining = 0;
      let capacityMinutesSum = 0;
      for (let key = todayKey; key < deadlineExclusiveKey; key = addDaysKey(key, 1)) {
        const date = parseDateKey(key);
        if (config.freeDays.includes(key)) continue;
        const capacity = Math.round(clampNumber(config.weekdayMinutes[String(isoWeekday(date))], 0, 1440, 0));
        if (capacity <= 0) continue;
        learningDaysRemaining += 1;
        capacityMinutesSum += Math.min(capacity, (config.latestHour - config.earliestHour) * 60);
      }

      const availableHoursPerDay =
        learningDaysRemaining > 0
          ? round((capacityMinutesSum / learningDaysRemaining / 60) * (1 - config.bufferRatio), 2)
          : 0;
      const investedHours = round((row.module_id ? investedSecondsByModule.get(row.module_id) ?? 0 : 0) / 3600, 2);
      const estimatedHours = Math.max(0, Number(row.estimated_hours) || 0);
      const remainingHours = round(Math.max(0, estimatedHours - investedHours), 2);
      const requiredHoursPerDay =
        learningDaysRemaining > 0 ? round(remainingHours / learningDaysRemaining, 2) : round(remainingHours, 2);
      const plannedFutureHours = round((plannedMinutesByExam.get(row.id) ?? 0) / 60, 2);
      const planFulfillmentPercent =
        estimatedHours > 0
          ? Math.min(100, Math.round(((investedHours + plannedFutureHours) / estimatedHours) * 100))
          : investedHours > 0 || plannedFutureHours > 0
            ? 100
            : 0;

      const topics = topicsByExam.get(row.id) ?? [];
      const topicsDone = topics.filter((t) => t.status === 'erledigt' || Number(t.knowledge) >= 100).length;
      const topicProgressPercent =
        topics.length > 0
          ? Math.round(
              topics.reduce((sum, t) => sum + (t.status === 'erledigt' ? 100 : clampNumber(t.knowledge, 0, 100, 0)), 0) /
                topics.length,
            )
          : Math.round(clampNumber(row.knowledge, 0, 100, 0));

      const risk = riskFor(remainingHours, learningDaysRemaining, availableHoursPerDay);
      return {
        id: row.id,
        name: row.name,
        date: examDateKey,
        time: row.time || '09:00',
        room: row.room || '',
        moduleId: row.module_id,
        moduleName: row.module_name,
        moduleColor: row.module_color,
        semesterId: row.semester_id,
        difficulty: Number(row.difficulty) || 5,
        priority: Number(row.priority) || 3,
        knowledge: Number(row.knowledge) || 0,
        estimatedHours,
        investedHours,
        remainingHours,
        goalGrade: row.goal_grade === null || row.goal_grade === undefined ? null : Number(row.goal_grade),
        repeatDays: parseRepeatDays(row.repeat_days),
        notes: row.notes || '',
        topicsCount: topics.length,
        topicsDone,
        topicProgressPercent,
        countdownDays,
        learningDaysRemaining,
        requiredHoursPerDay,
        availableHoursPerDay,
        plannedFutureHours,
        planFulfillmentPercent,
        riskLevel: risk.riskLevel,
        riskLabel: risk.riskLabel,
        isPast: countdownDays < 0,
        deadline: deadlineExclusiveKey,
      };
    });

  const historyRow = db
    .prepare('SELECT id, description, created_at, after_json FROM plan_history ORDER BY created_at DESC LIMIT 1')
    .get() as { id: string; description: string; created_at: string; after_json: string } | undefined;
  const lastHistory = historyRow
    ? {
        id: historyRow.id,
        createdAt: historyRow.created_at,
        description: historyRow.description,
        count: parseJsonArray<unknown>(historyRow.after_json).length,
      }
    : null;

  void nowMs;
  return { exams, config, canUndo: Boolean(lastHistory), lastHistory };
}

/** Lädt alle relevanten Daten und erzeugt eine Vorschau, ohne etwas zu speichern. */
export function generatePlanPreview(configPatch?: Partial<PlannerConfig> | Record<string, unknown> | null): GeneratePlanResult {
  const db = getDb();
  const stored = getStoredPlannerConfig();
  const config = normalizePlannerConfig({ ...stored, ...(configPatch && typeof configPatch === 'object' ? configPatch : {}) });
  const now = new Date();
  const todayKey = dateKey(now);
  const nowMs = now.getTime();

  const examRows = db
    .prepare(
      `SELECT e.*, m.name AS module_name, m.color AS module_color
       FROM exams e LEFT JOIN modules m ON m.id = e.module_id
       WHERE e.date >= ? ORDER BY e.date ASC, e.name COLLATE NOCASE ASC`,
    )
    .all(todayKey) as ExamDbRow[];

  const exams: PlannerExamInput[] = examRows
    .filter((row) => isValidDateKey(normalizeExamDateKey(row.date)))
    .map((row) => ({
      id: row.id,
      name: row.name,
      date: normalizeExamDateKey(row.date),
      time: row.time,
      moduleId: row.module_id,
      moduleName: row.module_name,
      moduleColor: row.module_color,
      difficulty: Number(row.difficulty) || 5,
      priority: Number(row.priority) || 3,
      knowledge: Number(row.knowledge) || 0,
      estimatedHours: Number(row.estimated_hours) || 0,
      repeatDays: parseRepeatDays(row.repeat_days),
    }));

  const topicRows = db.prepare('SELECT * FROM topics').all() as TopicDbRow[];
  const topics: PlannerTopicInput[] = topicRows
    .filter((t) => t.exam_id)
    .map((t) => ({
      id: t.id,
      examId: t.exam_id as string,
      moduleId: t.module_id,
      name: t.name,
      difficulty: Number(t.difficulty) || 5,
      estimatedMinutes: Number(t.estimated_minutes) || 60,
      knowledge: Number(t.knowledge) || 0,
      status: t.status || 'offen',
    }));

  const investedRows = db
    .prepare(
      `SELECT module_id, COALESCE(SUM(focus_seconds), 0) AS seconds
       FROM sessions WHERE status = 'completed' AND module_id IS NOT NULL GROUP BY module_id`,
    )
    .all() as { module_id: string; seconds: number }[];
  const investedSecondsByModule = new Map<string, number>();
  for (const row of investedRows) investedSecondsByModule.set(row.module_id, Number(row.seconds) || 0);
  const investedMinutesByExam: Record<string, number> = {};
  for (const exam of exams) {
    investedMinutesByExam[exam.id] = exam.moduleId ? (investedSecondsByModule.get(exam.moduleId) ?? 0) / 60 : 0;
  }

  const range = examTimeRange(examRows);
  const missedRow = db
    .prepare(`SELECT COUNT(*) AS c FROM calendar_events WHERE source = 'plan' AND fixed = 0 AND end_at < ?`)
    .get(nowIso()) as { c: number };
  const fixedRows = db
    .prepare(`SELECT COUNT(*) AS c FROM calendar_events WHERE source = 'plan' AND fixed = 1 AND end_at >= ?`)
    .get(nowIso()) as { c: number };
  const missedPastBlocks = Number(missedRow?.c ?? 0);
  const fixedPreserved = Number(fixedRows?.c ?? 0);

  let busy: BusyInterval[] = [];
  if (range) {
    const eventRows = db.prepare('SELECT * FROM calendar_events').all() as unknown as CalendarEventRow[];
    // Abgelaufene fixierte Planblöcke von heute dürfen den Restbedarf nicht mehr reduzieren.
    const relevantRows = eventRows.filter(
      (row) => !(row.source === 'plan' && row.fixed && Date.parse(row.end_at) <= nowMs),
    );
    busy = collectBusyIntervals(relevantRows, examRows, parseDateKey(todayKey).getTime(), range.endMs);
  }

  return buildPlan({
    now,
    config,
    exams,
    topics,
    busy,
    investedMinutesByExam,
    missedPastBlocks,
    fixedPreserved,
  });
}

export interface PlanBlockInput {
  id?: string;
  examId?: string | null;
  moduleId?: string | null;
  topicId?: string | null;
  title?: string;
  startAt?: string;
  endAt?: string;
  minutes?: number;
  kind?: string;
}

interface CleanBlock {
  examId: string;
  moduleId: string | null;
  topicId: string | null;
  title: string;
  startMs: number;
  endMs: number;
  minutes: number;
  kind: 'study' | 'review';
  dayKey: string;
}

/** Validiert eine Vorschau und übernimmt sie als echte Kalenderblöcke. */
export function applyPlan(blocksInput: unknown): { ok: true; historyId: string; inserted: number } {
  if (!Array.isArray(blocksInput) || blocksInput.length === 0) {
    throw badRequest('Der Plan enthält keine Blöcke zum Übernehmen. Bitte berechne zuerst einen Plan.');
  }
  const db = getDb();
  const nowMs = Date.now();
  const now = nowIso();
  const config = getStoredPlannerConfig();
  const exams = db.prepare('SELECT id, date, time FROM exams').all() as { id: string; date: string; time: string }[];
  const examIds = new Set(exams.map((e) => e.id));
  const moduleIds = new Set((db.prepare('SELECT id FROM modules').all() as { id: string }[]).map((m) => m.id));
  const topicIds = new Set((db.prepare('SELECT id FROM topics').all() as { id: string }[]).map((t) => t.id));

  const clean: CleanBlock[] = [];
  for (const raw of blocksInput as PlanBlockInput[]) {
    if (!raw || typeof raw !== 'object') throw badRequest('Ungültiger Planblock.');
    const title = String(raw.title ?? '').trim().slice(0, 200);
    if (!title) throw badRequest('Ein Planblock hat keinen Titel.');
    const examId = typeof raw.examId === 'string' ? raw.examId : '';
    if (!examIds.has(examId)) throw badRequest(`Der Block „${title}“ verweist auf eine unbekannte Prüfung.`);
    const startMs = Date.parse(String(raw.startAt ?? ''));
    const endMs = Date.parse(String(raw.endAt ?? ''));
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      throw badRequest(`Der Block „${title}“ hat ungültige Start- oder Endzeiten.`);
    }
    const minutes = Math.round((endMs - startMs) / 60_000);
    if (minutes < 5) throw badRequest(`Der Block „${title}“ ist kürzer als 5 Minuten.`);
    if (startMs < nowMs - 60_000) {
      throw badRequest(`Der Block „${title}“ liegt in der Vergangenheit. Bitte berechne den Plan neu.`);
    }
    clean.push({
      examId,
      moduleId: raw.moduleId && moduleIds.has(raw.moduleId) ? raw.moduleId : null,
      topicId: raw.topicId && topicIds.has(raw.topicId) ? raw.topicId : null,
      title,
      startMs,
      endMs,
      minutes,
      kind: raw.kind === 'review' ? 'review' : 'study',
      dayKey: dateKey(new Date(startMs)),
    });
  }

  clean.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  for (let i = 1; i < clean.length; i += 1) {
    if (clean[i].startMs < clean[i - 1].endMs) {
      throw badRequest(`Die Blöcke „${clean[i - 1].title}“ und „${clean[i].title}“ überschneiden sich.`);
    }
  }

  const minStart = clean[0].startMs;
  const maxEnd = clean.reduce((max, block) => Math.max(max, block.endMs), 0);
  const eventRows = db.prepare('SELECT * FROM calendar_events').all() as unknown as CalendarEventRow[];
  const busy = collectBusyIntervals(eventRows, exams, minStart, maxEnd);
  const mergedBusy = mergeIntervals(busy.map((b) => ({ startMs: b.startMs, endMs: b.endMs })));
  for (const block of clean) {
    const overlap = mergedBusy.find((b) => b.startMs < block.endMs && b.endMs > block.startMs);
    if (overlap) {
      throw badRequest(`Der Block „${block.title}“ überschneidet sich mit einem vorhandenen Termin.`);
    }
  }

  // Fixierte Planblöcke pro Tag für die Kapazitätsprüfung.
  const fixedMinutesByDay = new Map<string, number>();
  for (const interval of busy) {
    if (!interval.fixedPlanExamId) continue;
    let cursor = interval.startMs;
    let guard = 0;
    while (cursor < interval.endMs && guard < 500) {
      guard += 1;
      const current = new Date(cursor);
      const nextDayMs = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1).getTime();
      const segEnd = Math.min(interval.endMs, nextDayMs);
      const dayKey = dateKey(current);
      const minutes = Math.max(0, Math.round((segEnd - cursor) / 60_000));
      if (minutes > 0) fixedMinutesByDay.set(dayKey, (fixedMinutesByDay.get(dayKey) ?? 0) + minutes);
      if (segEnd <= cursor) break;
      cursor = segEnd;
    }
  }

  const newMinutesByDay = new Map<string, number>();
  for (const block of clean) {
    if (config.freeDays.includes(block.dayKey)) {
      throw badRequest(`Am ${block.dayKey} ist ein freier Tag – dort darf kein Lernblock liegen.`);
    }
    const date = new Date(block.startMs);
    const minutesOfDayStart = date.getHours() * 60 + date.getMinutes();
    const minutesOfDayEnd = minutesOfDayStart + Math.round((block.endMs - block.startMs) / 60_000);
    if (minutesOfDayStart < config.earliestHour * 60 || minutesOfDayEnd > config.latestHour * 60) {
      throw badRequest(
        `Der Block „${block.title}“ liegt außerhalb des Lernzeitfensters (${String(config.earliestHour).padStart(2, '0')}:00–${String(
          config.latestHour,
        ).padStart(2, '0')}:00 Uhr).`,
      );
    }
    newMinutesByDay.set(block.dayKey, (newMinutesByDay.get(block.dayKey) ?? 0) + block.minutes);
  }

  for (const [dayKey, newMinutes] of newMinutesByDay.entries()) {
    const date = parseDateKey(dayKey);
    const cap = Math.round(clampNumber(config.weekdayMinutes[String(isoWeekday(date))], 0, 1440, 0));
    const fixed = fixedMinutesByDay.get(dayKey) ?? 0;
    if (fixed + newMinutes > cap + 0.01) {
      throw badRequest(
        `Am ${dayKey} würde das Tageslimit von ${cap} Min. überschritten (fixierte Blöcke: ${fixed} Min., neue Blöcke: ${newMinutes} Min.).`,
      );
    }
  }

  const moduleColors = new Map<string, string>();
  for (const row of db.prepare('SELECT id, color FROM modules').all() as { id: string; color: string }[]) {
    moduleColors.set(row.id, row.color);
  }

  const historyId = crypto.randomUUID();
  const tx = db.transaction(() => {
    const beforeRows = db.prepare(`SELECT * FROM calendar_events WHERE source = 'plan'`).all() as Record<string, unknown>[];
    const insertEvent = db.prepare(
      `INSERT INTO calendar_events (
        id, title, description, start_at, end_at, all_day, type, module_id, topic_id, task_id, exam_id, session_id,
        recurrence, recurrence_until, recurrence_config, fixed, completed, source, plan_history_id, color, created_at, updated_at
      ) VALUES (
        @id, @title, @description, @start_at, @end_at, 0, 'study', @module_id, @topic_id, NULL, @exam_id, NULL,
        'none', NULL, '{}', 0, 0, 'plan', @plan_history_id, @color, @created_at, @updated_at
      )`,
    );
    const afterRows: Record<string, unknown>[] = [];

    db.prepare('INSERT INTO plan_history (id, description, before_json, after_json, created_at) VALUES (?, ?, ?, ?, ?)').run(
      historyId,
      `Lernplan mit ${clean.length} Blöcken`,
      JSON.stringify(beforeRows),
      '[]',
      now,
    );

    db.prepare(`DELETE FROM calendar_events WHERE source = 'plan' AND fixed = 0`).run();

    for (const block of clean) {
      const row = {
        id: crypto.randomUUID(),
        title: block.title,
        description: block.kind === 'review' ? 'Wiederholungsblock (automatisch geplant)' : 'Lernblock (automatisch geplant)',
        start_at: new Date(block.startMs).toISOString(),
        end_at: new Date(block.endMs).toISOString(),
        module_id: block.moduleId,
        topic_id: block.topicId,
        exam_id: block.examId,
        plan_history_id: historyId,
        color: block.moduleId ? moduleColors.get(block.moduleId) ?? '' : '',
        created_at: now,
        updated_at: now,
      };
      insertEvent.run(row);
      afterRows.push(row);
    }

    db.prepare('UPDATE plan_history SET after_json = ? WHERE id = ?').run(JSON.stringify(afterRows), historyId);
    return afterRows.length;
  });

  const inserted = tx();
  return { ok: true, historyId, inserted };
}

/** Macht die letzte (oder eine angegebene) Planübernahme rückgängig. */
export function undoPlan(historyId?: string): { ok: true; restored: number } {
  const db = getDb();
  const history = historyId
    ? (db.prepare('SELECT * FROM plan_history WHERE id = ?').get(historyId) as
        | { id: string; before_json: string }
        | undefined)
    : (db.prepare('SELECT * FROM plan_history ORDER BY created_at DESC LIMIT 1').get() as
        | { id: string; before_json: string }
        | undefined);
  if (!history) throw notFound('Keine Planübernahme zum Rückgängigmachen vorhanden.');

  const beforeRows = parseJsonArray<Record<string, unknown>>(history.before_json);
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM calendar_events WHERE plan_history_id = ?').run(history.id);
    if (beforeRows.length > 0) {
      const columns = Object.keys(beforeRows[0]).filter((col) => /^[a-z_]+$/.test(col));
      const columnList = columns.map((c) => `"${c}"`).join(', ');
      const valueList = columns.map((c) => `@${c}`).join(', ');
      const stmt = db.prepare(`INSERT OR REPLACE INTO calendar_events (${columnList}) VALUES (${valueList})`);
      for (const row of beforeRows) {
        const bind: Record<string, string | number | null> = {};
        for (const col of columns) {
          const value = row[col];
          bind[col] = value === undefined || value === null ? null : (value as string | number);
        }
        stmt.run(bind);
      }
    }
    db.prepare('DELETE FROM plan_history WHERE id = ?').run(history.id);
  });
  tx();
  return { ok: true, restored: beforeRows.length };
}

export const __test__ = { mergeIntervals, subtractIntervals, DEMAND_MIN: MIN_UTIL_MINUTES, DAY_MS };
