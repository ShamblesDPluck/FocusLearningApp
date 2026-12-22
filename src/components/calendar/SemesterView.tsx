import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarRange, ChevronRight, Flag, GraduationCap, Layers, TrendingUp } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CalendarData, DisplayItem, SemesterInfo } from './types';
import {
  DISPLAY_TYPE_META,
  addDaysDate,
  buildComparisonBuckets,
  buildDisplayItems,
  buildMonthGrid,
  dayKeyOf,
  formatShortDate,
  monthGridItems,
  parseDayKey,
  startOfLocalDay,
} from './utils';

interface SemesterViewProps {
  semesters: SemesterInfo[];
  selectedSemesterId: string | null;
  onSelectSemester: (id: string) => void;
  data: CalendarData | null;
  loading: boolean;
  onOpenMonth: (date: Date) => void;
}

const WEEKDAY_INITIALS = ['M', 'D', 'M', 'D', 'F', 'S', 'S'];

export function SemesterView({
  semesters,
  selectedSemesterId,
  onSelectSemester,
  data,
  loading,
  onOpenMonth,
}: SemesterViewProps) {
  const navigate = useNavigate();
  const semester = semesters.find((entry) => entry.id === selectedSemesterId) ?? semesters[0] ?? null;

  const displayItems = useMemo<DisplayItem[]>(() => (data ? buildDisplayItems(data) : []), [data]);

  const months = useMemo(() => {
    if (!semester) return [];
    const start = parseDayKey(semester.startDate);
    const end = parseDayKey(semester.endDate);
    const result: { key: string; year: number; month: number; first: Date; grid: Date[] }[] = [];
    let cursor = new Date(start.getFullYear(), start.getMonth(), 1, 0, 0, 0, 0);
    const last = new Date(end.getFullYear(), end.getMonth(), 1, 0, 0, 0, 0);
    let guard = 0;
    while (cursor.getTime() <= last.getTime() && guard < 36) {
      const year = cursor.getFullYear();
      const month = cursor.getMonth();
      result.push({
        key: `${year}-${month}`,
        year,
        month,
        first: new Date(year, month, 1, 0, 0, 0, 0),
        grid: buildMonthGrid(year, month),
      });
      cursor = new Date(year, month + 1, 1, 0, 0, 0, 0);
      guard += 1;
    }
    return result;
  }, [semester]);

  const progress = useMemo(() => {
    if (!semester) return { totalWeeks: 0, passedWeeks: 0, percent: 0, status: '—' as string };
    const start = startOfLocalDay(parseDayKey(semester.startDate));
    const end = startOfLocalDay(parseDayKey(semester.endDate));
    const today = startOfLocalDay(new Date());
    const dayMs = 86_400_000;
    const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / dayMs) + 1);
    const passedDays = Math.min(totalDays, Math.max(0, Math.round((today.getTime() - start.getTime()) / dayMs) + 1));
    const totalWeeks = Math.max(1, Math.ceil(totalDays / 7));
    const passedWeeks = Math.min(totalWeeks, Math.max(0, Math.ceil(passedDays / 7)));
    let status = `Woche ${passedWeeks || 1} von ${totalWeeks}`;
    if (today.getTime() < start.getTime()) status = 'Noch nicht begonnen';
    else if (today.getTime() > end.getTime()) status = 'Abgeschlossen';
    return { totalWeeks, passedWeeks, percent: Math.round((passedDays / totalDays) * 100), status };
  }, [semester]);

  const totals = useMemo(() => {
    if (!semester || !data) return { planned: 0, actual: 0 };
    const from = parseDayKey(semester.startDate);
    const to = parseDayKey(semester.endDate);
    to.setHours(23, 59, 59, 999);
    const comp = buildComparisonBuckets(data, from, to, 'semester', '');
    return { planned: comp.plannedTotal, actual: comp.actualTotal };
  }, [semester, data]);

  const monthMarkerData = useMemo(() => {
    const map = new Map<string, { color: string; types: string[] }>();
    if (!semester) return map;
    const semesterStart = parseDayKey(semester.startDate).getTime();
    const semesterEnd = parseDayKey(semester.endDate).getTime() + 86_400_000;
    for (const month of months) {
      const gridItems = monthGridItems(displayItems, month.grid);
      for (const day of month.grid) {
        if (day.getMonth() !== month.month) continue;
        const key = dayKeyOf(day);
        const list = gridItems.get(key) ?? [];
        const relevant = list.filter((item) => item.startMs < semesterEnd && item.endMs > semesterStart);
        const colors = Array.from(new Set(relevant.map((item) => item.color))).slice(0, 4);
        map.set(key, { color: colors[0] ?? '', types: colors });
      }
    }
    return map;
  }, [months, displayItems, semester]);

  if (semesters.length === 0) {
    return (
      <EmptyState
        icon={CalendarRange}
        title="Noch kein Semester angelegt"
        description="Lege zuerst ein Semester mit Start- und Enddatum an. Danach erscheint hier die Semesterübersicht mit Monaten, Prüfungen und Lernzeiten."
        action={<Button onClick={() => navigate('/module')}>Studienmodule öffnen</Button>}
      />
    );
  }

  if (!semester) return <LoadingState label="Semester wird geladen …" />;

  const todayKey = dayKeyOf(new Date());
  const examStartMs = semester.examStart ? parseDayKey(semester.examStart).getTime() : null;
  const examEndMs = semester.examEnd ? parseDayKey(semester.examEnd).getTime() + 86_400_000 : null;

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">{semester.name}</h2>
              {semester.archived ? <Badge variant="neutral">Archiviert</Badge> : null}
              {examStartMs && examEndMs ? (
                <Badge variant="warning">
                  Prüfungszeitraum {formatShortDate(parseDayKey(semester.examStart as string))} – {formatShortDate(parseDayKey(semester.examEnd as string))}
                </Badge>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-muted">
              {formatShortDate(parseDayKey(semester.startDate))} – {formatShortDate(parseDayKey(semester.endDate))}
              {' · '}
              {progress.status}
            </p>
            <div className="mt-3 flex items-center gap-3">
              <div className="h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-hover">
                <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${progress.percent}%` }} />
              </div>
              <span className="shrink-0 text-xs font-medium tabular-nums text-muted">{progress.percent} %</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {semesters.length > 1 ? (
              <select
                value={semester.id}
                onChange={(event) => onSelectSemester(event.target.value)}
                className="h-9 rounded-xl border border-border bg-card2 px-3 text-sm text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-[var(--ring)]"
                aria-label="Semester auswählen"
              >
                {semesters.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                    {entry.archived ? ' (archiviert)' : ''}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card2/60 px-3.5 py-2.5">
            <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
              <GraduationCap className="h-3.5 w-3.5 text-danger" aria-hidden="true" /> Prüfungen im Zeitraum
            </p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{data?.exams.length ?? 0}</p>
          </div>
          <div className="rounded-xl border border-border bg-card2/60 px-3.5 py-2.5">
            <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
              <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Geplante Lernzeit
            </p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{formatMinutes(totals.planned)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card2/60 px-3.5 py-2.5">
            <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
              <TrendingUp className="h-3.5 w-3.5 text-success" aria-hidden="true" /> Tatsächlich gelernt
            </p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{formatMinutes(totals.actual)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card2/60 px-3.5 py-2.5">
            <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
              <Flag className="h-3.5 w-3.5 text-warning" aria-hidden="true" /> Offene Fristen
            </p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
              {(data?.deadlines ?? []).filter((deadline) => !deadline.completed).length}
            </p>
          </div>
        </div>
      </Card>

      {loading && !data ? (
        <LoadingState label="Semesterdaten werden geladen …" />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            {months.map((month) => {
              const monthLabel = month.first.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
              const thisMonth = month.first.getFullYear() === new Date().getFullYear() && month.first.getMonth() === new Date().getMonth();
              return (
                <Card key={month.key} className={cn('overflow-hidden p-3', thisMonth && 'border-primary/35')}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className={cn('truncate text-[0.8125rem] font-semibold', thisMonth ? 'text-primary' : 'text-foreground')}>
                      {monthLabel}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onOpenMonth(month.first)}
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg px-1.5 py-1 text-[0.6875rem] font-medium text-muted transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                    >
                      Öffnen <ChevronRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-7 gap-y-0.5 text-center">
                    {WEEKDAY_INITIALS.map((letter, index) => (
                      <span key={`${letter}-${index}`} className="pb-1 text-[0.5625rem] font-semibold uppercase text-muted/60">
                        {letter}
                      </span>
                    ))}
                    {month.grid.map((day) => {
                      const inMonth = day.getMonth() === month.month;
                      if (!inMonth) return <span key={dayKeyOf(day)} className="h-7" aria-hidden="true" />;
                      const key = dayKeyOf(day);
                      const isToday = key === todayKey;
                      const markers = monthMarkerData.get(key);
                      const dayMs = day.getTime();
                      const inExamPeriod = examStartMs !== null && examEndMs !== null && dayMs >= examStartMs && dayMs < examEndMs;
                      const markersList = markers?.types ?? [];
                      const hasExam = markersList.includes(DISPLAY_TYPE_META.exam.color);
                      return (
                        <div
                          key={key}
                          className={cn(
                            'relative mx-auto flex h-7 w-7 flex-col items-center justify-center rounded-lg text-[0.625rem] font-medium tabular-nums leading-none',
                            isToday && 'bg-primary text-[var(--primary-foreground)] font-semibold',
                            !isToday && inExamPeriod && 'bg-danger/[0.07]',
                            !isToday && !inExamPeriod && 'text-foreground/85',
                            hasExam && !isToday && 'text-danger',
                          )}
                          title={`${day.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })}${markersList.length ? ` · ${markersList.length} Termintyp(en)` : ''}`}
                        >
                          <span>{day.getDate()}</span>
                          {markersList.length > 0 ? (
                            <span className="mt-0.5 flex items-center gap-[2px]">
                              {markersList.slice(0, 3).map((color) => (
                                <span
                                  key={color}
                                  className="h-[3px] w-[3px] rounded-full"
                                  style={{ backgroundColor: isToday ? 'var(--primary-foreground)' : color }}
                                  aria-hidden="true"
                                />
                              ))}
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>

          <aside className="space-y-4">
            <Card className="p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                <GraduationCap className="h-4 w-4 text-danger" aria-hidden="true" /> Prüfungen
              </h3>
              {(data?.exams.length ?? 0) === 0 ? (
                <p className="rounded-xl border border-dashed border-border bg-card2/40 px-3 py-4 text-xs text-muted">
                  In diesem Semester sind noch keine Prüfungen eingetragen.
                </p>
              ) : (
                <ul className="space-y-2">
                  {(data?.exams ?? []).map((exam) => (
                    <li key={exam.id} className="rounded-xl border border-border bg-card2/50 px-3 py-2.5">
                      <p className="truncate text-[0.8125rem] font-medium text-foreground">{exam.name}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                        <span>{new Date(exam.startAt).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })}</span>
                        <span>{new Date(exam.startAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
                        {exam.room ? <span>· Raum {exam.room}</span> : null}
                      </p>
                      {exam.moduleName ? (
                        <p className="mt-1 flex items-center gap-1.5 text-[0.6875rem] text-muted">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: exam.moduleColor || 'var(--primary)' }} aria-hidden="true" />
                          {exam.moduleName}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                <Flag className="h-4 w-4 text-warning" aria-hidden="true" /> Abgabefristen
              </h3>
              {(data?.deadlines.length ?? 0) === 0 ? (
                <p className="rounded-xl border border-dashed border-border bg-card2/40 px-3 py-4 text-xs text-muted">
                  Keine Abgabefristen in diesem Zeitraum.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {(data?.deadlines ?? []).slice(0, 8).map((deadline) => (
                    <li key={deadline.id} className="flex items-start justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-hover/50">
                      <span className={cn('min-w-0 truncate', deadline.completed ? 'text-muted line-through' : 'text-foreground')}>
                        {deadline.title}
                      </span>
                      <span className="shrink-0 tabular-nums text-muted">
                        {new Date(deadline.dueAt).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-4">
              <h3 className="mb-2.5 text-sm font-semibold text-foreground">Legende</h3>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[0.6875rem] text-muted">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-primary" /> Lernen geplant</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-success" /> Tatsächlich gelernt</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-danger" /> Prüfung / verpasst</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-warning" /> Abgabefrist</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#38BDF8]" /> Vorlesung</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#A78BFA]" /> Privat</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#94A3B8]" /> Pause</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#34D399]" /> Freier Tag</span>
              </div>
              <p className="mt-3 text-[0.6875rem] leading-relaxed text-muted">
                Prüfungszeitraum ist dezent rot hinterlegt. Klicke auf „Öffnen“ bei einem Monat, um in die Monatsansicht zu wechseln.
              </p>
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}

export function nextSemesterDate(date: Date, delta: number): Date {
  return addDaysDate(date, delta);
}
