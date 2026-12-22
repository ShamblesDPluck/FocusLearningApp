import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Clock3, Keyboard, Menu, Play, Search, Timer } from 'lucide-react';
import { Tooltip } from '@/components/ui/tooltip';
import { api } from '@/lib/api';
import { formatClock } from '@/lib/format';
import { cn } from '@/lib/utils';
import { pageTitleFor } from './navigation';

interface ActiveTimerLite {
  id: string;
  status: 'running' | 'paused' | 'completed' | 'cancelled';
  phase: 'focus' | 'short_break' | 'long_break' | 'break';
  mode: string;
  phaseStartedAt: string | null;
  phaseEndsAt: string | null;
  remainingSeconds: number | null;
  focusSeconds: number;
  serverNow: string;
  pendingGap: unknown | null;
  awaitingPhaseSwitch?: boolean;
}

interface TopbarProps {
  onOpenMobile: () => void;
  onOpenSearch: () => void;
  onOpenShortcuts: () => void;
}

function pillTime(session: ActiveTimerLite, nowMs: number): { text: string; label: string; tone: 'focus' | 'break' | 'paused' } {
  const isFocus = session.phase === 'focus';
  if (session.pendingGap) return { text: '–', label: 'Klärung nötig', tone: 'paused' };
  if (session.status === 'paused') {
    const seconds =
      session.remainingSeconds !== null
        ? Math.ceil(session.remainingSeconds / 1000)
        : session.focusSeconds;
    return {
      text: formatClock(seconds),
      label: session.awaitingPhaseSwitch ? 'Nächste Phase' : isFocus ? 'Pausiert' : 'Pause pausiert',
      tone: 'paused',
    };
  }
  if (isFocus) {
    if (session.phaseEndsAt) {
      const remaining = Math.max(0, Math.ceil((Date.parse(session.phaseEndsAt) - nowMs) / 1000));
      return { text: formatClock(remaining), label: 'Fokus', tone: 'focus' };
    }
    const started = session.phaseStartedAt ? Date.parse(session.phaseStartedAt) : nowMs;
    const elapsed = session.focusSeconds + Math.max(0, Math.floor((nowMs - started) / 1000));
    return { text: formatClock(elapsed), label: 'Fokus', tone: 'focus' };
  }
  const remaining = session.phaseEndsAt ? Math.max(0, Math.ceil((Date.parse(session.phaseEndsAt) - nowMs) / 1000)) : 0;
  return { text: formatClock(remaining), label: 'Pause', tone: 'break' };
}

export function Topbar({ onOpenMobile, onOpenSearch, onOpenShortcuts }: TopbarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState<ActiveTimerLite | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const offsetRef = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get<{ session: ActiveTimerLite | null }>('/timer/current');
      if (res.session) {
        offsetRef.current = Date.parse(res.session.serverNow) - performance.now();
        setSession(res.session);
      } else {
        setSession(null);
      }
    } catch {
      // Server nicht erreichbar – Anzeige bleibt beim letzten Stand.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const poll = setInterval(() => void refresh(), 20000);
    const onChanged = () => void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('focusflow:timer-changed', onChanged);
    window.addEventListener('focus', onChanged);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(poll);
      window.removeEventListener('focusflow:timer-changed', onChanged);
      window.removeEventListener('focus', onChanged);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  useEffect(() => {
    if (!session) return;
    setNowTick(Date.now());
    const interval = setInterval(() => setNowTick(Date.now()), 500);
    return () => clearInterval(interval);
  }, [session]);

  const estimatedNow = offsetRef.current + performance.now();
  const info = session ? pillTime(session, Math.max(nowTick, estimatedNow)) : null;
  const title = pageTitleFor(location.pathname);
  const dateLabel = new Date().toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: 'long' });

  return (
    <header className="sticky top-0 z-30 flex h-[60px] items-center gap-3 border-b border-border/80 bg-bg/80 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onOpenMobile}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-muted transition-colors hover:bg-hover hover:text-foreground md:hidden"
        aria-label="Navigation öffnen"
      >
        <Menu className="h-4.5 w-4.5" />
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2.5">
          <h2 className="truncate text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">{title}</h2>
          <span className="hidden items-center gap-1.5 text-xs text-muted lg:flex">
            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
            {dateLabel}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {session && info ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => navigate('/fokus')}
              className={cn(
                'inline-flex h-8 items-center gap-2 rounded-full border border-border bg-card px-3 text-xs font-medium transition-colors hover:bg-hover',
                info.tone === 'focus' && 'border-success/25',
                info.tone === 'break' && 'border-warning/25',
              )}
              aria-label={`${info.label}: ${info.text}. Zur Fokus-Seite wechseln.`}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  info.tone === 'focus' ? 'animate-pulse-dot bg-success' : info.tone === 'break' ? 'bg-warning' : 'bg-muted',
                )}
                aria-hidden="true"
              />
              <span className="hidden sm:inline text-muted">{info.label}</span>
              <span className="tabular-nums font-semibold text-foreground">{info.text}</span>
            </button>
            <Tooltip content="Mini-Timer öffnen">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('focusflow:open-mini-timer'))}
                className="hidden h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-foreground sm:flex"
                aria-label="Mini-Timer öffnen"
              >
                <Timer className="h-4 w-4" />
              </button>
            </Tooltip>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/fokus')}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Fokus starten</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSearch}
          className="inline-flex h-8 items-center gap-2 rounded-xl border border-border bg-card px-2.5 text-xs text-muted transition-colors hover:bg-hover hover:text-foreground"
          aria-label="Globale Suche öffnen (Strg + K)"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="hidden md:inline">Suchen …</span>
          <kbd className="hidden items-center rounded-md border border-border bg-card2 px-1.5 py-0.5 text-[0.65rem] font-medium text-muted lg:inline-flex">
            Strg K
          </kbd>
        </button>

        <Tooltip content="Tastenkürzel anzeigen">
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-card text-muted transition-colors hover:bg-hover hover:text-foreground"
            aria-label="Tastenkürzel anzeigen"
          >
            <Keyboard className="h-4 w-4" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>
    </header>
  );
}
