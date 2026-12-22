import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarDays,
  CalendarRange,
  GraduationCap,
  ListChecks,
  RefreshCw,
  Repeat,
  Sparkles,
  Target,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PlanConfigPanel } from '@/components/planning/planner/PlanConfigPanel';
import { PlanPreview } from '@/components/planning/planner/PlanPreview';
import { PlannerOverviewPanel } from '@/components/planning/planner/PlannerOverview';
import type {
  GeneratePlanResponse,
  PlanBlock,
  PlannerConfig,
  PlannerOverviewResponse,
} from '@/components/planning/planner/types';
import { api, extractErrorMessage } from '@/lib/api';
import { toast } from '@/stores/toast';

type PlannerTab = 'overview' | 'plan';

const PLANNER_FEATURES = [
  {
    icon: Target,
    title: 'Tageslimits & Puffer',
    text: 'Nie mehr als deine verfügbare Zeit. Puffertage vor Prüfungen und der Pufferanteil bleiben reserviert.',
  },
  {
    icon: CalendarDays,
    title: 'Belegte Zeiten respektieren',
    text: 'Kalendertermine, Prüfungstermine und fixierte Planblöcke werden niemals überschrieben.',
  },
  {
    icon: Repeat,
    title: 'Wiederholungen einplanen',
    text: 'Gewünschte Wiederholungstage vor jeder Prüfung werden gezielt als Wiederholungsblöcke berücksichtigt.',
  },
  {
    icon: AlertTriangle,
    title: 'Fehlende Zeit transparent',
    text: 'Reicht die Zeit nicht, zeigt der Planer offen, wie viele Stunden fehlen – statt Zeit zu erfinden.',
  },
];

export default function Planner() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: PlannerTab = searchParams.get('tab') === 'plan' ? 'plan' : 'overview';

  const [overview, setOverview] = useState<PlannerOverviewResponse | null>(null);
  const [config, setConfig] = useState<PlannerConfig | null>(null);
  const [savedConfig, setSavedConfig] = useState<PlannerConfig | null>(null);
  const [preview, setPreview] = useState<GeneratePlanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [applying, setApplying] = useState(false);
  const [undoing, setUndoing] = useState(false);

  const setTab = useCallback(
    (next: PlannerTab) => {
      const params = new URLSearchParams(searchParams);
      if (next === 'plan') params.set('tab', 'plan');
      else params.delete('tab');
      setSearchParams(params, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const loadOverview = useCallback(async (initConfig: boolean) => {
    try {
      const data = await api.get<PlannerOverviewResponse>('/planner/overview');
      setOverview(data);
      if (initConfig) {
        setConfig(data.config);
        setSavedConfig(data.config);
      }
      setError(null);
    } catch (err) {
      if (initConfig) {
        setError(extractErrorMessage(err));
      } else {
        toast.error('Übersicht konnte nicht aktualisiert werden', extractErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview(true);
  }, [loadOverview]);

  const persistConfig = useCallback(async (): Promise<PlannerConfig | null> => {
    if (!config) return null;
    setSavingConfig(true);
    try {
      const response = await api.put<{ config: PlannerConfig }>('/planner/config', { config });
      setConfig(response.config);
      setSavedConfig(response.config);
      return response.config;
    } catch (err) {
      toast.error('Konfiguration konnte nicht gespeichert werden', extractErrorMessage(err));
      return null;
    } finally {
      setSavingConfig(false);
    }
  }, [config]);

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await loadOverview(savedConfig === null);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSave = async () => {
    const saved = await persistConfig();
    if (saved) toast.success('Konfiguration gespeichert', 'Die Einstellungen für deine Lernzeit wurden übernommen.');
  };

  const handleReset = () => {
    if (savedConfig) setConfig(savedConfig);
  };

  const handleGenerate = async () => {
    if (!config || generating || savingConfig) return;
    const saved = await persistConfig();
    if (!saved) return;
    setGenerating(true);
    setPreview(null);
    try {
      const response = await api.post<GeneratePlanResponse>('/planner/generate', { config: saved });
      setPreview(response);
      if (response.blocks.length === 0) {
        toast.info(
          'Kein Lernblock einplanbar',
          response.warnings[0] ?? 'Prüfe deine verfügbare Zeit, freien Tage und Prüfungstermine.',
        );
      } else {
        toast.success(
          'Vorschau erstellt',
          `${response.blocks.length} ${response.blocks.length === 1 ? 'Block' : 'Blöcke'} vorgeschlagen – noch nichts gespeichert.`,
        );
      }
    } catch (err) {
      toast.error('Plan konnte nicht berechnet werden', extractErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const handleApply = async () => {
    if (!preview || applying || preview.blocks.length === 0) return;
    setApplying(true);
    try {
      const blocks: Pick<PlanBlock, 'id' | 'examId' | 'moduleId' | 'topicId' | 'title' | 'startAt' | 'endAt' | 'minutes' | 'kind'>[] =
        preview.blocks.map((block) => ({
          id: block.id,
          examId: block.examId,
          moduleId: block.moduleId,
          topicId: block.topicId,
          title: block.title,
          startAt: block.startAt,
          endAt: block.endAt,
          minutes: block.minutes,
          kind: block.kind,
        }));
      const response = await api.post<{ ok: true; historyId: string; inserted: number }>('/planner/apply', { blocks });
      toast.success(
        'Lernplan übernommen',
        `${response.inserted} ${response.inserted === 1 ? 'Block wurde' : 'Blöcke wurden'} im Kalender gespeichert. Fixierte Termine blieben erhalten.`,
      );
      setPreview(null);
      await loadOverview(false);
      setTab('overview');
    } catch (err) {
      toast.error('Plan konnte nicht übernommen werden', extractErrorMessage(err));
    } finally {
      setApplying(false);
    }
  };

  const handleUndo = async () => {
    if (undoing) return;
    setUndoing(true);
    try {
      const response = await api.post<{ ok: true; restored: number }>('/planner/undo', {});
      toast.success(
        'Planübernahme rückgängig gemacht',
        response.restored > 0
          ? `${response.restored} vorherige ${response.restored === 1 ? 'Planblock wurde' : 'Planblöcke wurden'} wiederhergestellt.`
          : 'Die zuletzt eingefügten Planblöcke wurden aus dem Kalender entfernt.',
      );
      await loadOverview(false);
    } catch (err) {
      toast.error('Rückgängigmachen fehlgeschlagen', extractErrorMessage(err));
    } finally {
      setUndoing(false);
    }
  };

  const upcomingCount = overview?.exams.filter((exam) => !exam.isPast).length ?? 0;
  const pastCount = overview ? overview.exams.length - upcomingCount : 0;
  const layout = config ? config.weekdayMinutes : null;
  const weeklyHours = layout
    ? Object.values(layout).reduce((sum, minutes) => sum + (Number(minutes) || 0), 0) / 60
    : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Prüfungsvorbereitung"
        icon={CalendarRange}
        title="Lernplaner"
        description="Erstelle aus deinen Prüfungen und deiner verfügbaren Zeit einen realistischen Lernplan – lokal, nachvollziehbar und ohne Überlastung."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => void handleRefresh()} loading={refreshing}>
              {refreshing ? null : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              Aktualisieren
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/pruefungen')}>
              <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
              Prüfungen verwalten
            </Button>
            {tab !== 'plan' ? (
              <Button size="sm" onClick={() => setTab('plan')}>
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Plan berechnen
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onValueChange={(value) => setTab(value as PlannerTab)}>
          <TabsList>
            <TabsTrigger value="overview">
              <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
              Prüfungsübersicht
            </TabsTrigger>
            <TabsTrigger value="plan">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Plan berechnen
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {overview ? (
          <p className="text-xs text-muted">
            {upcomingCount} anstehende {upcomingCount === 1 ? 'Prüfung' : 'Prüfungen'}
            {pastCount > 0 ? ` · ${pastCount} vergangen` : ''} · max.{' '}
            {weeklyHours.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Std. pro Woche verfügbar
          </p>
        ) : null}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-border bg-card">
          <LoadingState label="Lernplaner wird geladen …" />
        </div>
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            void loadOverview(true);
          }}
        />
      ) : tab === 'overview' ? (
        overview ? (
          <PlannerOverviewPanel
            overview={overview}
            onOpenPlan={() => setTab('plan')}
            onUndo={() => void handleUndo()}
            undoing={undoing}
          />
        ) : null
      ) : config && savedConfig ? (
        <div className="grid gap-5 xl:grid-cols-12">
          <div className="min-w-0 xl:col-span-4">
            <PlanConfigPanel
              config={config}
              savedConfig={savedConfig}
              onChange={setConfig}
              onGenerate={() => void handleGenerate()}
              onSave={() => void handleSave()}
              onReset={handleReset}
              generating={generating}
              saving={savingConfig}
            />
          </div>
          <div className="min-w-0 xl:col-span-8">
            {generating ? (
              <div className="rounded-2xl border border-border bg-card">
                <LoadingState label="Plan wird berechnet – Tageslimits, Puffer, belegte Zeiten und Wiederholungen werden berücksichtigt …" />
              </div>
            ) : preview ? (
              <PlanPreview
                preview={preview}
                applying={applying}
                onApply={() => void handleApply()}
                onDiscard={() => setPreview(null)}
              />
            ) : (
              <div className="space-y-4">
                {upcomingCount === 0 ? (
                  <EmptyState
                    icon={GraduationCap}
                    title="Zuerst eine Prüfung anlegen"
                    description={
                      pastCount > 0
                        ? 'Alle eingetragenen Prüfungen liegen in der Vergangenheit. Lege eine neue Prüfung an, damit der Planer Lernzeit berechnen kann.'
                        : 'Der Lernplaner braucht mindestens eine anstehende Prüfung mit Datum und geschätztem Lernaufwand. Trage deine Prüfungen ein und komm danach zurück.'
                    }
                    action={
                      <Button onClick={() => navigate('/pruefungen')}>
                        <GraduationCap className="h-4 w-4" aria-hidden="true" />
                        Prüfung anlegen
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    icon={Sparkles}
                    title="Noch kein Plan berechnet"
                    description="Passe links deine verfügbare Lernzeit an und klicke auf „Plan berechnen“. Du siehst den Vorschlag zuerst als Vorschau – in den Kalender geschrieben wird erst mit „Plan übernehmen“."
                    action={
                      <Button onClick={() => void handleGenerate()} loading={generating} disabled={savingConfig}>
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        Plan berechnen
                      </Button>
                    }
                  />
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  {PLANNER_FEATURES.map((feature) => {
                    const Icon = feature.icon;
                    return (
                      <Card key={feature.title} className="p-4">
                        <div className="flex items-start gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card2 text-primary">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="text-[0.8125rem] font-semibold text-foreground">{feature.title}</h3>
                            <p className="mt-1 text-xs leading-relaxed text-muted">{feature.text}</p>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
