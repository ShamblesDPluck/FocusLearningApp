import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Download,
  FileText,
  LayoutDashboard,
  NotebookPen,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, Label } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert } from '@/components/ui/alert';
import { ErrorState, LoadingState } from '@/components/ui/empty-state';
import { api, extractErrorMessage } from '@/lib/api';
import {
  addDaysKey,
  dateKey,
  daysBetween,
  formatDate,
  parseDateKey,
  startOfMonthKey,
  startOfWeekKey,
} from '@/lib/format';
import { toast } from '@/stores/toast';
import { OverviewTab } from '@/components/stats/OverviewTab';
import { HistoryTab } from '@/components/stats/HistoryTab';
import { CompareTab } from '@/components/stats/CompareTab';
import { ReportsTab } from '@/components/stats/ReportsTab';
import { JournalTab } from '@/components/stats/JournalTab';
import {
  exportOverviewCsv,
  exportOverviewJson,
  exportOverviewPdf,
  type ExportContext,
} from '@/components/stats/exportStats';
import type {
  InsightsResponse,
  RangePreset,
  SemesterOption,
  StatsFilterValues,
  StatsOverview,
} from '@/components/stats/types';

const VALID_TABS = ['overview', 'history', 'compare', 'reports', 'journal'] as const;
type StatsTab = (typeof VALID_TABS)[number];

const PRESET_OPTIONS: { value: RangePreset; label: string }[] = [
  { value: 'today', label: 'Heute' },
  { value: 'yesterday', label: 'Gestern' },
  { value: 'last7', label: 'Letzte 7 Tage' },
  { value: 'last30', label: 'Letzte 30 Tage' },
  { value: 'thisWeek', label: 'Aktuelle Woche' },
  { value: 'thisMonth', label: 'Aktueller Monat' },
  { value: 'thisSemester', label: 'Aktuelles Semester' },
  { value: 'thisYear', label: 'Aktuelles Jahr' },
  { value: 'all', label: 'Gesamter Zeitraum' },
  { value: 'custom', label: 'Benutzerdefinierter Zeitraum' },
];

function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = parseDateKey(value);
  return !Number.isNaN(d.getTime()) && dateKey(d) === value;
}

function activeSemester(semesters: SemesterOption[], today: string): SemesterOption | null {
  if (semesters.length === 0) return null;
  const active = semesters.filter((s) => !s.archived);
  const containing = active.find((s) => s.startDate <= today && today <= s.endDate);
  if (containing) return containing;
  const sorted = [...active].sort((a, b) => (a.startDate < b.startDate ? 1 : -1));
  if (sorted[0]) return sorted[0];
  return [...semesters].sort((a, b) => (a.startDate < b.startDate ? 1 : -1))[0] ?? null;
}

function computeRange(
  preset: RangePreset,
  customFrom: string,
  customTo: string,
  semesters: SemesterOption[],
  earliestDate: string | null,
): { from: string; to: string; label: string; error: string | null } {
  const today = dateKey();
  const year = today.slice(0, 4);
  switch (preset) {
    case 'today':
      return { from: today, to: today, label: 'Heute', error: null };
    case 'yesterday': {
      const y = addDaysKey(today, -1);
      return { from: y, to: y, label: 'Gestern', error: null };
    }
    case 'last7':
      return { from: addDaysKey(today, -6), to: today, label: 'Letzte 7 Tage', error: null };
    case 'thisWeek': {
      const ws = startOfWeekKey(parseDateKey(today), 1);
      // Laufende Woche bis heute, damit noch nicht gelernte Zukunftstage den Schnitt nicht verfälschen.
      return { from: ws, to: today, label: 'Aktuelle Woche (bis heute)', error: null };
    }
    case 'thisMonth':
      return { from: startOfMonthKey(parseDateKey(today)), to: today, label: 'Aktueller Monat (bis heute)', error: null };
    case 'thisSemester': {
      const semester = activeSemester(semesters, today);
      if (semester) {
        const from = semester.startDate;
        const to = today < semester.startDate ? semester.endDate : today > semester.endDate ? semester.endDate : today;
        return { from, to, label: `Aktuelles Semester · ${semester.name}`, error: null };
      }
      return {
        from: addDaysKey(today, -179),
        to: today,
        label: 'Letzte 180 Tage (kein Semester angelegt)',
        error: null,
      };
    }
    case 'thisYear':
      return { from: `${year}-01-01`, to: today, label: `Aktuelles Jahr ${year}`, error: null };
    case 'all':
      return {
        from: earliestDate && isDateKey(earliestDate) ? earliestDate : today,
        to: today,
        label: 'Gesamter Zeitraum',
        error: null,
      };
    case 'custom': {
      if (!isDateKey(customFrom) || !isDateKey(customTo)) {
        return {
          from: addDaysKey(today, -29),
          to: today,
          label: 'Letzte 30 Tage',
          error: 'Bitte wähle ein gültiges Von- und Bis-Datum für den benutzerdefinierten Zeitraum.',
        };
      }
      const [from, to] = customFrom <= customTo ? [customFrom, customTo] : [customTo, customFrom];
      return { from, to, label: 'Benutzerdefinierter Zeitraum', error: null };
    }
    case 'last30':
    default:
      return { from: addDaysKey(today, -29), to: today, label: 'Letzte 30 Tage', error: null };
  }
}

export default function Stats() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') ?? 'overview';
  const tab: StatsTab = (VALID_TABS as readonly string[]).includes(tabParam) ? (tabParam as StatsTab) : 'overview';

  const today = dateKey();
  const [preset, setPreset] = useState<RangePreset>('last30');
  const [customFrom, setCustomFrom] = useState(() => addDaysKey(today, -29));
  const [customTo, setCustomTo] = useState(today);
  const [filters, setFilters] = useState<StatsFilterValues>({ moduleId: '', taskId: '', topicId: '' });
  const [data, setData] = useState<StatsOverview | null>(null);
  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestId = useRef(0);

  const range = useMemo(
    () =>
      computeRange(
        preset,
        customFrom,
        customTo,
        data?.filters.semesters ?? [],
        data?.filters.earliestDate ?? null,
      ),
    [preset, customFrom, customTo, data?.filters.semesters, data?.filters.earliestDate],
  );

  const setTab = (next: string) => {
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    const query = {
      from: range.from,
      to: range.to,
      moduleId: filters.moduleId || undefined,
      taskId: filters.taskId || undefined,
      topicId: filters.topicId || undefined,
    };
    Promise.all([
      api.get<StatsOverview>('/stats/overview', query),
      api.get<InsightsResponse>('/stats/insights', query),
    ])
      .then(([res, insightRes]) => {
        if (requestId.current !== id) return;
        setData(res);
        setInsights(insightRes);
      })
      .catch((err) => {
        if (requestId.current === id) setError(extractErrorMessage(err));
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false);
      });
  }, [range.from, range.to, filters.moduleId, filters.taskId, filters.topicId, reloadKey]);

  const exportContext: ExportContext = useMemo(() => {
    const parts: string[] = [];
    const mod = data?.filters.modules.find((m) => m.id === filters.moduleId);
    const task = data?.filters.tasks.find((t) => t.id === filters.taskId);
    const topic = data?.filters.topics.find((t) => t.id === filters.topicId);
    if (mod) parts.push(`Fach: ${mod.name}`);
    if (task) parts.push(`Aufgabe: ${task.title}`);
    if (topic) parts.push(`Thema: ${topic.name}`);
    return {
      rangeLabel: `${formatDate(range.from)} – ${formatDate(range.to)} (${range.label})`,
      filterLabel: parts.length > 0 ? parts.join(' · ') : 'Keine Filter',
    };
  }, [data, filters, range.from, range.to, range.label]);

  const runExport = (kind: 'csv' | 'json' | 'pdf') => {
    if (!data) return;
    try {
      if (kind === 'csv') exportOverviewCsv(data, exportContext);
      else if (kind === 'json') exportOverviewJson(data, exportContext);
      else exportOverviewPdf(data, exportContext);
      toast.success(`Export als ${kind.toUpperCase()} gestartet`);
    } catch (err) {
      toast.error('Export fehlgeschlagen', extractErrorMessage(err));
    }
  };

  const moduleOptions = data?.filters.modules ?? [];
  const taskOptions = data?.filters.tasks ?? [];
  const topicOptions = data?.filters.topics ?? [];
  const rangeDays = Math.max(1, daysBetween(range.from, range.to) + 1);

  return (
    <div className="min-w-0">
      <PageHeader
        icon={BarChart3}
        eyebrow="Analyse"
        title="Statistiken"
        description="Detaillierte Auswertungen deiner Lernzeit, Konzentration und Lerngewohnheiten – vollständig lokal aus deinen echten Daten berechnet."
        actions={
          <>
            <Button variant="secondary" size="sm" disabled={!data} onClick={() => runExport('csv')}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> CSV
            </Button>
            <Button variant="secondary" size="sm" disabled={!data} onClick={() => runExport('json')}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> JSON
            </Button>
            <Button variant="secondary" size="sm" disabled={!data} onClick={() => runExport('pdf')}>
              <FileText className="h-3.5 w-3.5" aria-hidden="true" /> PDF
            </Button>
          </>
        }
      />

      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <div className="min-w-[190px]">
            <Label htmlFor="stats-range-preset">Zeitraum</Label>
            <Select
              id="stats-range-preset"
              value={preset}
              onChange={(event) => setPreset(event.target.value as RangePreset)}
              className="h-8 text-xs"
            >
              {PRESET_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>

          {preset === 'custom' ? (
            <>
              <div>
                <Label htmlFor="stats-custom-from">Von</Label>
                <input
                  id="stats-custom-from"
                  type="date"
                  value={customFrom}
                  max={customTo || undefined}
                  onChange={(event) => setCustomFrom(event.target.value)}
                  className="h-8 rounded-lg border border-border bg-card2 px-2.5 text-xs text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-[var(--ring)]"
                />
              </div>
              <div>
                <Label htmlFor="stats-custom-to">Bis</Label>
                <input
                  id="stats-custom-to"
                  type="date"
                  value={customTo}
                  min={customFrom || undefined}
                  onChange={(event) => setCustomTo(event.target.value)}
                  className="h-8 rounded-lg border border-border bg-card2 px-2.5 text-xs text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-[var(--ring)]"
                />
              </div>
            </>
          ) : null}

          <div className="min-w-[160px] flex-1 sm:max-w-[210px]">
            <Label htmlFor="stats-filter-module">Studienfach</Label>
            <Select
              id="stats-filter-module"
              value={filters.moduleId}
              onChange={(event) =>
                setFilters({ moduleId: event.target.value, taskId: '', topicId: '' })
              }
              className="h-8 text-xs"
            >
              <option value="">Alle Fächer</option>
              {moduleOptions.map((mod) => (
                <option key={mod.id} value={mod.id}>
                  {mod.name}
                  {mod.archived ? ' (archiviert)' : ''}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-[160px] flex-1 sm:max-w-[210px]">
            <Label htmlFor="stats-filter-task">Aufgabe</Label>
            <Select
              id="stats-filter-task"
              value={filters.taskId}
              onChange={(event) => setFilters((f) => ({ ...f, taskId: event.target.value }))}
              className="h-8 text-xs"
            >
              <option value="">Alle Aufgaben</option>
              {taskOptions.slice(0, 400).map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title.length > 48 ? `${task.title.slice(0, 47)}…` : task.title}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-[160px] flex-1 sm:max-w-[210px]">
            <Label htmlFor="stats-filter-topic">Thema</Label>
            <Select
              id="stats-filter-topic"
              value={filters.topicId}
              onChange={(event) => setFilters((f) => ({ ...f, topicId: event.target.value }))}
              className="h-8 text-xs"
            >
              <option value="">Alle Themen</option>
              {topicOptions.slice(0, 400).map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.name.length > 48 ? `${topic.name.slice(0, 47)}…` : topic.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setReloadKey((k) => k + 1)}
              disabled={loading}
              title="Daten neu laden"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Aktualisieren
            </Button>
            {(filters.moduleId || filters.taskId || filters.topicId) ? (
              <Button variant="ghost" size="sm" onClick={() => setFilters({ moduleId: '', taskId: '', topicId: '' })}>
                Filter zurücksetzen
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-[0.6875rem] text-muted">
          <span>
            Zeitraum: <span className="font-medium text-foreground/85">{formatDate(range.from)} – {formatDate(range.to)}</span> · {rangeDays} {rangeDays === 1 ? 'Tag' : 'Tage'} · {range.label}
          </span>
          <span>
            {filters.moduleId || filters.taskId || filters.topicId
              ? 'Aktive Filter: eingeschränkt – Gesamtwerte bleiben all-time.'
              : 'Keine Filter aktiv'}
          </span>
        </div>

        {range.error ? (
          <p className="mt-2 text-xs text-warning" role="alert">{range.error}</p>
        ) : null}
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="overview">
            <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" /> Übersicht
          </TabsTrigger>
          <TabsTrigger value="history">
            <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" /> Verlauf
          </TabsTrigger>
          <TabsTrigger value="compare">
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" /> Vergleich
          </TabsTrigger>
          <TabsTrigger value="reports">
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" /> Berichte
          </TabsTrigger>
          <TabsTrigger value="journal">
            <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" /> Lernjournal
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          {loading && !data ? (
            <LoadingState label="Statistiken werden geladen …" />
          ) : error && !data ? (
            <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />
          ) : data ? (
            <>
              {error ? (
                <Alert tone="warning" title="Aktualisierung fehlgeschlagen" className="mb-4">
                  {error}{' '}
                  <button type="button" className="font-medium text-primary underline underline-offset-2" onClick={() => setReloadKey((k) => k + 1)}>
                    Erneut versuchen
                  </button>
                </Alert>
              ) : null}
              <OverviewTab data={data} insights={insights} />
            </>
          ) : null}
        </TabsContent>

        <TabsContent value="history">
          {loading && !data ? (
            <LoadingState label="Verlauf wird geladen …" />
          ) : error && !data ? (
            <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />
          ) : data ? (
            <HistoryTab data={data} moduleId={filters.moduleId} />
          ) : null}
        </TabsContent>

        <TabsContent value="compare">
          {data ? (
            <CompareTab
              filterOptions={data.filters}
              filters={filters}
              defaultFrom={range.from}
              defaultTo={range.to}
              reloadKey={reloadKey}
            />
          ) : loading ? (
            <LoadingState label="Filter und Zeiträume werden geladen …" />
          ) : error ? (
            <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />
          ) : null}
        </TabsContent>

        <TabsContent value="reports">
          <ReportsTab />
        </TabsContent>

        <TabsContent value="journal">
          <JournalTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
