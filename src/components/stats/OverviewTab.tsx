import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Brain,
  CalendarDays,
  Clock,
  Coffee,
  Flame,
  ListTodo,
  Target,
  Timer,
  XCircle,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Progress, ProgressRing } from '@/components/ui/progress';
import { StatCard } from '@/components/ui/stat-card';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import {
  formatDateLong,
  formatDateShort,
  formatMinutes,
  formatNumber,
  formatPercent,
  parseDateKey,
  startOfWeekKey,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  CHART_COLORS,
  ChartCard,
  ChartLegend,
  ChartTooltip,
  EmptyChart,
  longDayLabel,
  shortDayLabel,
} from './shared';
import type { InsightsResponse, StatsOverview } from './types';
import { InsightList } from './ReportsTab';

function GoalRing({
  label,
  value,
  goal,
}: {
  label: string;
  value: number;
  goal: number;
}) {
  const pct = goal > 0 ? (value / goal) * 100 : 0;
  const done = pct >= 100;
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <ProgressRing
        value={pct}
        size={92}
        strokeWidth={8}
        ariaLabel={`${label}: ${formatPercent(Math.min(100, pct))}`}
        indicatorClassName={done ? 'stroke-success' : undefined}
      >
        <div className="text-center">
          <div className="text-[0.95rem] font-semibold tabular-nums leading-none">{Math.round(pct)} %</div>
          <div className="mt-0.5 text-[0.6rem] uppercase tracking-wider text-muted">erreicht</div>
        </div>
      </ProgressRing>
      <div>
        <p className="text-xs font-medium text-foreground">{label}</p>
        <p className="mt-0.5 text-[0.6875rem] text-muted tabular-nums">
          {formatMinutes(value)} von {formatMinutes(goal)}
        </p>
      </div>
    </div>
  );
}

function StackedModuleChart({ data }: { data: StatsOverview }) {
  const { rows, series, labelToFull } = useMemo(() => {
    const top = data.byModule.slice(0, 5);
    const topIndex = new Map(top.map((m, i) => [m.moduleId ?? '__none__', i]));
    const defs = top.map((m, i) => ({
      key: `mod_${m.moduleId ?? 'none'}`,
      name: m.name,
      color: /^#[0-9a-fA-F]{6}$/.test(m.color) ? m.color : CHART_COLORS[i % CHART_COLORS.length],
    }));
    const other = { key: 'other', name: 'Weitere Fächer', color: 'var(--muted)' };
    const allSeries = data.byModule.length > 5 ? [...defs, other] : defs;
    const seriesIndex = new Map(allSeries.map((s, i) => [s.key, i]));
    const weekly = data.range.days > 45;
    const bucketOrder: string[] = [];
    const acc = new Map<string, number[]>();

    const ensureBucket = (key: string) => {
      let arr = acc.get(key);
      if (!arr) {
        arr = new Array(allSeries.length).fill(0);
        acc.set(key, arr);
        bucketOrder.push(key);
      }
      return arr;
    };

    if (!weekly) {
      for (const day of data.daily) ensureBucket(day.date);
    }
    for (const item of data.dailyByModule) {
      const bucket = weekly ? startOfWeekKey(parseDateKey(item.date), 1) : item.date;
      const arr = ensureBucket(bucket);
      const idx = topIndex.get(item.moduleId ?? '__none__');
      const key = idx !== undefined ? `mod_${item.moduleId ?? 'none'}` : 'other';
      const sIdx = seriesIndex.get(key);
      if (sIdx !== undefined) arr[sIdx] = Math.round((arr[sIdx] + item.minutes) * 10) / 10;
    }
    bucketOrder.sort();
    const labelToFull = new Map<string, string>();
    const rows = bucketOrder.map((bucket) => {
      const label = weekly
        ? `Woche ${shortDayLabel(bucket)}${bucket.slice(2, 4)}`
        : shortDayLabel(bucket);
      labelToFull.set(
        label,
        weekly ? `Woche ab ${formatDateLong(parseDateKey(bucket))}` : longDayLabel(bucket),
      );
      const arr = acc.get(bucket) ?? [];
      const row: Record<string, string | number> = { label };
      allSeries.forEach((s, i) => {
        row[s.key] = arr[i] ?? 0;
      });
      return row;
    });
    return { rows, series: allSeries, labelToFull };
  }, [data]);

  if (data.byModule.length === 0) {
    return <EmptyChart message="Sobald du Lernzeit erfasst, siehst du hier, wie sich deine Zeit über die Fächer verteilt." height={280} />;
  }

  return (
    <div>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={rows} margin={{ top: 6, right: 6, left: -14, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 5" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: 'var(--muted)' }}
            minTickGap={18}
            interval="preserveStartEnd"
          />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} width={44} />
          <ChartTooltip
            labelFormatter={(label) => labelToFull.get(label) ?? label}
            valueFormatter={(value) => `${formatNumber(value, 1)} Min.`}
          />
          {series.map((s, idx) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.name}
              stackId="modules"
              fill={s.color}
              radius={idx === series.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
              maxBarSize={38}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
      <ChartLegend items={series.map((s) => ({ name: s.name, color: s.color }))} />
    </div>
  );
}

function ModuleDonut({ data }: { data: StatsOverview }) {
  const { slices, total } = useMemo(() => {
    const totalMinutes = data.byModule.reduce((sum, m) => sum + m.minutes, 0);
    const top = data.byModule.slice(0, 6).map((m, i) => ({
      name: m.name,
      minutes: m.minutes,
      color: /^#[0-9a-fA-F]{6}$/.test(m.color) ? m.color : CHART_COLORS[i % CHART_COLORS.length],
    }));
    const head = data.byModule.slice(0, 6).reduce((sum, m) => sum + m.minutes, 0);
    if (data.byModule.length > 6) {
      top.push({ name: 'Weitere Fächer', minutes: Math.round((totalMinutes - head) * 10) / 10, color: 'var(--muted)' });
    }
    return { slices: top, total: totalMinutes };
  }, [data]);

  if (slices.length === 0 || total <= 0) {
    return <EmptyChart message="Noch keine Lernzeit nach Fach vorhanden." height={240} />;
  }

  return (
    <div className="flex flex-col items-center gap-4 lg:flex-row lg:items-center">
      <div className="relative h-[220px] w-full max-w-[240px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="minutes"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={64}
              outerRadius={94}
              paddingAngle={slices.length > 1 ? 2 : 0}
              stroke="none"
            >
              {slices.map((slice) => (
                <Cell key={slice.name} fill={slice.color} />
              ))}
            </Pie>
            <ChartTooltip
              valueFormatter={(value, name) => {
                const pct = total > 0 ? (value / total) * 100 : 0;
                return `${formatNumber(value, 1)} Min. (${formatPercent(pct, 1)}) · ${name}`;
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[1.05rem] font-semibold tabular-nums leading-none">{formatMinutes(total)}</span>
          <span className="mt-1 text-[0.65rem] uppercase tracking-wider text-muted">Gesamt</span>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2">
        {slices.map((slice) => {
          const pct = total > 0 ? (slice.minutes / total) * 100 : 0;
          return (
            <li key={slice.name} className="flex items-center gap-2.5 text-xs">
              <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: slice.color }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-foreground/90">{slice.name}</span>
              <span className="shrink-0 tabular-nums text-muted">{formatPercent(pct)}</span>
              <span className="w-20 shrink-0 text-right tabular-nums font-medium text-foreground/90">{formatMinutes(slice.minutes)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function OverviewTab({ data, insights }: { data: StatsOverview; insights?: InsightsResponse | null }) {
  const m = data.metrics;
  const g = data.goalProgress;
  const goals = data.goals;
  const noSessions = m.sessionCount === 0 && m.plannedMinutes === 0;
  const targetByModule = useMemo(
    () => new Map(data.filters.modules.map((mod) => [mod.id, mod.targetMinutes])),
    [data.filters.modules],
  );

  const areaChart = (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={data.daily} margin={{ top: 6, right: 8, left: -10, bottom: 0 }}>
        <defs>
          <linearGradient id="ff-area-minutes" x1="0" y1="0" x2="0" y2="1">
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
          minTickGap={22}
          interval="preserveStartEnd"
        />
        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} width={42} />
        <ChartTooltip
          labelFormatter={(label) => longDayLabel(label)}
          valueFormatter={(value) => `${formatNumber(value, 1)} Min.`}
        />
        <Area
          type="monotone"
          dataKey="minutes"
          name="Lernzeit"
          stroke="var(--chart-1)"
          strokeWidth={2.2}
          fill="url(#ff-area-minutes)"
          dot={false}
          activeDot={{ r: 4.5, strokeWidth: 2, stroke: 'var(--card)' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );

  const maxPlanActual = Math.max(m.plannedMinutes, m.focusMinutes, 1);
  const planCoverage = m.plannedMinutes > 0 ? (m.focusMinutes / m.plannedMinutes) * 100 : null;

  return (
    <div className="space-y-4">
      {noSessions ? (
        <Alert tone="info" title="Noch keine Daten in diesem Zeitraum">
          Wähle einen anderen Zeitraum oder starte deine erste Lernsitzung. Alle Auswertungen entstehen ausschließlich aus deinen tatsächlich abgeschlossenen Sitzungen und geplanten Kalenderblöcken.
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Lernzeit im Zeitraum"
          value={formatMinutes(m.focusMinutes)}
          icon={Clock}
          hint={`${formatNumber(m.focusMinutes / 60, 1)} Std. · ${m.sessionCount} Sitzungen`}
          accent="var(--chart-1)"
        />
        <StatCard
          label="Ø pro Kalendertag"
          value={formatMinutes(m.avgDailyMinutes)}
          icon={CalendarDays}
          hint={`${m.activeDays} aktive von ${data.range.days} Tagen`}
          accent="var(--chart-5)"
        />
        <StatCard
          label="Ø Sitzungsdauer"
          value={formatMinutes(m.avgSessionMinutes)}
          icon={Timer}
          hint={`Längste: ${formatMinutes(m.longestSessionMinutes)}`}
          accent="var(--chart-3)"
        />
        <StatCard
          label="Lern-Streak"
          value={`${data.totals.currentStreak} ${data.totals.currentStreak === 1 ? 'Tag' : 'Tage'}`}
          icon={Flame}
          hint={`Längster: ${data.totals.longestStreak} Tage`}
          accent="var(--chart-4)"
        />
        <StatCard
          label="Tagesziele erreicht"
          value={`${m.goalsReachedDays} / ${data.range.days}`}
          icon={Target}
          hint={`${formatPercent(m.goalRatePercent)} der Tage`}
          accent="var(--chart-2)"
        />
        <StatCard
          label="Ø Konzentration"
          value={m.concentrationAvg !== null ? `${formatNumber(m.concentrationAvg, 1)} / 5` : '–'}
          icon={Brain}
          hint={m.ratedSessions > 0 ? `${m.ratedSessions} Bewertungen` : 'Noch keine Bewertungen'}
          accent="var(--chart-6)"
        />
      </div>

      {insights && insights.insights.length > 0 ? (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Persönliche Erkenntnisse</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Regelbasiert aus deinen echten Daten im gewählten Zeitraum. Bei zu kleiner Stichprobe weisen wir ausdrücklich darauf hin.
              </p>
            </div>
            <span className="rounded-full border border-border bg-card2 px-2.5 py-1 text-[0.65rem] font-medium text-muted">
              {data.range.from === data.range.to ? formatDateLong(parseDateKey(data.range.from)) : `${formatDateShort(parseDateKey(data.range.from))} – ${formatDateShort(parseDateKey(data.range.to))}`}
            </span>
          </div>
          <InsightList insights={insights.insights} />
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border lg:grid-cols-4">
        {[
          { label: 'Pausenzeit', value: formatMinutes(Math.round(m.totalBreakSeconds / 60)), hint: 'Pausen zählen nie als Lernzeit' },
          { label: 'Ablenkungen', value: formatNumber(m.distractions), hint: 'in Sitzungen markiert' },
          { label: 'Abgebrochene Sitzungen', value: formatNumber(m.cancelledSessions), hint: 'nicht in der Lernzeit enthalten' },
          { label: 'Geplante Lernzeit', value: formatMinutes(m.plannedMinutes), hint: `${formatMinutes(m.focusMinutes)} tatsächlich gelernt` },
        ].map((item) => (
          <div key={item.label} className="bg-card px-4 py-3.5">
            <p className="text-[0.6875rem] font-medium text-muted">{item.label}</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-foreground">{item.value}</p>
            <p className="mt-0.5 text-[0.65rem] text-muted">{item.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Lernzeitverlauf"
          description="Täglich gelernte Zeit in Minuten – nur abgeschlossene Fokusphasen."
        >
          {m.sessionCount === 0 ? (
            <EmptyChart message="Noch keine Lernzeit im Zeitraum. Sobald du eine Sitzung abschließt, erscheint hier dein Verlauf." height={280} />
          ) : (
            areaChart
          )}
        </ChartCard>

        <Card className="flex min-w-0 flex-col p-5">
          <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Lernziele</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            Fortschritt heute, diese Woche und diesen Monat – unabhängig vom gewählten Zeitraum.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <GoalRing label="Heute" value={g.todayMinutes} goal={goals.dailyMinutes} />
            <GoalRing label="Diese Woche" value={g.weekMinutes} goal={goals.weeklyMinutes} />
            <GoalRing label="Dieser Monat" value={g.monthMinutes} goal={goals.monthlyMinutes} />
          </div>
          <div className="mt-5 border-t border-border pt-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-foreground">Geplant vs. tatsächlich</h4>
              <span className="text-xs tabular-nums text-muted">
                {planCoverage !== null ? `${formatPercent(planCoverage)} des Plans` : 'Kein Plan im Zeitraum'}
              </span>
            </div>
            <div className="mt-3 space-y-2.5">
              <div>
                <div className="mb-1 flex items-center justify-between text-[0.6875rem] text-muted">
                  <span>Geplante Lernblöcke</span>
                  <span className="tabular-nums text-foreground/90">{formatMinutes(m.plannedMinutes)}</span>
                </div>
                <Progress value={m.plannedMinutes} max={maxPlanActual} indicatorClassName="bg-[var(--chart-3)]" />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between text-[0.6875rem] text-muted">
                  <span>Tatsächlich gelernt</span>
                  <span className="tabular-nums text-foreground/90">{formatMinutes(m.focusMinutes)}</span>
                </div>
                <Progress value={m.focusMinutes} max={maxPlanActual} />
              </div>
            </div>
            {m.plannedMinutes === 0 ? (
              <p className="mt-2.5 text-[0.6875rem] leading-relaxed text-muted">
                Plane Lernblöcke im Lernplaner oder Kalender, um hier den direkten Vergleich zu sehen.
              </p>
            ) : null}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Lernzeit nach Studienfach"
          description={
            data.range.days > 45
              ? 'Gestapelte Wochenwerte in Minuten – die fünf stärksten Fächer plus weitere.'
              : 'Gestapelte Tageswerte in Minuten – die fünf stärksten Fächer plus weitere.'
          }
        >
          <StackedModuleChart data={data} />
        </ChartCard>
        <ChartCard title="Verteilung nach Fach" description="Anteil der Lernzeit im ausgewählten Zeitraum.">
          <ModuleDonut data={data} />
        </ChartCard>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
          <div>
            <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Fachvergleich</h3>
            <p className="mt-0.5 text-xs text-muted">Lernzeit, Sitzungen, Konzentration und Fortschritt gegenüber dem Lernzeitziel.</p>
          </div>
          <span className="text-xs text-muted">{data.byModule.length} {data.byModule.length === 1 ? 'Fach' : 'Fächer'}</span>
        </div>
        {data.byModule.length === 0 ? (
          <div className="p-5">
            <EmptyState
              compact
              icon={ListTodo}
              title="Keine Fächer mit Lernzeit"
              description="Ordne Sitzungen im Fokus-Timer einem Studienfach zu, um hier den Vergleich zu sehen."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[0.6875rem] uppercase tracking-wider text-muted">
                  <th className="px-5 py-3 font-medium">Studienfach</th>
                  <th className="px-4 py-3 text-right font-medium">Lernzeit</th>
                  <th className="px-4 py-3 text-right font-medium">Anteil</th>
                  <th className="px-4 py-3 text-right font-medium">Sitzungen</th>
                  <th className="px-4 py-3 text-right font-medium">Ø Konzentration</th>
                  <th className="px-5 py-3 font-medium">Lernzeitziel</th>
                </tr>
              </thead>
              <tbody>
                {data.byModule.map((mod) => {
                  const share = m.focusMinutes > 0 ? (mod.minutes / m.focusMinutes) * 100 : 0;
                  const target = mod.moduleId ? targetByModule.get(mod.moduleId) ?? 0 : 0;
                  const targetPct = target > 0 ? (mod.minutes / target) * 100 : null;
                  return (
                    <tr key={mod.moduleId ?? 'none'} className="border-b border-border/60 last:border-0 hover:bg-hover/30">
                      <td className="px-5 py-3">
                        <span className="flex items-center gap-2.5">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: mod.color }} aria-hidden="true" />
                          <span className="font-medium text-foreground">{mod.name}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-foreground">{formatMinutes(mod.minutes)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">{formatPercent(share, 1)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">{mod.sessions}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">
                        {mod.concentrationAvg !== null ? `${formatNumber(mod.concentrationAvg, 1)} / 5` : '–'}
                      </td>
                      <td className="px-5 py-3">
                        {targetPct !== null ? (
                          <div className="flex min-w-[140px] items-center gap-2.5">
                            <Progress
                              value={Math.min(100, targetPct)}
                              className="flex-1"
                              indicatorClassName={targetPct >= 100 ? 'bg-success' : undefined}
                            />
                            <span className="w-12 shrink-0 text-right text-xs tabular-nums text-muted">{Math.round(targetPct)} %</span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted">Kein Ziel hinterlegt</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        {[
          {
            key: 'topics',
            title: 'Lernzeit nach Thema',
            description: 'Welche Unterthemen du wie lange bearbeitet hast.',
            rows: data.byTopic.slice(0, 8).map((t) => ({ name: t.name, minutes: t.minutes, sessions: t.sessions })),
            empty: 'Noch keine Lernzeit mit Unterthema erfasst. Wähle beim Start einer Sitzung ein Thema aus, um diese Auswertung zu füllen.',
          },
          {
            key: 'tasks',
            title: 'Lernzeit nach Aufgabe',
            description: 'Wie viel Fokuszeit in konkrete Aufgaben geflossen ist.',
            rows: data.byTask.slice(0, 8).map((t) => ({ name: t.title, minutes: t.minutes, sessions: t.sessions })),
            empty: 'Noch keine Lernzeit mit Aufgabe erfasst. Starte eine Aufgabe direkt über „Timer starten“ in der Aufgabenverwaltung.',
          },
        ].map((section) => {
          const maxMinutes = Math.max(1, ...section.rows.map((r) => r.minutes));
          return (
            <Card key={section.key} className="p-5">
              <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">{section.title}</h3>
              <p className="mt-0.5 text-xs text-muted">{section.description}</p>
              {section.rows.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-border bg-card2/40 px-4 py-5 text-xs leading-relaxed text-muted">
                  {section.empty}
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {section.rows.map((row) => (
                    <li key={row.name}>
                      <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                        <span className="min-w-0 truncate font-medium text-foreground" title={row.name}>{row.name}</span>
                        <span className="shrink-0 tabular-nums text-muted">
                          {formatMinutes(row.minutes)} · {row.sessions} {row.sessions === 1 ? 'Sitzung' : 'Sitzungen'}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-hover">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(3, (row.minutes / maxMinutes) * 100)}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-card2 text-success">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs text-muted">Gesamte Lernzeit (all-time)</p>
            <p className="text-sm font-semibold tabular-nums">{formatMinutes(data.totals.totalFocusMinutes)}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-card2 text-warning">
            <Coffee className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs text-muted">Gesamte Sitzungen / aktive Tage</p>
            <p className="text-sm font-semibold tabular-nums">
              {data.totals.totalSessions} / {data.totals.activeDays}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-card2 text-danger">
            <XCircle className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs text-muted">Erreichte Tagesziele (all-time)</p>
            <p className="text-sm font-semibold tabular-nums">{data.totals.goalsReached}</p>
          </div>
        </div>
      </div>

      {m.cancelledSessions > 0 ? (
        <p className={cn('flex items-center gap-1.5 text-[0.6875rem] text-muted')}>
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          Abgebrochene Sitzungen werden separat gezählt und fließen nicht in die Lernzeit ein.
        </p>
      ) : null}
    </div>
  );
}
