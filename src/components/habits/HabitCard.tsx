import { Check, CheckCircle2, Flame, MoreVertical, Pencil, Trash2, Undo2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Progress } from '@/components/ui/progress';
import { addDaysKey, parseDateKey, WEEKDAYS_SHORT_DE } from '@/lib/format';
import { cn, colorWithAlpha } from '@/lib/utils';
import { HabitIcon } from './HabitIcon';
import {
  formatHabitNumber,
  HABIT_PERIOD_LABELS,
  HABIT_PERIOD_STREAK_UNIT,
  HABIT_TYPE_SHORT,
  HABIT_UNIT,
  isAutoHabit,
  type HabitProgress,
} from './types';

interface HabitCardProps {
  habit: HabitProgress;
  modules: { id: string; name: string; color: string; archived: boolean }[];
  today: string;
  toggling?: boolean;
  onToggle: (habit: HabitProgress) => void;
  onEdit: (habit: HabitProgress) => void;
  onDelete: (habit: HabitProgress) => void;
}

export function HabitCard({ habit, modules, today, toggling = false, onToggle, onEdit, onDelete }: HabitCardProps) {
  const color = /^#[0-9a-fA-F]{6}$/.test(habit.color) ? habit.color : '#818CF8';
  const mod = habit.moduleId ? modules.find((m) => m.id === habit.moduleId) : undefined;
  const target = Math.max(0, habit.periodTarget);
  const ratio = target > 0 ? habit.periodValue / target : 0;
  const pct = Math.min(100, Math.max(0, ratio * 100));
  const pctLabel = target > 0 ? Math.round(ratio * 100) : 0;
  const auto = isAutoHabit(habit.type);
  const showStrip = Array.from({ length: 7 }, (_, i) => addDaysKey(today, i - 6)).every((key) => Boolean(habit.calendar[key]));
  const stripKeys = showStrip ? Array.from({ length: 7 }, (_, i) => addDaysKey(today, i - 6)) : [];

  const valueLabel =
    habit.type === 'manual'
      ? `${formatHabitNumber(habit.periodValue)} / ${formatHabitNumber(habit.periodTarget)}`
      : `${formatHabitNumber(habit.periodValue)} / ${formatHabitNumber(habit.periodTarget)} ${HABIT_UNIT[habit.type]}`;

  return (
    <Card className={cn('flex min-w-0 flex-col p-4 sm:p-5', !habit.active && 'opacity-75')}>
      <div className="flex items-start gap-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
          style={{ backgroundColor: colorWithAlpha(color, 0.14), borderColor: colorWithAlpha(color, 0.3), color }}
          aria-hidden="true"
        >
          <HabitIcon name={habit.icon} className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="truncate text-[0.9375rem] font-semibold leading-tight text-foreground">{habit.name}</h3>
            {!habit.active ? <Badge variant="neutral">Inaktiv</Badge> : null}
          </div>
          {habit.description ? (
            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{habit.description}</p>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge variant="neutral">{HABIT_PERIOD_LABELS[habit.period]}</Badge>
            <Badge variant={auto ? 'default' : 'outline'}>{auto ? `Automatisch · ${HABIT_TYPE_SHORT[habit.type]}` : 'Manuell'}</Badge>
            {mod ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card2 px-2 py-0.5 text-[0.6875rem] font-medium text-muted">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: mod.color }} aria-hidden="true" />
                {mod.name}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <div
            className="flex flex-col items-end rounded-lg border border-border bg-card2/60 px-2 py-1.5"
            title={`Aktuelle Serie: ${habit.streak} · Persönlicher Rekord: ${habit.bestStreak}`}
          >
            <span className={cn('flex items-center gap-1 text-xs font-semibold tabular-nums', habit.streak > 0 ? 'text-warning' : 'text-muted')}>
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              {habit.streak}
            </span>
            <span className="text-[0.6rem] leading-tight text-muted">
              Rekord {habit.bestStreak}
            </span>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Aktionen für ${habit.name}`}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onEdit(habit)}>
                <Pencil className="h-3.5 w-3.5" /> Bearbeiten
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem danger onClick={() => onDelete(habit)}>
                <Trash2 className="h-3.5 w-3.5" /> Löschen
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="text-xs font-medium text-muted">{habit.periodLabel}</span>
          <span className="text-xs tabular-nums text-foreground/90">
            {valueLabel}
            <span className="ml-1.5 text-muted">· {pctLabel} %</span>
          </span>
        </div>
        <Progress
          value={pct}
          indicatorStyle={{ backgroundColor: pct >= 100 ? 'var(--success)' : color }}
          aria-label={`Fortschritt ${habit.name}: ${pctLabel} %`}
        />
        {habit.period !== 'daily' ? (
          <p className="mt-1.5 text-[0.6875rem] text-muted tabular-nums">
            {auto ? `Heute: ${formatHabitNumber(habit.todayValue)} ${HABIT_UNIT[habit.type]} · Zeitraum` : 'Zeitraum'} {habit.periodStart.slice(8, 10)}.${habit.periodStart.slice(5, 7)}. – {habit.periodEnd.slice(8, 10)}.${habit.periodEnd.slice(5, 7)}.
          </p>
        ) : null}
      </div>

      {showStrip ? (
        <div className="mt-3.5">
          <div className="flex items-center justify-between gap-1.5">
            {stripKeys.map((key) => {
              const cell = habit.calendar[key];
              const dayLetter = WEEKDAYS_SHORT_DE[parseDateKey(key).getDay()];
              let style: React.CSSProperties = {};
              let cls = 'border-border bg-card2/50';
              let statusText = 'Ausstehend / keine Daten';
              if (cell) {
                if (cell.completed) {
                  style = { backgroundColor: color, borderColor: color };
                  cls = '';
                  statusText = 'Erfüllt';
                } else if (cell.partial) {
                  style = { backgroundColor: colorWithAlpha(color, 0.24), borderColor: colorWithAlpha(color, 0.45) };
                  statusText = 'Teilweise';
                } else if (cell.vacation) {
                  cls = 'border-warning/30 bg-warning/12';
                  statusText = 'Urlaubsmodus';
                } else if (cell.rest) {
                  cls = 'border-border bg-card2/40';
                  statusText = 'Ruhetag';
                } else if (cell.future) {
                  cls = 'border-dashed border-border bg-transparent';
                  statusText = 'Zukunft';
                } else {
                  cls = 'border-danger/25 bg-danger/10';
                  statusText = 'Verpasst';
                }
              }
              return (
                <div key={key} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <span
                    className={cn('h-6 w-full max-w-[30px] rounded-md border', cls, key === today && 'ring-2 ring-primary/50 ring-offset-1 ring-offset-[var(--card)]')}
                    style={style}
                    title={`${parseDateKey(key).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })}: ${statusText}`}
                    aria-label={`${key}: ${statusText}`}
                    role="img"
                  />
                  <span className="text-[0.6rem] leading-none text-muted">{dayLetter}</span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3.5">
        <div className="flex min-w-0 items-center gap-2">
          {!habit.active ? (
            <Badge variant="neutral">Inaktiv – keine Erfassung</Badge>
          ) : habit.todayVacation ? (
            <Badge variant="warning">Urlaubsmodus aktiv</Badge>
          ) : habit.todayRest ? (
            <Badge variant="neutral">Heute Ruhetag</Badge>
          ) : habit.periodManual ? (
            <>
              <Badge variant="success">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Bestätigt
              </Badge>
              <Button variant="ghost" size="xs" onClick={() => onToggle(habit)} loading={toggling}>
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> Rückgängig
              </Button>
            </>
          ) : habit.periodCompleted ? (
            <Badge variant="success">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> {auto ? 'Automatisch erfüllt' : 'Erfüllt'}
            </Badge>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => onToggle(habit)} loading={toggling}>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              {auto ? 'Manuell bestätigen' : habit.period === 'daily' ? 'Heute bestätigen' : habit.period === 'weekly' ? 'Woche bestätigen' : 'Monat bestätigen'}
            </Button>
          )}
        </div>
        {habit.streak > 0 ? (
          <span className="text-[0.6875rem] text-muted">
            {habit.streak} {HABIT_PERIOD_STREAK_UNIT[habit.period]} in Folge
          </span>
        ) : (
          <span className="text-[0.6875rem] text-muted">Noch keine aktive Serie</span>
        )}
      </div>
    </Card>
  );
}
