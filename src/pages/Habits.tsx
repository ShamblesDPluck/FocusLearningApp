import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Flame,
  LayoutDashboard,
  Plus,
  RefreshCw,
  Repeat2,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { StatCard } from '@/components/ui/stat-card';
import { Switch } from '@/components/ui/switch';
import { api, extractErrorMessage } from '@/lib/api';
import { dateKey } from '@/lib/format';
import { toast } from '@/stores/toast';
import { HabitCard } from '@/components/habits/HabitCard';
import { HabitCalendar } from '@/components/habits/HabitCalendar';
import { HabitDialog } from '@/components/habits/HabitDialog';
import { GoalsPanel } from '@/components/habits/GoalsPanel';
import { RecordsPanel } from '@/components/habits/RecordsPanel';
import type { HabitProgress, HabitsOverview } from '@/components/habits/types';

type HabitsTab = 'overview' | 'calendar' | 'goals' | 'records';
const VALID_TABS: HabitsTab[] = ['overview', 'calendar', 'goals', 'records'];

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function Habits() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') ?? 'overview';
  const tab: HabitsTab = (VALID_TABS as string[]).includes(tabParam) ? (tabParam as HabitsTab) : 'overview';
  const currentMonth = dateKey().slice(0, 7);

  const [month, setMonth] = useState(currentMonth);
  const [data, setData] = useState<HabitsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [vacMode, setVacMode] = useState(false);
  const [vacFrom, setVacFrom] = useState('');
  const [vacTo, setVacTo] = useState('');
  const [savingVacation, setSavingVacation] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<HabitProgress | null>(null);
  const [habitToDelete, setHabitToDelete] = useState<HabitProgress | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [loadingExamples, setLoadingExamples] = useState(false);

  const displayData = data && data.month.slice(0, 7) === month ? data : null;

  const setTab = (next: string) => {
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  const switchTab = (next: HabitsTab) => {
    setTab(next);
    // Der Monat wird nur in der Kalenderansicht gewählt; Karten, Ziele und Rekorde zeigen den aktuellen Monat.
    if (next !== 'calendar' && month !== currentMonth) setMonth(currentMonth);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .get<HabitsOverview>('/habits', { month })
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
  }, [month, reloadKey]);

  useEffect(() => {
    if (!displayData) return;
    setVacMode(displayData.vacationMode);
    setVacFrom(displayData.vacationFrom);
    setVacTo(displayData.vacationTo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayData?.month, displayData?.vacationMode, displayData?.vacationFrom, displayData?.vacationTo]);

  const refresh = () => setReloadKey((k) => k + 1);

  const openNewHabit = () => {
    setEditingHabit(null);
    setDialogOpen(true);
  };

  const openEditHabit = (habit: HabitProgress) => {
    setEditingHabit(habit);
    setDialogOpen(true);
  };

  const handleToggle = async (habitId: string, date: string) => {
    if (togglingId) return;
    setTogglingId(habitId);
    try {
      const res = await api.post<{ ok: boolean; completed: boolean; periodKey: string }>(`/habits/${habitId}/toggle`, { date });
      toast.success(
        res.completed ? 'Gewohnheit bestätigt' : 'Bestätigung zurückgenommen',
        res.completed ? 'Der Fortschritt wurde aktualisiert.' : 'Der automatische Fortschritt bleibt erhalten.',
      );
      refresh();
    } catch (err) {
      toast.error('Aktion fehlgeschlagen', extractErrorMessage(err));
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!habitToDelete) return;
    try {
      await api.delete(`/habits/${habitToDelete.id}`);
      toast.success('Gewohnheit gelöscht', habitToDelete.name);
      refresh();
    } catch (err) {
      toast.error('Löschen fehlgeschlagen', extractErrorMessage(err));
    }
  };

  const handleExamples = async () => {
    if (loadingExamples) return;
    setLoadingExamples(true);
    try {
      const res = await api.post<{ created: number }>('/habits/examples');
      if (res.created > 0) {
        toast.success(`${res.created} Beispiel-Gewohnheiten angelegt`, 'Du kannst sie jederzeit bearbeiten oder löschen.');
        setMonth(currentMonth);
        refresh();
      } else {
        toast.info('Beispiele bereits vorhanden', 'Alle Beispiel-Gewohnheiten existieren schon in deiner Liste.');
      }
    } catch (err) {
      toast.error('Beispiele konnten nicht geladen werden', extractErrorMessage(err));
    } finally {
      setLoadingExamples(false);
    }
  };

  const handleSaveVacation = async () => {
    if (vacFrom && vacTo && vacFrom > vacTo) {
      toast.error('Ungültiger Urlaubszeitraum', 'Das Enddatum darf nicht vor dem Startdatum liegen.');
      return;
    }
    setSavingVacation(true);
    try {
      await api.put('/habits/vacation', { vacationMode: vacMode, vacationFrom: vacFrom, vacationTo: vacTo });
      toast.success(
        vacMode ? 'Urlaubsmodus aktiviert' : 'Urlaubsmodus deaktiviert',
        vacMode && vacFrom && vacTo
          ? `Zeitraum: ${vacFrom} bis ${vacTo}. Diese Tage gelten nicht als verpasst.`
          : vacMode
            ? 'Ohne Datumsangabe gilt der Urlaubsmodus ab heute, bis du ihn wieder deaktivierst.'
            : 'Gewohnheiten werden wieder regulär erfasst.',
      );
      refresh();
    } catch (err) {
      toast.error('Urlaubsmodus konnte nicht gespeichert werden', extractErrorMessage(err));
    } finally {
      setSavingVacation(false);
    }
  };

  const activeHabits = displayData ? displayData.habits.filter((h) => h.active) : [];
  const inactiveHabits = displayData ? displayData.habits.filter((h) => !h.active) : [];
  const summary = data?.summary;

  const tabOptions: { value: HabitsTab; label: string; icon: typeof LayoutDashboard }[] = [
    { value: 'overview', label: 'Übersicht', icon: LayoutDashboard },
    { value: 'calendar', label: 'Kalender', icon: CalendarDays },
    { value: 'goals', label: 'Ziele', icon: Target },
    { value: 'records', label: 'Rekorde', icon: Trophy },
  ];

  return (
    <div className="min-w-0">
      <PageHeader
        icon={Repeat2}
        eyebrow="Motivation"
        title="Gewohnheiten & Ziele"
        description="Baue nachhaltige Lernroutinen auf: automatisch aus deinen Lernsitzungen erfasst oder manuell bestätigt – mit Serien, Ruhetagen und Urlaubsmodus."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => void handleExamples()} loading={loadingExamples}>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Beispiele laden
            </Button>
            <Button size="sm" onClick={openNewHabit}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Neue Gewohnheit
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Heute erfüllt"
          value={`${summary?.completedToday ?? 0} / ${summary?.activeCount ?? 0}`}
          icon={CheckCircle2}
          hint="aktive Gewohnheiten mit erreichter aktueller Periode"
          accent="var(--chart-2)"
        />
        <StatCard
          label="Beste Gewohnheitsserie"
          value={String(summary?.bestStreak ?? 0)}
          icon={Flame}
          hint="Perioden in Folge (persönlicher Rekord)"
          accent="var(--chart-3)"
        />
        <StatCard
          label="Erfüllte Gewohnheitstage"
          value={String(summary?.completionsThisMonth ?? 0)}
          icon={CalendarDays}
          hint={data ? `im Monat ${data.monthLabel}` : 'im gewählten Monat'}
          accent="var(--chart-1)"
        />
        <StatCard
          label="Urlaubsmodus"
          value={data?.vacationMode ? 'Aktiv' : 'Aus'}
          icon={Coffee}
          hint={
            data?.vacationMode && data.vacationFrom && data.vacationTo
              ? `${data.vacationFrom.slice(8, 10)}.${data.vacationFrom.slice(5, 7)}. – ${data.vacationTo.slice(8, 10)}.${data.vacationTo.slice(5, 7)}.`
              : data?.vacationMode
                ? 'Ohne Zeitraum: ab heute bis zur Deaktivierung'
                : 'Ruhetage und Urlaub schonen deine Serie'
          }
          accent="var(--chart-4)"
        />
      </div>

      <Card className="mb-4 p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card2 text-warning">
              <Coffee className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-foreground">Urlaubsmodus</h3>
                {vacMode ? <Badge variant="warning">Aktiv</Badge> : <Badge variant="neutral">Aus</Badge>}
              </div>
              <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">
                Pausiere deine Gewohnheiten ohne Serienverlust, zum Beispiel im Urlaub oder in der vorlesungsfreien Zeit. Tage im Urlaubszeitraum gelten nicht als verpasst. Ohne Datumsangabe gilt der Urlaubsmodus ab heute, bis du ihn wieder deaktivierst.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="flex h-8 cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
              <Switch checked={vacMode} onCheckedChange={setVacMode} aria-label="Urlaubsmodus ein- oder ausschalten" />
              {vacMode ? 'Pausiert' : 'Aktiv lassen'}
            </label>
            {vacMode ? (
              <>
                <div>
                  <label htmlFor="vacation-from" className="mb-1 block text-[0.65rem] font-medium text-muted">Von (optional)</label>
                  <Input
                    id="vacation-from"
                    type="date"
                    value={vacFrom}
                    onChange={(e) => setVacFrom(e.target.value)}
                    className="h-8 w-[145px] text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="vacation-to" className="mb-1 block text-[0.65rem] font-medium text-muted">Bis (optional)</label>
                  <Input
                    id="vacation-to"
                    type="date"
                    value={vacTo}
                    onChange={(e) => setVacTo(e.target.value)}
                    className="h-8 w-[145px] text-xs"
                  />
                </div>
              </>
            ) : null}
            <Button variant="secondary" size="sm" onClick={() => void handleSaveVacation()} loading={savingVacation}>
              Speichern
            </Button>
          </div>
        </div>
      </Card>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          options={tabOptions}
          value={tab}
          onChange={(value) => switchTab(value)}
          ariaLabel="Gewohnheiten-Ansicht auswählen"
        />
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'calendar' ? (
            <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
              <Button variant="ghost" size="icon-sm" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Vorheriger Monat">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="min-w-[128px] px-1 text-center text-xs font-medium text-foreground">
                {displayData?.monthLabel ?? data?.monthLabel ?? month}
              </span>
              <Button variant="ghost" size="icon-sm" onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Nächster Monat">
                <ChevronRight className="h-4 w-4" />
              </Button>
              {month !== currentMonth ? (
                <Button variant="ghost" size="xs" onClick={() => setMonth(currentMonth)}>
                  Aktueller Monat
                </Button>
              ) : null}
            </div>
          ) : null}
          <Button variant="ghost" size="icon-sm" onClick={refresh} aria-label="Daten neu laden" title="Daten neu laden" disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {error && displayData ? (
        <Alert tone="warning" title="Aktualisierung fehlgeschlagen" className="mb-4">
          {error}{' '}
          <button type="button" className="font-medium text-primary underline underline-offset-2" onClick={refresh}>
            Erneut versuchen
          </button>
        </Alert>
      ) : null}

      {!displayData && loading ? (
        <LoadingState label="Gewohnheiten werden geladen …" />
      ) : !displayData && error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : displayData ? (
        <>
          {tab === 'overview' ? (
            displayData.habits.length === 0 ? (
              <EmptyState
                icon={Repeat2}
                title="Noch keine Gewohnheiten angelegt"
                description="Starte mit einer eigenen Gewohnheit oder lade sechs durchdachte Beispiele – von täglicher Lernzeit über Karteikarten bis zur wöchentlichen Probeklausur."
                action={
                  <>
                    <Button onClick={openNewHabit}>
                      <Plus className="h-4 w-4" aria-hidden="true" /> Erste Gewohnheit anlegen
                    </Button>
                    <Button variant="secondary" onClick={() => void handleExamples()} loading={loadingExamples}>
                      <Sparkles className="h-4 w-4" aria-hidden="true" /> Beispiel-Gewohnheiten laden
                    </Button>
                  </>
                }
              />
            ) : (
              <div className="space-y-5">
                {activeHabits.length === 0 ? (
                  <EmptyState
                    compact
                    icon={Repeat2}
                    title="Keine aktiven Gewohnheiten"
                    description="Aktiviere eine inaktive Gewohnheit über „Bearbeiten“ oder lege eine neue an."
                    action={
                      <Button size="sm" onClick={openNewHabit}>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Neue Gewohnheit
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                    {activeHabits.map((habit) => (
                      <HabitCard
                        key={habit.id}
                        habit={habit}
                        modules={displayData.modules}
                        today={displayData.today}
                        toggling={togglingId === habit.id}
                        onToggle={(h) => void handleToggle(h.id, displayData.today)}
                        onEdit={openEditHabit}
                        onDelete={setHabitToDelete}
                      />
                    ))}
                  </div>
                )}

                {inactiveHabits.length > 0 ? (
                  <div>
                    <div className="mb-2.5 flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground">Inaktive Gewohnheiten</h3>
                      <Badge variant="neutral">{inactiveHabits.length}</Badge>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                      {inactiveHabits.map((habit) => (
                        <HabitCard
                          key={habit.id}
                          habit={habit}
                          modules={displayData.modules}
                          today={displayData.today}
                          toggling={togglingId === habit.id}
                          onToggle={(h) => void handleToggle(h.id, displayData.today)}
                          onEdit={openEditHabit}
                          onDelete={setHabitToDelete}
                        />
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )
          ) : null}

          {tab === 'calendar' ? (
            <HabitCalendar overview={displayData} onToggle={(id, date) => void handleToggle(id, date)} togglingId={togglingId} />
          ) : null}

          {tab === 'goals' ? <GoalsPanel modules={displayData.modules} /> : null}

          {tab === 'records' ? <RecordsPanel overview={displayData} /> : null}
        </>
      ) : null}

      <HabitDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingHabit(null);
        }}
        habit={editingHabit}
        modules={data?.modules ?? displayData?.modules ?? []}
        onSaved={refresh}
      />

      <ConfirmDialog
        open={Boolean(habitToDelete)}
        onOpenChange={(open) => {
          if (!open) setHabitToDelete(null);
        }}
        title="Gewohnheit löschen?"
        description={
          habitToDelete
            ? `Die Gewohnheit „${habitToDelete.name}“ und ihre Bestätigungs- und Kalenderdaten werden dauerhaft gelöscht. Deine Lernsitzungen, Aufgaben und Karteikarten bleiben erhalten.`
            : undefined
        }
        confirmLabel="Gewohnheit löschen"
        danger
        onConfirm={handleDelete}
      />
    </div>
  );
}
