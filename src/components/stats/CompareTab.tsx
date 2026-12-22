import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeftRight, RefreshCw } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input, Label } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { api, extractErrorMessage } from '@/lib/api';
import {
  addDaysKey,
  dateKey,
  daysBetween,
  formatDate,
  formatMinutes,
  formatNumber,
  parseDateKey,
  startOfMonthKey,
  startOfWeekKey,
} from '@/lib/format';
import { DeltaBadge, ChartCard, ChartTooltip } from './shared';
import type { SemesterOption, StatsFilterValues, StatsOverview } from './types';

type ComparePreset = 'thisWeek' | 'thisMonth' | 'thisSemester' | 'custom';

interface PeriodPair {
  a: { from: string; to: string; label: string };
  b: { from: string; to: string; label: string };
}

interface CustomPeriods {
  aFrom: string;
  aTo: string;
  bFrom: string;
  bTo: string;
}

function previousMonthRange(referenceKey: string): { from: string; to: string } {
  const [y, m] = referenceKey.split('-').map(Number);
  const start = new Date(y, m - 2, 1);
  const end = new Date(y, m - 1, 0);
  return { from: dateKey(start), to: dateKey(end) };
}

function computePeriods(preset: ComparePreset, semesters: SemesterOption[], custom: CustomPeriods): PeriodPair | null {
  const today = dateKey();
  if (preset === 'thisWeek') {
    const weekStart = startOfWeekKey(parseDateKey(today), 1);
    const prevStart = addDaysKey(weekStart, -7);
    const span = Math.max(1, daysBetween(weekStart, today) + 1);
    // Fairer Vergleich: laufende Woche bis heute gegen den gleichen Zeitraum der Vorwoche.
    return {
      a: { from: weekStart, to: today, label: 'Diese Woche (bis heute)' },
      b: { from: prevStart, to: addDaysKey(prevStart, span - 1), label: 'Letzte Woche (gleicher Zeitraum)' },
    };
  }
  if (preset === 'thisMonth') {
    const start = startOfMonthKey(parseDateKey(today));
    const prev = previousMonthRange(start);
    const span = Math.max(1, daysBetween(start, today) + 1);
    const prevSameSpanEnd = addDaysKey(prev.from, span - 1);
    return {
      a: { from: start, to: today, label: 'Dieser Monat (bis heute)' },
      b: {
        from: prev.from,
        to: prevSameSpanEnd <= prev.to ? prevSameSpanEnd : prev.to,
        label: prevSameSpanEnd <= prev.to ? 'Letzter Monat (gleicher Zeitraum)' : 'Letzter Monat',
      },
    };
  }
  if (preset === 'thisSemester') {
    if (semesters.length < 2) return null;
    const sorted = [...semesters].sort((x, y) => (x.startDate < y.startDate ? 1 : -1));
    const active = sorted.filter((s) => !s.archived);
    const current = active.find((s) => s.startDate <= today && today <= s.endDate) ?? active[0] ?? sorted[0];
    const previous = sorted.find((s) => s.startDate < current.startDate);
    if (!previous) return null;
    const aFrom = current.startDate;
    const aTo = today >= current.startDate ? (today <= current.endDate ? today : current.endDate) : current.endDate;
    const span = Math.max(1, daysBetween(aFrom, aTo) + 1);
    const bFrom = previous.startDate;
    const bCandidate = addDaysKey(bFrom, span - 1);
    const bTo = bCandidate <= previous.endDate ? bCandidate : previous.endDate;
    return {
      a: { from: aFrom, to: aTo, label: `${current.name} (bis heute)` },
      b: { from: bFrom, to: bTo, label: `${previous.name} (gleicher Zeitraum ab Start)` },
    };
  }
  if (preset === 'custom') {
    const valid = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
    if (!valid(custom.aFrom) || !valid(custom.aTo) || !valid(custom.bFrom) || !valid(custom.bTo)) return null;
    const [aFrom, aTo] = custom.aFrom <= custom.aTo ? [custom.aFrom, custom.aTo] : [custom.aTo, custom.aFrom];
    const [bFrom, bTo] = custom.bFrom <= custom.bTo ? [custom.bFrom, custom.bTo] : [custom.bTo, custom.bFrom];
    return {
      a: { from: aFrom, to: aTo, label: 'Zeitraum A' },
      b: { from: bFrom, to: bTo, label: 'Zeitraum B' },
    };
  }
  return null;
}

function queryFor(period: { from: string; to: string }, filters: StatsFilterValues) {
  return {
    from: period.from,
    to: period.to,
    moduleId: filters.moduleId || undefined,
    taskId: filters.taskId || undefined,
    topicId: filters.topicId || undefined,
  };
}

interface CompareMetric {
  id: string;
  label: string;
  a: number | null;
  b: number | null;
  format: (value: number | null) => string;
  delta: number | null;
  deltaHint: string;
}

function percentDelta(a: number | null, b: number | null): number | null {
  if (a === null || b === null) return null;
  if (b === 0) return a === 0 ? 0 : null;
  return ((a - b) / b) * 100;
}

export function CompareTab({
  filterOptions,
  filters,
  defaultFrom,
  defaultTo,
  reloadKey,
}: {
  filterOptions: StatsOverview['filters'];
  filters: StatsFilterValues;
  defaultFrom: string;
  defaultTo: string;
  reloadKey: number;
}) {
  const [preset, setPreset] = useState<ComparePreset>('thisWeek');
  const [custom, setCustom] = useState<CustomPeriods>(() => {
    const span = Math.max(1, daysBetween(defaultFrom, defaultTo) + 1);
    return {
      aFrom: defaultFrom,
      aTo: defaultTo,
      bFrom: addDaysKey(defaultFrom, -span),
      bTo: addDaysKey(defaultFrom, -1),
    };
  });
  const [overviewA, setOverviewA] = useState<StatsOverview | null>(null);
  const [overviewB, setOverviewB] = useState<StatsOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  const periods = useMemo(
    () => computePeriods(preset, filterOptions.semesters, custom),
    [preset, filterOptions.semesters, custom],
  );
  const aFrom = periods?.a.from ?? '';
  const aTo = periods?.a.to ?? '';
  const bFrom = periods?.b.from ?? '';
  const bTo = periods?.b.to ?? '';

  useEffect(() => {
    if (!periods) {
      setOverviewA(null);
      setOverviewB(null);
      setError(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      api.get<StatsOverview>('/stats/overview', queryFor(periods.a, filters)),
      api.get<StatsOverview>('/stats/overview', queryFor(periods.b, filters)),
    ])
      .then(([a, b]) => {
        if (!active) return;
        setOverviewA(a);
        setOverviewB(b);
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aFrom, aTo, bFrom, bTo, filters.moduleId, filters.taskId, filters.topicId, reloadKey, retry]);

  const customError =
    preset === 'custom' && !periods ? 'Bitte fülle alle vier Datumsfelder korrekt aus (Format JJJJ-MM-TT).' : null;

  const metrics: CompareMetric[] = useMemo(() => {
    if (!overviewA || !overviewB) return [];
    const ma = overviewA.metrics;
    const mb = overviewB.metrics;
    return [
      {
        id: 'focus',
        label: 'Lernzeit',
        a: ma.focusMinutes,
        b: mb.focusMinutes,
        format: (v) => (v === null ? '–' : formatMinutes(v)),
        delta: percentDelta(ma.focusMinutes, mb.focusMinutes),
        deltaHint: 'Minuten',
      },
      {
        id: 'sessions',
        label: 'Lernsitzungen',
        a: ma.sessionCount,
        b: mb.sessionCount,
        format: (v) => (v === null ? '–' : formatNumber(v)),
        delta: percentDelta(ma.sessionCount, mb.sessionCount),
        deltaHint: 'Anzahl',
      },
      {
        id: 'avgDay',
        label: 'Ø pro Kalendertag',
        a: ma.avgDailyMinutes,
        b: mb.avgDailyMinutes,
        format: (v) => (v === null ? '–' : formatMinutes(v)),
        delta: percentDelta(ma.avgDailyMinutes, mb.avgDailyMinutes),
        deltaHint: 'Minuten pro Tag',
      },
      {
        id: 'activeDays',
        label: 'Aktive Tage',
        a: ma.activeDays,
        b: mb.activeDays,
        format: (v) => (v === null ? '–' : `${formatNumber(v)} ${v === 1 ? 'Tag' : 'Tage'}`),
        delta: percentDelta(ma.activeDays, mb.activeDays),
        deltaHint: 'Tage mit Lernzeit',
      },
      {
        id: 'goals',
        label: 'Tagesziele erreicht',
        a: ma.goalsReachedDays,
        b: mb.goalsReachedDays,
        format: (v) => (v === null ? '–' : `${formatNumber(v)} ${v === 1 ? 'Tag' : 'Tage'}`),
        delta: percentDelta(ma.goalsReachedDays, mb.goalsReachedDays),
        deltaHint: 'Tage mit erreichtem Tagesziel',
      },
      {
        id: 'concentration',
        label: 'Ø Konzentration',
        a: ma.concentrationAvg,
        b: mb.concentrationAvg,
        format: (v) => (v === null ? '–' : `${formatNumber(v, 2)} / 5`),
        delta: percentDelta(ma.concentrationAvg, mb.concentrationAvg),
        deltaHint: 'Selbstbewertung 1–5',
      },
    ];
  }, [overviewA, overviewB]);

  const chartData = useMemo(() => {
    if (!overviewA || !overviewB) return [];
    const len = Math.max(overviewA.daily.length, overviewB.daily.length);
    const rows: { index: number; label: string; a: number; b: number; cumA: number; cumB: number }[] = [];
    let cumA = 0;
    let cumB = 0;
    for (let i = 0; i < len; i += 1) {
      const a = overviewA.daily[i]?.minutes ?? 0;
      const b = overviewB.daily[i]?.minutes ?? 0;
      cumA += a;
      cumB += b;
      rows.push({
        index: i + 1,
        label: `Tag ${i + 1}`,
        a: Math.round(a * 10) / 10,
        b: Math.round(b * 10) / 10,
        cumA: Math.round(cumA * 10) / 10,
        cumB: Math.round(cumB * 10) / 10,
      });
    }
    return rows;
  }, [overviewA, overviewB]);

  const maxDays = chartData.length;
  const cumulative = maxDays > 62;

  const presetOptions: { value: ComparePreset; label: string; disabled?: boolean }[] = [
    { value: 'thisWeek', label: 'Woche vs. Vorwoche' },
    { value: 'thisMonth', label: 'Monat vs. Vormonat' },
    { value: 'thisSemester', label: 'Semester vs. vorheriges', disabled: filterOptions.semesters.length < 2 },
    { value: 'custom', label: 'Benutzerdefiniert' },
  ];

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label>Vergleichszeiträume</Label>
            <Segmented
              options={presetOptions}
              value={preset}
              onChange={setPreset}
              ariaLabel="Vergleichszeiträume auswählen"
              size="sm"
            />
          </div>
          {preset === 'thisSemester' && filterOptions.semesters.length < 2 ? (
            <p className="text-xs text-muted">Für den Semestervergleich werden mindestens zwei Semester benötigt.</p>
          ) : null}
          {preset === 'custom' ? (
            <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4 lg:max-w-2xl">
              <div>
                <Label htmlFor="compare-a-from">Zeitraum A · von</Label>
                <Input
                  id="compare-a-from"
                  type="date"
                  value={custom.aFrom}
                  onChange={(e) => setCustom((c) => ({ ...c, aFrom: e.target.value }))}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <Label htmlFor="compare-a-to">Zeitraum A · bis</Label>
                <Input
                  id="compare-a-to"
                  type="date"
                  value={custom.aTo}
                  onChange={(e) => setCustom((c) => ({ ...c, aTo: e.target.value }))}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <Label htmlFor="compare-b-from">Zeitraum B · von</Label>
                <Input
                  id="compare-b-from"
                  type="date"
                  value={custom.bFrom}
                  onChange={(e) => setCustom((c) => ({ ...c, bFrom: e.target.value }))}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <Label htmlFor="compare-b-to">Zeitraum B · bis</Label>
                <Input
                  id="compare-b-to"
                  type="date"
                  value={custom.bTo}
                  onChange={(e) => setCustom((c) => ({ ...c, bTo: e.target.value }))}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          ) : null}
        </div>
        {periods ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card2/60 px-3 py-2.5 text-xs">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-[var(--chart-1)]" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block truncate font-medium text-foreground">Zeitraum A · {periods.a.label}</span>
                <span className="block text-muted">{formatDate(periods.a.from)} – {formatDate(periods.a.to)}</span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card2/60 px-3 py-2.5 text-xs">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-[var(--chart-4)]" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block truncate font-medium text-foreground">Zeitraum B · {periods.b.label}</span>
                <span className="block text-muted">{formatDate(periods.b.from)} – {formatDate(periods.b.to)}</span>
              </span>
            </div>
          </div>
        ) : null}
        <p className="mt-3 text-[0.6875rem] leading-relaxed text-muted">
          Die Filter aus der Filterleiste (Fach, Aufgabe, Thema) gelten für beide Zeiträume gleichermaßen. Änderungen an den Filtern aktualisieren den Vergleich automatisch.
        </p>
      </Card>

      {customError ? (
        <Alert tone="warning" title="Unvollständiger benutzerdefinierter Vergleich">{customError}</Alert>
      ) : preset === 'thisSemester' && filterOptions.semesters.length < 2 ? (
        <EmptyState
          compact
          icon={ArrowLeftRight}
          title="Kein Semestervergleich möglich"
          description="Lege mindestens zwei Semester mit Start- und Enddatum an, um das aktuelle Semester mit dem vorherigen zu vergleichen. Alternativ kannst du Woche, Monat oder einen benutzerdefinierten Zeitraum wählen."
        />
      ) : loading && !overviewA ? (
        <LoadingState label="Vergleich wird berechnet …" />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setRetry((r) => r + 1);
            setLoading(true);
          }}
        />
      ) : overviewA && overviewB && periods ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {metrics.map((metric) => (
              <Card key={metric.id} className="p-4">
                <p className="text-xs font-medium text-muted">{metric.label}</p>
                <p className="mt-1.5 text-[1.35rem] font-semibold leading-tight tabular-nums text-foreground">{metric.format(metric.a)}</p>
                <p className="mt-1 text-[0.6875rem] text-muted">
                  Vorperiode: <span className="tabular-nums text-foreground/80">{metric.format(metric.b)}</span>
                </p>
                <div className="mt-2 flex items-center gap-2">
                  {metric.delta !== null ? (
                    <DeltaBadge value={metric.delta} />
                  ) : metric.a !== null && metric.a > 0 ? (
                    <span className="inline-flex items-center rounded-lg border border-success/25 bg-success/10 px-1.5 py-0.5 text-[0.6875rem] font-medium text-success">neu</span>
                  ) : (
                    <span className="text-[0.6875rem] text-muted">keine Veränderung</span>
                  )}
                  {loading ? <RefreshCw className="h-3 w-3 animate-spin text-muted" aria-hidden="true" /> : null}
                </div>
              </Card>
            ))}
          </div>

          <ChartCard
            title={cumulative ? 'Kumulierter Lernzeitverlauf' : 'Tagesvergleich'}
            description={
              cumulative
                ? 'Aufsummierte Lernzeit ab Periodenbeginn – gleicht unterschiedlich lange Zeiträume aus.'
                : 'Lernzeit pro Tag, nach Tagen innerhalb der Periode gegenübergestellt (Minuten).'
            }
          >
            {chartData.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted">Keine Vergleichsdaten vorhanden.</div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height={310}>
                  {cumulative ? (
                    <LineChart data={chartData} margin={{ top: 6, right: 10, left: -10, bottom: 0 }}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 5" vertical={false} />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} minTickGap={24} />
                      <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} width={44} />
                      <Legend wrapperStyle={{ fontSize: 12, color: 'var(--muted)' }} />
                      <ChartTooltip valueFormatter={(value) => `${formatNumber(value, 1)} Min.`} />
                      <Line type="monotone" dataKey="cumA" name={`A · ${periods.a.label}`} stroke="var(--chart-1)" strokeWidth={2.4} dot={false} activeDot={{ r: 4 }} />
                      <Line type="monotone" dataKey="cumB" name={`B · ${periods.b.label}`} stroke="var(--chart-4)" strokeWidth={2.4} dot={false} activeDot={{ r: 4 }} />
                    </LineChart>
                  ) : (
                    <BarChart data={chartData} margin={{ top: 6, right: 10, left: -10, bottom: 0 }} barGap={2}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 5" vertical={false} />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} minTickGap={10} interval="preserveStartEnd" />
                      <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} width={44} />
                      <Legend wrapperStyle={{ fontSize: 12, color: 'var(--muted)' }} />
                      <ChartTooltip valueFormatter={(value) => `${formatNumber(value, 1)} Min.`} />
                      <Bar dataKey="a" name={`A · ${periods.a.label}`} fill="var(--chart-1)" radius={[3, 3, 0, 0]} maxBarSize={18} />
                      <Bar dataKey="b" name={`B · ${periods.b.label}`} fill="var(--chart-4)" radius={[3, 3, 0, 0]} maxBarSize={18} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
                <p className="mt-2 text-[0.6875rem] text-muted">
                  {cumulative
                    ? 'Die x-Achse nummeriert die Tage ab Beginn des jeweiligen Zeitraums.'
                    : 'Tooltip zeigt die Minutenwerte beider Zeiträume für denselben Tag innerhalb der Periode.'}
                </p>
              </>
            )}
          </ChartCard>

          <Card className="overflow-hidden">
            <div className="border-b border-border px-5 py-4">
              <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Vergleichstabelle</h3>
              <p className="mt-0.5 text-xs text-muted">Alle Kennzahlen im direkten Vergleich inklusive absoluter Differenz und Veränderung in Prozent.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[0.6875rem] uppercase tracking-wider text-muted">
                    <th className="px-5 py-3 font-medium">Kennzahl</th>
                    <th className="px-4 py-3 text-right font-medium">A · {periods.a.label}</th>
                    <th className="px-4 py-3 text-right font-medium">B · {periods.b.label}</th>
                    <th className="px-4 py-3 text-right font-medium">Differenz</th>
                    <th className="px-5 py-3 text-right font-medium">Veränderung</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.map((metric) => {
                    const diff = metric.a !== null && metric.b !== null ? metric.a - metric.b : null;
                    const diffText =
                      diff === null
                        ? '–'
                        : metric.id === 'focus' || metric.id === 'avgDay'
                          ? `${diff > 0 ? '+' : ''}${formatMinutes(diff)}`
                          : metric.id === 'concentration'
                            ? `${diff > 0 ? '+' : ''}${formatNumber(diff, 2)}`
                            : `${diff > 0 ? '+' : ''}${formatNumber(diff)}`;
                    return (
                      <tr key={metric.id} className="border-b border-border/60 last:border-0 hover:bg-hover/30">
                        <td className="px-5 py-3">
                          <span className="font-medium text-foreground">{metric.label}</span>
                          <span className="block text-[0.6875rem] text-muted">{metric.deltaHint}</span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-foreground">{metric.format(metric.a)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-muted">{metric.format(metric.b)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-muted">{diffText}</td>
                        <td className="px-5 py-3 text-right">
                          {metric.delta !== null ? (
                            <DeltaBadge value={metric.delta} />
                          ) : metric.a !== null && metric.a > 0 ? (
                            <span className="text-xs font-medium text-success">neu</span>
                          ) : (
                            <span className="text-xs text-muted">–</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}
