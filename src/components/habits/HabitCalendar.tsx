import { CalendarDays } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { parseDateKey, WEEKDAYS_SHORT_DE } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useHoverTip } from '@/components/stats/shared';
import { HabitIcon } from './HabitIcon';
import {
  formatHabitNumber,
  HABIT_PERIOD_STREAK_UNIT,
  HABIT_UNIT,
  type HabitCalendarCell,
  type HabitProgress,
  type HabitsOverview,
} from './types';

type CellState = 'completed' | 'partial' | 'vacation' | 'rest' | 'future' | 'missed';

const STATE_LABEL: Record<CellState, string> = {
  completed: 'Erfüllt',
  partial: 'Teilweise',
  vacation: 'Urlaubsmodus',
  rest: 'Ruhetag',
  future: 'Zukunft',
  missed: 'Verpasst',
};

function cellState(cell: HabitCalendarCell | undefined): CellState {
  if (!cell) return 'future';
  if (cell.completed) return 'completed';
  if (cell.vacation) return 'vacation';
  if (cell.rest) return 'rest';
  if (cell.future) return 'future';
  if (cell.partial) return 'partial';
  return 'missed';
}

function contrastText(hex: string): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.42 ? '#0B0D12' : '#FFFFFF';
}

export function HabitCalendar({
  overview,
  onToggle,
  togglingId,
}: {
  overview: HabitsOverview;
  onToggle: (habitId: string, date: string) => void;
  togglingId?: string | null;
}) {
  const { bind, node } = useHoverTip();
  const [year, month] = overview.month.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7; // 0 = Montag
  const dayKeys = Array.from({ length: daysInMonth }, (_, i) => `${overview.month.slice(0, 8)}${String(i + 1).padStart(2, '0')}`);

  if (overview.habits.length === 0) {
    return (
      <Card className="p-5">
        <EmptyState
          compact
          icon={CalendarDays}
          title="Noch keine Gewohnheiten für den Kalender"
          description="Lege zuerst eine Gewohnheit an. Danach zeigt der Kalender für jeden Tag, ob sie erfüllt, teilweise erfüllt, verpasst oder ein Ruhetag war."
        />
      </Card>
    );
  }

  const gridStyle = {
    gridTemplateColumns: `200px repeat(${firstWeekday}, 26px) repeat(${daysInMonth}, 26px)`,
  };

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border px-5 py-4">
        <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Kalenderübersicht · {overview.monthLabel}</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          Jede Zeile ist eine Gewohnheit, jede Spalte ein Tag. Klicke auf einen vergangenen oder heutigen geplanten Tag, um eine manuelle Bestätigung zu setzen oder zurückzunehmen.
        </p>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-max p-4">
          <div className="grid items-center gap-x-[3px] gap-y-1.5" style={gridStyle}>
            <div className="sticky left-0 z-10 flex h-10 items-center bg-card pr-3 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
              Gewohnheit
            </div>
            {Array.from({ length: firstWeekday }, (_, i) => (
              <span key={`head-blank-${i}`} aria-hidden="true" />
            ))}
            {dayKeys.map((key, i) => {
              const date = parseDateKey(key);
              const isToday = key === overview.today;
              return (
                <div
                  key={`head-${key}`}
                  className={cn(
                    'flex h-10 flex-col items-center justify-center rounded-lg border py-0.5',
                    isToday ? 'border-primary/40 bg-primary/10' : 'border-transparent',
                  )}
                >
                  <span className={cn('text-[0.5625rem] font-medium uppercase leading-none', isToday ? 'text-primary' : 'text-muted')}>
                    {WEEKDAYS_SHORT_DE[date.getDay()]}
                  </span>
                  <span className={cn('mt-1 text-[0.6875rem] font-semibold leading-none tabular-nums', isToday ? 'text-primary' : 'text-foreground/80')}>
                    {i + 1}
                  </span>
                </div>
              );
            })}

            {overview.habits.map((habit) => {
              const color = /^#[0-9a-fA-F]{6}$/.test(habit.color) ? habit.color : '#818CF8';
              return (
                <div key={habit.id} className="contents">
                  <div
                    className={cn(
                      'sticky left-0 z-10 flex h-[30px] items-center gap-2.5 bg-card pr-3',
                      !habit.active && 'opacity-60',
                    )}
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
                      style={{ backgroundColor: `${color}24`, borderColor: `${color}4D`, color }}
                      aria-hidden="true"
                    >
                      <HabitIcon name={habit.icon} className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium leading-tight text-foreground">{habit.name}</span>
                      <span className="flex items-center gap-1 text-[0.625rem] leading-tight text-muted">
                        {habit.streak > 0 ? `${habit.streak} ${HABIT_PERIOD_STREAK_UNIT[habit.period]} Serie` : 'Keine Serie'}
                        {!habit.active ? ' · inaktiv' : ''}
                      </span>
                    </span>
                  </div>

                  {Array.from({ length: firstWeekday }, (_, i) => (
                    <span key={`${habit.id}-blank-${i}`} aria-hidden="true" />
                  ))}

                  {dayKeys.map((dayKey, i) => {
                    const cell = habit.calendar[dayKey];
                    const state = cellState(cell);
                    const date = parseDateKey(dayKey);
                    const isToday = dayKey === overview.today;
                    const clickable =
                      habit.active &&
                      Boolean(cell) &&
                      !cell!.future &&
                      !cell!.rest &&
                      !cell!.vacation &&
                      !(cell!.completed && !cell!.manual);
                    const valueInfo =
                      cell && habit.type !== 'manual'
                        ? ` · ${formatHabitNumber(cell.value)} / ${formatHabitNumber(cell.target)} ${HABIT_UNIT[habit.type]}`
                        : '';
                    const text = `${date.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })} · ${habit.name}: ${STATE_LABEL[state]}${valueInfo}${cell?.manual ? ' · manuell bestätigt' : ''}${clickable ? ' · Klicken zum Bestätigen/Zurücknehmen' : ''}`;

                    let cls = 'border-border bg-card2/60 text-muted/70';
                    let style: React.CSSProperties = {};
                    if (state === 'completed') {
                      style = { backgroundColor: color, borderColor: color, color: contrastText(color) };
                      cls = '';
                    } else if (state === 'partial') {
                      style = { backgroundColor: `${color}33`, borderColor: `${color}66`, color: 'var(--text)' };
                      cls = '';
                    } else if (state === 'vacation') {
                      cls = 'border-warning/35 bg-warning/15 text-warning';
                    } else if (state === 'rest') {
                      cls = 'border-border/60 bg-card2/50 text-muted/50';
                    } else if (state === 'future') {
                      cls = 'border-dashed border-border/70 bg-transparent text-muted/45';
                    } else if (state === 'missed') {
                      cls = 'border-danger/25 bg-danger/10 text-danger';
                    }

                    return (
                      <button
                        key={`${habit.id}-${dayKey}`}
                        type="button"
                        disabled={!clickable || togglingId === habit.id}
                        onClick={() => onToggle(habit.id, dayKey)}
                        className={cn(
                          'flex h-[26px] w-[26px] items-center justify-center rounded-md border text-[0.625rem] font-semibold leading-none transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-default disabled:hover:scale-100',
                          cls,
                          isToday && 'outline outline-2 outline-offset-1 outline-primary/70',
                          togglingId === habit.id && 'opacity-60',
                        )}
                        style={style}
                        aria-label={text}
                        {...bind(text)}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border px-5 py-3.5 text-[0.6875rem] text-muted">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-primary" aria-hidden="true" /> Erfüllt</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] border border-primary/50 bg-primary/25" aria-hidden="true" /> Teilweise</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] border border-danger/30 bg-danger/15" aria-hidden="true" /> Verpasst</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] border border-border bg-card2" aria-hidden="true" /> Ruhetag</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] border border-warning/35 bg-warning/15" aria-hidden="true" /> Urlaub</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] border border-dashed border-border" aria-hidden="true" /> Zukunft</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] outline outline-2 outline-offset-1 outline-primary/70" aria-hidden="true" /> Heute</span>
        <span className="ml-auto">Die Farbe der erfüllten Tage entspricht der Gewohnheitsfarbe.</span>
      </div>
      {node}
    </Card>
  );
}
