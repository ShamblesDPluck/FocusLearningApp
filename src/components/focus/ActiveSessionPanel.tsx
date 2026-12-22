import { ArrowLeftRight, Check, Coffee, Flag, ListTodo, Play, SkipForward, Sparkles, StickyNote } from 'lucide-react';
import { formatClock, formatMinutes, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { NotOwnedNotice } from './FocusDialogs';
import { flowBreakRecommendation, modeLabel, phaseLabel } from './timerMath';
import type { LiveTimerInfo } from './timerMath';
import type { TimerContextData, TimerSession } from './types';

interface ActiveSessionPanelProps {
  session: TimerSession;
  live: LiveTimerInfo;
  context: TimerContextData;
  busyKey: string | null;
  onClaim: () => void;
  onNextPhase: () => void;
  onFlowPhase: (phase: 'focus' | 'break') => void;
  onQuickNote: () => void;
  onDistraction: () => void;
  onSwitchTask: () => void;
}

const darkBtnSecondary =
  'inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.06] px-3.5 text-xs font-medium text-white/85 backdrop-blur-md transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:pointer-events-none disabled:opacity-45';

export function ActiveSessionPanel({
  session,
  live,
  context,
  busyKey,
  onClaim,
  onNextPhase,
  onFlowPhase,
  onQuickNote,
  onDistraction,
  onSwitchTask,
}: ActiveSessionPanelProps) {
  const module = context.modules.find((item) => item.id === session.moduleId);
  const task = context.tasks.find((item) => item.id === session.taskId);
  const topic = context.topics.find((item) => item.id === session.topicId);
  const busy = Boolean(busyKey);
  const running = session.status === 'running';
  const isPaused = session.status === 'paused';
  const focusCount = session.mode === 'pomodoro';
  const breakRec = flowBreakRecommendation(live.liveFocusSeconds);
  const totalPauses = live.liveBreakSeconds + live.livePauseSeconds;
  const plannedFocus =
    session.mode === 'pomodoro'
      ? Math.round(Number(session.pomodoroConfig?.focusMinutes ?? 25) * session.roundsPlanned * 60)
      : session.plannedSeconds;

  let statusLabel = 'Fokus läuft';
  let statusTone: 'success' | 'warning' | 'muted' = 'success';
  if (session.pendingGap) {
    statusLabel = 'Klärung nötig';
    statusTone = 'warning';
  } else if (session.awaitingPhaseSwitch) {
    statusLabel = 'Wartet auf nächste Phase';
    statusTone = 'warning';
  } else if (isPaused) {
    statusLabel = 'Pausiert';
    statusTone = 'muted';
  } else if (!live.isFocusPhase) {
    statusLabel = 'Pause läuft';
    statusTone = 'warning';
  }

  return (
    <div className="flex h-full flex-col">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-white/40">Fokus-Timer</p>
          <h3 className="mt-0.5 text-[1.02rem] font-semibold text-white">Aktive Sitzung</h3>
          <p className="mt-0.5 text-xs text-white/50">{modeLabel(session.mode)} · gestartet um {formatTime(session.startedAt)}</p>
        </div>
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.6875rem] font-medium',
            statusTone === 'success' && 'border-emerald-300/25 bg-emerald-400/10 text-emerald-200',
            statusTone === 'warning' && 'border-amber-300/25 bg-amber-300/10 text-amber-200',
            statusTone === 'muted' && 'border-white/12 bg-white/[0.06] text-white/65',
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              statusTone === 'success' && 'animate-pulse-dot bg-emerald-300',
              statusTone === 'warning' && 'bg-amber-300',
              statusTone === 'muted' && 'bg-white/45',
            )}
            aria-hidden="true"
          />
          {statusLabel}
        </span>
      </div>

      {!session.owned ? (
        <div className="mb-4">
          <NotOwnedNotice onClaim={onClaim} busy={busy} />
        </div>
      ) : null}

      <div className="flex-1 space-y-4">
        {/* Lernkontext */}
        <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-white/40">Lernkontext</p>
            {session.owned ? (
              <button
                type="button"
                onClick={onSwitchTask}
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[0.6875rem] font-medium text-white/55 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-45"
              >
                <ArrowLeftRight className="h-3 w-3" aria-hidden="true" /> Wechseln
              </button>
            ) : null}
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex items-start gap-2">
              <span
                className="mt-[7px] h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: module?.color || '#818CF8' }}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[0.6875rem] uppercase tracking-wider text-white/38">Studienfach</p>
                <p className="truncate text-[0.8125rem] font-medium text-white/90">{module?.name ?? 'Kein Fach verknüpft'}</p>
              </div>
            </div>

            {topic ? (
              <div className="border-t border-white/8 pt-2">
                <p className="text-[0.6875rem] uppercase tracking-wider text-white/38">Unterthema</p>
                <p className="mt-0.5 break-words text-[0.8125rem] text-white/80">{topic.name}</p>
              </div>
            ) : null}

            {task ? (
              <div className="flex items-start gap-2 border-t border-white/8 pt-2">
                <ListTodo className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/45" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[0.6875rem] uppercase tracking-wider text-white/38">Aufgabe</p>
                  <p className="mt-0.5 break-words text-[0.8125rem] text-white/80">{task.title}</p>
                </div>
              </div>
            ) : null}

            {session.goal ? (
              <div className="border-t border-white/8 pt-2">
                <p className="text-[0.6875rem] uppercase tracking-wider text-white/38">Lernziel</p>
                <p className="mt-0.5 break-words text-[0.8125rem] leading-relaxed text-white/85">{session.goal}</p>
              </div>
            ) : null}

            {!module && !task && !session.goal && !topic ? (
              <p className="text-xs leading-relaxed text-white/45">
                Noch kein Lernkontext verknüpft. Du kannst jederzeit Fach, Aufgabe und Ziel wechseln, ohne die Sitzung zu unterbrechen.
              </p>
            ) : null}

            <div className="flex flex-wrap gap-1.5 border-t border-white/8 pt-2.5">
              {session.method ? <span className="focus-chip">Methode: {session.method}</span> : null}
              {session.tags.map((tag) => (
                <span key={tag} className="focus-chip">
                  #{tag}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Phasen-Hinweise */}
        {session.pendingGap ? (
          <div className="rounded-2xl border border-amber-300/25 bg-amber-300/10 p-3.5 text-xs leading-relaxed text-amber-100/85">
            <p className="font-semibold text-amber-100">Abwesenheit erkannt</p>
            <p className="mt-1">Bitte entscheide im Dialog, ob die vergangene Zeit als Lernzeit zählen soll. Bis dahin ist der Timer eingefroren.</p>
          </div>
        ) : session.awaitingPhaseSwitch ? (
          <div className="rounded-2xl border border-amber-300/25 bg-amber-300/10 p-3.5">
            <p className="text-xs font-semibold text-amber-100">
              {live.isFocusPhase ? 'Weiter geht es mit dem Fokus' : 'Zeit für eine Pause'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber-100/70">
              Die nächste Phase {phaseLabel(session.phase, session.mode)} ist vorbereitet
              {session.remainingSeconds ? ` (${formatMinutes(Math.round(session.remainingSeconds / 60))})` : ''}. Der manuelle Modus wartet auf dich.
            </p>
            {session.owned ? (
              <button type="button" onClick={onNextPhase} disabled={busy} className={cn(darkBtnSecondary, 'mt-2.5 border-amber-200/25 bg-amber-200/10 text-amber-50 hover:bg-amber-200/20')}>
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                {session.phase === 'focus' ? 'Fokus fortsetzen' : 'Pause starten'}
              </button>
            ) : null}
          </div>
        ) : null}

        {session.mode === 'flowtime' && session.owned ? (
          live.isFocusPhase ? (
            running && live.liveFocusSeconds >= 25 * 60 ? (
              <div className="rounded-2xl border border-primary/25 bg-primary/10 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-indigo-100">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Pausenempfehlung: {breakRec.minutes} Minuten
                </p>
                <p className="mt-1 text-xs leading-relaxed text-indigo-100/70">{breakRec.reason}</p>
                <button
                  type="button"
                  onClick={() => onFlowPhase('break')}
                  disabled={busy}
                  className={cn(darkBtnSecondary, 'mt-2.5 border-indigo-200/25 bg-indigo-200/10 text-indigo-50 hover:bg-indigo-200/20')}
                >
                  <Coffee className="h-3.5 w-3.5" aria-hidden="true" /> Pause starten
                </button>
              </div>
            ) : running ? (
              <p className="rounded-xl border border-white/10 bg-white/[0.035] px-3.5 py-2.5 text-xs leading-relaxed text-white/50">
                Ab 25 Minuten Fokuszeit schlägt dir FocusFlow eine passende Pause vor. Du kannst jederzeit selbst eine Pause starten.
              </p>
            ) : null
          ) : (
            <div className="rounded-2xl border border-amber-300/25 bg-amber-300/10 p-3.5">
              <p className="text-xs font-semibold text-amber-100">Pause läuft</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-100/70">
                Atme durch, streck dich oder hol dir Wasser. Pausenzeit wird separat erfasst und nie als Lernzeit gezählt.
              </p>
              <button
                type="button"
                onClick={() => onFlowPhase('focus')}
                disabled={busy}
                className={cn(darkBtnSecondary, 'mt-2.5')}
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" /> Weiter lernen
              </button>
            </div>
          )
        ) : null}

        {/* Kennzahlen */}
        <section className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.035] p-3">
            <p className="text-[0.65rem] uppercase tracking-wider text-white/38">Fokuszeit live</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-white">{formatClock(live.liveFocusSeconds)}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.035] p-3">
            <p className="text-[0.65rem] uppercase tracking-wider text-white/38">Pausen gesamt</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-white">{formatClock(totalPauses)}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.035] p-3">
            <p className="text-[0.65rem] uppercase tracking-wider text-white/38">Geplante Fokuszeit</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-white">
              {plannedFocus > 0 ? formatMinutes(Math.round(plannedFocus / 60)) : 'Ohne Limit'}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.035] p-3">
            <p className="text-[0.65rem] uppercase tracking-wider text-white/38">Ablenkungen</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-base font-semibold tabular-nums text-white">
              {session.distractions}
              {session.distractions > 0 ? <Flag className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" /> : null}
            </p>
          </div>
        </section>

        {focusCount ? (
          <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-white/40">Durchgänge</p>
              <span className="text-xs tabular-nums text-white/60">
                {session.roundsCompleted} von {session.roundsPlanned} erledigt
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {Array.from({ length: session.roundsPlanned }, (_, index) => {
                const done = index < session.roundsCompleted;
                const current = index === session.roundsCompleted && !isPaused;
                return (
                  <span
                    key={index}
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded-full border text-[0.625rem] font-semibold tabular-nums',
                      done && 'border-emerald-300/30 bg-emerald-400/15 text-emerald-200',
                      current && 'border-indigo-300/50 bg-indigo-400/20 text-indigo-100',
                      !done && !current && 'border-white/12 bg-white/[0.04] text-white/40',
                    )}
                    aria-label={`Durchgang ${index + 1}: ${done ? 'erledigt' : current ? 'läuft' : 'offen'}`}
                  >
                    {done ? <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" /> : index + 1}
                  </span>
                );
              })}
            </div>
            <p className="mt-2 text-[0.6875rem] text-white/45">
              {session.autoAdvance ? 'Automatischer Wechsel aktiv' : 'Manueller Wechsel – du startest jede Phase selbst'}
            </p>
          </section>
        ) : null}

        {/* Notizen */}
        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-white/40">Notizen der Sitzung</p>
            {session.owned ? (
              <button
                type="button"
                onClick={onQuickNote}
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[0.6875rem] font-medium text-white/55 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-45"
              >
                <StickyNote className="h-3 w-3" aria-hidden="true" /> Hinzufügen
              </button>
            ) : null}
          </div>
          {session.notes ? (
            <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-white/10 bg-black/20 p-3 font-sans text-xs leading-relaxed text-white/75">
              {session.notes}
            </pre>
          ) : (
            <p className="rounded-xl border border-dashed border-white/12 px-3.5 py-3 text-xs text-white/40">
              Noch keine Notizen. Mit <kbd className="rounded border border-white/15 px-1 text-[0.625rem]">N</kbd> hältst du jederzeit eine Schnellnotiz fest.
            </p>
          )}
        </section>

        {/* Zwischenzeiten */}
        {session.laps.length > 0 || session.mode === 'stopwatch' ? (
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-white/40">Zwischenzeiten</p>
            </div>
            {session.laps.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/12 px-3.5 py-3 text-xs text-white/40">
                Noch keine Runde erfasst. Mit „Runde“ im Timer hältst du eine Zwischenzeit fest.
              </p>
            ) : (
              <ol className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-white/10 bg-black/15 p-2">
                {session.laps.map((lap, index) => (
                  <li key={`${lap.createdAt}-${index}`} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-white/65">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/8 text-[0.625rem] tabular-nums text-white/50">{index + 1}</span>
                      <span className="truncate">{lap.label}</span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums text-white/85">{formatClock(lap.atSeconds)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/8 pt-3 text-[0.6875rem] text-white/38">
        {session.owned ? (
          <>
            <span className="inline-flex items-center gap-1"><kbd className="rounded border border-white/15 px-1 text-[0.625rem]">Leertaste</kbd> Pause</span>
            <span className="inline-flex items-center gap-1"><kbd className="rounded border border-white/15 px-1 text-[0.625rem]">F</kbd> Vollbild</span>
            <span className="inline-flex items-center gap-1"><kbd className="rounded border border-white/15 px-1 text-[0.625rem]">M</kbd> Mini-Timer</span>
            <span className="inline-flex items-center gap-1"><kbd className="rounded border border-white/15 px-1 text-[0.625rem]">N</kbd> Notiz</span>
          </>
        ) : (
          <span>Schreibgeschützt – übernimm die Sitzung, um sie zu steuern.</span>
        )}
      </div>
    </div>
  );
}

