import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { arrayMove } from '@dnd-kit/sortable';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Flame,
  LayoutGrid,
  Loader2,
  Play,
  RefreshCw,
  Settings2,
  Sparkles,
  Timer,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/empty-state';
import { Tooltip } from '@/components/ui/tooltip';
import { api, ApiError, extractErrorMessage } from '@/lib/api';
import { formatDateLong, formatMinutes, formatTime, greetingForHour } from '@/lib/format';
import { useSettings, useUpdateSettings } from '@/stores/settings';
import { toast } from '@/stores/toast';
import { DashboardGrid } from '@/components/dashboard/DashboardGrid';
import { WidgetCard } from '@/components/dashboard/WidgetCard';
import { WidgetRenderer } from '@/components/dashboard/Widgets';
import { WidgetSettingsDialog } from '@/components/dashboard/WidgetSettingsDialog';
import { WhatNowDialog } from '@/components/dashboard/WhatNowDialog';
import { DEFAULT_LAYOUT, WIDGET_BY_ID, resolveWidgetLayout } from '@/components/dashboard/config';
import type { AdviceItem, DashboardData, DashboardTask, QuickStartId, WidgetLayout } from '@/components/dashboard/types';

const OWNER_TOKEN_KEY = 'focusflow.timer.ownerToken';

function getOwnerToken(): string {
  try {
    const existing = sessionStorage.getItem(OWNER_TOKEN_KEY);
    if (existing) return existing;
    const token = crypto.randomUUID();
    sessionStorage.setItem(OWNER_TOKEN_KEY, token);
    return token;
  } catch {
    return crypto.randomUUID();
  }
}

function subline(data: DashboardData): string {
  if (data.stats.todayMinutes <= 0) {
    return 'Noch keine Lernzeit heute. Ein kleiner Fokusblock ist ein guter Anfang.';
  }
  if (data.stats.dailyGoalMinutes > 0 && data.stats.todayMinutes >= data.stats.dailyGoalMinutes) {
    return 'Du hast dein Tagesziel erreicht. Zeit für eine Pause oder eine leichte Wiederholung.';
  }
  if (data.goals.todayRemainingMinutes > 0) {
    return `${formatMinutes(data.goals.todayRemainingMinutes)} fehlen noch zu deinem Tagesziel.`;
  }
  return 'Deine Lernzeit wird laufend aus deinen abgeschlossenen Fokussitzungen aktualisiert.';
}

function HeroSkeleton() {
  return (
    <div className="mb-6 rounded-[26px] border border-border bg-card p-5 sm:p-6">
      <Skeleton className="h-3 w-32" />
      <Skeleton className="mt-3 h-8 w-[min(420px,80%)]" />
      <Skeleton className="mt-3 h-4 w-[min(520px,70%)]" />
      <div className="mt-5 flex gap-2">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-9 w-52" />
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div>
      <HeroSkeleton />
      <div className="mb-3 flex items-center justify-between">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-8 w-44" />
      </div>
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2 xl:grid-cols-6">
        {Array.from({ length: 9 }, (_, index) => (
          <Skeleton
            key={index}
            className={index >= 5 && index < 7 ? 'h-[210px] lg:col-span-1 xl:col-span-2' : 'h-[142px] lg:col-span-1 xl:col-span-1'}
          />
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const settings = useSettings();
  const updateSettings = useUpdateSettings();
  const layout = resolveWidgetLayout(settings.dashboard.layout);

  const [data, setData] = useState<DashboardData | null>(null);
  const [advice, setAdvice] = useState<AdviceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [widgetSettingsOpen, setWidgetSettingsOpen] = useState(false);
  const [whatNowOpen, setWhatNowOpen] = useState(false);
  const [quickBusy, setQuickBusy] = useState<string | null>(null);
  const [busyTaskIds, setBusyTaskIds] = useState<Set<string>>(new Set());
  const lastRefreshRef = useRef(0);
  const requestIdRef = useRef(0);

  const load = useCallback(async (silent = false) => {
    const requestId = ++requestIdRef.current;
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [dashboard, adviceResponse] = await Promise.all([
        api.get<DashboardData>('/dashboard'),
        api.get<{ advice: AdviceItem[] }>('/assistant/advice'),
      ]);
      if (requestIdRef.current !== requestId) return;
      setData(dashboard);
      setAdvice(adviceResponse.advice ?? []);
      lastRefreshRef.current = Date.now();
    } catch (err) {
      if (requestIdRef.current === requestId) setError(extractErrorMessage(err));
    } finally {
      if (requestIdRef.current === requestId) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const throttledRefresh = () => {
      const now = Date.now();
      if (now - lastRefreshRef.current < 2500) return;
      lastRefreshRef.current = now;
      void load(true);
    };
    const onTimerChanged = () => throttledRefresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') throttledRefresh();
    };
    window.addEventListener('focusflow:timer-changed', onTimerChanged);
    document.addEventListener('visibilitychange', onVisible);
    const interval = window.setInterval(throttledRefresh, 60000);
    return () => {
      window.removeEventListener('focusflow:timer-changed', onTimerChanged);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(interval);
    };
  }, [load]);

  const persistLayout = useCallback(
    async (next: WidgetLayout[]) => {
      try {
        await updateSettings({ dashboard: { layout: next } });
      } catch (err) {
        toast.error('Dashboard-Layout konnte nicht gespeichert werden', extractErrorMessage(err));
      }
    },
    [updateSettings],
  );

  const handleReorder = useCallback(
    (activeId: string, overId: string) => {
      const activeIndex = layout.findIndex((item) => item.id === activeId);
      const overIndex = layout.findIndex((item) => item.id === overId);
      if (activeIndex < 0 || overIndex < 0 || activeIndex === overIndex) return;
      void persistLayout(arrayMove(layout, activeIndex, overIndex));
    },
    [layout, persistLayout],
  );

  const hideWidget = useCallback(
    (id: string) => void persistLayout(layout.map((item) => (item.id === id ? { ...item, visible: false } : item))),
    [layout, persistLayout],
  );

  const resizeWidget = useCallback(
    (id: string, size: WidgetLayout['size']) =>
      void persistLayout(layout.map((item) => (item.id === id ? { ...item, size } : item))),
    [layout, persistLayout],
  );

  const resetLayout = useCallback(() => {
    setEditMode(false);
    void persistLayout(DEFAULT_LAYOUT.map((item) => ({ ...item })));
    toast.success('Dashboard-Layout zurückgesetzt');
  }, [persistLayout]);

  const toggleTask = useCallback(
    async (task: DashboardTask) => {
      if (busyTaskIds.has(task.id)) return;
      setBusyTaskIds((previous) => new Set(previous).add(task.id));
      try {
        const result = await api.post<{ task?: { status?: string } }>(`/tasks/${task.id}/toggle`);
        toast.success(
          result.task?.status === 'done' ? 'Aufgabe erledigt' : 'Aufgabe wieder geöffnet',
          task.title,
        );
        await load(true);
      } catch (err) {
        toast.error('Aufgabe konnte nicht aktualisiert werden', extractErrorMessage(err));
      } finally {
        setBusyTaskIds((previous) => {
          const next = new Set(previous);
          next.delete(task.id);
          return next;
        });
      }
    },
    [busyTaskIds, load],
  );

  const quickStart = useCallback(
    async (id: QuickStartId) => {
      if (quickBusy) return;
      setQuickBusy(id);
      const ownerToken = getOwnerToken();
      const base = {
        ownerToken,
        environment: settings.timer.environment || 'minimal-dark',
        soundMix: settings.timer.soundMixId || '',
      };
      const configs: Record<QuickStartId, Record<string, unknown>> = {
        pomodoro25: {
          mode: 'pomodoro',
          pomodoro: { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, rounds: 4, autoStart: true },
          autoAdvance: true,
        },
        pomodoro50: {
          mode: 'pomodoro',
          pomodoro: { focusMinutes: 50, shortBreakMinutes: 10, longBreakMinutes: 20, rounds: 2, autoStart: true },
          autoAdvance: true,
        },
        countdown25: { mode: 'countdown', plannedSeconds: 25 * 60, autoAdvance: false },
        stopwatch: { mode: 'stopwatch', autoAdvance: false },
        flowtime: { mode: 'flowtime', autoAdvance: false },
      };
      try {
        await api.post('/timer/start', { ...base, ...configs[id] });
        window.dispatchEvent(new CustomEvent('focusflow:timer-changed'));
        navigate('/fokus');
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          toast.info('Es läuft bereits eine Sitzung', 'Du wirst zur Fokus-Seite gebracht.');
          navigate('/fokus');
        } else {
          toast.error('Timer konnte nicht gestartet werden', extractErrorMessage(err));
        }
      } finally {
        setQuickBusy(null);
      }
    },
    [navigate, quickBusy, settings.timer.environment, settings.timer.soundMixId],
  );

  if (loading && !data) return <DashboardSkeleton />;
  if (error && !data) {
    return (
      <div className="mx-auto max-w-xl py-16">
        <ErrorState message={error} onRetry={() => void load()} />
      </div>
    );
  }
  if (!data) return <DashboardSkeleton />;

  const hiddenCount = layout.filter((item) => !item.visible).length;
  const greeting = greetingForHour(new Date().getHours());
  const name = data.profile.name || settings.profile.name || 'Lernender';

  return (
    <div className="pb-4">
      <section className="relative mb-5 overflow-hidden rounded-[26px] border border-border bg-card p-5 shadow-[var(--shadow-card)] sm:p-6" aria-label="Tagesübersicht">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-primary/[0.075] blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-[var(--chart-2)]/[0.035] blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[0.6875rem] text-muted">
              <span className="font-semibold uppercase tracking-[0.14em] text-primary/90">Dashboard</span>
              <span className="h-1 w-1 rounded-full bg-border" aria-hidden="true" />
              <span>{formatDateLong(new Date())}</span>
            </div>
            <h1 className="mt-2 text-[1.75rem] font-semibold leading-[1.12] tracking-[-0.03em] text-foreground sm:text-[2.05rem]">
              {greeting}, {name}.
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{subline(data)}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-border bg-card2 text-primary"><Timer className="h-3.5 w-3.5" aria-hidden="true" /></span>
                <span className="font-medium tabular-nums text-foreground">{formatMinutes(data.stats.todayMinutes)}</span> heute
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
                <span className="font-medium tabular-nums text-foreground">{data.stats.currentStreak}</span> {data.stats.currentStreak === 1 ? 'Tag' : 'Tage'} Serie
              </span>
              {data.nextExam ? (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                  <span className="font-medium text-foreground">{data.nextExam.daysLabel}</span>
                  <span className="max-w-[190px] truncate">· {data.nextExam.name}</span>
                </span>
              ) : null}
              {data.counts.dueCards > 0 ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
                  <span className="font-medium tabular-nums text-foreground">{data.counts.dueCards}</span> Karten fällig
                </span>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => navigate('/fokus')}>
              <Play className="h-4 w-4" aria-hidden="true" />
              Fokus starten
            </Button>
            <Button onClick={() => setWhatNowOpen(true)} className="shadow-sm">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Was soll ich jetzt lernen?
            </Button>
          </div>
        </div>
      </section>

      {error ? (
        <Alert tone="warning" className="mb-4" title="Aktualisierung fehlgeschlagen">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" onClick={() => void load(true)} className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-hover">
              Erneut versuchen
            </button>
          </div>
        </Alert>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-base font-semibold tracking-[-0.015em] text-foreground">Dein Überblick</h2>
          <span className="text-[0.65rem] text-muted">
            {refreshing ? 'Wird aktualisiert …' : data.generatedAt ? `Aktualisiert um ${formatTime(data.generatedAt)}` : ''}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {hiddenCount > 0 ? <Badge variant="neutral">{hiddenCount} ausgeblendet</Badge> : null}
          <Button size="sm" variant={editMode ? 'default' : 'outline'} onClick={() => setEditMode((value) => !value)}>
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            {editMode ? 'Anpassen beenden' : 'Anpassen'}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setWidgetSettingsOpen(true)}>
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            Widgets
          </Button>
          <Tooltip content="Daten neu laden">
            <Button size="icon-sm" variant="ghost" onClick={() => void load(true)} disabled={refreshing} aria-label="Dashboard aktualisieren">
              <RefreshCw className={refreshing ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} aria-hidden="true" />
            </Button>
          </Tooltip>
        </div>
      </div>

      {editMode ? (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/[0.045] px-3 py-2 text-xs text-muted">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span>Ziehe Widgets am Griff, um die Reihenfolge zu ändern. Mit S, M und L stellst du die Größe ein. Das Layout wird automatisch gespeichert.</span>
        </div>
      ) : null}

      <DashboardGrid layout={layout} onReorder={handleReorder}>
        {layout
          .filter((item) => item.visible)
          .map((item) => {
            const definition = WIDGET_BY_ID.get(item.id);
            if (!definition) return null;
            return (
              <WidgetCard
                key={item.id}
                definition={definition}
                size={item.size}
                editMode={editMode}
                onHide={() => hideWidget(item.id)}
                onResize={(size) => resizeWidget(item.id, size)}
              >
                <WidgetRenderer
                  id={item.id}
                  data={data}
                  advice={advice}
                  quickBusy={quickBusy}
                  busyTaskIds={busyTaskIds}
                  onQuickStart={(id) => void quickStart(id)}
                  onOpenWhatNow={() => setWhatNowOpen(true)}
                  onToggleTask={(task) => void toggleTask(task)}
                />
              </WidgetCard>
            );
          })}
      </DashboardGrid>

      {layout.every((item) => !item.visible) ? (
        <div className="mt-3 rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="text-sm text-muted">Alle Widgets sind ausgeblendet.</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => setWidgetSettingsOpen(true)}>
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            Widgets einblenden
          </Button>
        </div>
      ) : null}

      <p className="mt-5 flex items-center gap-1.5 text-[0.65rem] text-muted/80">
        <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
        Alle Werte stammen aus deiner lokalen FocusFlow-Datenbank. Keine Demo-Daten, keine Cloud.
      </p>

      <WhatNowDialog open={whatNowOpen} onOpenChange={setWhatNowOpen} initialMinutes={50} />
      <WidgetSettingsDialog
        open={widgetSettingsOpen}
        onOpenChange={setWidgetSettingsOpen}
        layout={layout}
        onChange={(next) => void persistLayout(next)}
        onReset={resetLayout}
      />
    </div>
  );
}
