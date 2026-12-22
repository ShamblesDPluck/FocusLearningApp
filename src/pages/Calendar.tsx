import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  Layers,
  LayoutGrid,
  Loader2,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Alert } from '@/components/ui/alert';
import { ErrorState } from '@/components/ui/empty-state';
import { DayWeekView } from '@/components/calendar/DayWeekView';
import { MonthView } from '@/components/calendar/MonthView';
import { SemesterView } from '@/components/calendar/SemesterView';
import { CompareStrip } from '@/components/calendar/CompareStrip';
import { EventDialog } from '@/components/calendar/EventDialog';
import { IcsImportDialog } from '@/components/calendar/IcsImportDialog';
import type {
  CalendarData,
  CalendarView,
  DisplayItem,
  FilterKey,
  SemesterInfo,
} from '@/components/calendar/types';
import {
  FILTER_OPTIONS,
  addDaysDate,
  addMonthsDate,
  buildDateRange,
  buildDisplayItems,
  buildMonthGrid,
  computeCalendarRange,
  dayKeyOf,
  defaultStartForDay,
  filterKeyForItem,
  formatRangeLabel,
  parseDayKey,
  semesterForDate,
  startOfLocalDay,
  startOfMonthDate,
  startOfWeekDate,
} from '@/components/calendar/utils';
import { api, downloadFromApi, extractErrorMessage } from '@/lib/api';
import { toast } from '@/stores/toast';
import { cn } from '@/lib/utils';

const VIEW_OPTIONS: { value: CalendarView; label: string; icon: typeof CalendarDays }[] = [
  { value: 'day', label: 'Tag', icon: CalendarDays },
  { value: 'week', label: 'Woche', icon: LayoutGrid },
  { value: 'month', label: 'Monat', icon: CalendarRange },
  { value: 'semester', label: 'Semester', icon: Layers },
];

const VALID_VIEWS: CalendarView[] = ['day', 'week', 'month', 'semester'];
const ALL_FILTER_KEYS = FILTER_OPTIONS.map((option) => option.key);

function initialDateFromParams(value: string | null): Date {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = parseDayKey(value);
    if (dayKeyOf(parsed) === value) return parsed;
  }
  return startOfLocalDay(new Date());
}

function initialViewFromParams(value: string | null): CalendarView {
  return value && (VALID_VIEWS as string[]).includes(value) ? (value as CalendarView) : 'month';
}

export default function Calendar() {
  const [searchParams] = useSearchParams();
  const [selectedDate, setSelectedDate] = useState<Date>(() => initialDateFromParams(searchParams.get('date')));
  const [view, setView] = useState<CalendarView>(() => initialViewFromParams(searchParams.get('view')));
  const [semesters, setSemesters] = useState<SemesterInfo[]>([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string | null>(null);
  const [data, setData] = useState<CalendarData | null>(null);
  const [dataRange, setDataRange] = useState<{ fromMs: number; toMs: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [filters, setFilters] = useState<Set<FilterKey>>(() => new Set(ALL_FILTER_KEYS));
  const [moduleFilter, setModuleFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogInitial, setDialogInitial] = useState<DisplayItem | null>(null);
  const [dialogDefaultStart, setDialogDefaultStart] = useState<Date | null>(null);
  const [dialogDefaultEnd, setDialogDefaultEnd] = useState<Date | null>(null);
  const [icsOpen, setIcsOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const requestRef = useRef(0);

  const selectedSemester = useMemo(
    () => semesters.find((entry) => entry.id === selectedSemesterId) ?? null,
    [semesters, selectedSemesterId],
  );

  const range = useMemo(
    () => computeCalendarRange(view, selectedDate, selectedSemester),
    [view, selectedDate, selectedSemester],
  );
  const rangeFromMs = range.from.getTime();
  const rangeToMs = range.to.getTime();

  // Semesterliste einmalig laden.
  useEffect(() => {
    let cancelled = false;
    api
      .get<{ semesters: SemesterInfo[] }>('/calendar/semesters')
      .then((res) => {
        if (cancelled) return;
        const list = res.semesters ?? [];
        setSemesters(list);
        if (list.length > 0) {
          setSelectedSemesterId((prev) => prev ?? semesterForDate(list, selectedDate)?.id ?? list[0].id);
        }
      })
      .catch(() => {
        // Semester sind optional; Fehler werden nicht blockierend angezeigt.
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<CalendarData>('/calendar/events', {
        from: new Date(rangeFromMs).toISOString(),
        to: new Date(rangeToMs).toISOString(),
      });
      if (requestId !== requestRef.current) return;
      setData(res);
      setDataRange({ fromMs: rangeFromMs, toMs: rangeToMs });
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(extractErrorMessage(err));
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [rangeFromMs, rangeToMs]);

  useEffect(() => {
    void loadData();
  }, [loadData, reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  const rangeReady = Boolean(data && dataRange && dataRange.fromMs === rangeFromMs && dataRange.toMs === rangeToMs);
  const currentData = rangeReady ? data : null;

  const items = useMemo<DisplayItem[]>(() => (data ? buildDisplayItems(data) : []), [data]);
  const filteredItems = useMemo(
    () =>
      items.filter(
        (item) => filters.has(filterKeyForItem(item)) && (!moduleFilter || item.moduleId === moduleFilter),
      ),
    [items, filters, moduleFilter],
  );

  const weekDays = useMemo(() => {
    const start = startOfWeekDate(selectedDate);
    return buildDateRange(start, addDaysDate(start, 6));
  }, [selectedDate]);

  const monthDays = useMemo(
    () => buildMonthGrid(selectedDate.getFullYear(), selectedDate.getMonth()),
    [selectedDate],
  );

  const rangeLabel = formatRangeLabel(view, selectedDate, selectedSemester?.name);
  const semesterIndex = semesters.findIndex((entry) => entry.id === selectedSemesterId);
  const prevDisabled = view === 'semester' && (semesters.length === 0 || semesterIndex < 0 || semesterIndex >= semesters.length - 1);
  const nextDisabled = view === 'semester' && (semesters.length === 0 || semesterIndex <= 0);

  const goToday = () => {
    const today = startOfLocalDay(new Date());
    setSelectedDate(today);
    if (view === 'semester' && semesters.length > 0) {
      const target = semesterForDate(semesters, today);
      if (target) setSelectedSemesterId(target.id);
    }
  };

  const goPrev = () => {
    if (view === 'day') setSelectedDate((current) => addDaysDate(current, -1));
    else if (view === 'week') setSelectedDate((current) => addDaysDate(current, -7));
    else if (view === 'month') setSelectedDate((current) => addMonthsDate(current, -1));
    else if (semesters.length > 0 && semesterIndex >= 0 && semesterIndex < semesters.length - 1) {
      setSelectedSemesterId(semesters[semesterIndex + 1].id);
    }
  };

  const goNext = () => {
    if (view === 'day') setSelectedDate((current) => addDaysDate(current, 1));
    else if (view === 'week') setSelectedDate((current) => addDaysDate(current, 7));
    else if (view === 'month') setSelectedDate((current) => addMonthsDate(current, 1));
    else if (semesters.length > 0 && semesterIndex > 0) {
      setSelectedSemesterId(semesters[semesterIndex - 1].id);
    }
  };

  const handleViewChange = (nextView: CalendarView) => {
    if (nextView === 'semester' && !selectedSemesterId && semesters.length > 0) {
      setSelectedSemesterId(semesterForDate(semesters, selectedDate)?.id ?? semesters[0].id);
    }
    setView(nextView);
  };

  const openDay = (day: Date) => {
    setSelectedDate(startOfLocalDay(day));
    setView('day');
  };

  const openMonth = (date: Date) => {
    setSelectedDate(startOfMonthDate(date));
    setView('month');
  };

  const openCreate = (start?: Date, end?: Date) => {
    const baseDay = start ? startOfLocalDay(start) : startOfLocalDay(selectedDate);
    const startDate = start ?? defaultStartForDay(baseDay);
    const endDate = end ?? new Date(startDate.getTime() + 60 * 60_000);
    setDialogInitial(null);
    setDialogDefaultStart(startDate);
    setDialogDefaultEnd(endDate);
    setDialogOpen(true);
  };

  const openEdit = (item: DisplayItem) => {
    setDialogInitial(item);
    setDialogDefaultStart(null);
    setDialogDefaultEnd(null);
    setDialogOpen(true);
  };

  const handleMoveItem = async (item: DisplayItem, newStart: Date, newEnd: Date) => {
    if (item.kind !== 'event' || !item.editable) return;
    try {
      let payload: Record<string, unknown>;
      if (item.recurrence !== 'none') {
        const delta = newStart.getTime() - item.startMs;
        const originalStart = Date.parse(item.occurrence?.originalStartAt ?? item.startAt);
        const originalEnd = Date.parse(item.occurrence?.originalEndAt ?? item.endAt);
        payload = {
          startAt: new Date(originalStart + delta).toISOString(),
          endAt: new Date(originalEnd + delta).toISOString(),
        };
      } else {
        payload = { startAt: newStart.toISOString(), endAt: newEnd.toISOString() };
      }
      await api.patch(`/calendar/events/${item.refId}`, payload);
      toast.success(
        item.recurrence !== 'none'
          ? 'Terminserie verschoben'
          : item.source === 'plan'
            ? 'Lernblock verschoben und für den Lernplaner fixiert'
            : 'Termin verschoben',
      );
      reload();
    } catch (err) {
      toast.error('Verschieben fehlgeschlagen', extractErrorMessage(err));
      reload();
    }
  };

  const handleResizeItem = async (item: DisplayItem, newEnd: Date) => {
    if (item.kind !== 'event' || !item.editable) return;
    try {
      let payload: Record<string, unknown>;
      if (item.recurrence !== 'none') {
        const delta = newEnd.getTime() - item.endMs;
        const originalEnd = Date.parse(item.occurrence?.originalEndAt ?? item.endAt);
        payload = { endAt: new Date(originalEnd + delta).toISOString() };
      } else {
        payload = { endAt: newEnd.toISOString() };
      }
      await api.patch(`/calendar/events/${item.refId}`, payload);
      toast.success(
        item.source === 'plan' && item.recurrence === 'none'
          ? 'Dauer geändert und Lernblock fixiert'
          : 'Dauer geändert',
      );
      reload();
    } catch (err) {
      toast.error('Dauer konnte nicht geändert werden', extractErrorMessage(err));
      reload();
    }
  };

  const toggleFilter = (key: FilterKey) => {
    setFilters((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const allFiltersActive = ALL_FILTER_KEYS.every((key) => filters.has(key));

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadFromApi(
        `/calendar/ics?from=${encodeURIComponent(range.from.toISOString())}&to=${encodeURIComponent(range.to.toISOString())}`,
        'focusflow-kalender.ics',
      );
      toast.success('Kalender exportiert', 'Die ICS-Datei enthält den aktuell sichtbaren Zeitraum.');
    } catch (err) {
      toast.error('Export fehlgeschlagen', extractErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Kalender"
        description="Plane Lernblöcke, Vorlesungen und Prüfungen. Verschiebe Termine per Drag-and-drop und vergleiche geplante mit tatsächlich investierter Lernzeit."
        actions={
          <Button onClick={() => openCreate()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Neuer Termin
          </Button>
        }
      />

      <Card className="mb-4 p-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <div className="flex items-center rounded-xl border border-border bg-card2 p-0.5">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={goPrev}
                disabled={prevDisabled}
                aria-label="Vorheriger Zeitraum"
                title="Zurück"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={goToday} className="px-2.5 text-xs">
                Heute
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={goNext}
                disabled={nextDisabled}
                aria-label="Nächster Zeitraum"
                title="Weiter"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <h2 className="min-w-0 truncate text-base font-semibold tracking-[-0.01em] text-foreground" title={rangeLabel}>
              {rangeLabel}
            </h2>
            {loading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted" aria-label="Kalender wird geladen" /> : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Segmented options={VIEW_OPTIONS} value={view} onChange={handleViewChange} size="sm" ariaLabel="Kalenderansicht" />
            <Button variant="secondary" size="sm" onClick={() => setIcsOpen(true)}>
              <Upload className="h-3.5 w-3.5" aria-hidden="true" /> ICS-Import
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void handleExport()} loading={exporting}>
              {!exporting ? <Download className="h-3.5 w-3.5" aria-hidden="true" /> : null} ICS-Export
            </Button>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2.5 border-t border-border/70 pt-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Termintypen filtern">
            <button
              type="button"
              onClick={() => setFilters(new Set(ALL_FILTER_KEYS))}
              className={cn(
                'h-7 rounded-full border px-2.5 text-[0.6875rem] font-medium transition-colors',
                allFiltersActive
                  ? 'border-primary/40 bg-primary/12 text-foreground'
                  : 'border-border bg-card2 text-muted hover:bg-hover hover:text-foreground',
              )}
            >
              Alle
            </button>
            {FILTER_OPTIONS.map((option) => {
              const active = filters.has(option.key);
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => toggleFilter(option.key)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[0.6875rem] font-medium transition-colors',
                    active
                      ? 'border-border bg-card2 text-foreground'
                      : 'border-border/60 bg-transparent text-muted/55 line-through hover:text-muted',
                  )}
                  title={active ? `${option.label} ausblenden` : `${option.label} einblenden`}
                >
                  <span
                    className={cn('h-2 w-2 rounded-full transition-opacity', !active && 'opacity-35')}
                    style={{ backgroundColor: option.color }}
                    aria-hidden="true"
                  />
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <Select
              wrapperClassName="w-full sm:w-[200px]"
              value={moduleFilter}
              onChange={(event) => setModuleFilter(event.target.value)}
              aria-label="Nach Studienfach filtern"
            >
              <option value="">Alle Fächer</option>
              {(data?.modules ?? []).map((module) => (
                <option key={module.id} value={module.id}>
                  {module.name}
                </option>
              ))}
            </Select>
            <Button variant="ghost" size="icon-sm" onClick={reload} aria-label="Kalender aktualisieren" title="Aktualisieren">
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            </Button>
          </div>
        </div>
      </Card>

      {error && !data ? (
        <ErrorState message={error} onRetry={reload} className="mb-4" />
      ) : null}
      {error && data ? (
        <Alert tone="danger" className="mb-4" title="Kalender konnte nicht vollständig aktualisiert werden">
          {error}
        </Alert>
      ) : null}

      {!data && loading ? (
        <Card className="flex min-h-[420px] flex-col items-center justify-center gap-3 p-6 text-sm text-muted">
          <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
          Kalender wird geladen …
        </Card>
      ) : null}

      {data ? (
        <>
          {currentData ? (
            <CompareStrip data={currentData} range={range} view={view} moduleId={moduleFilter} />
          ) : null}

          {view === 'day' || view === 'week' ? (
            <>
              <DayWeekView
                days={view === 'day' ? [startOfLocalDay(selectedDate)] : weekDays}
                items={filteredItems}
                loading={loading}
                onOpenDay={view === 'week' ? openDay : undefined}
                onCreateAt={(start, end) => openCreate(start, end)}
                onEditItem={openEdit}
                onMoveItem={(item, start, end) => void handleMoveItem(item, start, end)}
                onResizeItem={(item, end) => void handleResizeItem(item, end)}
              />
              <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.6875rem] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5" aria-hidden="true" />
                  Ziehe Termine auf eine andere Zeit oder einen anderen Tag. Den unteren Griff eines Blocks ziehst du, um die Dauer zu ändern.
                </span>
                <span>Klick auf eine freie Fläche legt einen neuen Termin an.</span>
              </p>
            </>
          ) : null}

          {view === 'month' ? (
            <>
              <MonthView
                days={monthDays}
                monthIndex={selectedDate.getMonth()}
                items={filteredItems}
                loading={loading}
                onOpenDay={openDay}
                onCreateAt={(start, end) => openCreate(start, end)}
                onEditItem={openEdit}
                onMoveItem={(item, start, end) => void handleMoveItem(item, start, end)}
              />
              <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.6875rem] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5" aria-hidden="true" />
                  Ziehe Termine auf einen anderen Tag, um sie zu verschieben. Doppelklick auf eine freie Fläche oder das Plus-Symbol legt einen neuen Termin an.
                </span>
                <span>Klick auf die Tageszahl öffnet die Tagesansicht.</span>
              </p>
            </>
          ) : null}

          {view === 'semester' ? (
            <SemesterView
              semesters={semesters}
              selectedSemesterId={selectedSemesterId}
              onSelectSemester={(id) => setSelectedSemesterId(id)}
              data={currentData}
              loading={loading}
              onOpenMonth={openMonth}
            />
          ) : null}
        </>
      ) : null}

      <EventDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={dialogInitial}
        defaultStart={dialogDefaultStart}
        defaultEnd={dialogDefaultEnd}
        modules={data?.modules ?? []}
        onSaved={reload}
      />
      <IcsImportDialog open={icsOpen} onOpenChange={setIcsOpen} onImported={reload} />
    </div>
  );
}
