import type { PomodoroConfig } from '@/lib/settings';
import type { TimerMode, TimerPhase, TimerSession } from './types';

export const TIMER_MODES: {
  id: TimerMode;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  { id: 'pomodoro', label: 'Pomodoro', shortLabel: 'Pomodoro', description: 'Fokus und Pause im festen Rhythmus' },
  { id: 'countdown', label: 'Countdown', shortLabel: 'Countdown', description: 'Feste Dauer mit Countdown' },
  { id: 'stopwatch', label: 'Stoppuhr', shortLabel: 'Stoppuhr', description: 'Unbegrenzt mit Zwischenzeiten' },
  { id: 'flowtime', label: 'Flowtime', shortLabel: 'Flowtime', description: 'Ohne Zeitlimit, Pausen nach Gefühl' },
  { id: 'deep_work', label: 'Deep Work', shortLabel: 'Deep Work', description: 'Minimalistische Vollbild-Fokusphase' },
];

export const POMODORO_PRESETS: { label: string; focusMinutes: number; shortBreakMinutes: number; longBreakMinutes: number }[] = [
  { label: '25 / 5', focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15 },
  { label: '50 / 10', focusMinutes: 50, shortBreakMinutes: 10, longBreakMinutes: 20 },
  { label: '60 / 10', focusMinutes: 60, shortBreakMinutes: 10, longBreakMinutes: 20 },
  { label: '90 / 15', focusMinutes: 90, shortBreakMinutes: 15, longBreakMinutes: 25 },
];

export const COUNTDOWN_PRESETS = [10, 15, 25, 45, 60, 90];

export const STUDY_METHODS = [
  'Aktives Erinnern',
  'Spaced Repetition',
  'Zusammenfassen',
  'Übungsaufgaben rechnen',
  'Feynman-Methode',
  'Vorlesung nachbereiten',
  'Karteikarten',
  'Altklausur bearbeiten',
  'Gruppenarbeit',
  'Sonstiges',
];

export function modeLabel(mode: TimerMode): string {
  return TIMER_MODES.find((m) => m.id === mode)?.label ?? mode;
}

export function phaseLabel(phase: TimerPhase, mode: TimerMode): string {
  switch (phase) {
    case 'focus':
      if (mode === 'deep_work') return 'Deep Work';
      if (mode === 'flowtime') return 'Fokuszeit';
      if (mode === 'stopwatch') return 'Stoppuhr';
      return 'Fokusphase';
    case 'short_break':
      return 'Kurze Pause';
    case 'long_break':
      return 'Lange Pause';
    case 'break':
    default:
      return 'Pause';
  }
}

export function isBreakPhase(phase: TimerPhase): boolean {
  return phase !== 'focus';
}

export function breakDurationSeconds(phase: TimerPhase, pomodoro: Partial<PomodoroConfig> | undefined): number {
  if (phase === 'long_break') return Math.round(Number(pomodoro?.longBreakMinutes ?? 15) * 60);
  return Math.round(Number(pomodoro?.shortBreakMinutes ?? 5) * 60);
}

export function focusDurationSeconds(mode: TimerMode, session: Pick<TimerSession, 'plannedSeconds' | 'pomodoroConfig'>): number {
  if (mode === 'pomodoro') return Math.round(Number(session.pomodoroConfig?.focusMinutes ?? 25) * 60);
  if (mode === 'countdown' || mode === 'deep_work') return session.plannedSeconds;
  return 0;
}

export function phaseTotalSeconds(session: TimerSession): number {
  if (session.phase === 'focus') {
    if (session.mode === 'pomodoro') return Math.round(Number(session.pomodoroConfig?.focusMinutes ?? 25) * 60);
    if (session.mode === 'countdown' || session.mode === 'deep_work') return session.plannedSeconds;
    return 0;
  }
  if (session.phase === 'short_break' || session.phase === 'long_break') {
    return breakDurationSeconds(session.phase, session.pomodoroConfig);
  }
  return 0;
}

export interface LiveTimerInfo {
  /** Anzeigewert in Sekunden: Restzeit bei Countdown-Modi, sonst vergangene Zeit. */
  displaySeconds: number;
  /** Fortschritt der aktuellen Phase (0..1); 0 bei offenen Phasen. */
  progress: number;
  /** Läuft die Anzeige rückwärts? */
  countdown: boolean;
  timedPhase: boolean;
  isFocusPhase: boolean;
  isPaused: boolean;
  awaitingSwitch: boolean;
  pendingGap: boolean;
  phaseLabel: string;
  phaseTone: 'focus' | 'break' | 'paused' | 'gap';
  /** Live hochgerechnete gesamte Fokuszeit in Sekunden (ohne Pausen). */
  liveFocusSeconds: number;
  liveBreakSeconds: number;
  livePauseSeconds: number;
  /** Restzeit der aktuellen Phase in Sekunden (oder null bei offenen Phasen). */
  phaseRemainingSeconds: number | null;
  /** Gesamtfortschritt der Sitzung (0..1), falls berechenbar. */
  sessionProgress: number;
}

export function computeLiveTimer(session: TimerSession, nowMs: number): LiveTimerInfo {
  const pendingGap = Boolean(session.pendingGap);
  const gapRef = session.pendingGap ? Date.parse(session.pendingGap.from) : nowMs;
  const refMs = pendingGap && Number.isFinite(gapRef) ? gapRef : nowMs;
  const paused = session.status === 'paused';
  const awaitingSwitch = paused && session.awaitingPhaseSwitch;
  const focus = session.phase === 'focus';
  const endsMs = session.phaseEndsAt ? Date.parse(session.phaseEndsAt) : null;
  const startedMs = session.phaseStartedAt ? Date.parse(session.phaseStartedAt) : null;
  const timedPhase = endsMs !== null && Number.isFinite(endsMs);
  const total = phaseTotalSeconds(session);

  let displaySeconds = 0;
  let progress = 0;
  let phaseRemainingSeconds: number | null = null;
  let countdown = false;

  if (paused) {
    if (session.remainingSeconds !== null) {
      phaseRemainingSeconds = Math.max(0, Math.ceil(session.remainingSeconds / 1000));
      displaySeconds = phaseRemainingSeconds;
      countdown = true;
      progress = total > 0 ? Math.min(1, Math.max(0, 1 - session.remainingSeconds / 1000 / total)) : 0;
    } else {
      displaySeconds = focus ? session.focusSeconds : session.breakSeconds;
      progress = 0;
    }
  } else if (timedPhase) {
    countdown = true;
    const remainingMs = Math.max(0, endsMs - refMs);
    phaseRemainingSeconds = Math.ceil(remainingMs / 1000);
    displaySeconds = phaseRemainingSeconds;
    const start = startedMs !== null && Number.isFinite(startedMs) ? startedMs : endsMs - (total > 0 ? total * 1000 : 0);
    const span = Math.max(1, endsMs - start);
    progress = Math.min(1, Math.max(0, 1 - remainingMs / span));
  } else {
    const sinceStart = startedMs !== null && Number.isFinite(startedMs) ? Math.max(0, refMs - startedMs) / 1000 : 0;
    displaySeconds = Math.max(0, Math.floor((focus ? session.focusSeconds : session.breakSeconds) + sinceStart));
    progress = 0;
  }

  let liveFocusSeconds = session.focusSeconds;
  let liveBreakSeconds = session.breakSeconds;
  if (!paused && !pendingGap) {
    if (focus) {
      let delta = startedMs !== null && Number.isFinite(startedMs) ? Math.max(0, nowMs - startedMs) / 1000 : 0;
      if (endsMs !== null && Number.isFinite(endsMs)) delta = Math.min(delta, Math.max(0, endsMs - (startedMs ?? nowMs)) / 1000);
      liveFocusSeconds += Math.floor(delta);
    } else {
      let delta = startedMs !== null && Number.isFinite(startedMs) ? Math.max(0, nowMs - startedMs) / 1000 : 0;
      if (endsMs !== null && Number.isFinite(endsMs)) delta = Math.min(delta, Math.max(0, endsMs - (startedMs ?? nowMs)) / 1000);
      liveBreakSeconds += Math.floor(delta);
    }
  } else if (paused && session.pauseStartedAt && !awaitingSwitch) {
    // Laufende Pause nicht zur Lernzeit zählen.
  }

  let sessionProgress = 0;
  if (session.mode === 'pomodoro') {
    const focusSec = Math.max(1, Math.round(Number(session.pomodoroConfig?.focusMinutes ?? 25) * 60));
    const totalFocus = focusSec * Math.max(1, session.roundsPlanned);
    sessionProgress = Math.min(1, liveFocusSeconds / totalFocus);
  } else if (session.plannedSeconds > 0) {
    sessionProgress = Math.min(1, liveFocusSeconds / session.plannedSeconds);
  }

  let tone: LiveTimerInfo['phaseTone'] = focus ? 'focus' : 'break';
  if (pendingGap) tone = 'gap';
  else if (paused) tone = 'paused';

  return {
    displaySeconds,
    progress: Math.min(1, Math.max(0, progress)),
    countdown,
    timedPhase,
    isFocusPhase: focus,
    isPaused: paused,
    awaitingSwitch,
    pendingGap,
    phaseLabel: pendingGap ? 'Abwesenheit klären' : awaitingSwitch ? `Bereit: ${phaseLabel(session.phase, session.mode)}` : paused ? `${phaseLabel(session.phase, session.mode)} pausiert` : phaseLabel(session.phase, session.mode),
    phaseTone: tone,
    liveFocusSeconds,
    liveBreakSeconds,
    livePauseSeconds: session.pauseSeconds,
    phaseRemainingSeconds,
    sessionProgress,
  };
}

/** Empfehlung für eine Flowtime-Pause anhand der bisherigen Fokusdauer. */
export function flowBreakRecommendation(focusSeconds: number): { minutes: number; reason: string } {
  const minutes = Math.floor(focusSeconds / 60);
  if (minutes < 25) return { minutes: 5, reason: 'Kurze Pause, um den Fokus frisch zu halten.' };
  if (minutes < 55) return { minutes: 8, reason: 'Du warst eine Weile konzentriert – streck dich kurz.' };
  if (minutes < 90) return { minutes: 12, reason: 'Gute Zeit für eine etwas längere Pause.' };
  return { minutes: 15, reason: 'Lange Fokusphase – gönn deinem Kopf eine echte Erholung.' };
}

export function formatRoundsRemaining(session: Pick<TimerSession, 'roundsPlanned' | 'roundsCompleted' | 'phase' | 'status'>): number {
  const remaining = Math.max(0, session.roundsPlanned - session.roundsCompleted);
  return remaining;
}
