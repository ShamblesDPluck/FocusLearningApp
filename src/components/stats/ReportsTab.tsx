import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Clock,
  Download,
  Info,
  Minus,
  RefreshCw,
  Sparkles,
  Target,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { Segmented } from '@/components/ui/segmented';
import { StatCard } from '@/components/ui/stat-card';
import { api, extractErrorMessage } from '@/lib/api';
import { formatDate, formatDateTime, formatMinutes, formatNumber, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import {
  ChartCard,
  ChartTooltip,
  DeltaBadge,
  EmptyChart,
  longDayLabel,
  shortDayLabel,
} from './shared';
import { exportReportPdf } from './exportStats';
import type { Insight, ReportsResponse, StatsReport } from './types';

const toneStyles: Record<Insight['tone'], { box: string; icon: typeof Info; iconClass: string; label: string }> = {
  info: { box: 'border-primary/20 bg-primary/[0.04]', icon: Info, iconClass: 'text-primary', label: 'Hinweis' },
  success: { box: 'border-success/25 bg-success/[0.05]', icon: CheckCircle2, iconClass: 'text-success', label: 'Positiv' },
  warning: { box: 'border-warning/25 bg-warning/[0.05]', icon: AlertTriangle, iconClass: 'text-warning', label: 'Achtung' },
  neutral: { box: 'border-border bg-card2/50', icon: Minus, iconClass: 'text-muted', label: 'Datenbasis' },
};

export function InsightList({ insights }: { insights: Insight[] }) {
  if (insights.length === 0) {
    return <p className="text-sm text-muted">Für diesen Zeitraum liegen noch keine Erkenntnisse vor.</p>;
  }
  return (
    <ul className="space-y-2.5">
      {insights.map((insight) => {
        const style = toneStyles[insight.tone] ?? toneStyles.info;
        const Icon = style.icon;
        return (
          <li key={insight.id} className={cn('flex items-start gap-3 rounded-xl border p-3.5', style.box)}>
            <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-card', style.iconClass)}>
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[0.8125rem] font-semibold text-foreground">{insight.title}</p>
                <span className="rounded-md border border-border bg-card px-1.5 py-0.5 text-[0.6rem] font-medium uppercase tracking-wider text-muted">
                  {style.label}
                </span>
              </div>
              <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted">{insight.text}</p>
              <p className="mt-1.5 text-[0.65rem] leading-relaxed text-muted/80">Datenbasis: {insight.basis}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function reportDelta(current: number, previous: number): number {
  if (previous === 0) return current === 0 ? 0 : 100;
  return ((current - previous) / previous) * 100;
}

function ReportView({ report }: { report: StatsReport }) {
  const m = report.metrics;
  const totalModuleMinutes = report.byModule.reduce((sum, mod) => sum + mod.minutes, 0);
  const hasData = m.sessionCount > 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Lernzeit"
          value={formatMinutes(m.focusMinutes)}
          icon={Clock}
          trend={{ value: reportDelta(m.focusMinutes, report.previous.focusMinutes), label: 'zur Vorperiode' }}
          accent="var(--chart-1)"
        />
        <StatCard
          label="Lernsitzungen"
          value={formatNumber(m.sessionCount)}
          icon={Target}
          trend={{ value: reportDelta(m.sessionCount, report.previous.sessionCount), label: 'zur Vorperiode' }}
          accent="var(--chart-2)"
        />
        <StatCard
          label="Aktive Tage"
          value={formatNumber(m.activeDays)}
          icon={CalendarRange}
          trend={{ value: reportDelta(m.activeDays, report.previous.activeDays), label: 'zur Vorperiode' }}
          accent="var(--chart-5)"
        />
        <StatCard
          label="Ø pro Kalendertag"
          value={formatMinutes(m.avgDailyMinutes)}
          icon={CalendarRange}
          hint={`${m.goalsReachedDays} Tage mit Tagesziel`}
          accent="var(--chart-3)"
        />
        <StatCard
          label="Tagesziele erreicht"
          value={`${m.goalsReachedDays} / ${report.daily.length}`}
          icon={Target}
          hint={`${formatPercent(m.goalRatePercent)} der Tage`}
          accent="var(--chart-4)"
        />
        <StatCard
          label="Ø Konzentration"
          value={m.concentrationAvg !== null ? `${formatNumber(m.concentrationAvg, 1)} / 5` : '–'}
          icon={Sparkles}
          hint={`${m.ratedSessions} Bewertungen`}
          accent="var(--chart-6)"
        />
      </div>

      <div className="rounded-xl border border-border bg-card2/50 px-4 py-3 text-xs text-muted">
        <span className="font-medium text-foreground">Vergleichszeitraum:</span>{' '}
        {formatDate(report.previous.from)} – {formatDate(report.previous.to)} · {formatMinutes(report.previous.focusMinutes)} Lernzeit · {report.previous.sessionCount} Sitzungen · {report.previous.activeDays} aktive Tage
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Lernzeit im Berichtszeitraum"
          description={`Tageswerte vom ${formatDate(report.from)} bis ${formatDate(report.to)} in Minuten.`}
        >
          {!hasData ? (
            <EmptyChart message="In diesem Berichtszeitraum wurden noch keine Lernsitzungen abgeschlossen." height={260} />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={report.daily} margin={{ top: 6, right: 8, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id={`ff-report-area-${report.type}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.38} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 5" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={shortDayLabel}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: 'var(--muted)' }}
                  minTickGap={18}
                  interval="preserveStartEnd"
                />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} width={40} />
                <ChartTooltip labelFormatter={longDayLabel} valueFormatter={(value) => `${formatNumber(value, 1)} Min.`} />
                <Area
                  type="monotone"
                  dataKey="minutes"
                  name="Lernzeit"
                  stroke="var(--chart-1)"
                  strokeWidth={2.2}
                  fill={`url(#ff-report-area-${report.type})`}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <Card className="p-5">
          <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Fachverteilung</h3>
          <p className="mt-0.5 text-xs text-muted">Anteil der Lernzeit nach Studienfach.</p>
          {report.byModule.length === 0 ? (
            <p className="mt-6 text-sm text-muted">Keine Lernzeit im Berichtszeitraum.</p>
          ) : (
            <ul className="mt-4 space-y-3.5">
              {report.byModule.slice(0, 8).map((mod) => {
                const pct = totalModuleMinutes > 0 ? (mod.minutes / totalModuleMinutes) * 100 : 0;
                return (
                  <li key={mod.moduleId ?? 'none'}>
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: mod.color }} aria-hidden="true" />
                        <span className="truncate font-medium text-foreground">{mod.name}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-muted">{formatPercent(pct)}</span>
                    </div>
                    <Progress value={pct} indicatorStyle={{ backgroundColor: mod.color }} />
                    <p className="mt-1 text-[0.65rem] text-muted tabular-nums">
                      {formatMinutes(mod.minutes)} · {mod.sessions} {mod.sessions === 1 ? 'Sitzung' : 'Sitzungen'}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <div className="mb-4 flex items-start gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Erkenntnisse aus diesem Zeitraum</h3>
            <p className="mt-0.5 text-xs text-muted">
              Regelbasiert aus deinen echten Daten abgeleitet. Bei zu kleiner Stichprobe weisen wir ausdrücklich darauf hin.
            </p>
          </div>
        </div>
        <InsightList insights={report.insights} />
      </Card>
    </div>
  );
}

export function ReportsTab() {
  const [type, setType] = useState<'weekly' | 'monthly'>('weekly');
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .get<ReportsResponse>('/stats/reports')
      .then((res) => {
        if (active) setData(res);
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
  }, [retry]);

  const report = data ? data[type] : null;

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            options={[
              { value: 'weekly', label: 'Wochenbericht' },
              { value: 'monthly', label: 'Monatsbericht' },
            ]}
            value={type}
            onChange={setType}
            ariaLabel="Berichtsart auswählen"
          />
          {report ? (
            <span className="text-xs text-muted">
              Berichtszeitraum: {formatDate(report.from)} – {formatDate(report.to)}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setRetry((r) => r + 1)} disabled={loading}>
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden="true" />
            Aktualisieren
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!report}
            onClick={() => {
              if (!report) return;
              try {
                exportReportPdf(report);
                toast.success('Bericht als PDF exportiert');
              } catch {
                toast.error('PDF-Export fehlgeschlagen');
              }
            }}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Bericht als PDF
          </Button>
        </div>
      </Card>

      {loading && !data ? (
        <LoadingState label="Berichte werden erstellt …" />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => setRetry((r) => r + 1)} />
      ) : report ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-semibold tracking-[-0.02em]">{report.title}</h2>
              <p className="mt-0.5 text-xs text-muted">
                {report.type === 'weekly' ? 'Aktuelle Woche (Montag bis heute)' : 'Aktueller Kalendermonat (bis heute)'} · Vergleich mit dem gleichen Zeitraum der Vorperiode · erstellt am {formatDateTime(report.generatedAt)}
              </p>
            </div>
            {loading ? <RefreshCw className="h-4 w-4 animate-spin text-muted" aria-hidden="true" /> : null}
          </div>
          {error ? <Alert tone="warning" title="Aktualisierung fehlgeschlagen">{error}</Alert> : null}
          <ReportView report={report} />
        </>
      ) : null}
    </div>
  );
}
