import crypto from 'node:crypto';
import { getDb } from '../db';
import { badRequest, conflict, notFound } from '../lib/errors';
import { nowIso, parseJsonArray, round, safeJson } from '../lib/time';
import { getSettings, PomodoroConfig } from './settings';
import { finalizeStudySession } from './gamification';

export type TimerMode = 'pomodoro' | 'countdown' | 'stopwatch' | 'flowtime' | 'deep_work';
export type TimerStatus = 'running' | 'paused' | 'completed' | 'cancelled';
export type TimerPhase = 'focus' | 'short_break' | 'long_break' | 'break';

const MODES: TimerMode[] = ['pomodoro', 'countdown', 'stopwatch', 'flowtime', 'deep_work'];
const MAX_TIMER_SECONDS = 24 * 60 * 60;

interface SessionRow {
  id: string;
  mode: TimerMode;
  status: TimerStatus;
  phase: TimerPhase;
  module_id: string | null;
  topic_id: string | null;
  task_id: string | null;
  method: string;
  goal: string;
  tags: string;
  planned_seconds: number;
  phase_started_at: string | null;
  phase_ends_at: string | null;
  remaining_seconds: number | null;
  focus_seconds: number;
  break_seconds: number;
  pause_seconds: number;
  rounds_planned: number;
  rounds_completed: number;
  pomodoro_config: string;
  auto_advance: number;
  awaiting_phase_switch: number;
  started_at: string;
  ended_at: string | null;
  last_seen_at: string | null;
  pause_started_at: string | null;
  owner_token: string | null;
  client_id: string | null;
  pending_gap: string | null;
  laps: string;
  distractions: number;
  ended_early: number;
  notes: string;
  concentration: number | null;
  success: number | null;
  difficulty: number | null;
  satisfaction: number | null;
  learned: string;
  repeat_text: string;
  distraction_text: string;
  next_step: string;
  journaled_at: string | null;
  sound_mix: string;
  environment: string;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
}

interface SnapshotState {
  status: TimerStatus;
  phase: TimerPhase;
  phaseStartedAt: string | null;
  phaseEndsAt: string | null;
  remainingSeconds: number | null;
  focusSeconds: number;
  breakSeconds: number;
  pauseSeconds: number;
  roundsCompleted: number;
  awaitingPhaseSwitch: number;
}

export interface PendingGap {
  from: string;
  to: string;
  seconds: number;
  preState: SnapshotState;
}

export interface TimerLap {
  label: string;
  atSeconds: number;
  createdAt: string;
}

export interface TimerView {
  id: string;
  mode: TimerMode;
  status: TimerStatus;
  phase: TimerPhase;
  moduleId: string | null;
  topicId: string | null;
  taskId: string | null;
  method: string;
  goal: string;
  tags: string[];
  plannedSeconds: number;
  phaseStartedAt: string | null;
  phaseEndsAt: string | null;
  remainingSeconds: number | null;
  focusSeconds: number;
  breakSeconds: number;
  pauseSeconds: number;
  roundsPlanned: number;
  roundsCompleted: number;
  pomodoroConfig: Partial<PomodoroConfig>;
  autoAdvance: boolean;
  awaitingPhaseSwitch: boolean;
  startedAt: string;
  endedAt: string | null;
  lastSeenAt: string | null;
  pauseStartedAt: string | null;
  pendingGap: PendingGap | null;
  laps: TimerLap[];
  distractions: number;
  endedEarly: boolean;
  notes: string;
  concentration: number | null;
  success: number | null;
  difficulty: number | null;
  satisfaction: number | null;
  learned: string;
  repeatText: string;
  distractionText: string;
  nextStep: string;
  journaledAt: string | null;
  soundMix: string;
  environment: string;
  createdAt: string;
  updatedAt: string;
  serverNow: string;
  owned: boolean;
  requiresGapResolution: boolean;
}

export interface StartSessionInput {
  mode: TimerMode;
  ownerToken: string;
  clientId?: string;
  moduleId?: string | null;
  topicId?: string | null;
  taskId?: string | null;
  method?: string;
  goal?: string;
  tags?: string[];
  plannedSeconds?: number;
  pomodoro?: Partial<PomodoroConfig>;
  autoAdvance?: boolean;
  soundMix?: string;
  environment?: string;
}

function getRow(id: string): SessionRow | undefined {
  return getDb().prepare('SELECT * FROM sessions WHERE id = ?').get(id) as SessionRow | undefined;
}

function getActiveRow(): SessionRow | undefined {
  return getDb()
    .prepare(`SELECT * FROM sessions WHERE status IN ('running', 'paused') ORDER BY started_at DESC LIMIT 1`)
    .get() as SessionRow | undefined;
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function parseMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function toView(row: SessionRow, ownerToken?: string | null): TimerView {
  const pendingGap = row.pending_gap ? safeJson<PendingGap | null>(row.pending_gap, null) : null;
  return {
    id: row.id,
    mode: row.mode,
    status: row.status,
    phase: row.phase,
    moduleId: row.module_id,
    topicId: row.topic_id,
    taskId: row.task_id,
    method: row.method,
    goal: row.goal,
    tags: parseJsonArray<string>(row.tags),
    plannedSeconds: row.planned_seconds,
    phaseStartedAt: row.phase_started_at,
    phaseEndsAt: row.phase_ends_at,
    remainingSeconds: row.remaining_seconds,
    focusSeconds: row.focus_seconds,
    breakSeconds: row.break_seconds,
    pauseSeconds: row.pause_seconds,
    roundsPlanned: row.rounds_planned,
    roundsCompleted: row.rounds_completed,
    pomodoroConfig: safeJson<Partial<PomodoroConfig>>(row.pomodoro_config, {}),
    autoAdvance: Boolean(row.auto_advance),
    awaitingPhaseSwitch: Boolean(row.awaiting_phase_switch),
    startedAt: row.started_at,
    endedAt: row.ended_at,
    lastSeenAt: row.last_seen_at,
    pauseStartedAt: row.pause_started_at,
    pendingGap,
    laps: safeJson<TimerLap[]>(row.laps, []),
    distractions: row.distractions,
    endedEarly: Boolean(row.ended_early),
    notes: row.notes,
    concentration: row.concentration,
    success: row.success,
    difficulty: row.difficulty,
    satisfaction: row.satisfaction,
    learned: row.learned,
    repeatText: row.repeat_text,
    distractionText: row.distraction_text,
    nextStep: row.next_step,
    journaledAt: row.journaled_at,
    soundMix: row.sound_mix,
    environment: row.environment,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    serverNow: nowIso(),
    owned: Boolean(ownerToken && row.owner_token && row.owner_token === ownerToken),
    requiresGapResolution: Boolean(pendingGap),
  };
}

function persist(row: SessionRow): void {
  getDb()
    .prepare(
      `UPDATE sessions SET
        module_id = @module_id, topic_id = @topic_id, task_id = @task_id,
        status = @status, phase = @phase, phase_started_at = @phase_started_at,
        phase_ends_at = @phase_ends_at, remaining_seconds = @remaining_seconds,
        focus_seconds = @focus_seconds, break_seconds = @break_seconds,
        pause_seconds = @pause_seconds, rounds_completed = @rounds_completed,
        awaiting_phase_switch = @awaiting_phase_switch, ended_at = @ended_at,
        last_seen_at = @last_seen_at, pause_started_at = @pause_started_at,
        owner_token = @owner_token, pending_gap = @pending_gap, laps = @laps,
        distractions = @distractions, ended_early = @ended_early, notes = @notes,
        updated_at = @updated_at
      WHERE id = @id`,
    )
    .run(row);
}

function snapshotState(row: SessionRow): SnapshotState {
  return {
    status: row.status,
    phase: row.phase,
    phaseStartedAt: row.phase_started_at,
    phaseEndsAt: row.phase_ends_at,
    remainingSeconds: row.remaining_seconds,
    focusSeconds: row.focus_seconds,
    breakSeconds: row.break_seconds,
    pauseSeconds: row.pause_seconds,
    roundsCompleted: row.rounds_completed,
    awaitingPhaseSwitch: row.awaiting_phase_switch,
  };
}

function restoreSnapshot(row: SessionRow, pre: SnapshotState): void {
  row.status = pre.status;
  row.phase = pre.phase;
  row.phase_started_at = pre.phaseStartedAt;
  row.phase_ends_at = pre.phaseEndsAt;
  row.remaining_seconds = pre.remainingSeconds;
  row.focus_seconds = pre.focusSeconds;
  row.break_seconds = pre.breakSeconds;
  row.pause_seconds = pre.pauseSeconds;
  row.rounds_completed = pre.roundsCompleted;
  row.awaiting_phase_switch = pre.awaitingPhaseSwitch;
}

function getPomodoro(row: SessionRow): PomodoroConfig {
  const defaults = getSettings().timer.pomodoro;
  const saved = safeJson<Partial<PomodoroConfig>>(row.pomodoro_config, {});
  return {
    focusMinutes: Number(saved.focusMinutes ?? defaults.focusMinutes),
    shortBreakMinutes: Number(saved.shortBreakMinutes ?? defaults.shortBreakMinutes),
    longBreakMinutes: Number(saved.longBreakMinutes ?? defaults.longBreakMinutes),
    rounds: Number(saved.rounds ?? row.rounds_planned ?? defaults.rounds),
    autoStart: saved.autoStart ?? defaults.autoStart,
  };
}

/**
 * Verbucht ein Zeitintervall [fromMs, toMs] regelkonform auf die Sitzung.
 * - Fokuszeit wird nur in Phase "focus" gezählt.
 * - Zeitlich begrenzte Phasen enden exakt an phase_ends_at.
 * - Pomodoro wechselt automatisch oder wartet (awaiting_phase_switch).
 * - Countdown/Deep-Work mit Limit werden bei Ablauf abgeschlossen.
 */
function processSegment(row: SessionRow, fromMs: number, toMs: number): void {
  if (row.status !== 'running') return;
  let cursor = Math.max(0, fromMs);
  if (toMs <= cursor) return;
  const config = getPomodoro(row);
  let guard = 0;

  while (cursor < toMs && row.status === 'running' && guard < 500) {
    guard += 1;
    const endsAt = parseMs(row.phase_ends_at);
    const isFocus = row.phase === 'focus';

    if (endsAt === null) {
      const seconds = Math.round((toMs - cursor) / 1000);
      if (isFocus) row.focus_seconds += seconds;
      else row.break_seconds += seconds;
      cursor = toMs;
      break;
    }

    if (endsAt <= cursor) {
      // Phase ist zum Cursor-Zeitpunkt bereits abgelaufen: Übergang ohne Zeitgutschrift.
      if (!finishPhase(row, endsAt, config)) break;
      continue;
    }

    const segmentEnd = Math.min(toMs, endsAt);
    const seconds = Math.round((segmentEnd - cursor) / 1000);
    if (isFocus) row.focus_seconds += seconds;
    else row.break_seconds += seconds;
    cursor = segmentEnd;

    if (cursor >= endsAt) {
      if (!finishPhase(row, endsAt, config)) break;
    }
  }
}

/** Beendet eine abgelaufene Phase. Gibt true zurück, wenn die Sitzung weiterläuft. */
function finishPhase(row: SessionRow, endedAtMs: number, config: PomodoroConfig): boolean {
  const endedAt = iso(endedAtMs);

  if (row.phase === 'focus') {
    if (row.mode === 'countdown' || row.mode === 'deep_work') {
      row.status = 'completed';
      row.ended_at = endedAt;
      row.ended_early = 0;
      row.remaining_seconds = null;
      row.awaiting_phase_switch = 0;
      return false;
    }
    if (row.mode === 'pomodoro') {
      row.rounds_completed += 1;
      // Nach jeder vollen Runde folgt eine Pause; nach der letzten Runde die lange Pause.
      // Die Sitzung endet erst, wenn auch diese Pause abgelaufen ist.
      const nextPhase: TimerPhase =
        row.rounds_completed % Math.max(1, row.rounds_planned) === 0 ? 'long_break' : 'short_break';
      const breakSeconds =
        (nextPhase === 'long_break' ? config.longBreakMinutes : config.shortBreakMinutes) * 60;
      row.phase = nextPhase;
      if (row.auto_advance) {
        row.phase_started_at = endedAt;
        row.phase_ends_at = iso(endedAtMs + breakSeconds * 1000);
        row.remaining_seconds = null;
        row.awaiting_phase_switch = 0;
        return true;
      }
      row.status = 'paused';
      row.awaiting_phase_switch = 1;
      row.phase_started_at = null;
      row.phase_ends_at = null;
      row.remaining_seconds = breakSeconds * 1000;
      row.pause_started_at = endedAt;
      return false;
    }
    // Stopwatch/Flowtime haben keine zeitlich begrenzte Fokusphase.
    return false;
  }

  // Pause beendet
  if (row.mode === 'pomodoro') {
    if (row.rounds_completed >= row.rounds_planned) {
      // Lange Pause nach der letzten Runde abgelaufen -> Sitzung regulär abschließen.
      row.status = 'completed';
      row.ended_at = endedAt;
      row.ended_early = 0;
      row.remaining_seconds = null;
      row.awaiting_phase_switch = 0;
      return false;
    }
    const focusSeconds = Math.max(60, Math.round(config.focusMinutes * 60));
    row.phase = 'focus';
    if (row.auto_advance) {
      row.phase_started_at = endedAt;
      row.phase_ends_at = iso(endedAtMs + focusSeconds * 1000);
      row.remaining_seconds = null;
      row.awaiting_phase_switch = 0;
      return true;
    }
    row.status = 'paused';
    row.awaiting_phase_switch = 1;
    row.phase_started_at = null;
    row.phase_ends_at = null;
    row.remaining_seconds = focusSeconds * 1000;
    row.pause_started_at = endedAt;
    return false;
  }
  return false;
}

/** Führt die Sitzung bis nowMs fort. Erkennt Abwesenheitslücken. */
function advanceRow(row: SessionRow, nowMs: number, gapThresholdMs: number): void {
  if (row.status !== 'running') {
    row.last_seen_at = iso(nowMs);
    row.updated_at = iso(nowMs);
    return;
  }
  if (row.pending_gap) {
    row.last_seen_at = iso(nowMs);
    row.updated_at = iso(nowMs);
    return;
  }
  const lastMs = parseMs(row.last_seen_at);
  if (lastMs === null) {
    row.last_seen_at = iso(nowMs);
    row.updated_at = iso(nowMs);
    return;
  }
  if (lastMs > nowMs + 1000) {
    // Systemuhr wurde zurückgestellt: keine negative Zeit, ab jetzt weiterzählen.
    row.phase_started_at = row.phase_ends_at ? iso(nowMs + Math.max(0, (parseMs(row.phase_ends_at) ?? nowMs) - lastMs)) : iso(nowMs);
    row.last_seen_at = iso(nowMs);
    row.updated_at = iso(nowMs);
    return;
  }
  const gapMs = nowMs - lastMs;
  if (gapMs > gapThresholdMs) {
    row.pending_gap = JSON.stringify({
      from: iso(lastMs),
      to: iso(nowMs),
      seconds: Math.round(gapMs / 1000),
      preState: snapshotState(row),
    } satisfies PendingGap);
    row.last_seen_at = iso(nowMs);
    row.updated_at = iso(nowMs);
    return;
  }
  processSegment(row, lastMs, nowMs);
  row.last_seen_at = iso(nowMs);
  row.updated_at = iso(nowMs);
}

function afterRowMaybeCompleted(row: SessionRow): void {
  if (row.status === 'completed') {
    finalizeStudySession(row.id);
  }
}

function gapThresholdMs(): number {
  const settings = getSettings();
  const seconds = Number(settings.timer.gapThresholdSeconds ?? 120);
  return Math.max(30, Math.min(3600, seconds)) * 1000;
}

function requireActive(): SessionRow {
  const row = getActiveRow();
  if (!row) throw notFound('Keine aktive Lernsitzung.');
  return row;
}

function requireOwner(row: SessionRow, ownerToken: string): void {
  if (!ownerToken) throw badRequest('Besitzer-Token fehlt.');
  if (row.owner_token !== ownerToken) {
    throw conflict('Diese Sitzung wird bereits in einem anderen Tab oder Fenster gesteuert.');
  }
}

/** Aktualisiert eine aktive Sitzung für den Besitzer inklusive Lückenerkennung. */
function syncRow(row: SessionRow, nowMs = Date.now()): void {
  advanceRow(row, nowMs, gapThresholdMs());
  persist(row);
  afterRowMaybeCompleted(row);
}

function clampSeconds(value: unknown, fallback: number, min = 60): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(MAX_TIMER_SECONDS, Math.max(min, Math.round(num)));
}

function clampMinutes(value: unknown, fallback: number, min = 1, max = 240): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function startSession(input: StartSessionInput): TimerView {
  const db = getDb();
  const ownerToken = String(input.ownerToken ?? '').trim();
  if (!ownerToken) throw badRequest('Besitzer-Token fehlt.');
  const mode = input.mode;
  if (!MODES.includes(mode)) throw badRequest('Unbekannter Timer-Modus.');

  const active = getActiveRow();
  if (active) {
    // Besitzer kann nach Doppelklick dieselbe Sitzung erhalten, alle anderen nicht.
    if (active.owner_token === ownerToken) return toView(active, ownerToken);
    throw conflict('Es läuft bereits eine aktive Lernsitzung. Bitte beende oder übernimm sie zuerst.');
  }

  const now = Date.now();
  const settings = getSettings();
  const nowString = iso(now);
  const id = crypto.randomUUID();
  const defaultPomodoro = settings.timer.pomodoro;
  let plannedSeconds = 0;
  let phaseEndsAt: string | null = null;
  let roundsPlanned = 1;
  let roundsCompleted = 0;
  let pomodoroConfig: PomodoroConfig = {
    focusMinutes: defaultPomodoro.focusMinutes,
    shortBreakMinutes: defaultPomodoro.shortBreakMinutes,
    longBreakMinutes: defaultPomodoro.longBreakMinutes,
    rounds: defaultPomodoro.rounds,
    autoStart: input.autoAdvance ?? defaultPomodoro.autoStart,
  };
  let autoAdvance = 1;

  if (mode === 'pomodoro') {
    pomodoroConfig = {
      focusMinutes: clampMinutes(input.pomodoro?.focusMinutes, defaultPomodoro.focusMinutes, 1, 240),
      shortBreakMinutes: clampMinutes(input.pomodoro?.shortBreakMinutes, defaultPomodoro.shortBreakMinutes, 1, 120),
      longBreakMinutes: clampMinutes(input.pomodoro?.longBreakMinutes, defaultPomodoro.longBreakMinutes, 1, 240),
      rounds: clampMinutes(input.pomodoro?.rounds, defaultPomodoro.rounds, 1, 20),
      autoStart: input.autoAdvance ?? input.pomodoro?.autoStart ?? defaultPomodoro.autoStart,
    };
    roundsPlanned = pomodoroConfig.rounds;
    const focusSec = Math.round(pomodoroConfig.focusMinutes * 60);
    plannedSeconds = roundsPlanned * focusSec;
    phaseEndsAt = iso(now + focusSec * 1000);
    autoAdvance = pomodoroConfig.autoStart ? 1 : 0;
  } else if (mode === 'countdown') {
    plannedSeconds = clampSeconds(input.plannedSeconds, 25 * 60, 60);
    phaseEndsAt = iso(now + plannedSeconds * 1000);
    autoAdvance = 0;
  } else if (mode === 'deep_work') {
    if (input.plannedSeconds && Number(input.plannedSeconds) > 0) {
      plannedSeconds = clampSeconds(input.plannedSeconds, 50 * 60, 60);
      phaseEndsAt = iso(now + plannedSeconds * 1000);
    }
    autoAdvance = 0;
  } else {
    plannedSeconds = 0;
    autoAdvance = 0;
  }

  db.prepare(
    `INSERT INTO sessions (
      id, mode, status, phase, module_id, topic_id, task_id, method, goal, tags,
      planned_seconds, phase_started_at, phase_ends_at, remaining_seconds,
      focus_seconds, break_seconds, pause_seconds, rounds_planned, rounds_completed,
      pomodoro_config, auto_advance, awaiting_phase_switch, started_at, ended_at,
      last_seen_at, pause_started_at, owner_token, client_id, pending_gap, laps,
      distractions, ended_early, notes, sound_mix, environment, created_at, updated_at
    ) VALUES (
      @id, @mode, 'running', 'focus', @module_id, @topic_id, @task_id, @method, @goal, @tags,
      @planned_seconds, @phase_started_at, @phase_ends_at, NULL,
      0, 0, 0, @rounds_planned, @rounds_completed,
      @pomodoro_config, @auto_advance, 0, @started_at, NULL,
      @last_seen_at, NULL, @owner_token, @client_id, NULL, '[]',
      0, 0, '', @sound_mix, @environment, @created_at, @updated_at
    )`,
  ).run({
    id,
    mode,
    module_id: input.moduleId || null,
    topic_id: input.topicId || null,
    task_id: input.taskId || null,
    method: input.method ?? '',
    goal: input.goal ?? '',
    tags: JSON.stringify(Array.isArray(input.tags) ? input.tags.filter(Boolean).slice(0, 20) : []),
    planned_seconds: plannedSeconds,
    phase_started_at: nowString,
    phase_ends_at: phaseEndsAt,
    rounds_planned: roundsPlanned,
    rounds_completed: roundsCompleted,
    pomodoro_config: JSON.stringify(pomodoroConfig),
    auto_advance: autoAdvance,
    started_at: nowString,
    last_seen_at: nowString,
    owner_token: ownerToken,
    client_id: input.clientId ?? null,
    sound_mix: input.soundMix ?? '',
    environment: input.environment ?? '',
    created_at: nowString,
    updated_at: nowString,
  });

  return toView(getRow(id) as SessionRow, ownerToken);
}

export function readCurrent(ownerToken?: string | null): TimerView | null {
  const row = getActiveRow();
  if (!row) return null;
  return toView(row, ownerToken);
}

export function syncActive(ownerToken: string): TimerView | null {
  const row = getActiveRow();
  if (!row) return null;
  if (ownerToken && row.owner_token === ownerToken) {
    syncRow(row);
  }
  return toView(row, ownerToken);
}

export function pauseTimer(ownerToken: string): TimerView {
  const row = requireActive();
  requireOwner(row, ownerToken);
  const now = Date.now();
  syncRow(row, now);
  if (row.status === 'running') {
    const endsAt = parseMs(row.phase_ends_at);
    row.remaining_seconds = endsAt !== null ? Math.max(0, endsAt - now) : null;
    row.status = 'paused';
    row.awaiting_phase_switch = 0;
    row.phase_started_at = null;
    row.phase_ends_at = null;
    row.pause_started_at = iso(now);
    row.last_seen_at = iso(now);
    row.updated_at = iso(now);
    persist(row);
  }
  return toView(row, ownerToken);
}

function resumePaused(row: SessionRow, now: number): void {
  if (row.status !== 'paused') return;
  const pausedAt = parseMs(row.pause_started_at);
  if (pausedAt !== null) {
    row.pause_seconds += Math.max(0, Math.round((now - pausedAt) / 1000));
  }
  if (row.remaining_seconds !== null) {
    row.phase_started_at = iso(now);
    row.phase_ends_at = iso(now + Math.max(0, row.remaining_seconds));
    row.remaining_seconds = null;
  } else {
    row.phase_started_at = iso(now);
    row.phase_ends_at = null;
  }
  row.status = 'running';
  row.awaiting_phase_switch = 0;
  row.pause_started_at = null;
  row.last_seen_at = iso(now);
  row.updated_at = iso(now);
  // Falls eine getimte Phase mit 0 Restzeit fortgesetzt wird, sofort abschließen.
  processSegment(row, now, now);
}

export function resumeTimer(ownerToken: string): TimerView {
  const row = requireActive();
  requireOwner(row, ownerToken);
  const now = Date.now();
  if (row.pending_gap) {
    row.last_seen_at = iso(now);
    persist(row);
    return toView(row, ownerToken);
  }
  if (row.status === 'paused') {
    resumePaused(row, now);
    persist(row);
    afterRowMaybeCompleted(row);
  } else {
    syncRow(row, now);
  }
  return toView(row, ownerToken);
}

export function nextPhase(ownerToken: string): TimerView {
  const row = requireActive();
  requireOwner(row, ownerToken);
  const now = Date.now();
  if (row.pending_gap) {
    row.last_seen_at = iso(now);
    persist(row);
    return toView(row, ownerToken);
  }
  if (row.status === 'paused' && row.awaiting_phase_switch) {
    resumePaused(row, now);
    persist(row);
    afterRowMaybeCompleted(row);
    return toView(row, ownerToken);
  }
  if (row.status === 'running') {
    syncRow(row, now);
    return toView(row, ownerToken);
  }
  throw badRequest('Kein Phasenwechsel ausstehend.');
}

export function switchFlowPhase(ownerToken: string, phase: 'focus' | 'break'): TimerView {
  const row = requireActive();
  requireOwner(row, ownerToken);
  if (row.mode !== 'flowtime') throw badRequest('Phasenwechsel ist nur im Flowtime-Modus verfügbar.');
  if (phase !== 'focus' && phase !== 'break') throw badRequest('Ungültige Phase.');
  const now = Date.now();
  syncRow(row, now);
  if (row.status !== 'running' && row.status !== 'paused') return toView(row, ownerToken);
  if (row.pending_gap) return toView(row, ownerToken);
  if (row.status === 'paused') {
    const pausedAt = parseMs(row.pause_started_at);
    if (pausedAt !== null) row.pause_seconds += Math.max(0, Math.round((now - pausedAt) / 1000));
  }
  row.status = 'running';
  row.phase = phase;
  row.phase_started_at = iso(now);
  row.phase_ends_at = null;
  row.remaining_seconds = null;
  row.awaiting_phase_switch = 0;
  row.pause_started_at = null;
  row.last_seen_at = iso(now);
  row.updated_at = iso(now);
  persist(row);
  return toView(row, ownerToken);
}

export function extendTimer(ownerToken: string, secondsInput: number): TimerView {
  const row = requireActive();
  requireOwner(row, ownerToken);
  const seconds = Math.round(Number(secondsInput));
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 6 * 60 * 60) {
    throw badRequest('Verlängerung muss zwischen 1 Sekunde und 6 Stunden liegen.');
  }
  const now = Date.now();
  syncRow(row, now);
  if (row.pending_gap) return toView(row, ownerToken);
  if (row.status === 'completed' || row.status === 'cancelled') return toView(row, ownerToken);
  if (row.mode === 'stopwatch' || row.mode === 'flowtime') {
    throw badRequest('Eine Verlängerung ist nur bei zeitlich begrenzten Sitzungen möglich.');
  }
  if (row.remaining_seconds !== null) {
    row.remaining_seconds += seconds * 1000;
  } else if (row.phase_ends_at) {
    row.phase_ends_at = iso(Date.parse(row.phase_ends_at) + seconds * 1000);
  } else {
    throw badRequest('Die aktuelle Phase hat kein Zeitlimit.');
  }
  row.planned_seconds += seconds;
  row.last_seen_at = iso(now);
  row.updated_at = iso(now);
  persist(row);
  return toView(row, ownerToken);
}

export function finishTimer(ownerToken: string, action: 'complete' | 'cancel'): TimerView {
  const row = requireActive();
  requireOwner(row, ownerToken);
  const now = Date.now();
  syncRow(row, now);
  if (row.pending_gap) return toView(row, ownerToken);
  if (row.status === 'completed' || row.status === 'cancelled') {
    return toView(row, ownerToken);
  }

  const pausedAt = parseMs(row.pause_started_at);
  if (row.status === 'paused' && pausedAt !== null) {
    row.pause_seconds += Math.max(0, Math.round((now - pausedAt) / 1000));
  }
  row.pause_started_at = null;
  row.ended_at = iso(now);
  row.remaining_seconds = null;
  row.awaiting_phase_switch = 0;
  row.last_seen_at = iso(now);
  row.updated_at = iso(now);

  if (action === 'cancel') {
    row.status = 'cancelled';
    row.ended_early = 1;
    persist(row);
    return toView(row, ownerToken);
  }

  row.status = 'completed';
  // Open-End-Modi (Stoppuhr, Flowtime, Deep Work ohne Limit) enden regulär durch den Nutzer.
  const openEnded =
    row.mode === 'stopwatch' ||
    row.mode === 'flowtime' ||
    (row.mode === 'deep_work' && row.planned_seconds === 0);
  if (row.mode === 'pomodoro') {
    row.ended_early = row.rounds_completed < row.rounds_planned ? 1 : 0;
  } else if (openEnded) {
    row.ended_early = 0;
  } else {
    const endsAt = parseMs(row.phase_ends_at);
    row.ended_early = row.break_seconds > 0 && row.phase !== 'focus' ? 1 : 0;
    void endsAt;
  }
  row.phase_ends_at = row.ended_at;
  persist(row);
  afterRowMaybeCompleted(row);
  return toView(row, ownerToken);
}

export function resolveGap(ownerToken: string, accept: boolean): TimerView {
  const row = requireActive();
  requireOwner(row, ownerToken);
  if (!row.pending_gap) throw badRequest('Keine Abwesenheitslücke vorhanden.');
  const gap = safeJson<PendingGap | null>(row.pending_gap, null);
  if (!gap || !gap.preState) throw badRequest('Gespeicherte Lückeninformationen sind beschädigt.');
  const now = Date.now();

  restoreSnapshot(row, gap.preState);
  row.pending_gap = null;

  if (accept) {
    const fromMs = parseMs(gap.from) ?? now;
    const toMs = parseMs(gap.to) ?? now;
    processSegment(row, fromMs, toMs);
    row.last_seen_at = iso(now);
  } else {
    // Lücke nicht anrechnen: Phase mit identischer Restzeit ab jetzt fortsetzen.
    if (row.status === 'running') {
      if (row.phase_ends_at) {
        const fromMs = parseMs(gap.from) ?? now;
        const remaining = Math.max(0, (parseMs(row.phase_ends_at) ?? fromMs) - fromMs);
        row.phase_started_at = iso(now);
        row.phase_ends_at = iso(now + remaining);
      } else {
        row.phase_started_at = iso(now);
        row.phase_ends_at = null;
      }
    }
    row.last_seen_at = iso(now);
  }
  row.updated_at = iso(now);
  persist(row);
  afterRowMaybeCompleted(row);
  return toView(row, ownerToken);
}

export function claimSession(ownerToken: string): TimerView {
  const token = String(ownerToken ?? '').trim();
  if (!token) throw badRequest('Besitzer-Token fehlt.');
  const row = requireActive();
  const now = Date.now();
  if (row.owner_token === token) return toView(row, token);
  if (row.owner_token) {
    // Vor der Übernahme den bisherigen Verlauf synchronisieren (inkl. Lückenerkennung).
    syncRow(row, now);
  }
  row.owner_token = token;
  row.updated_at = iso(now);
  if (!row.pending_gap && row.status === 'running') row.last_seen_at = iso(now);
  persist(row);
  return toView(row, token);
}

export function addLap(ownerToken: string, label?: string): TimerView {
  const row = requireActive();
  requireOwner(row, ownerToken);
  const now = Date.now();
  syncRow(row, now);
  if (row.pending_gap) return toView(row, ownerToken);
  const laps = safeJson<TimerLap[]>(row.laps, []);
  laps.push({
    label: label?.trim() || `Runde ${laps.length + 1}`,
    atSeconds: row.focus_seconds,
    createdAt: iso(now),
  });
  row.laps = JSON.stringify(laps);
  row.updated_at = iso(now);
  persist(row);
  return toView(row, ownerToken);
}

export function addSessionNote(ownerToken: string, text: string): TimerView {
  const row = requireActive();
  requireOwner(row, ownerToken);
  const clean = String(text ?? '').trim();
  if (!clean) throw badRequest('Notiz ist leer.');
  const now = Date.now();
  syncRow(row, now);
  const stamp = new Date(now).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  row.notes = `${row.notes ? `${row.notes}\n` : ''}[${stamp}] ${clean.slice(0, 4000)}`;
  row.updated_at = iso(now);
  persist(row);
  return toView(row, ownerToken);
}

export function markDistraction(ownerToken: string, text?: string): TimerView {
  const row = requireActive();
  requireOwner(row, ownerToken);
  const now = Date.now();
  syncRow(row, now);
  row.distractions += 1;
  const clean = String(text ?? '').trim();
  if (clean) {
    row.distraction_text = `${row.distraction_text ? `${row.distraction_text}\n` : ''}${clean.slice(0, 1000)}`;
  }
  row.updated_at = iso(now);
  persist(row);
  return toView(row, ownerToken);
}

export function switchTask(
  ownerToken: string,
  input: { taskId?: string | null; topicId?: string | null; moduleId?: string | null; goal?: string },
): TimerView {
  const row = requireActive();
  requireOwner(row, ownerToken);
  const now = Date.now();
  syncRow(row, now);
  if (row.pending_gap) return toView(row, ownerToken);
  if (input.taskId !== undefined) row.task_id = input.taskId || null;
  if (input.topicId !== undefined) row.topic_id = input.topicId || null;
  if (input.moduleId !== undefined) row.module_id = input.moduleId || null;
  if (input.goal !== undefined) row.goal = String(input.goal).slice(0, 500);
  row.updated_at = iso(now);
  persist(row);
  return toView(row, ownerToken);
}

export interface JournalInput {
  sessionId: string;
  concentration?: number | null;
  success?: number | null;
  difficulty?: number | null;
  satisfaction?: number | null;
  learned?: string;
  repeatText?: string;
  distractionText?: string;
  nextStep?: string;
}

function rating(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.min(5, Math.max(1, Math.round(num)));
}

export function saveJournal(input: JournalInput): SessionRow {
  const db = getDb();
  const row = getRow(input.sessionId);
  if (!row) throw notFound('Lernsitzung nicht gefunden.');
  const now = nowIso();
  db.prepare(
    `UPDATE sessions SET
      concentration = ?, success = ?, difficulty = ?, satisfaction = ?,
      learned = ?, repeat_text = ?, distraction_text = ?, next_step = ?,
      journaled_at = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    rating(input.concentration),
    rating(input.success),
    rating(input.difficulty),
    rating(input.satisfaction),
    String(input.learned ?? '').slice(0, 5000),
    String(input.repeatText ?? '').slice(0, 5000),
    String(input.distractionText ?? '').slice(0, 5000),
    String(input.nextStep ?? '').slice(0, 5000),
    now,
    now,
    input.sessionId,
  );
  return getRow(input.sessionId) as SessionRow;
}

export function listRecentSessions(limit = 10, includeCancelled = false): TimerView[] {
  const safeLimit = Math.min(100, Math.max(1, Math.round(limit)));
  const rows = getDb()
    .prepare(
      `SELECT * FROM sessions
       WHERE status ${includeCancelled ? "IN ('completed','cancelled')" : "= 'completed'"}
       ORDER BY started_at DESC LIMIT ?`,
    )
    .all(safeLimit) as SessionRow[];
  return rows.map((row) => toView(row));
}

export function deleteSession(id: string): void {
  const db = getDb();
  const row = getRow(id);
  if (!row) throw notFound('Lernsitzung nicht gefunden.');
  if (row.status === 'running' || row.status === 'paused') {
    throw badRequest('Aktive Sitzungen können nicht gelöscht werden.');
  }
  db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
}

export function listTemplates(): Record<string, unknown>[] {
  return getDb().prepare('SELECT * FROM timer_templates ORDER BY created_at DESC').all() as Record<string, unknown>[];
}

export function createTemplate(input: { name: string; mode: TimerMode; config: Record<string, unknown> }): Record<string, unknown> {
  const name = String(input.name ?? '').trim();
  if (!name) throw badRequest('Name der Vorlage fehlt.');
  if (!MODES.includes(input.mode)) throw badRequest('Ungültiger Timer-Modus.');
  const db = getDb();
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare('INSERT INTO timer_templates (id, name, mode, config, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    name.slice(0, 80),
    input.mode,
    JSON.stringify(input.config ?? {}),
    now,
    now,
  );
  return db.prepare('SELECT * FROM timer_templates WHERE id = ?').get(id) as Record<string, unknown>;
}

export function deleteTemplate(id: string): void {
  const result = getDb().prepare('DELETE FROM timer_templates WHERE id = ?').run(id);
  if (result.changes === 0) throw notFound('Timer-Vorlage nicht gefunden.');
}

export function getViewForSession(id: string): TimerView | null {
  const row = getRow(id);
  return row ? toView(row) : null;
}

export function abandonStaleForTests(): void {
  const db = getDb();
  db.prepare(`UPDATE sessions SET status = 'cancelled', ended_at = ?, ended_early = 1 WHERE status IN ('running','paused')`).run(
    nowIso(),
  );
}

export { round };
