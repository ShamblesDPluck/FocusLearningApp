import { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock, Flame, Layers, Repeat2, Target, Trophy } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { api, extractErrorMessage } from '@/lib/api';
import { dateKey, formatMinutes, formatNumber } from '@/lib/format';
import { StatCard } from '@/components/ui/stat-card';
import { colorWithAlpha } from '@/lib/utils';
import { HabitIcon } from './HabitIcon';
import {
  formatHabitNumber,
  HABIT_PERIOD_LABELS,
  HABIT_PERIOD_STREAK_UNIT,
  HABIT_UNIT,
  type HabitsOverview,
} from './types';
import type { StatsOverview } from '@/components/stats/types';

export function RecordsPanel({ overview }: { overview: HabitsOverview }) {
  const [stats, setStats] = useState<StatsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const today = dateKey();
    api
      .get<StatsOverview>('/stats/overview', { from: today, to: today })
      .then((res) => {
        if (active) setStats(res);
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

  const summary = overview.summary;
  const totals = stats?.totals;
  const activeHabits = overview.habits.filter((h) => h.active);
  const ranked = [...activeHabits].sort(
    (a, b) => b.bestStreak - a.bestStreak || b.streak - a.streak || a.name.localeCompare(b.name, 'de'),
  );
  const goalMinutes = stats?.goals.dailyMinutes ?? 120;

  return (
    <div className="space-y-4">
      {loading && !stats ? (
        <LoadingState label="Persönliche Rekorde werden geladen …" className="py-10" />
      ) : error && !stats ? (
        <ErrorState message={error} onRetry={() => setRetry((r) => r + 1)} />
      ) : stats ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <StatCard
              label="Aktueller Lern-Streak"
              value={`${totals?.currentStreak ?? 0} ${(totals?.currentStreak ?? 0) === 1 ? 'Tag' : 'Tage'}`}
              icon={Flame}
              hint="Tage in Folge mit mind. 1 Min. Lernzeit"
              accent="var(--chart-3)"
            />
            <StatCard
              label="Längster Lern-Streak"
              value={`${totals?.longestStreak ?? 0} ${(totals?.longestStreak ?? 0) === 1 ? 'Tag' : 'Tage'}`}
              icon={Trophy}
              hint="Persönlicher Rekord"
              accent="var(--chart-4)"
            />
            <StatCard
              label="Erreichte Tagesziele"
              value={formatNumber(totals?.goalsReached ?? 0)}
              icon={Target}
              hint={`Tage mit mind. ${goalMinutes} Min. Lernzeit`}
              accent="var(--chart-2)"
            />
            <StatCard
              label="Beste Gewohnheitsserie"
              value={String(summary.bestStreak)}
              icon={Repeat2}
              hint="Perioden in Folge (periodenabhängig)"
              accent="var(--chart-1)"
            />
            <StatCard
              label="Erfüllte Gewohnheitstage"
              value={formatNumber(summary.completionsThisMonth)}
              icon={CalendarDays}
              hint={`im Monat ${overview.monthLabel}`}
              accent="var(--chart-5)"
            />
            <StatCard
              label="Gesamte Lernzeit"
              value={formatMinutes(totals?.totalFocusMinutes ?? 0)}
              icon={Clock}
              hint={`${formatNumber(totals?.totalSessions ?? 0)} Sitzungen · ${formatNumber(totals?.activeDays ?? 0)} aktive Tage`}
              accent="var(--chart-6)"
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
            <Card className="p-5">
              <div className="mb-4">
                <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Stärkste Gewohnheiten</h3>
                <p className="mt-0.5 text-xs text-muted">Sortiert nach persönlicher Bestserie und aktueller Serie.</p>
              </div>
              {ranked.length === 0 ? (
                <EmptyState
                  compact
                  icon={Repeat2}
                  title="Noch keine aktiven Gewohnheiten"
                  description="Lege eine Gewohnheit an, um deine persönlichen Bestserien hier zu sehen."
                />
              ) : (
                <ol className="space-y-3">
                  {ranked.slice(0, 6).map((habit, index) => {
                    const color = /^#[0-9a-fA-F]{6}$/.test(habit.color) ? habit.color : '#818CF8';
                    const pct = habit.periodTarget > 0 ? Math.min(100, (habit.periodValue / habit.periodTarget) * 100) : 0;
                    return (
                      <li key={habit.id} className="flex items-center gap-3 rounded-xl border border-border/70 bg-card2/40 p-3">
                        <span className="w-5 shrink-0 text-center text-xs font-semibold tabular-nums text-muted">{index + 1}.</span>
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                          style={{ backgroundColor: colorWithAlpha(color, 0.14), borderColor: colorWithAlpha(color, 0.3), color }}
                          aria-hidden="true"
                        >
                          <HabitIcon name={habit.icon} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="truncate text-sm font-medium text-foreground">{habit.name}</span>
                            <span className="flex shrink-0 items-center gap-1 text-xs font-medium tabular-nums text-warning">
                              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                              Rekord {habit.bestStreak}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <Progress value={pct} className="flex-1" indicatorStyle={{ backgroundColor: color }} />
                            <span className="w-24 shrink-0 text-right text-[0.6875rem] tabular-nums text-muted">
                              {formatHabitNumber(habit.periodValue)} / {formatHabitNumber(habit.periodTarget)} {habit.type === 'manual' ? '' : HABIT_UNIT[habit.type]}
                            </span>
                          </div>
                          <p className="mt-1 text-[0.65rem] text-muted">
                            {HABIT_PERIOD_LABELS[habit.period]} · aktuell {habit.streak} {HABIT_PERIOD_STREAK_UNIT[habit.period]} in Folge
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </Card>

            <Card className="p-5">
              <div className="mb-4">
                <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">So entstehen deine Rekorde</h3>
                <p className="mt-0.5 text-xs text-muted">Transparente Regeln, ausschließlich aus deinen echten Daten.</p>
              </div>
              <ul className="space-y-3 text-xs leading-relaxed text-muted">
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-card2 text-success"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /></span>
                  <span><span className="font-medium text-foreground">Lern-Streak:</span> Aufeinanderfolgende Kalendertage mit mindestens 1 Minute abgeschlossener Fokuszeit. Heute zählt, sobald du gelernt hast; der Streak bleibt bis Tagesende erhalten.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-card2 text-primary"><Target className="h-3.5 w-3.5" aria-hidden="true" /></span>
                  <span><span className="font-medium text-foreground">Tagesziele:</span> Ein Tag zählt als erreicht, wenn die Fokuszeit mindestens deinem aktuellen Tagesziel von {goalMinutes} Minuten entspricht. Frühere Tage werden mit dem heutigen Ziel bewertet.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-card2 text-warning"><Flame className="h-3.5 w-3.5" aria-hidden="true" /></span>
                  <span><span className="font-medium text-foreground">Gewohnheitsserie:</span> Fällige Perioden (Tage, Wochen oder Monate) in Folge, in denen das Ziel erreicht wurde. Ruhetage, nicht geplante Wochentage und Urlaubstage unterbrechen die Serie nicht.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-card2 text-[var(--chart-5)]"><Layers className="h-3.5 w-3.5" aria-hidden="true" /></span>
                  <span><span className="font-medium text-foreground">Erfüllte Gewohnheitstage:</span> Summe aller erfüllten, geplanten und nicht im Urlaub befindlichen Tage im gewählten Monat – bei Wochen- und Monatsgewohnheiten zählt jeder Tag der erfüllten Periode.</span>
                </li>
              </ul>
            </Card>
          </div>
        </>
      ) : null}

      {error && stats ? (
        <p className="text-xs text-warning" role="alert">
          Aktualisierung einiger Rekorde fehlgeschlagen: {error}{' '}
          <button type="button" className="font-medium text-primary underline underline-offset-2" onClick={() => setRetry((r) => r + 1)}>
            Erneut versuchen
          </button>
        </p>
      ) : null}
    </div>
  );
}
