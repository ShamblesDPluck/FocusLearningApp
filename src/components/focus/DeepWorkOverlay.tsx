import { Flag, Minimize2, Pause, Play, ShieldCheck, SkipForward, Square, StickyNote } from 'lucide-react';
import { EnvironmentScene } from './FocusEnvironments';
import { formatClock, formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { computeLiveTimer, modeLabel, phaseLabel } from './timerMath';
import type { TimerSession } from './types';

interface DeepWorkOverlayProps {
  session: TimerSession;
  nowMs: number;
  moduleName: string;
  taskTitle: string;
  environment: string;
  customImage: string;
  animated: boolean;
  rules: string[];
  busy: boolean;
  onExit: () => void;
  onPause: () => void;
  onResume: () => void;
  onNextPhase: () => void;
  onFinish: () => void;
  onQuickNote: () => void;
  onDistraction: () => void;
}

export function DeepWorkOverlay({
  session,
  nowMs,
  moduleName,
  taskTitle,
  environment,
  customImage,
  animated,
  rules,
  busy,
  onExit,
  onPause,
  onResume,
  onNextPhase,
  onFinish,
  onQuickNote,
  onDistraction,
}: DeepWorkOverlayProps) {
  const live = computeLiveTimer(session, nowMs);
  const isPaused = session.status === 'paused';
  const isDeepWork = session.mode === 'deep_work';
  const contextLine = [moduleName, taskTitle].filter(Boolean).join(' · ') || session.goal || modeLabel(session.mode);

  return (
    <div
      className="fixed inset-0 z-[170] flex flex-col overflow-hidden bg-[#04060a] text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Vollbild-Fokusmodus"
    >
      <EnvironmentScene
        environment={environment}
        animated={animated && !isPaused}
        customImage={customImage}
      />

      <div className="relative z-10 flex h-full min-h-0 flex-col px-5 py-5 sm:px-9 sm:py-7">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/12 bg-white/[0.07] backdrop-blur-md">
              <span className="h-2.5 w-2.5 rounded-[4px] bg-[var(--primary)]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[0.8125rem] font-semibold tracking-[-0.01em] text-white">FocusFlow</p>
              <p className="text-[0.6875rem] text-white/55">{isDeepWork ? 'Deep Work · Minimaler Vollbildmodus' : 'Fokus-Vollbild'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/12 bg-black/25 px-3 text-xs font-medium text-white/80 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            aria-label="Vollbild verlassen"
          >
            <Minimize2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Vollbild verlassen</span>
            <kbd className="hidden rounded border border-white/15 px-1.5 py-0.5 text-[0.625rem] text-white/60 md:inline">Esc</kbd>
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-4 text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/12 bg-black/25 px-3.5 py-1.5 text-xs font-medium text-white/85 backdrop-blur-md">
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                isPaused ? 'bg-white/45' : live.isFocusPhase ? 'animate-pulse-dot bg-emerald-400' : 'bg-amber-300',
              )}
              aria-hidden="true"
            />
            {live.phaseLabel}
            {session.mode === 'pomodoro' ? (
              <span className="text-white/55">
                · Runde {Math.min(session.roundsPlanned, session.roundsCompleted + (session.phase === 'focus' ? 1 : 0))} von {session.roundsPlanned}
              </span>
            ) : null}
          </div>

          <div className="relative flex items-center justify-center">
            <div
              className={cn(
                'pointer-events-none absolute h-[min(74vw,540px)] w-[min(74vw,540px)] rounded-full bg-[var(--primary)]/14 blur-[90px]',
                live.isFocusPhase && !isPaused && !live.pendingGap && 'focus-breathing-ring',
              )}
              aria-hidden="true"
            />
            <div
              className={cn(
                'focus-timer-digits relative text-[clamp(4.8rem,16vw,12rem)] font-semibold leading-[0.9]',
                isPaused ? 'text-white/60' : 'text-white',
              )}
              role="timer"
              aria-label={`${live.phaseLabel}: ${formatClock(live.displaySeconds)}`}
            >
              {formatClock(live.displaySeconds)}
            </div>
          </div>

          <p className="mt-5 max-w-2xl text-base font-medium text-white/90 sm:text-lg">{contextLine}</p>
          {session.goal && taskTitle ? <p className="mt-1.5 max-w-xl text-sm text-white/55">{session.goal}</p> : null}

          <div className="mt-6 h-1 w-full max-w-md overflow-hidden rounded-full bg-white/12">
            <div
              className={cn('h-full rounded-full transition-[width] duration-700 ease-out', live.isFocusPhase ? 'bg-[var(--primary)]' : 'bg-amber-300')}
              style={{ width: `${Math.max(2, live.progress * 100)}%` }}
            />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-white/55">
            <span>Lernzeit {formatMinutes(Math.round(live.liveFocusSeconds / 60))}</span>
            {session.mode === 'pomodoro' ? <span>Noch {Math.max(0, session.roundsPlanned - session.roundsCompleted)} Fokusdurchgänge</span> : null}
            {live.timedPhase && live.phaseRemainingSeconds !== null ? (
              <span>
                {live.countdown ? 'Verbleibend' : 'Vergangen'} {formatClock(live.displaySeconds)}
              </span>
            ) : (
              <span>Ohne Zeitlimit</span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center gap-4">
          <div className="flex items-center justify-center gap-2.5">
            {live.awaitingSwitch ? (
              <button
                type="button"
                onClick={onNextPhase}
                disabled={busy}
                className="inline-flex h-12 items-center gap-2 rounded-2xl bg-white px-6 text-sm font-semibold text-[#0b0d12] transition-transform hover:scale-[1.02] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <SkipForward className="h-4.5 w-4.5" aria-hidden="true" />
                Weiter: {phaseLabel(session.phase, session.mode)}
              </button>
            ) : isPaused ? (
              <button
                type="button"
                onClick={onResume}
                disabled={busy}
                className="inline-flex h-12 items-center gap-2 rounded-2xl bg-white px-6 text-sm font-semibold text-[#0b0d12] transition-transform hover:scale-[1.02] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <Play className="h-4.5 w-4.5" aria-hidden="true" />
                Fortsetzen
              </button>
            ) : (
              <button
                type="button"
                onClick={onPause}
                disabled={busy}
                className="inline-flex h-12 items-center gap-2 rounded-2xl bg-white px-6 text-sm font-semibold text-[#0b0d12] transition-transform hover:scale-[1.02] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <Pause className="h-4.5 w-4.5" aria-hidden="true" />
                Pause
              </button>
            )}
            <button
              type="button"
              onClick={onFinish}
              disabled={busy}
              className="inline-flex h-12 items-center gap-2 rounded-2xl border border-white/15 bg-black/25 px-5 text-sm font-medium text-white/85 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <Square className="h-4 w-4" aria-hidden="true" />
              Beenden
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onQuickNote}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-3 text-xs text-white/70 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white"
            >
              <StickyNote className="h-3.5 w-3.5" aria-hidden="true" /> Notiz
            </button>
            <button
              type="button"
              onClick={onDistraction}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-3 text-xs text-white/70 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" /> Ablenkung ({session.distractions})
            </button>
            {isDeepWork && rules.length > 0 ? (
              <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-3 text-xs text-white/60 backdrop-blur-md">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                {rules.length} Fokusregeln aktiv
              </span>
            ) : null}
          </div>

          {isDeepWork && rules.length > 0 ? (
            <ul className="hidden max-w-3xl flex-wrap items-center justify-center gap-x-5 gap-y-1 pb-1 text-[0.6875rem] text-white/45 lg:flex">
              {rules.map((rule) => (
                <li key={rule} className="flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-white/35" aria-hidden="true" />
                  {rule}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}
