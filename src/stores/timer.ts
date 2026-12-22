import { create } from 'zustand';
import { api, extractErrorMessage } from '@/lib/api';
import { uid, parseJson } from '@/lib/utils';
import { ambientEngine, notifyTimerEnd } from '@/lib/sounds';
import { useSettingsStore } from '@/stores/settings';
import type {
  ModuleOption,
  ParkingItem,
  SoundMix,
  StartTimerPayload,
  TaskOption,
  TemplateConfig,
  TimerContextData,
  TimerMode,
  TimerSession,
  TimerTemplate,
  TopicOption,
} from '@/components/focus/types';

const OWNER_TOKEN_KEY = 'focusflow.timer.ownerToken';
const HEARTBEAT_MS = 20000;

function getOrCreateOwnerToken(): string {
  try {
    const existing = sessionStorage.getItem(OWNER_TOKEN_KEY);
    if (existing) return existing;
    const token = uid();
    sessionStorage.setItem(OWNER_TOKEN_KEY, token);
    return token;
  } catch {
    return uid();
  }
}

function monotonicNow(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function emitTimerChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('focusflow:timer-changed'));
  }
}

function triggerTimerAlert(previous: TimerSession, next: TimerSession): void {
  const settings = useSettingsStore.getState().settings;
  const alarm = settings.timer.alarmSound || 'glocke';
  const volume = Number(settings.timer.alarmVolume ?? 70);
  if (alarm !== 'kein' && alarm !== 'none') {
    void ambientEngine.playAlarm(alarm, volume).catch(() => undefined);
  }
  if (!settings.notifications.enabled || !settings.notifications.timerEnd) return;
  if (next.status === 'completed') {
    notifyTimerEnd('Fokuszeit beendet', 'Deine Lernsitzung ist abgeschlossen. Zeit für die Auswertung.');
  } else if (previous.phase === 'focus') {
    notifyTimerEnd(
      'Fokuszeit beendet',
      next.phase === 'long_break' ? 'Zeit für eine lange Pause.' : 'Zeit für eine Pause.',
    );
  } else {
    notifyTimerEnd('Pause vorbei', 'Weiter geht es mit dem Fokus.');
  }
}

function mapRawTemplate(row: Record<string, unknown>): TimerTemplate {
  const rawConfig = row.config;
  const config =
    typeof rawConfig === 'string'
      ? parseJson<TemplateConfig>(rawConfig, {})
      : rawConfig && typeof rawConfig === 'object'
        ? (rawConfig as TemplateConfig)
        : {};
  return {
    id: String(row.id),
    name: String(row.name ?? 'Vorlage'),
    mode: (row.mode as TimerMode) ?? 'pomodoro',
    config,
    createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
  };
}

interface TimerStoreState {
  ownerToken: string;
  session: TimerSession | null;
  completed: TimerSession | null;
  serverOffsetMs: number;
  context: TimerContextData;
  templates: TimerTemplate[];
  mixes: SoundMix[];
  initialized: boolean;
  initializing: boolean;
  error: string | null;
  connectionError: string | null;

  init: () => Promise<void>;
  refreshCurrent: (silent?: boolean) => Promise<TimerSession | null>;
  sync: () => Promise<void>;
  start: (payload: StartTimerPayload) => Promise<TimerSession>;
  pause: () => Promise<TimerSession | null>;
  resume: () => Promise<TimerSession | null>;
  nextPhase: () => Promise<TimerSession | null>;
  flowPhase: (phase: 'focus' | 'break') => Promise<TimerSession | null>;
  extend: (seconds: number) => Promise<TimerSession | null>;
  finish: (action: 'complete' | 'cancel') => Promise<TimerSession | null>;
  resolveGap: (accept: boolean) => Promise<TimerSession | null>;
  claim: () => Promise<TimerSession | null>;
  lap: (label?: string) => Promise<TimerSession | null>;
  addNote: (text: string) => Promise<TimerSession | null>;
  markDistraction: (text?: string) => Promise<TimerSession | null>;
  switchTask: (input: { taskId?: string | null; topicId?: string | null; moduleId?: string | null; goal?: string }) => Promise<TimerSession | null>;
  saveJournal: (input: {
    sessionId: string;
    concentration?: number | null;
    success?: number | null;
    difficulty?: number | null;
    satisfaction?: number | null;
    learned?: string;
    repeatText?: string;
    distractionText?: string;
    nextStep?: string;
  }) => Promise<void>;
  dismissCompleted: () => void;
  refreshContext: (moduleId?: string) => Promise<void>;
  loadTemplates: () => Promise<void>;
  saveTemplate: (name: string, mode: TimerMode, config: TemplateConfig) => Promise<TimerTemplate>;
  deleteTemplate: (id: string) => Promise<void>;
  loadMixes: () => Promise<void>;
  saveMix: (name: string, volumes: Record<string, number>) => Promise<SoundMix>;
  deleteMix: (id: string) => Promise<void>;
  serverNowMs: () => number;
  parking: ParkingItem[];
}

let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let wakeListenersBound = false;
let miniHostRequested = false;

function ensureMiniTimerHost(): void {
  if (miniHostRequested || typeof document === 'undefined') return;
  miniHostRequested = true;
  void import('@/components/focus/GlobalMiniTimerHost')
    .then((module) => module.mountGlobalMiniTimer())
    .catch(() => {
      miniHostRequested = false;
    });
}

function wakeUp(): void {
  const state = useTimerStore.getState();
  const session = state.session;
  if (!session) return;
  if (session.owned && session.status === 'running' && !session.pendingGap) {
    void state.sync();
  } else if (!session.owned) {
    void state.refreshCurrent(true);
  }
}

function ensureHeartbeat(): void {
  ensureMiniTimerHost();
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(() => {
    const state = useTimerStore.getState();
    const session = state.session;
    if (!session) return;
    if (session.owned && session.status === 'running' && !session.pendingGap) {
      void state.sync();
    }
  }, HEARTBEAT_MS);
  if (typeof window !== 'undefined' && !wakeListenersBound) {
    wakeListenersBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') wakeUp();
    });
    window.addEventListener('focus', wakeUp);
    window.addEventListener('pageshow', wakeUp);
  }
}

export const useTimerStore = create<TimerStoreState>((set, get) => {
  const applyRaw = (
    raw: TimerSession | null,
    options: { announce?: boolean; emit?: boolean; clearCompleted?: boolean; clearSessionOnNull?: boolean } = {},
  ): void => {
    const { announce = false, emit = true, clearCompleted = false, clearSessionOnNull = true } = options;
    const previous = get().session;
    if (!raw) {
      if (clearSessionOnNull && previous) set({ session: null });
      return;
    }
    const offset = Date.parse(raw.serverNow) - monotonicNow();
    const base = { serverOffsetMs: Number.isFinite(offset) ? offset : 0, connectionError: null as string | null, error: null as string | null };

    if (raw.status === 'completed') {
      set({ ...base, session: null, completed: raw });
      if (announce && previous && previous.id === raw.id && previous.status === 'running') triggerTimerAlert(previous, raw);
      if (emit) emitTimerChanged();
      return;
    }
    if (raw.status === 'cancelled') {
      set({ ...base, session: null });
      if (emit) emitTimerChanged();
      return;
    }
    set({
      ...base,
      session: raw,
      ...(clearCompleted ? { completed: null } : {}),
    });
    if (announce && previous && previous.id === raw.id && previous.status === 'running') {
      const phaseChanged = raw.phase !== previous.phase;
      const switchedToAwaiting = raw.status === 'paused' && raw.awaitingPhaseSwitch;
      if (phaseChanged || switchedToAwaiting) triggerTimerAlert(previous, raw);
    }
    if (emit) emitTimerChanged();
  };

  const perform = async (
    path: string,
    extra: Record<string, unknown> = {},
    options: { announce?: boolean } = {},
  ): Promise<TimerSession | null> => {
    try {
      const res = await api.post<{ session: TimerSession | null }>(path, {
        ownerToken: get().ownerToken,
        ...extra,
      });
      set({ connectionError: null, error: null });
      applyRaw(res.session, { announce: options.announce ?? false });
      ensureHeartbeat();
      return res.session;
    } catch (error) {
      set({ connectionError: extractErrorMessage(error) });
      throw error;
    }
  };

  return {
    ownerToken: '',
    session: null,
    completed: null,
    serverOffsetMs: 0,
    context: { modules: [], tasks: [], topics: [] },
    templates: [],
    mixes: [],
    parking: [],
    initialized: false,
    initializing: false,
    error: null,
    connectionError: null,

    serverNowMs: () => get().serverOffsetMs + monotonicNow(),

    init: async () => {
      if (get().initializing) return;
      const ownerToken = get().ownerToken || getOrCreateOwnerToken();
      set({ ownerToken, initializing: true, error: null });
      try {
        const res = await api.get<{ session: TimerSession | null }>('/timer/current', { token: ownerToken });
        set({ connectionError: null });
        const raw = res.session;
        if (raw) {
          if (raw.owned && raw.status === 'running' && !raw.pendingGap) {
            applyRaw(raw, { announce: false, emit: false });
            await get().sync();
          } else {
            applyRaw(raw, { announce: false });
          }
        } else if (!get().completed) {
          // Letzte abgeschlossene, noch nicht bewertete Sitzung nach einem Reload wieder anbieten.
          try {
            const recent = await api.get<{ sessions: TimerSession[] }>('/timer/recent', { limit: 1 });
            const last = recent.sessions?.[0];
            if (
              last &&
              last.status === 'completed' &&
              !last.journaledAt &&
              last.endedAt &&
              last.focusSeconds > 0 &&
              Date.now() - Date.parse(last.endedAt) < 2 * 60 * 60 * 1000
            ) {
              set({ completed: last });
            }
          } catch {
            // Verlauf ist optional
          }
        }
        set({ initialized: true, initializing: false, error: null });
        ensureHeartbeat();
      } catch (error) {
        set({ initializing: false, initialized: true, error: extractErrorMessage(error) });
      }
    },

    refreshCurrent: async (silent = false) => {
      const token = get().ownerToken || getOrCreateOwnerToken();
      try {
        const res = await api.get<{ session: TimerSession | null }>('/timer/current', { token });
        set({ connectionError: null });
        if (res.session) {
          applyRaw(res.session, { announce: false });
        } else if (get().session) {
          set({ session: null });
          emitTimerChanged();
        }
        return res.session;
      } catch (error) {
        if (!silent) set({ error: extractErrorMessage(error) });
        return null;
      }
    },

    sync: async () => {
      const { session, ownerToken } = get();
      if (!session || !session.owned || session.pendingGap) return;
      try {
        const res = await api.post<{ session: TimerSession | null }>('/timer/sync', { ownerToken });
        set({ connectionError: null });
        if (res.session) {
          applyRaw(res.session, { announce: true });
        } else if (get().session) {
          set({ session: null });
          emitTimerChanged();
        }
      } catch (error) {
        set({ connectionError: extractErrorMessage(error) });
      }
    },

    start: async (payload) => {
      const ownerToken = get().ownerToken || getOrCreateOwnerToken();
      // Audio-Kontext innerhalb der Nutzerinteraktion entsperren (für Alarmtöne).
      void ambientEngine.unlock().catch(() => undefined);
      try {
        const res = await api.post<{ session: TimerSession }>('/timer/start', { ...payload, ownerToken });
        set({ ownerToken, connectionError: null, error: null });
        applyRaw(res.session, { announce: false, clearCompleted: true });
        ensureHeartbeat();
        return res.session;
      } catch (error) {
        set({ connectionError: extractErrorMessage(error) });
        throw error;
      }
    },

    pause: () => perform('/timer/pause'),
    resume: () => perform('/timer/resume'),
    nextPhase: () => perform('/timer/next-phase'),
    flowPhase: (phase) => perform('/timer/flow-phase', { phase }),
    extend: (seconds) => perform('/timer/extend', { seconds }, { announce: true }),
    finish: (action) => perform('/timer/finish', { action }),
    resolveGap: (accept) => perform('/timer/resolve-gap', { accept }, { announce: true }),
    claim: () => perform('/timer/claim'),
    lap: (label) => perform('/timer/lap', { label: label ?? '' }),
    addNote: (text) => perform('/timer/note', { text }),
    markDistraction: (text) => perform('/timer/distraction', { text: text ?? '' }),
    switchTask: (input) =>
      perform('/timer/switch-task', {
        taskId: input.taskId,
        topicId: input.topicId,
        moduleId: input.moduleId,
        goal: input.goal,
      }),

    saveJournal: async (input) => {
      try {
        await api.post('/timer/journal', input);
        const current = get().completed;
        if (current && current.id === input.sessionId) {
          set({
            completed: {
              ...current,
              concentration: input.concentration ?? current.concentration,
              success: input.success ?? current.success,
              difficulty: input.difficulty ?? current.difficulty,
              satisfaction: input.satisfaction ?? current.satisfaction,
              learned: input.learned ?? current.learned,
              repeatText: input.repeatText ?? current.repeatText,
              distractionText: input.distractionText ?? current.distractionText,
              nextStep: input.nextStep ?? current.nextStep,
              notes: input.learned ? `${current.notes ? `${current.notes}\n` : ''}${input.learned}` : current.notes,
              journaledAt: new Date().toISOString(),
            },
          });
        }
      } catch (error) {
        set({ error: extractErrorMessage(error) });
        throw error;
      }
    },

    dismissCompleted: () => set({ completed: null }),

    refreshContext: async (moduleId) => {
      try {
        const res = await api.get<{
          modules: { id: string; name: string; color?: string; icon?: string }[];
          tasks: { id: string; title: string; module_id?: string | null; topic_id?: string | null; due_date?: string | null; status?: string; estimated_minutes?: number }[];
          topics: { id: string; module_id?: string | null; exam_id?: string | null; name: string }[];
        }>('/timer/context', moduleId ? { moduleId } : undefined);
        const modules: ModuleOption[] = (res.modules ?? []).map((m) => ({
          id: m.id,
          name: m.name,
          color: m.color || '#818CF8',
          icon: m.icon,
        }));
        const tasks: TaskOption[] = (res.tasks ?? []).map((t) => ({
          id: t.id,
          title: t.title,
          moduleId: t.module_id ?? null,
          topicId: t.topic_id ?? null,
          dueDate: t.due_date ?? null,
          status: t.status,
          estimatedMinutes: t.estimated_minutes,
        }));
        const topics: TopicOption[] = (res.topics ?? []).map((t) => ({
          id: t.id,
          moduleId: t.module_id ?? null,
          examId: t.exam_id ?? null,
          name: t.name,
        }));
        set({ context: { modules, tasks, topics } });
      } catch (error) {
        set({ error: extractErrorMessage(error) });
      }
    },

    loadTemplates: async () => {
      try {
        const res = await api.get<{ templates: Record<string, unknown>[] }>('/timer/templates');
        set({ templates: (res.templates ?? []).map(mapRawTemplate) });
      } catch {
        // Vorlagen sind optional
      }
    },

    saveTemplate: async (name, mode, config) => {
      const res = await api.post<{ template: Record<string, unknown> }>('/timer/templates', { name, mode, config });
      const template = mapRawTemplate(res.template);
      set({ templates: [template, ...get().templates.filter((t) => t.id !== template.id)] });
      return template;
    },

    deleteTemplate: async (id) => {
      await api.delete(`/timer/templates/${id}`);
      set({ templates: get().templates.filter((t) => t.id !== id) });
    },

    loadMixes: async () => {
      try {
        const res = await api.get<{ mixes: SoundMix[] }>('/sounds/mixes');
        set({ mixes: res.mixes ?? [] });
      } catch {
        // Mixes sind optional
      }
    },

    saveMix: async (name, volumes) => {
      const res = await api.post<{ mix: SoundMix }>('/sounds/mixes', { name, volumes });
      set({ mixes: [res.mix, ...get().mixes.filter((m) => m.id !== res.mix.id)] });
      return res.mix;
    },

    deleteMix: async (id) => {
      await api.delete(`/sounds/mixes/${id}`);
      set({ mixes: get().mixes.filter((m) => m.id !== id) });
    },
  };
});
