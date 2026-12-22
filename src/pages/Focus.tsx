import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  Brain,
  ChevronDown,
  Coffee,
  Flag,
  Hourglass,
  Loader2,
  Lock,
  Maximize2,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Square,
  StickyNote,
  Timer,
  Waves,
  WifiOff,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PageHeader } from '@/components/ui/page-header';
import { Tooltip } from '@/components/ui/tooltip';
import { extractErrorMessage } from '@/lib/api';
import { formatClock, formatMinutes, formatTime } from '@/lib/format';
import type { AppSettings, PomodoroConfig } from '@/lib/settings';
import { cn } from '@/lib/utils';
import { useSettings, useSettingsStore, useUpdateSettings } from '@/stores/settings';
import { toast } from '@/stores/toast';
import { useTimerStore } from '@/stores/timer';
import { ActiveSessionPanel } from '@/components/focus/ActiveSessionPanel';
import { AmbientMixer } from '@/components/focus/AmbientMixer';
import { DeepWorkOverlay } from '@/components/focus/DeepWorkOverlay';
import { EnvironmentScene, environmentName } from '@/components/focus/FocusEnvironments';
import { FocusEnvironmentPicker } from '@/components/focus/FocusEnvironmentPicker';
import {
  DistractionDialog,
  FinishDialog,
  GapDialog,
  QuickNoteDialog,
  SaveTemplateDialog,
  SwitchTaskDialog,
} from '@/components/focus/FocusDialogs';
import { ParkingBoard } from '@/components/focus/ParkingBoard';
import { SummaryDialog } from '@/components/focus/SummaryDialog';
import { TimerSetupForm } from '@/components/focus/TimerSetupForm';
import {
  computeLiveTimer,
  modeLabel,
  phaseLabel,
  phaseTotalSeconds,
  TIMER_MODES,
} from '@/components/focus/timerMath';
import type {
  StartTimerPayload,
  TimerDraft,
  TimerMode,
  TimerSession,
  TimerTemplate,
} from '@/components/focus/types';
import '@/components/focus/focus.css';

const MODE_ICONS: Record<TimerMode, LucideIcon> = {
  pomodoro: RotateCcw,
  countdown: Hourglass,
  stopwatch: Timer,
  flowtime: Waves,
  deep_work: Brain,
};

const stageIconBtn =
  'inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-white/75 backdrop-blur-md transition-colors hover:bg-white/12 hover:text-white disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40';
const stagePillBtn =
  'inline-flex h-10 items-center gap-2 rounded-xl border border-white/12 bg-white/[0.06] px-3.5 text-[0.8125rem] font-medium text-white/85 backdrop-blur-md transition-colors hover:bg-white/12 hover:text-white disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40';
const stageSecondaryBtn =
  'inline-flex h-12 items-center gap-2 rounded-2xl border border-white/14 bg-white/[0.06] px-5 text-sm font-medium text-white/85 backdrop-blur-md transition-colors hover:bg-white/12 hover:text-white disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40';
const stagePrimaryBtn =
  'inline-flex h-12 items-center gap-2.5 rounded-2xl bg-primary px-6 text-sm font-semibold text-[var(--primary-foreground)] shadow-[0_18px_45px_-20px_rgba(0,0,0,0.8)] transition-transform hover:scale-[1.015] active:scale-[0.99] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60';

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function normalizePomodoro(input: Partial<PomodoroConfig> | undefined, base: PomodoroConfig): PomodoroConfig {
  return {
    focusMinutes: clampInt(input?.focusMinutes, 1, 240, base.focusMinutes),
    shortBreakMinutes: clampInt(input?.shortBreakMinutes, 1, 120, base.shortBreakMinutes),
    longBreakMinutes: clampInt(input?.longBreakMinutes, 1, 240, base.longBreakMinutes),
    rounds: clampInt(input?.rounds, 1, 20, base.rounds),
    autoStart: input?.autoStart ?? base.autoStart,
  };
}

function makeInitialDraft(settings: AppSettings, params: URLSearchParams): TimerDraft {
  const modeParam = params.get('mode');
  const defaultMode: TimerMode = ['pomodoro', 'countdown', 'stopwatch', 'flowtime', 'deep_work'].includes(settings.timer.defaultMode)
    ? settings.timer.defaultMode
    : 'pomodoro';
  const mode = modeParam && TIMER_MODES.some((item) => item.id === modeParam) ? (modeParam as TimerMode) : defaultMode;
  return {
    mode,
    pomodoro: normalizePomodoro(settings.timer.pomodoro, {
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      rounds: 4,
      autoStart: true,
    }),
    countdownMinutes: 25,
    deepWorkMinutes: 50,
    moduleId: params.get('moduleId') ?? '',
    topicId: params.get('topicId') ?? '',
    taskId: params.get('taskId') ?? '',
    method: '',
    goal: '',
    tags: [],
  };
}

function validateDraft(draft: TimerDraft): string | null {
  if (draft.mode === 'pomodoro') {
    const p = draft.pomodoro;
    if (!Number.isFinite(p.focusMinutes) || p.focusMinutes < 1 || p.focusMinutes > 240) {
      return 'Die Fokusdauer muss zwischen 1 und 240 Minuten liegen.';
    }
    if (!Number.isFinite(p.shortBreakMinutes) || p.shortBreakMinutes < 1 || p.shortBreakMinutes > 120) {
      return 'Die kurze Pause muss zwischen 1 und 120 Minuten liegen.';
    }
    if (!Number.isFinite(p.longBreakMinutes) || p.longBreakMinutes < 1 || p.longBreakMinutes > 240) {
      return 'Die lange Pause muss zwischen 1 und 240 Minuten liegen.';
    }
    if (!Number.isFinite(p.rounds) || p.rounds < 1 || p.rounds > 20 || !Number.isInteger(p.rounds)) {
      return 'Die Anzahl der Durchgänge muss eine ganze Zahl zwischen 1 und 20 sein.';
    }
  }
  if (draft.mode === 'countdown') {
    if (!Number.isFinite(draft.countdownMinutes) || draft.countdownMinutes < 1 || draft.countdownMinutes > 1440) {
      return 'Die Countdown-Dauer muss zwischen 1 und 1440 Minuten liegen.';
    }
  }
  if (draft.mode === 'deep_work' && draft.deepWorkMinutes !== 0) {
    if (!Number.isFinite(draft.deepWorkMinutes) || draft.deepWorkMinutes < 1 || draft.deepWorkMinutes > 1440) {
      return 'Die Deep-Work-Dauer muss zwischen 1 und 1440 Minuten liegen oder auf „Ohne Zeitlimit“ stehen.';
    }
  }
  return null;
}

function buildStartPayload(draft: TimerDraft, settings: AppSettings): StartTimerPayload {
  const pomodoro = normalizePomodoro(draft.pomodoro, draft.pomodoro);
  let plannedSeconds: number | undefined;
  if (draft.mode === 'countdown') plannedSeconds = Math.round(draft.countdownMinutes * 60);
  if (draft.mode === 'deep_work' && draft.deepWorkMinutes > 0) plannedSeconds = Math.round(draft.deepWorkMinutes * 60);
  return {
    mode: draft.mode,
    moduleId: draft.moduleId || null,
    topicId: draft.topicId || null,
    taskId: draft.taskId || null,
    method: draft.method,
    goal: draft.goal.trim(),
    tags: draft.tags,
    plannedSeconds,
    pomodoro: draft.mode === 'pomodoro' ? pomodoro : undefined,
    autoAdvance: draft.mode === 'pomodoro' ? pomodoro.autoStart : false,
    soundMix: settings.timer.soundMixId || '',
    environment: settings.timer.environment || 'minimal-dark',
  };
}

function draftFromCompleted(session: TimerSession, fallback: TimerDraft): TimerDraft {
  const p = session.pomodoroConfig ?? {};
  return {
    ...fallback,
    mode: session.mode,
    moduleId: session.moduleId ?? '',
    topicId: session.topicId ?? '',
    taskId: session.taskId ?? '',
    method: session.method || fallback.method,
    goal: session.goal || '',
    tags: session.tags?.length ? session.tags : fallback.tags,
    pomodoro: normalizePomodoro(p, fallback.pomodoro),
    countdownMinutes:
      session.mode === 'countdown' && session.plannedSeconds > 0
        ? clampInt(session.plannedSeconds / 60, 1, 1440, fallback.countdownMinutes)
        : fallback.countdownMinutes,
    deepWorkMinutes:
      session.mode === 'deep_work'
        ? session.plannedSeconds > 0
          ? clampInt(session.plannedSeconds / 60, 1, 1440, fallback.deepWorkMinutes)
          : 0
        : fallback.deepWorkMinutes,
  };
}

async function requestAppFullscreen(): Promise<void> {
  try {
    if (typeof document !== 'undefined' && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
  } catch {
    // Die Vollbild-Überlagerung funktioniert auch ohne Fullscreen-API.
  }
}

async function exitAppFullscreen(): Promise<void> {
  try {
    if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    }
  } catch {
    // ignorieren
  }
}

/* ------------------------------------------------------------------ */
/* Timer-Ziffernblatt                                                  */
/* ------------------------------------------------------------------ */

function TimerDial({
  progress,
  tone,
  paused,
  active,
  children,
}: {
  progress: number;
  tone: 'focus' | 'break' | 'paused' | 'gap' | 'idle';
  paused: boolean;
  active: boolean;
  children: ReactNode;
}) {
  const radius = 146;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.min(1, Math.max(0, progress));
  const stroke =
    tone === 'focus'
      ? 'var(--primary)'
      : tone === 'break' || tone === 'gap'
        ? '#FBBF24'
        : tone === 'paused'
          ? 'rgba(255,255,255,0.55)'
          : 'rgba(255,255,255,0.22)';
  const glow = tone === 'focus' ? 'drop-shadow(0 0 9px rgba(129,140,248,0.45))' : tone === 'break' ? 'drop-shadow(0 0 9px rgba(251,191,36,0.35))' : undefined;

  return (
    <div className="relative h-[288px] w-[288px] sm:h-[336px] sm:w-[336px]">
      {active && tone === 'focus' && !paused ? (
        <div
          className="focus-breathing-ring pointer-events-none absolute inset-8 rounded-full opacity-35 blur-3xl"
          style={{ background: 'radial-gradient(circle, var(--primary), transparent 68%)' }}
          aria-hidden="true"
        />
      ) : null}
      <svg viewBox="0 0 340 340" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="170" cy="170" r="167" fill="rgba(6,9,15,0.36)" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        {Array.from({ length: 60 }, (_, index) => {
          const major = index % 5 === 0;
          const angle = (index * 6 * Math.PI) / 180;
          const r1 = 156.5;
          const r2 = major ? 165 : 161;
          const x1 = 170 + r1 * Math.cos(angle);
          const y1 = 170 + r1 * Math.sin(angle);
          const x2 = 170 + r2 * Math.cos(angle);
          const y2 = 170 + r2 * Math.sin(angle);
          return (
            <line
              key={index}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="rgba(255,255,255,0.9)"
              strokeOpacity={major ? 0.28 : 0.11}
              strokeWidth={major ? 1.4 : 1}
              strokeLinecap="round"
            />
          );
        })}
        <circle cx="170" cy="170" r={radius} fill="none" stroke="rgba(255,255,255,0.11)" strokeWidth="6" />
        <circle
          cx="170"
          cy="170"
          r={radius}
          fill="none"
          stroke={stroke}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct)}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
          style={pct > 0 ? { filter: glow } : undefined}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-7 text-center">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Fokus-Seite                                                         */
/* ------------------------------------------------------------------ */

export default function Focus() {
  const navigate = useNavigate();
  const settings = useSettings();
  const updateSettings = useUpdateSettings();

  const session = useTimerStore((state) => state.session);
  const completed = useTimerStore((state) => state.completed);
  const context = useTimerStore((state) => state.context);
  const templates = useTimerStore((state) => state.templates);
  const mixes = useTimerStore((state) => state.mixes);
  const initialized = useTimerStore((state) => state.initialized);
  const initializing = useTimerStore((state) => state.initializing);
  const connectionError = useTimerStore((state) => state.connectionError);
  const storeError = useTimerStore((state) => state.error);

  const [draft, setDraft] = useState<TimerDraft>(() =>
    makeInitialDraft(useSettingsStore.getState().settings, new URLSearchParams(window.location.search)),
  );
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const initialDraftRef = useRef<TimerDraft | null>(null);
  if (!initialDraftRef.current) initialDraftRef.current = draft;
  const bootParamsRef = useRef<URLSearchParams | null>(null);
  if (!bootParamsRef.current) bootParamsRef.current = new URLSearchParams(window.location.search);

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [quickNoteOpen, setQuickNoteOpen] = useState(false);
  const [distractionOpen, setDistractionOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const immersiveRef = useRef(immersive);
  immersiveRef.current = immersive;
  const [, setTick] = useState(0);
  const bootRef = useRef(false);

  const hasSession = Boolean(session);
  useEffect(() => {
    if (!hasSession) return;
    const interval = window.setInterval(() => setTick((value) => (value + 1) % 1_000_000), 250);
    return () => window.clearInterval(interval);
  }, [hasSession]);

  const nowMs = useTimerStore.getState().serverNowMs();
  const live = session ? computeLiveTimer(session, nowMs) : null;

  const blockedShortcutsRef = useRef(false);
  blockedShortcutsRef.current =
    finishOpen ||
    quickNoteOpen ||
    distractionOpen ||
    switchOpen ||
    templateOpen ||
    Boolean(completed) ||
    Boolean(session?.pendingGap);

  /* ---------------- Aktionen ---------------- */

  const startWithDraft = useCallback(async (input: TimerDraft) => {
    if (busyRef.current) return;
    const problem = validateDraft(input);
    if (problem) {
      toast.warning('Einstellungen prüfen', problem);
      return;
    }
    busyRef.current = true;
    setActionBusy('start');
    try {
      const payload = buildStartPayload(input, useSettingsStore.getState().settings);
      const started = await useTimerStore.getState().start(payload);
      if (started.mode === 'deep_work') {
        setImmersive(true);
        void requestAppFullscreen();
      }
    } catch (error) {
      toast.error('Sitzung konnte nicht gestartet werden', extractErrorMessage(error));
      // Falls in einem anderen Tab bereits eine Sitzung läuft, diese jetzt anzeigen.
      void useTimerStore.getState().refreshCurrent(true);
    } finally {
      busyRef.current = false;
      setActionBusy(null);
    }
  }, []);

  const runAction = useCallback(
    async (key: string, fn: () => Promise<unknown>, errorTitle = 'Aktion fehlgeschlagen') => {
      if (busyRef.current) return;
      busyRef.current = true;
      setActionBusy(key);
      try {
        await fn();
      } catch (error) {
        toast.error(errorTitle, extractErrorMessage(error));
      } finally {
        busyRef.current = false;
        setActionBusy(null);
      }
    },
    [],
  );

  const handlePause = useCallback(
    () => runAction('pause', () => useTimerStore.getState().pause(), 'Pausieren fehlgeschlagen'),
    [runAction],
  );

  const handleResume = useCallback(() => {
    const current = useTimerStore.getState().session;
    if (!current) return;
    if (current.awaitingPhaseSwitch) {
      void runAction('next', () => useTimerStore.getState().nextPhase(), 'Phasenwechsel fehlgeschlagen');
    } else {
      void runAction('resume', () => useTimerStore.getState().resume(), 'Fortsetzen fehlgeschlagen');
    }
  }, [runAction]);

  const handleNextPhase = useCallback(
    () => runAction('next', () => useTimerStore.getState().nextPhase(), 'Phasenwechsel fehlgeschlagen'),
    [runAction],
  );

  const handleFlowPhase = useCallback(
    (phase: 'focus' | 'break') =>
      runAction(phase === 'break' ? 'flow-break' : 'flow-focus', () => useTimerStore.getState().flowPhase(phase), 'Phasenwechsel fehlgeschlagen'),
    [runAction],
  );

  const handleExtend = useCallback(
    (seconds: number) =>
      runAction(`extend-${seconds}`, () => useTimerStore.getState().extend(seconds), 'Verlängern fehlgeschlagen'),
    [runAction],
  );

  const handleLap = useCallback(
    () =>
      runAction(
        'lap',
        async () => {
          await useTimerStore.getState().lap();
          toast.success('Zwischenzeit gespeichert');
        },
        'Zwischenzeit konnte nicht gespeichert werden',
      ),
    [runAction],
  );

  const handleClaim = useCallback(
    () =>
      runAction(
        'claim',
        async () => {
          await useTimerStore.getState().claim();
          toast.success('Sitzung übernommen', 'Du steuerst den Timer jetzt in diesem Tab.');
        },
        'Sitzung konnte nicht übernommen werden',
      ),
    [runAction],
  );

  const handleResolveGap = useCallback(
    (accept: boolean) =>
      runAction(
        'gap',
        async () => {
          await useTimerStore.getState().resolveGap(accept);
          if (!accept) toast.info('Lücke nicht angerechnet', 'Die Phase läuft mit derselben Restzeit ab jetzt weiter.');
        },
        'Entscheidung konnte nicht gespeichert werden',
      ),
    [runAction],
  );

  const leaveImmersive = useCallback(async () => {
    setImmersive(false);
    await exitAppFullscreen();
  }, []);

  const enterImmersive = useCallback(async () => {
    const current = useTimerStore.getState().session;
    if (!current) {
      toast.info('Keine aktive Sitzung', 'Starte zuerst einen Fokus-Timer.');
      return;
    }
    if (!current.owned) {
      toast.info('Sitzung läuft in einem anderen Tab', 'Übernimm die Sitzung zuerst.');
      return;
    }
    setImmersive(true);
    await requestAppFullscreen();
  }, []);

  const toggleImmersive = useCallback(() => {
    if (immersiveRef.current) void leaveImmersive();
    else void enterImmersive();
  }, [enterImmersive, leaveImmersive]);

  const handleRequestFinish = useCallback(() => {
    if (!useTimerStore.getState().session) return;
    if (immersiveRef.current) void leaveImmersive();
    setFinishOpen(true);
  }, [leaveImmersive]);

  const handleConfirmFinish = useCallback(
    (action: 'complete' | 'cancel') =>
      runAction(
        'finish',
        async () => {
          const raw = await useTimerStore.getState().finish(action);
          setFinishOpen(false);
          if (action === 'cancel' && raw?.status === 'cancelled') {
            toast.info('Sitzung verworfen', 'Diese Sitzung wird nicht als Lernzeit gezählt.');
            if (immersiveRef.current) void leaveImmersive();
          }
        },
        'Sitzung konnte nicht beendet werden',
      ),
    [leaveImmersive, runAction],
  );

  const handleStartNextFromSummary = useCallback(
    async (finished: TimerSession) => {
      const nextDraft = draftFromCompleted(finished, draftRef.current);
      setDraft(nextDraft);
      draftRef.current = nextDraft;
      setImmersive(false);
      await startWithDraft(nextDraft);
    },
    [startWithDraft],
  );

  /* ---------------- Initialisierung ---------------- */

  useEffect(() => {
    if (bootRef.current) return;
    bootRef.current = true;
    const params = bootParamsRef.current ?? new URLSearchParams();
    void (async () => {
      const store = useTimerStore.getState();
      await store.init();
      await Promise.all([
        useTimerStore.getState().refreshContext(initialDraftRef.current?.moduleId || undefined),
        useTimerStore.getState().loadTemplates(),
        useTimerStore.getState().loadMixes(),
      ]);

      const base = initialDraftRef.current as TimerDraft;
      const effective: TimerDraft = { ...base };
      if (effective.taskId) {
        const task = useTimerStore.getState().context.tasks.find((item) => item.id === effective.taskId);
        if (task) {
          if (!effective.moduleId && task.moduleId) {
            effective.moduleId = task.moduleId;
            await useTimerStore.getState().refreshContext(task.moduleId);
          }
          if (!effective.topicId && task.topicId) effective.topicId = task.topicId;
        }
      }

      const hasUrlContext = Boolean(params.get('taskId') || params.get('moduleId') || params.get('topicId'));
      if (hasUrlContext) {
        setDraft((prev) => ({
          ...prev,
          moduleId: effective.moduleId,
          topicId: effective.topicId,
          taskId: effective.taskId,
        }));
      }

      if (params.get('quicknote') === '1') setQuickNoteOpen(true);

      if (
        params.get('start') === '1' &&
        !useTimerStore.getState().session &&
        !useTimerStore.getState().completed
      ) {
        await startWithDraft(effective);
      }

      if (params.get('taskId') || params.get('moduleId') || params.get('topicId') || params.get('start') || params.get('quicknote') || params.get('mode')) {
        navigate('/fokus', { replace: true });
      }
    })();
  }, [navigate, startWithDraft]);

  // Themen des gewählten Fachs nachladen.
  useEffect(() => {
    if (!initialized) return;
    void useTimerStore.getState().refreshContext(draft.moduleId || undefined);
  }, [draft.moduleId, initialized]);

  // Übernahme fremder Sitzung: regelmäßig Status abfragen.
  const sessionId = session?.id;
  const sessionOwned = session?.owned ?? false;
  useEffect(() => {
    if (!sessionId || sessionOwned) return;
    const interval = window.setInterval(() => {
      void useTimerStore.getState().refreshCurrent(true);
    }, 6000);
    return () => window.clearInterval(interval);
  }, [sessionId, sessionOwned]);

  // Globale Vollbild-/Vollton-Ereignisse.
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && immersiveRef.current) setImmersive(false);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Überlagerung schließen, wenn eine Lücke geklärt werden muss oder die Sitzung endet.
  useEffect(() => {
    if (immersive && (!session || session.pendingGap)) void leaveImmersive();
  }, [immersive, session, leaveImmersive]);

  useEffect(() => {
    if (immersive && completed) void leaveImmersive();
  }, [immersive, completed, leaveImmersive]);

  useEffect(() => {
    if (!immersive) return;
    document.body.classList.add('focus-no-scroll');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.fullscreenElement && immersiveRef.current) {
        void leaveImmersive();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('focus-no-scroll');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [immersive, leaveImmersive]);

  // Tastaturereignisse aus AppShell (nur innerhalb der aktiven Web-App).
  const toggleTimerRef = useRef<() => void>(() => undefined);
  toggleTimerRef.current = () => {
    if (blockedShortcutsRef.current || busyRef.current) return;
    const current = useTimerStore.getState().session;
    if (!current) {
      if (!useTimerStore.getState().initialized) return;
      void startWithDraft(draftRef.current);
      return;
    }
    if (!current.owned) {
      toast.info('Sitzung läuft in einem anderen Tab', 'Übernimm die Sitzung, um sie zu steuern.');
      return;
    }
    if (current.pendingGap) return;
    if (current.status === 'paused') {
      if (current.awaitingPhaseSwitch) void runAction('next', () => useTimerStore.getState().nextPhase(), 'Phasenwechsel fehlgeschlagen');
      else void runAction('resume', () => useTimerStore.getState().resume(), 'Fortsetzen fehlgeschlagen');
    } else {
      void runAction('pause', () => useTimerStore.getState().pause(), 'Pausieren fehlgeschlagen');
    }
  };

  const toggleFullscreenRef = useRef<() => void>(() => undefined);
  toggleFullscreenRef.current = () => {
    if (blockedShortcutsRef.current) return;
    toggleImmersive();
  };

  const openQuickNote = useCallback(() => {
    if (immersiveRef.current) void leaveImmersive();
    setQuickNoteOpen(true);
  }, [leaveImmersive]);

  useEffect(() => {
    const onToggle = () => toggleTimerRef.current();
    const onFullscreen = () => toggleFullscreenRef.current();
    const onQuickNoteEvent = () => {
      if (immersiveRef.current) {
        setImmersive(false);
        void exitAppFullscreen();
      }
      setQuickNoteOpen(true);
    };
    window.addEventListener('focusflow:toggle-timer', onToggle);
    window.addEventListener('focusflow:fullscreen', onFullscreen);
    window.addEventListener('focusflow:quick-note', onQuickNoteEvent);
    return () => {
      window.removeEventListener('focusflow:toggle-timer', onToggle);
      window.removeEventListener('focusflow:fullscreen', onFullscreen);
      window.removeEventListener('focusflow:quick-note', onQuickNoteEvent);
    };
  }, []);

  // Browser-Titel mit verbleibender bzw. vergangener Zeit.
  const titleClock = live ? formatClock(live.displaySeconds) : null;
  const titlePhase = live?.phaseLabel ?? null;
  useEffect(() => {
    if (session && titleClock && titlePhase) {
      document.title = `${titleClock} · ${titlePhase} – FocusFlow`;
    } else {
      document.title = 'FocusFlow';
    }
  }, [session, titleClock, titlePhase]);

  useEffect(() => {
    return () => {
      document.title = 'FocusFlow';
    };
  }, []);

  /* ---------------- Abgeleitete Werte ---------------- */

  const owned = Boolean(session?.owned);
  const environment = settings.timer.environment || 'minimal-dark';
  const animated = settings.timer.environmentAnimations !== false && !settings.appearance.reducedMotion;
  const customImage = settings.appearance.backgroundImage;
  const deepWorkRules = settings.timer.deepWorkRules.rules ?? [];

  const idlePreview = (() => {
    if (draft.mode === 'pomodoro') {
      const p = draft.pomodoro;
      const seconds = Number.isFinite(p.focusMinutes) ? Math.max(0, Math.round(p.focusMinutes * 60)) : 0;
      return {
        digits: seconds > 0 ? formatClock(seconds) : '00:00',
        label: 'Fokusphase',
        sub: `${p.rounds} ${p.rounds === 1 ? 'Durchgang' : 'Durchgänge'} · ${p.focusMinutes || 0} Min. Fokus · ${p.shortBreakMinutes || 0} Min. Pause`,
      };
    }
    if (draft.mode === 'countdown') {
      const seconds = Number.isFinite(draft.countdownMinutes) ? Math.max(0, Math.round(draft.countdownMinutes * 60)) : 0;
      return {
        digits: seconds > 0 ? formatClock(seconds) : '00:00',
        label: 'Countdown',
        sub: draft.countdownMinutes > 0 ? `Feste Dauer · ${formatMinutes(draft.countdownMinutes)}` : 'Dauer festlegen',
      };
    }
    if (draft.mode === 'deep_work') {
      const hasLimit = draft.deepWorkMinutes > 0;
      return {
        digits: hasLimit ? formatClock(Math.round(draft.deepWorkMinutes * 60)) : '∞',
        label: 'Deep Work',
        sub: hasLimit ? `Zeitlimit · ${formatMinutes(draft.deepWorkMinutes)}` : 'Ohne Zeitlimit · Vollbild-Fokus',
      };
    }
    if (draft.mode === 'flowtime') {
      return { digits: '∞', label: 'Flowtime', sub: 'Ohne Zeitlimit · Pausen nach Gefühl' };
    }
    return { digits: '00:00', label: 'Stoppuhr', sub: 'Unbegrenzt · Zwischenzeiten möglich' };
  })();

  const displayText = live ? formatClock(live.displaySeconds) : idlePreview.digits;
  const digitSizeClass =
    displayText.length >= 8
      ? 'text-[3.4rem] sm:text-[4rem]'
      : displayText.length === 7
        ? 'text-[3.85rem] sm:text-[4.55rem]'
        : displayText === '∞'
          ? 'text-[5.4rem] sm:text-[6.6rem]'
          : 'text-[4.35rem] sm:text-[5.35rem]';

  const phaseChipLabel = live ? live.phaseLabel : idlePreview.label;
  const phaseChipTone = live?.phaseTone ?? 'idle';

  const ringSubline = (() => {
    if (!session || !live) return idlePreview.sub;
    if (session.pendingGap) return 'Abwesenheit erkannt – bitte entscheiden';
    if (live.awaitingSwitch) {
      const remaining = session.remainingSeconds ? formatMinutes(Math.round(session.remainingSeconds / 60)) : '';
      return `Nächste Phase: ${phaseLabel(session.phase, session.mode)}${remaining ? ` · ${remaining}` : ''}`;
    }
    if (live.isPaused) {
      return live.timedPhase ? `Pausiert · Restzeit bleibt erhalten` : 'Pausiert · ohne Zeitlimit';
    }
    if (session.mode === 'pomodoro') {
      if (live.isFocusPhase) return `Runde ${Math.min(session.roundsPlanned, session.roundsCompleted + 1)} von ${session.roundsPlanned}`;
      return `Pause · danach Runde ${Math.min(session.roundsPlanned, session.roundsCompleted + 1)} von ${session.roundsPlanned}`;
    }
    if (session.mode === 'countdown' || (session.mode === 'deep_work' && live.timedPhase)) {
      return `von ${formatClock(phaseTotalSeconds(session))}`;
    }
    if (session.mode === 'flowtime') {
      return live.isFocusPhase ? 'Ohne Zeitlimit · Pause nach Gefühl' : 'Pause läuft · zählt nicht als Lernzeit';
    }
    if (session.mode === 'deep_work') return 'Deep Work · ohne Zeitlimit';
    return 'Stoppuhr läuft · ohne Zeitlimit';
  })();

  const selectedModuleName = context.modules.find((module) => module.id === draft.moduleId)?.name ?? '';
  const activeModule = session?.moduleId ? context.modules.find((module) => module.id === session.moduleId) : undefined;
  const activeTask = session?.taskId ? context.tasks.find((task) => task.id === session.taskId) : undefined;

  const idleStats: { label: string; value: string }[] = (() => {
    const p = draft.pomodoro;
    switch (draft.mode) {
      case 'pomodoro':
        return [
          { label: 'Fokuszeit geplant', value: formatMinutes((p.focusMinutes || 0) * (p.rounds || 0)) },
          { label: 'Pausen', value: `${p.shortBreakMinutes || 0} / ${p.longBreakMinutes || 0} Min.` },
          { label: 'Durchgänge', value: String(p.rounds || 0) },
          { label: 'Arbeitsweise', value: p.autoStart ? 'Automatisch' : 'Manuell' },
        ];
      case 'countdown':
        return [
          { label: 'Dauer', value: draft.countdownMinutes > 0 ? formatMinutes(draft.countdownMinutes) : '–' },
          { label: 'Verlängerbar', value: '+5 / +10 / +15 Min.' },
          { label: 'Ablauf', value: 'Automatisch beenden' },
          { label: 'Pausen', value: 'Manuell pausierbar' },
        ];
      case 'stopwatch':
        return [
          { label: 'Zeitlimit', value: 'Unbegrenzt' },
          { label: 'Zwischenzeiten', value: 'Möglich' },
          { label: 'Pausieren', value: 'Jederzeit' },
          { label: 'Beenden', value: 'Manuell' },
        ];
      case 'flowtime':
        return [
          { label: 'Zeitlimit', value: 'Unbegrenzt' },
          { label: 'Pausen', value: 'Flexibel' },
          { label: 'Pausenempfehlung', value: 'Ab 25 Min. Fokus' },
          { label: 'Beenden', value: 'Manuell' },
        ];
      case 'deep_work':
      default:
        return [
          { label: 'Zeitlimit', value: draft.deepWorkMinutes > 0 ? formatMinutes(draft.deepWorkMinutes) : 'Unbegrenzt' },
          { label: 'Ansicht', value: 'Minimales Vollbild' },
          { label: 'Fokusregeln', value: `${deepWorkRules.length} aktiv` },
          { label: 'Ablenkungsschutz', value: settings.focusRules.shield ? 'Aktiv' : 'Deaktiviert' },
        ];
    }
  })();

  const activeStats: { label: string; value: string }[] = session && live
    ? [
        { label: 'Lernzeit gesamt', value: formatClock(live.liveFocusSeconds) },
        { label: 'Pausen gesamt', value: formatClock(live.liveBreakSeconds + live.livePauseSeconds) },
        { label: 'Ablenkungen', value: String(session.distractions) },
        {
          label: session.mode === 'pomodoro' ? 'Durchgänge' : 'Timerstatus',
          value:
            session.mode === 'pomodoro'
              ? `${session.roundsCompleted}/${session.roundsPlanned}`
              : live.pendingGap
                ? 'Klärung nötig'
                : live.isPaused
                  ? 'Pausiert'
                  : live.isFocusPhase
                    ? 'Fokus'
                    : 'Pause',
        },
      ]
    : [];

  const timedExtendable = Boolean(
    session &&
      owned &&
      ['pomodoro', 'countdown', 'deep_work'].includes(session.mode) &&
      (session.phaseEndsAt || session.remainingSeconds !== null),
  );

  const handleSelectTask = useCallback((taskId: string) => {
    const task = useTimerStore.getState().context.tasks.find((item) => item.id === taskId);
    setDraft((prev) => {
      if (!task) return { ...prev, taskId };
      const nextModule = task.moduleId || prev.moduleId;
      return {
        ...prev,
        taskId,
        moduleId: nextModule,
        topicId: task.topicId || (task.moduleId && task.moduleId !== prev.moduleId ? '' : prev.topicId),
      };
    });
    if (task?.moduleId) void useTimerStore.getState().refreshContext(task.moduleId);
  }, []);

  const handleApplyTemplate = (id: string) => {
    const template: TimerTemplate | undefined = useTimerStore.getState().templates.find((item) => item.id === id);
    if (!template) return;
    setDraft((prev) => ({
      ...prev,
      mode: template.mode,
      pomodoro: normalizePomodoro(template.config.pomodoro, prev.pomodoro),
      countdownMinutes: clampInt(template.config.countdownMinutes, 1, 1440, prev.countdownMinutes),
      deepWorkMinutes:
        template.config.deepWorkMinutes !== undefined
          ? clampInt(template.config.deepWorkMinutes, 0, 1440, prev.deepWorkMinutes)
          : prev.deepWorkMinutes,
      method: template.config.method ?? prev.method,
      goal: template.config.goal ?? prev.goal,
    }));
    toast.success('Vorlage geladen', `„${template.name}“ wurde übernommen.`);
  };

  const handleDeleteTemplate = async (id: string) => {
    try {
      await useTimerStore.getState().deleteTemplate(id);
      toast.success('Vorlage gelöscht');
    } catch (error) {
      toast.error('Vorlage konnte nicht gelöscht werden', extractErrorMessage(error));
    }
  };

  const handleSoundMixChange = async (id: string) => {
    try {
      await updateSettings({ timer: { soundMixId: id } });
      window.dispatchEvent(new CustomEvent('focusflow:load-sound-mix', { detail: { mixId: id } }));
      if (id) {
        const mix = useTimerStore.getState().mixes.find((item) => item.id === id);
        if (mix) toast.success(`Sound-Mix „${mix.name}“ ausgewählt`, 'Die Geräusche werden für die Sitzung geladen.');
      }
    } catch (error) {
      toast.error('Sound-Mix konnte nicht gewählt werden', extractErrorMessage(error));
    }
  };

  /* ---------------- Rendering ---------------- */

  const primaryControl: ReactNode = (() => {
    if (!session || !live || !owned) return null;
    const disabled = Boolean(actionBusy) || Boolean(session.pendingGap);
    if (live.awaitingSwitch) {
      const isBreakNext = session.phase !== 'focus';
      return (
        <button type="button" onClick={handleNextPhase} disabled={disabled} className={stagePrimaryBtn}>
          {actionBusy === 'next' ? <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" /> : <SkipForward className="h-4.5 w-4.5" aria-hidden="true" />}
          {isBreakNext ? 'Pause starten' : 'Fokus fortsetzen'}
        </button>
      );
    }
    if (live.isPaused) {
      return (
        <button type="button" onClick={handleResume} disabled={disabled} className={stagePrimaryBtn}>
          {actionBusy === 'resume' ? <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" /> : <Play className="h-4.5 w-4.5" fill="currentColor" aria-hidden="true" />}
          Fortsetzen
        </button>
      );
    }
    if (session.mode === 'flowtime' && !live.isFocusPhase) {
      return (
        <button type="button" onClick={() => handleFlowPhase('focus')} disabled={disabled} className={stagePrimaryBtn}>
          {actionBusy === 'flow-focus' ? <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" /> : <Play className="h-4.5 w-4.5" fill="currentColor" aria-hidden="true" />}
          Weiter lernen
        </button>
      );
    }
    return (
      <button type="button" onClick={handlePause} disabled={disabled} className={stagePrimaryBtn}>
        {actionBusy === 'pause' ? <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" /> : <Pause className="h-4.5 w-4.5" fill="currentColor" aria-hidden="true" />}
        Pausieren
      </button>
    );
  })();

  return (
    <div className="pb-4">
      <PageHeader
        title="Fokus"
        description="Lerne in deinem Rhythmus. Der Timer rechnet mit gespeicherten Zeitstempeln und übersteht Tabwechsel, Neuladen, Ruhezustand und Server-Neustarts."
      />

      {connectionError ? (
        <Alert
          tone="warning"
          className="mb-4"
          title="Verbindung zum lokalen Server gestört"
          icon={<WifiOff className="h-4.5 w-4.5" aria-hidden="true" />}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Der Timer läuft serverseitig weiter. Sobald die Verbindung zurück ist, synchronisiert FocusFlow automatisch.</span>
            <button
              type="button"
              onClick={() => void useTimerStore.getState().sync()}
              className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-hover"
            >
              Jetzt erneut versuchen
            </button>
          </div>
        </Alert>
      ) : null}

      {storeError && !session ? (
        <Alert tone="danger" className="mb-4" title="Timer-Daten konnten nicht geladen werden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{storeError}</span>
            <button
              type="button"
              onClick={() => void useTimerStore.getState().init()}
              className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-hover"
            >
              Erneut laden
            </button>
          </div>
        </Alert>
      ) : null}

      {/* ---------------- Fokus-Bühne ---------------- */}
      <section
        className="relative isolate overflow-hidden rounded-[28px] border border-white/10 shadow-[0_36px_90px_-48px_rgba(0,0,0,0.85)]"
        aria-label="Fokus-Timer und Lernumgebung"
      >
        <EnvironmentScene environment={environment} animated={animated} customImage={customImage} />

        <div className="relative z-10 p-3.5 text-white sm:p-5 lg:p-6">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_372px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
            {/* Timer-Bühne links */}
            <div className="focus-glass flex min-h-[600px] flex-col rounded-[24px] p-4 sm:p-6">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div
                  role="tablist"
                  aria-label="Timer-Modus"
                  className="scrollbar-none flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-white/10 bg-black/25 p-1"
                >
                  {TIMER_MODES.map((mode) => {
                    const Icon = MODE_ICONS[mode.id];
                    const selected = draft.mode === mode.id;
                    const locked = Boolean(session) && session?.mode !== mode.id;
                    const disabled = Boolean(session);
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        disabled={disabled}
                        title={session ? 'Modus während einer aktiven Sitzung gesperrt' : mode.description}
                        onClick={() => setDraft((prev) => ({ ...prev, mode: mode.id }))}
                        className={cn(
                          'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40',
                          selected
                            ? 'bg-white text-slate-950 shadow-sm'
                            : 'text-white/60 hover:bg-white/10 hover:text-white',
                          disabled && !selected && 'opacity-35',
                          disabled && 'cursor-default',
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        {mode.label}
                        {locked && session ? <Lock className="h-3 w-3 opacity-60" aria-hidden="true" /> : null}
                      </button>
                    );
                  })}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {session?.owned ? (
                    <span className="focus-chip">
                      <span className={cn('h-1.5 w-1.5 rounded-full', live?.isFocusPhase && !live.isPaused ? 'bg-emerald-300' : 'bg-amber-300')} aria-hidden="true" />
                      {modeLabel(session.mode)}
                    </span>
                  ) : null}
                  {settings.focusRules.shield ? (
                    <span className="focus-chip hidden sm:inline-flex" title="Optionaler Ablenkungsschutz über die Browser-Erweiterung">
                      <ShieldCheck className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                      Ablenkungsschutz
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Ziffernblatt & Steuerung */}
              <div className="flex flex-1 flex-col items-center justify-center py-6 sm:py-8">
                <TimerDial
                  progress={live?.progress ?? 0}
                  tone={live?.phaseTone ?? 'idle'}
                  paused={Boolean(live?.isPaused)}
                  active={Boolean(session)}
                >
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] backdrop-blur-md',
                      phaseChipTone === 'focus' && 'border-indigo-200/25 bg-indigo-300/10 text-indigo-100',
                      phaseChipTone === 'break' && 'border-amber-200/25 bg-amber-300/10 text-amber-100',
                      phaseChipTone === 'gap' && 'border-amber-200/25 bg-amber-300/10 text-amber-100',
                      phaseChipTone === 'paused' && 'border-white/15 bg-white/[0.06] text-white/70',
                      phaseChipTone === 'idle' && 'border-white/12 bg-black/25 text-white/75',
                    )}
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        phaseChipTone === 'focus' && !live?.isPaused && 'animate-pulse-dot bg-emerald-300',
                        phaseChipTone === 'focus' && live?.isPaused && 'bg-white/50',
                        (phaseChipTone === 'break' || phaseChipTone === 'gap') && (live && !live.pendingGap ? 'animate-pulse-dot bg-amber-300' : 'bg-amber-300'),
                        phaseChipTone === 'paused' && 'bg-white/50',
                        phaseChipTone === 'idle' && 'bg-white/35',
                      )}
                      aria-hidden="true"
                    />
                    {phaseChipLabel}
                  </span>

                  <div
                    className={cn(
                      'focus-timer-digits mt-1.5 font-semibold leading-none',
                      digitSizeClass,
                      live?.isPaused ? 'text-white/55' : 'text-white',
                    )}
                    role="timer"
                    aria-label={`${phaseChipLabel}: ${displayText}`}
                  >
                    {displayText}
                  </div>

                  <p className="mt-2 max-w-[205px] text-[0.75rem] leading-snug text-white/55">{ringSubline}</p>
                </TimerDial>

                {(activeModule || activeTask || session?.goal) && session ? (
                  <div className="mt-4 flex max-w-xl flex-wrap items-center justify-center gap-2 text-xs">
                    {activeModule ? (
                      <span className="focus-chip">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: activeModule.color || '#818CF8' }} aria-hidden="true" />
                        {activeModule.name}
                      </span>
                    ) : null}
                    {activeTask ? <span className="focus-chip max-w-[280px] truncate">{activeTask.title}</span> : null}
                    {session.goal && !activeTask ? <span className="max-w-[320px] truncate text-white/55">{session.goal}</span> : null}
                  </div>
                ) : null}

                <div className="mt-7 flex w-full flex-col items-center gap-3">
                  {!session ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void startWithDraft(draft)}
                        disabled={Boolean(actionBusy)}
                        className={stagePrimaryBtn}
                      >
                        {actionBusy === 'start' ? (
                          <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Play className="h-4.5 w-4.5" fill="currentColor" aria-hidden="true" />
                        )}
                        Fokus starten
                      </button>
                      <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-[0.6875rem] text-white/40">
                        <span>
                          <kbd className="rounded border border-white/15 px-1 text-[0.625rem]">Leertaste</kbd> startet
                        </span>
                        <span>
                          <kbd className="rounded border border-white/15 px-1 text-[0.625rem]">F</kbd> Fokus-Vollbild
                        </span>
                        {selectedModuleName ? <span>Fach: {selectedModuleName}</span> : null}
                      </p>
                    </>
                  ) : owned ? (
                    <>
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        {primaryControl}

                        {session.mode === 'flowtime' && live?.isFocusPhase && !live.isPaused ? (
                          <button
                            type="button"
                            onClick={() => handleFlowPhase('break')}
                            disabled={Boolean(actionBusy)}
                            className={stageSecondaryBtn}
                          >
                            <Coffee className="h-4.5 w-4.5" aria-hidden="true" />
                            Pause starten
                          </button>
                        ) : null}

                        {!live?.awaitingSwitch && session.mode === 'flowtime' && !live?.isFocusPhase && !live?.isPaused ? (
                          <button
                            type="button"
                            onClick={handlePause}
                            disabled={Boolean(actionBusy)}
                            className={stageSecondaryBtn}
                          >
                            <Pause className="h-4.5 w-4.5" aria-hidden="true" />
                            Pausieren
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={handleRequestFinish}
                          disabled={Boolean(actionBusy)}
                          className={stageSecondaryBtn}
                        >
                          <Square className="h-4 w-4" aria-hidden="true" />
                          Beenden
                        </button>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                        {timedExtendable ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button type="button" className={stagePillBtn} disabled={Boolean(actionBusy)} title="Sitzung verlängern">
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                Verlängern
                                <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="center">
                              <DropdownMenuLabel>Sitzung verlängern</DropdownMenuLabel>
                              {[5, 10, 15].map((minutes) => (
                                <DropdownMenuItem key={minutes} onSelect={() => void handleExtend(minutes * 60)}>
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> +{minutes} Minuten
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}

                        {session.mode === 'stopwatch' ? (
                          <button type="button" onClick={handleLap} disabled={Boolean(actionBusy) || Boolean(session.pendingGap)} className={stagePillBtn} title="Zwischenzeit festhalten">
                            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                            Runde
                          </button>
                        ) : null}

                        <Tooltip content="Schnellnotiz (N)">
                          <button type="button" onClick={openQuickNote} disabled={Boolean(actionBusy)} className={stageIconBtn} aria-label="Schnellnotiz erstellen">
                            <StickyNote className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </Tooltip>
                        <Tooltip content="Ablenkung markieren">
                          <button
                            type="button"
                            onClick={() => setDistractionOpen(true)}
                            disabled={Boolean(actionBusy)}
                            className={cn(stageIconBtn, 'relative')}
                            aria-label={`Ablenkung markieren (bisher ${session.distractions})`}
                          >
                            <Flag className="h-4 w-4" aria-hidden="true" />
                            {session.distractions > 0 ? (
                              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-400 px-1 text-[0.5625rem] font-bold text-slate-950">
                                {session.distractions > 99 ? '99+' : session.distractions}
                              </span>
                            ) : null}
                          </button>
                        </Tooltip>
                        <Tooltip content="Aufgabe wechseln">
                          <button type="button" onClick={() => setSwitchOpen(true)} disabled={Boolean(actionBusy)} className={stageIconBtn} aria-label="Aufgabe oder Lernkontext wechseln">
                            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </Tooltip>
                        <Tooltip content="Vollbild (F)">
                          <button type="button" onClick={() => void enterImmersive()} disabled={Boolean(actionBusy)} className={stageIconBtn} aria-label="Vollbild öffnen">
                            <Maximize2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </Tooltip>
                        <Tooltip content="Mini-Timer (M)">
                          <button
                            type="button"
                            onClick={() => window.dispatchEvent(new CustomEvent('focusflow:open-mini-timer'))}
                            disabled={Boolean(actionBusy)}
                            className={stageIconBtn}
                            aria-label="Mini-Timer öffnen"
                          >
                            <PictureInPicture2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </Tooltip>
                      </div>
                    </>
                  ) : (
                    <p className="flex items-center gap-2 rounded-xl border border-amber-300/25 bg-amber-300/10 px-3.5 py-2 text-xs text-amber-100/85">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      Diese Sitzung wird gerade in einem anderen Tab gesteuert. Übernimm sie rechts, um weiterzumachen.
                    </p>
                  )}
                </div>
              </div>

              {/* Kennzahlenleiste */}
              <div className="grid grid-cols-2 gap-2 border-t border-white/8 pt-4 sm:grid-cols-4">
                {(session && live ? activeStats : idleStats).map((item) => (
                  <div key={item.label} className="rounded-xl border border-white/8 bg-black/15 px-3 py-2.5 backdrop-blur-sm">
                    <p className="truncate text-[0.65rem] uppercase tracking-[0.1em] text-white/38">{item.label}</p>
                    <p className="mt-0.5 truncate text-[0.8125rem] font-semibold tabular-nums text-white/85">{item.value}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Rechte Spalte: Setup oder aktive Sitzung */}
            <aside className="focus-glass flex min-h-[600px] flex-col rounded-[24px] p-4 sm:p-5 xl:max-h-[744px] xl:overflow-y-auto" aria-label="Sitzungseinstellungen">
              {!initialized ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                  <Loader2 className="h-5 w-5 animate-spin text-white/55" aria-hidden="true" />
                  <p className="text-sm text-white/65">Timer wird geladen …</p>
                </div>
              ) : session && live ? (
                <ActiveSessionPanel
                  session={session}
                  live={live}
                  context={context}
                  busyKey={actionBusy}
                  onClaim={handleClaim}
                  onNextPhase={handleNextPhase}
                  onFlowPhase={handleFlowPhase}
                  onQuickNote={openQuickNote}
                  onDistraction={() => setDistractionOpen(true)}
                  onSwitchTask={() => setSwitchOpen(true)}
                />
              ) : (
                <TimerSetupForm
                  draft={draft}
                  onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
                  context={context}
                  templates={templates}
                  onApplyTemplate={handleApplyTemplate}
                  onDeleteTemplate={(id) => void handleDeleteTemplate(id)}
                  onSaveTemplate={() => setTemplateOpen(true)}
                  onSelectTask={handleSelectTask}
                  mixes={mixes}
                  soundMixId={settings.timer.soundMixId || ''}
                  onSoundMixChange={(id) => void handleSoundMixChange(id)}
                />
              )}
            </aside>
          </div>
        </div>
      </section>

      {/* ---------------- Sound-Mixer, Umgebung & Abschweifungsablage ---------------- */}
      <div className="mt-6 grid gap-5 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <AmbientMixer />
        </div>
        <div className="min-w-0 xl:col-span-1">
          <FocusEnvironmentPicker />
        </div>
      </div>

      <div className="mt-5">
        <ParkingBoard activeSessionId={session?.id ?? null} />
      </div>

      <p className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-[0.6875rem] text-muted">
        <span>Gespeicherte Zeitstempel statt Tab-Timer: Pausen zählen nie als Lernzeit.</span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
          Umgebung: {environmentName(environment)}
        </span>
        <span>Alle Daten bleiben lokal auf diesem PC.</span>
      </p>

      {/* ---------------- Dialoge & Überlagerungen ---------------- */}
      <GapDialog
        open={Boolean(session?.pendingGap)}
        gap={session?.pendingGap ?? null}
        busy={actionBusy === 'gap'}
        onResolve={handleResolveGap}
      />

      <FinishDialog
        open={finishOpen && Boolean(session)}
        onOpenChange={setFinishOpen}
        session={session}
        focusSeconds={session ? Math.max(0, Math.floor((live?.liveFocusSeconds ?? session.focusSeconds))) : 0}
        busy={actionBusy === 'finish'}
        onConfirm={handleConfirmFinish}
      />

      <QuickNoteDialog open={quickNoteOpen} onOpenChange={setQuickNoteOpen} />
      <DistractionDialog open={distractionOpen} onOpenChange={setDistractionOpen} />
      <SwitchTaskDialog open={switchOpen} onOpenChange={setSwitchOpen} context={context} />
      <SaveTemplateDialog open={templateOpen} onOpenChange={setTemplateOpen} draft={draft} />

      <SummaryDialog completed={completed} onClose={() => undefined} onStartNext={handleStartNextFromSummary} />

      {immersive && session && live && session.owned ? (
        <DeepWorkOverlay
          session={session}
          nowMs={nowMs}
          moduleName={activeModule?.name ?? ''}
          taskTitle={activeTask?.title ?? ''}
          environment={environment}
          customImage={customImage}
          animated={animated}
          rules={session.mode === 'deep_work' ? deepWorkRules : []}
          busy={Boolean(actionBusy)}
          onExit={() => void leaveImmersive()}
          onPause={handlePause}
          onResume={handleResume}
          onNextPhase={handleNextPhase}
          onFinish={handleRequestFinish}
          onQuickNote={() => {
            void leaveImmersive();
            setQuickNoteOpen(true);
          }}
          onDistraction={() => {
            void leaveImmersive();
            setDistractionOpen(true);
          }}
        />
      ) : null}
    </div>
  );
}
