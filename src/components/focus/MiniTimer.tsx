import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Pause, Play, SkipForward, Square, Timer, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { extractErrorMessage } from '@/lib/api';
import { formatClock, formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { useTimerStore } from '@/stores/timer';
import { computeLiveTimer, phaseLabel } from './timerMath';
import type { TimerSession } from './types';
import './focus.css';

interface DocumentPictureInPictureApi {
  requestWindow(options?: { width?: number; height?: number; disallowReturnToOpener?: boolean; preferInitialWindowPlacement?: boolean }): Promise<Window>;
  window: Window | null;
}

function getDocumentPiP(): DocumentPictureInPictureApi | null {
  if (typeof window === 'undefined') return null;
  const api = (window as unknown as { documentPictureInPicture?: DocumentPictureInPictureApi }).documentPictureInPicture;
  return api && typeof api.requestWindow === 'function' ? api : null;
}

function copyStylesToWindow(target: Window): void {
  const sourceRoot = document.documentElement;
  const targetRoot = target.document.documentElement;
  targetRoot.lang = 'de';
  for (const attr of ['data-theme', 'data-scheme', 'data-reduced-motion']) {
    const value = sourceRoot.getAttribute(attr);
    if (value !== null) targetRoot.setAttribute(attr, value);
  }
  const inlineStyle = sourceRoot.getAttribute('style');
  if (inlineStyle) targetRoot.setAttribute('style', inlineStyle);
  target.document.body.className = 'pip-window-body';
  target.document.body.setAttribute('style', 'margin:0;overflow:hidden;background:var(--bg);');

  for (const node of Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))) {
    if (node.tagName === 'LINK') {
      const link = target.document.createElement('link');
      link.rel = 'stylesheet';
      link.href = (node as HTMLLinkElement).href;
      target.document.head.appendChild(link);
    } else {
      const style = target.document.createElement('style');
      style.textContent = node.textContent ?? '';
      target.document.head.appendChild(style);
    }
  }
  target.document.title = 'FocusFlow · Mini-Timer';
}

interface MiniTimerViewProps {
  session: TimerSession | null;
  nowMs: number;
  moduleName: string;
  taskTitle: string;
  variant: 'pip' | 'floating';
  busy: boolean;
  onClose: () => void;
  onPause: () => void;
  onResume: () => void;
  onNextPhase: () => void;
  onFinish: () => void;
  onFocusMain: () => void;
}

function MiniTimerView({
  session,
  nowMs,
  moduleName,
  taskTitle,
  variant,
  busy,
  onClose,
  onPause,
  onResume,
  onNextPhase,
  onFinish,
  onFocusMain,
}: MiniTimerViewProps) {
  const [confirmFinish, setConfirmFinish] = useState(false);

  useEffect(() => {
    if (!session) setConfirmFinish(false);
  }, [session]);

  if (!session) {
    return (
      <div
        className={cn(
          'flex flex-col overflow-hidden bg-card text-foreground',
          variant === 'pip' ? 'h-screen w-screen p-4' : 'w-[304px] rounded-2xl border border-border p-4 shadow-2xl',
        )}
      >
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
            <Timer className="h-3.5 w-3.5 text-primary" /> FocusFlow · Mini-Timer
          </p>
          <button type="button" onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-hover hover:text-foreground" aria-label="Mini-Timer schließen">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-4 text-center">
          <p className="text-sm font-medium">Keine aktive Lernsitzung</p>
          <p className="text-xs text-muted">Starte einen Timer, um ihn hier kompakt zu steuern.</p>
          <Button size="sm" variant="secondary" className="mt-1" onClick={onFocusMain}>
            <Maximize2 className="h-3.5 w-3.5" /> Zum Fokus-Timer
          </Button>
        </div>
      </div>
    );
  }

  const live = computeLiveTimer(session, nowMs);
  const isPaused = session.status === 'paused';
  const focusCount = session.roundsPlanned > 1 || session.mode === 'pomodoro';
  const pendingGap = Boolean(session.pendingGap);

  return (
    <div
      className={cn(
        'flex flex-col overflow-hidden bg-card text-foreground',
        variant === 'pip'
          ? 'h-screen w-screen px-4 pb-3.5 pt-3'
          : 'w-[308px] rounded-2xl border border-border p-4 shadow-2xl',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.1em] text-muted">
          <span
            className={cn(
              'h-1.5 w-1.5 shrink-0 rounded-full',
              pendingGap ? 'bg-warning' : isPaused ? 'bg-muted' : live.isFocusPhase ? 'animate-pulse-dot bg-success' : 'bg-warning',
            )}
            aria-hidden="true"
          />
          <span className="truncate">{pendingGap ? 'Klärung nötig' : live.phaseLabel}</span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {variant === 'floating' ? (
            <button
              type="button"
              onClick={onFocusMain}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-foreground"
              aria-label="Zum Fokus-Timer wechseln"
              title="Zum Fokus-Timer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-foreground"
            aria-label="Mini-Timer schließen"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-1 flex items-end justify-between gap-3">
        <div
          className={cn(
            'font-semibold leading-none tabular-nums tracking-[-0.03em]',
            variant === 'pip' ? 'text-[2.65rem]' : 'text-[2.45rem]',
            isPaused ? 'text-muted' : 'text-foreground',
          )}
          role="timer"
          aria-label={`${live.phaseLabel}: ${formatClock(live.displaySeconds)}`}
        >
          {formatClock(live.displaySeconds)}
        </div>
        <div className="mb-1 text-right">
          {focusCount ? (
            <p className="text-[0.6875rem] leading-tight text-muted">
              Runde {Math.min(session.roundsPlanned, session.roundsCompleted + 1)}/{session.roundsPlanned}
            </p>
          ) : null}
          <p className="text-[0.6875rem] leading-tight text-muted">
            Fokus {formatMinutes(Math.round(live.liveFocusSeconds / 60))}
          </p>
        </div>
      </div>

      <Progress
        value={live.progress * 100}
        size="sm"
        className="mt-2.5"
        indicatorClassName={cn(live.isFocusPhase ? 'bg-primary' : 'bg-warning', isPaused && 'opacity-60')}
      />

      <div className="mt-2 min-h-[2.25rem] min-w-0">
        <p className="truncate text-xs font-medium text-foreground">{taskTitle || session.goal || 'Lernsitzung'}</p>
        <p className="truncate text-[0.6875rem] text-muted">{moduleName || session.method || 'Ohne Studienfach'}</p>
      </div>

      <div className="mt-auto pt-2">
        {pendingGap ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2">
            <span className="text-xs text-warning">Abwesenheit wurde erkannt.</span>
            <Button size="xs" variant="secondary" onClick={onFocusMain}>
              Im Hauptfenster klären
            </Button>
          </div>
        ) : confirmFinish ? (
          <div className="flex items-center gap-2 rounded-xl border border-danger/25 bg-danger/8 px-2.5 py-2">
            <span className="min-w-0 flex-1 text-xs text-foreground">Sitzung beenden?</span>
            <Button size="xs" variant="ghost" onClick={() => setConfirmFinish(false)} disabled={busy}>
              Nein
            </Button>
            <Button size="xs" variant="danger" onClick={onFinish} disabled={busy}>
              Beenden
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {live.awaitingSwitch ? (
              <Button size="sm" className="flex-1" onClick={onNextPhase} disabled={busy}>
                <SkipForward className="h-3.5 w-3.5" />
                Weiter: {phaseLabel(session.phase, session.mode)}
              </Button>
            ) : isPaused ? (
              <Button size="sm" className="flex-1" onClick={onResume} disabled={busy}>
                <Play className="h-3.5 w-3.5" />
                Fortsetzen
              </Button>
            ) : (
              <Button size="sm" className="flex-1" onClick={onPause} disabled={busy}>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => setConfirmFinish(true)} disabled={busy} aria-label="Sitzung beenden">
              <Square className="h-3.5 w-3.5" />
              Beenden
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function MiniTimer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const session = useTimerStore((state) => state.session);
  const context = useTimerStore((state) => state.context);
  const pause = useTimerStore((state) => state.pause);
  const resume = useTimerStore((state) => state.resume);
  const nextPhase = useTimerStore((state) => state.nextPhase);
  const finish = useTimerStore((state) => state.finish);

  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [fallback, setFallback] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const pipRef = useRef<Window | null>(null);
  const onCloseRef = useRef(onClose);
  const openingRef = useRef(false);
  const busyRef = useRef(false);
  onCloseRef.current = onClose;

  const closePipWindow = useCallback(() => {
    const win = pipRef.current;
    pipRef.current = null;
    if (win && !win.closed) {
      try {
        win.close();
      } catch {
        // Fenster wurde bereits geschlossen
      }
    }
    setPipWindow(null);
  }, []);

  // Document Picture-in-Picture öffnen bzw. auf kompakte Fensteransicht zurückfallen.
  useEffect(() => {
    if (!open) {
      closePipWindow();
      setFallback(false);
      return;
    }
    if (pipRef.current || openingRef.current || fallback) return;
    openingRef.current = true;
    let cancelled = false;
    const api = getDocumentPiP();
    if (!api) {
      openingRef.current = false;
      setFallback(true);
      return;
    }
    void api
      .requestWindow({ width: 332, height: 210 })
      .then((win) => {
        openingRef.current = false;
        if (cancelled) {
          win.close();
          return;
        }
        copyStylesToWindow(win);
        const handlePageHide = () => {
          if (pipRef.current === win) {
            pipRef.current = null;
            setPipWindow(null);
          }
          onCloseRef.current();
        };
        win.addEventListener('pagehide', handlePageHide, { once: true });
        pipRef.current = win;
        setPipWindow(win);
        win.focus();
      })
      .catch(() => {
        openingRef.current = false;
        if (!cancelled) setFallback(true);
      });
    return () => {
      cancelled = true;
    };
  }, [open, fallback, closePipWindow]);

  useEffect(() => {
    return () => {
      const win = pipRef.current;
      pipRef.current = null;
      if (win && !win.closed) {
        try {
          win.close();
        } catch {
          // ignorieren
        }
      }
    };
  }, []);

  // Mini-Timer schließen, sobald keine aktive Sitzung mehr existiert.
  useEffect(() => {
    if (open && !session && !useTimerStore.getState().initializing) {
      onCloseRef.current();
    }
  }, [open, session]);

  useEffect(() => {
    if (!open || !session) return;
    const tick = window.setInterval(() => setTick((value) => (value + 1) % 100000), 250);
    return () => window.clearInterval(tick);
  }, [open, session?.id, session?.status, session?.phase]);

  if (!open) return null;

  const nowMs = useTimerStore.getState().serverNowMs();
  const moduleName = session?.moduleId ? context.modules.find((m) => m.id === session.moduleId)?.name ?? '' : '';
  const taskTitle = session?.taskId ? context.tasks.find((t) => t.id === session.taskId)?.title ?? '' : '';

  const run = async (fn: () => Promise<unknown>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await fn();
    } catch (error) {
      toast.error('Aktion fehlgeschlagen', extractErrorMessage(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const focusMain = () => {
    try {
      window.focus();
    } catch {
      // ignorieren
    }
    onClose();
  };

  const view = (
    <MiniTimerView
      session={session}
      nowMs={nowMs}
      moduleName={moduleName}
      taskTitle={taskTitle}
      variant={pipWindow ? 'pip' : 'floating'}
      busy={busy}
      onClose={() => {
        closePipWindow();
        setFallback(false);
        onClose();
      }}
      onPause={() => void run(() => pause())}
      onResume={() => void run(() => (session?.awaitingPhaseSwitch ? nextPhase() : resume()))}
      onNextPhase={() => void run(() => nextPhase())}
      onFinish={() => void run(() => finish('complete'))}
      onFocusMain={focusMain}
    />
  );

  if (pipWindow) {
    try {
      return createPortal(view, pipWindow.document.body);
    } catch {
      // Falls das PiP-Fenster nicht mehr erreichbar ist, auf das schwebende Fenster wechseln.
      closePipWindow();
      setFallback(true);
      return null;
    }
  }

  if (!fallback) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[85] animate-fade-in" role="complementary" aria-label="Mini-Timer">
      {view}
    </div>
  );
}
