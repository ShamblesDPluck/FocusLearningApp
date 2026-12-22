import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Brain, CalendarDays, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { api, extractErrorMessage } from '@/lib/api';
import {
  WEEKDAYS_SHORT_DE,
  addDays,
  addDaysKey,
  dateKey,
  formatDateLong,
  formatMinutes,
  formatNumber,
  formatTime,
  parseDateKey,
  startOfWeek,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  CHART_COLORS,
  ChartCard,
  ChartLegend,
  ChartTooltip,
  EmptyChart,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
  longDayLabel,
  modeLabel,
  shortDayLabel,
  useHoverTip,
} from './shared';
import type { DailyStat, StatsOverview, TimelineResponse } from './types';

/* -------------------------------------------------------------------------- */
/* Kalender-Heatmap (GitHub-Stil)                                             */
/* -------------------------------------------------------------------------- */

function CalendarHeatmap({ daily, from, to, dailyGoal }: { daily: DailyStat[]; from: string; to: string; dailyGoal: number }) {
  const { bind, node } = useHoverTip();
  const dailyMap = useMemo(() => new Map(daily.map((d) => [d.date, d])), [daily]);
  const maxMinutes = useMemo(() => daily.reduce((max, d) => Math.max(max, d.minutes), 0), [daily]);
  const base = Math.max(dailyGoal, maxMinutes * 0.75, 1);

  const weeks = useMemo(() => {
    const start = startOfWeek(parseDateKey(from), 1);
    const end = parseDateKey(to);
    const result: Date[][] = [];
    let cursor = new Date(start);
    let guard = 0;
    while (cursor <= end && guard < 120) {
      guard += 1;
      const week: Date[] = [];
      for (let i = 0; i < 7; i += 1) week.push(addDays(cursor, i));
      result.push(week);
      cursor = addDays(cursor, 7);
    }
    return result;
  }, [from, to]);

  const levelFor = (minutes: number): number => {
    if (minutes <= 0) return 0;
    const ratio = minutes / base;
    if (ratio <= 0.25) return 1;
    if (ratio <= 0.5) return 2;
    if (ratio <= 0.75) return 3;
    return 4;
  };

  const cellColor = (minutes: number): string => {
    const level = levelFor(minutes);
    if (level === 0) return 'var(--card-2)';
    return `color-mix(in srgb, var(--primary) ${18 + level * 19}%, var(--card-2))`;
  };

  const activeDays = daily.filter((d) => d.minutes > 0).length;

  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div className="min-w-max">
          <div className="mb-1.5 flex gap-[3px] pl-[31px]">
            {weeks.map((week, index) => {
              const inRange = week.find((d) => {
                const key = dateKey(d);
                return key >= from && key <= to;
              });
              const firstOfMonth = inRange && (inRange.getDate() === 1 || index === 0);
              return (
                <div key={index} className="relative h-4 w-[13px] shrink-0">
                  {firstOfMonth ? (
                    <span className="absolute left-0 top-0 whitespace-nowrap text-[10px] leading-none text-muted">
                      {inRange!.toLocaleDateString('de-DE', { month: 'short' })}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="flex gap-[3px]">
            <div className="grid w-7 shrink-0 grid-rows-7 gap-[3px] pr-1 text-[10px] leading-[13px] text-muted">
              {['Mo', '', 'Mi', '', 'Fr', '', 'So'].map((label, i) => (
                <span key={i} className="h-[13px] leading-[13px]">{label}</span>
              ))}
            </div>
            {weeks.map((week, wi) => (
              <div key={wi} className="grid shrink-0 grid-rows-7 gap-[3px]">
                {week.map((day) => {
                  const key = dateKey(day);
                  if (key < from || key > to) {
                    return <span key={key} className="h-[13px] w-[13px]" aria-hidden="true" />;
                  }
                  const stat = dailyMap.get(key);
                  const minutes = stat?.minutes ?? 0;
                  const text = `${formatDateLong(day)}: ${formatMinutes(minutes)}${stat?.sessions ? ` · ${stat.sessions} ${stat.sessions === 1 ? 'Sitzung' : 'Sitzungen'}` : ''}${stat?.concentrationAvg != null ? ` · Ø Konzentration ${formatNumber(stat.concentrationAvg, 1)}/5` : ''}`;
                  return (
                    <span
                      key={key}
                      className="h-[13px] w-[13px] rounded-[3px] border border-border/50 transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                      style={{ backgroundColor: cellColor(minutes) }}
                      role="img"
                      aria-label={text}
                      tabIndex={0}
                      {...bind(text)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[0.6875rem] text-muted">
        <span>
          {activeDays} {activeDays === 1 ? 'Tag' : 'Tage'} mit Lernzeit · dunkler = mehr Minuten (Skala am Tagesziel orientiert)
        </span>
        <span className="flex items-center gap-1.5">
          Weniger
          {[0, 1, 2, 3, 4].map((level) => (
            <span
              key={level}
              className="h-[11px] w-[11px] rounded-[3px] border border-border/50"
              style={{
                backgroundColor: level === 0 ? 'var(--card-2)' : `color-mix(in srgb, var(--primary) ${18 + level * 19}%, var(--card-2))`,
              }}
              aria-hidden="true"
            />
          ))}
          Mehr
        </span>
      </div>
      {node}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Stunden-Heatmap (Wochentag × Uhrzeit)                                      */
/* -------------------------------------------------------------------------- */

function WeekdayHourHeatmap({ data }: { data: StatsOverview }) {
  const { bind, node } = useHoverTip();
  const map = useMemo(() => {
    const m = new Map<string, number>();
    for (const item of data.weekdayHours) m.set(`${item.weekday}:${item.hour}`, item.minutes);
    return m;
  }, [data.weekdayHours]);
  const max = useMemo(() => data.weekdayHours.reduce((mx, item) => Math.max(mx, item.minutes), 0), [data.weekdayHours]);
  const hasData = max > 0;

  const cellStyle = (minutes: number) => {
    if (minutes <= 0 || max <= 0) return { backgroundColor: 'var(--card-2)' };
    const level = Math.min(4, Math.max(1, Math.ceil((minutes / max) * 4)));
    return { backgroundColor: `color-mix(in srgb, var(--primary) ${15 + level * 20}%, var(--card-2))` };
  };

  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[720px]">
          <div className="grid grid-cols-[34px_repeat(24,minmax(16px,1fr))] gap-1">
            <span aria-hidden="true" />
            {Array.from({ length: 24 }, (_, hour) => (
              <span key={hour} className="text-center text-[10px] leading-none text-muted">
                {hour % 3 === 0 ? hour : ''}
              </span>
            ))}
            {WEEKDAY_SHORT.map((dayLabel, dayIdx) => {
              const weekday = dayIdx + 1;
              return (
                <div key={weekday} className="contents">
                  <span className="flex h-6 items-center text-[11px] font-medium text-muted">{dayLabel}</span>
                  {Array.from({ length: 24 }, (_, hour) => {
                    const minutes = map.get(`${weekday}:${hour}`) ?? 0;
                    const text = `${WEEKDAY_LONG[dayIdx]}, ${String(hour).padStart(2, '0')}:00–${String((hour + 1) % 24).padStart(2, '0')}:00 Uhr: ${formatNumber(minutes, 1)} Min.`;
                    return (
                      <span
                        key={hour}
                        className="h-6 rounded-[4px] border border-border/40 transition-transform hover:scale-[1.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                        style={cellStyle(minutes)}
                          role="img"
                        aria-label={text}
                        tabIndex={0}
                        {...bind(text)}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[0.6875rem] text-muted">
        <span>Uhrzeit bezeichnet die Stunde, in der eine Sitzung begonnen hat. Ganze Sitzungszeit zählt zur Startstunde.</span>
        {hasData ? (
          <span className="flex items-center gap-1.5">
            Weniger
            {[0, 1, 2, 3, 4].map((level) => (
              <span
                key={level}
                className="h-[11px] w-[11px] rounded-[3px] border border-border/50"
                style={{
                  backgroundColor: level === 0 ? 'var(--card-2)' : `color-mix(in srgb, var(--primary) ${15 + level * 20}%, var(--card-2))`,
                }}
                aria-hidden="true"
              />
            ))}
            Mehr
          </span>
        ) : null}
      </div>
      {node}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Tageszeitstrahl                                                            */
/* -------------------------------------------------------------------------- */

function DayTimeline({ moduleId }: { moduleId: string }) {
  const { bind, node } = useHoverTip();
  const [date, setDate] = useState(() => dateKey());
  const [data, setData] = useState<TimelineResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .get<TimelineResponse>('/stats/timeline', { date, moduleId: moduleId || undefined })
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
  }, [date, moduleId]);

  const shiftDate = (days: number) => setDate((prev) => addDaysKey(prev || dateKey(), days));

  const blocks = useMemo(() => {
    if (!data) return [];
    return data.sessions
      .map((session) => {
        const start = new Date(session.startAt);
        const end = new Date(session.endAt);
        const startMin = start.getHours() * 60 + start.getMinutes() + start.getSeconds() / 60;
        let endMin = end.getHours() * 60 + end.getMinutes() + end.getSeconds() / 60;
        if (dateKey(end) !== dateKey(start) || endMin <= startMin) {
          endMin = Math.min(1440, startMin + Math.max(1, (session.focusSeconds + session.breakSeconds) / 60));
        }
        return { session, startMin: Math.max(0, Math.min(1440, startMin)), endMin: Math.max(0, Math.min(1440, endMin)) };
      })
      .filter((b) => b.endMin > b.startMin);
  }, [data]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="icon-sm" onClick={() => shiftDate(-1)} aria-label="Vorheriger Tag">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value || dateKey())}
          className="h-8 w-[150px] text-xs"
          aria-label="Datum für den Tageszeitstrahl"
        />
        <Button variant="secondary" size="icon-sm" onClick={() => shiftDate(1)} aria-label="Nächster Tag">
          <ChevronRight className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setDate(dateKey())}>
          Heute
        </Button>
        {data && !loading ? (
          <span className="ml-auto text-xs text-muted tabular-nums">
            {formatDateLong(parseDateKey(date))} · {formatMinutes(data.totalFocusSeconds / 60)} Fokus · {formatMinutes(data.breaksSeconds / 60)} Pausen
          </span>
        ) : null}
      </div>

      {loading ? (
        <LoadingState label="Tageszeitstrahl wird geladen …" className="py-8" />
      ) : error ? (
        <ErrorState message={error} />
      ) : !data || data.sessions.length === 0 ? (
        <EmptyState
          compact
          icon={CalendarDays}
          title="Keine Lernsitzungen an diesem Tag"
          description="Wähle ein anderes Datum oder starte eine neue Fokussitzung, um deinen Tagesablauf zu sehen."
        />
      ) : (
        <>
          <div className="rounded-xl border border-border bg-card2/60 px-3 pb-2 pt-5">
            <div className="relative h-16">
              <div className="absolute inset-0 overflow-hidden rounded-lg border border-border/70 bg-card">
                {Array.from({ length: 25 }, (_, hour) => (
                  <span
                    key={hour}
                    className={cn('absolute top-0 h-full border-l', hour % 3 === 0 ? 'border-border' : 'border-border/40')}
                    style={{ left: `${(hour / 24) * 100}%` }}
                    aria-hidden="true"
                  />
                ))}
                {blocks.map(({ session, startMin, endMin }) => {
                  const left = (startMin / 1440) * 100;
                  const width = ((endMin - startMin) / 1440) * 100;
                  const text = `${formatTime(session.startAt)}–${formatTime(session.endAt)} · ${session.moduleName ?? 'Ohne Fach'}${session.taskTitle ? ` · ${session.taskTitle}` : ''} · ${formatMinutes(session.focusSeconds / 60)} Fokus${session.breakSeconds > 0 ? `, ${formatMinutes(session.breakSeconds / 60)} Pausen` : ''} · ${modeLabel(session.mode)}`;
                  return (
                    <div
                      key={session.id}
                      className="absolute bottom-2 top-2 z-10 cursor-default rounded-md border border-white/10 shadow-sm transition-[filter] hover:brightness-110"
                      style={{
                        left: `${left}%`,
                        width: `max(${width}%, 4px)`,
                        backgroundColor: session.color,
                      }}
                      role="img"
                      aria-label={text}
                      tabIndex={0}
                      {...bind(text)}
                    >
                      {width > 7 ? (
                        <span className="block truncate px-1.5 pt-1 text-[0.625rem] font-medium leading-tight text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]">
                          {session.moduleName ?? 'Lernen'}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="relative mt-2 h-4">
              {Array.from({ length: 9 }, (_, i) => i * 3).map((hour) => (
                <span
                  key={hour}
                  className="absolute -translate-x-1/2 text-[10px] tabular-nums text-muted first:translate-x-0 last:-translate-x-full"
                  style={{ left: `${(hour / 24) * 100}%` }}
                >
                  {String(hour).padStart(2, '0')}:00
                </span>
              ))}
            </div>
          </div>

          <ul className="mt-4 space-y-2">
            {data.sessions.map((session) => (
              <li key={session.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border/70 bg-card2/40 px-3 py-2.5 text-xs">
                <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: session.color }} aria-hidden="true" />
                <span className="w-[92px] shrink-0 font-medium tabular-nums text-foreground">
                  {formatTime(session.startAt)}–{formatTime(session.endAt)}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                  {session.moduleName ?? 'Ohne Fach'}
                  {session.taskTitle ? <span className="font-normal text-muted"> · {session.taskTitle}</span> : null}
                </span>
                <span className="shrink-0 tabular-nums text-muted">{formatMinutes(session.focusSeconds / 60)} Fokus</span>
                <span className="shrink-0 rounded-md border border-border bg-card px-1.5 py-0.5 text-[0.65rem] text-muted">{modeLabel(session.mode)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {node}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Verlauf-Tab                                                                */
/* -------------------------------------------------------------------------- */

export function HistoryTab({ data, moduleId = '' }: { data: StatsOverview; moduleId?: string }) {
  const methods = data.byMethod.map((m, i) => ({
    ...m,
    shortMethod: m.method.length > 22 ? `${m.method.slice(0, 21)}…` : m.method,
    color: CHART_COLORS[i % CHART_COLORS.length],
  }));
  const buckets = data.durationBuckets.map((b) => ({
    ...b,
    avg: b.avgConcentration ?? 0,
  }));
  const ratedTotal = data.metrics.ratedSessions;

  return (
    <div className="space-y-4">
      <ChartCard
        title="Kalender-Heatmap"
        description="Jeder Tag im gewählten Zeitraum. Die Intensität zeigt die Lernzeit im Verhältnis zu deinem Tagesziel."
      >
        <CalendarHeatmap daily={data.daily} from={data.range.from} to={data.range.to} dailyGoal={data.goals.dailyMinutes} />
      </ChartCard>

      <ChartCard
        title="Stunden-Heatmap"
        description="Wochentag und Tageszeit: Wann lernst du am meisten?"
      >
        <WeekdayHourHeatmap data={data} />
      </ChartCard>

      <ChartCard
        title="Tageszeitstrahl"
        description="Deine Lernblöcke eines Tages auf einer 24-Stunden-Achse – Farbe entspricht dem Studienfach."
      >
        <DayTimeline moduleId={moduleId} />
      </ChartCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Lernzeit nach Lernmethode"
          description="Welche Lernmethoden du wie lange nutzt."
        >
          {methods.length === 0 ? (
            <EmptyChart message="Noch keine Lernmethoden erfasst. Wähle beim Start einer Sitzung eine Lernmethode aus." height={240} />
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(200, methods.length * 42 + 50)}>
              <BarChart data={methods} layout="vertical" margin={{ top: 4, right: 18, left: 4, bottom: 0 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 5" horizontal={false} />
                <XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis
                  type="category"
                  dataKey="shortMethod"
                  width={150}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: 'var(--text)' }}
                />
                <ChartTooltip valueFormatter={(value) => `${formatNumber(value, 1)} Min.`} />
                <Bar dataKey="minutes" name="Lernzeit" radius={[0, 5, 5, 0]} maxBarSize={24}>
                  {methods.map((item) => (
                    <Cell key={item.method} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Fokus nach Sitzungsdauer"
          description="Durchschnittliche Konzentrationsbewertung (1–5) je Sitzungslänge – nur bewertete Sitzungen."
        >
          {ratedTotal < 1 ? (
            <EmptyChart message="Bewerte abgeschlossene Sitzungen im Auswertungsdialog, um hier den Zusammenhang zwischen Dauer und Fokus zu sehen." height={240} />
          ) : (
            <ResponsiveContainer width="100%" height={276}>
              <BarChart data={buckets} layout="vertical" margin={{ top: 4, right: 26, left: 4, bottom: 0 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 5" horizontal={false} />
                <XAxis type="number" domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={112}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: 'var(--text)' }}
                />
                <ChartTooltip
                  valueFormatter={(value, name) => `${formatNumber(value, 2)} / 5 (${name ?? 'Konzentration'})`}
                  hideLabel={false}
                />
                <Bar dataKey="avg" name="Ø Konzentration" radius={[0, 5, 5, 0]} maxBarSize={22} fill="var(--chart-2)" />
              </BarChart>
            </ResponsiveContainer>
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[0.6875rem] text-muted">
            <span>Sitzungen je Bucket: {buckets.map((b) => `${b.label.replace(/ Min\./, '')}: ${b.sessions}`).join(' · ')}</span>
            <span>{ratedTotal} bewertete Sitzungen gesamt</span>
          </div>
        </ChartCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Lernzeit nach Timer-Modus" description="Verteilung deiner Fokuszeit auf die Timer-Modi.">
          {data.byMode.length === 0 ? (
            <EmptyChart message="Noch keine Sitzungen im Zeitraum." height={200} />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={210}>
                <BarChart data={data.byMode.map((m) => ({ ...m, label: modeLabel(m.mode) }))} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} width={44} />
                  <ChartTooltip valueFormatter={(value) => `${formatNumber(value, 1)} Min.`} />
                  <Bar dataKey="minutes" name="Lernzeit" radius={[5, 5, 0, 0]} maxBarSize={44}>
                    {data.byMode.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <ChartLegend items={data.byMode.map((m, i) => ({ name: modeLabel(m.mode), color: CHART_COLORS[i % CHART_COLORS.length], value: formatMinutes(m.minutes) }))} />
            </>
          )}
        </ChartCard>

        <ChartCard title="Sitzungsdauer im Überblick" description="Anzahl und Lernzeit der Sitzungen nach Dauer.">
          <div className="space-y-3">
            {buckets.map((bucket) => {
              const maxSessions = Math.max(1, ...buckets.map((b) => b.sessions));
              return (
                <div key={bucket.id}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-foreground">{bucket.label}</span>
                    <span className="tabular-nums text-muted">
                      {bucket.sessions} {bucket.sessions === 1 ? 'Sitzung' : 'Sitzungen'} · {formatMinutes(bucket.minutes)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-hover">
                    <div
                      className="h-full rounded-full bg-[var(--chart-5)]"
                      style={{ width: `${(bucket.sessions / maxSessions) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
            <p className="flex items-center gap-1.5 pt-1 text-[0.6875rem] text-muted">
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              Kurze Sitzungen unter 15 Minuten zählen mit, werden aber nur bei Bewertung für Fokus-Insights genutzt.
            </p>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
