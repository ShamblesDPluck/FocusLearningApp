import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { addDays, dateKey, formatDateLong, formatMinutes, parseDateKey } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  formatDueLabel,
  isOverdue,
  PRIORITY_META,
  priorityBadgeVariant,
  STATUS_META,
  type Task,
  type TaskPriority,
} from './types';

export interface TaskCalendarViewProps {
  tasks: Task[];
  onEdit: (task: Task) => void;
  onToggle: (task: Task) => void;
  onNewAt: (dateKey: string) => void;
}

const WEEKDAY_HEADERS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function chipClass(priority: TaskPriority, done: boolean): string {
  if (done) return 'border-success/20 bg-success/8 text-success/85 line-through decoration-success/50';
  switch (priority) {
    case 'urgent':
      return 'border-danger/25 bg-danger/12 text-danger';
    case 'high':
      return 'border-warning/25 bg-warning/12 text-warning';
    case 'medium':
      return 'border-primary/25 bg-primary/12 text-primary';
    default:
      return 'border-border bg-hover/70 text-muted';
  }
}

export function TaskCalendarView({ tasks, onEdit, onToggle, onNewAt }: TaskCalendarViewProps) {
  const today = useMemo(() => new Date(), []);
  const todayKey = dateKey(today);
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedKey, setSelectedKey] = useState(todayKey);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      if (!task.dueDate) continue;
      const due = new Date(task.dueDate);
      if (Number.isNaN(due.getTime())) continue;
      const key = dateKey(due);
      const list = map.get(key);
      if (list) list.push(task);
      else map.set(key, [task]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        const aDone = a.status === 'done' ? 1 : 0;
        const bDone = b.status === 'done' ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return Date.parse(a.dueDate ?? '') - Date.parse(b.dueDate ?? '');
      });
    }
    return map;
  }, [tasks]);

  const days = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const gridStart = addDays(first, -offset);
    return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  }, [cursor]);

  const overdueTasks = useMemo(() => tasks.filter((t) => isOverdue(t, today)), [tasks, today]);
  const selectedTasks = tasksByDate.get(selectedKey) ?? [];
  const selectedDate = parseDateKey(selectedKey);
  const monthLabel = cursor.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });

  const goMonth = (delta: number) => {
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1);
    setCursor(next);
    const selected = parseDateKey(selectedKey);
    if (selected.getFullYear() !== next.getFullYear() || selected.getMonth() !== next.getMonth()) {
      const targetKey =
        next.getFullYear() === today.getFullYear() && next.getMonth() === today.getMonth()
          ? todayKey
          : dateKey(next);
      setSelectedKey(targetKey);
    }
  };

  const goToday = () => {
    setCursor(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedKey(todayKey);
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_330px]">
      <Card className="min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-border/80 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card2 text-primary">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="min-w-[150px] text-[0.9375rem] font-semibold capitalize">{monthLabel}</h3>
          </div>
          {overdueTasks.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setSelectedKey(todayKey);
                setCursor(new Date(today.getFullYear(), today.getMonth(), 1));
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-danger/25 bg-danger/10 px-2.5 py-1 text-xs font-medium text-danger"
              title="Überfällige Aufgaben werden am heutigen Tag hervorgehoben"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {overdueTasks.length} überfällig
            </button>
          ) : null}
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" onClick={() => goMonth(-1)} aria-label="Vorheriger Monat">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="secondary" size="sm" onClick={goToday}>
              Heute
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={() => goMonth(1)} aria-label="Nächster Monat">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[720px]">
            <div className="grid grid-cols-7 border-b border-border/80 bg-card2/40">
              {WEEKDAY_HEADERS.map((label) => (
                <div key={label} className="px-2 py-2 text-center text-[0.6875rem] font-semibold uppercase tracking-[0.1em] text-muted">
                  {label}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((day) => {
                const key = dateKey(day);
                const inMonth = day.getMonth() === cursor.getMonth();
                const isToday = key === todayKey;
                const isSelected = key === selectedKey;
                const dayTasks = tasksByDate.get(key) ?? [];
                const openCount = dayTasks.filter((t) => t.status !== 'done').length;
                const doneCount = dayTasks.length - openCount;
                const visible = dayTasks.slice(0, 3);
                return (
                  <div
                    key={key}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedKey(key)}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedKey(key);
                      }
                    }}
                    aria-label={`${formatDateLong(day)}: ${dayTasks.length} Aufgaben`}
                    aria-pressed={isSelected}
                    className={cn(
                      'group relative min-h-[112px] cursor-pointer border-b border-r border-border/55 p-1.5 text-left align-top transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]',
                      inMonth ? 'bg-card hover:bg-hover/30' : 'bg-card2/25 hover:bg-hover/25',
                      isSelected && 'bg-primary/[0.06] ring-1 ring-inset ring-primary/50',
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <span
                        className={cn(
                          'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-medium tabular-nums',
                          isToday
                            ? 'bg-primary font-semibold text-[var(--primary-foreground)]'
                            : inMonth
                              ? 'text-foreground'
                              : 'text-muted/55',
                        )}
                      >
                        {day.getDate()}
                      </span>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onNewAt(key);
                        }}
                        className="flex h-5.5 w-5.5 items-center justify-center rounded-md text-muted opacity-0 transition-opacity hover:bg-primary/12 hover:text-primary focus-visible:opacity-100 group-hover:opacity-100"
                        aria-label={`Neue Aufgabe am ${formatDateLong(day)} anlegen`}
                        title="Aufgabe an diesem Tag anlegen"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="space-y-1">
                      {visible.map((task) => (
                        <button
                          key={task.id}
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedKey(key);
                            onEdit(task);
                          }}
                          className={cn(
                            'flex w-full items-center gap-1 truncate rounded-md border px-1.5 py-0.5 text-left text-[0.6875rem] font-medium leading-tight transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                            chipClass(task.priority, task.status === 'done'),
                          )}
                          title={`${task.title} · ${formatDueLabel(task.dueDate).label}`}
                        >
                          <span className="truncate">{task.title}</span>
                        </button>
                      ))}
                      {dayTasks.length > visible.length ? (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedKey(key);
                          }}
                          className="w-full rounded-md px-1.5 py-0.5 text-left text-[0.6875rem] font-medium text-muted hover:bg-hover hover:text-foreground"
                        >
                          +{dayTasks.length - visible.length} weitere
                        </button>
                      ) : null}
                    </div>

                    {doneCount > 0 && openCount === 0 ? (
                      <CheckCircle2 className="absolute bottom-1.5 right-1.5 h-3.5 w-3.5 text-success/70" aria-hidden="true" />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      <Card className="flex max-h-[calc(100vh-110px)] min-h-[320px] flex-col xl:sticky xl:top-[76px]">
        <div className="border-b border-border/80 px-4 py-3.5">
          <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-primary/85">Ausgewählter Tag</p>
          <h3 className="mt-0.5 text-[0.9375rem] font-semibold leading-snug">{formatDateLong(selectedDate)}</h3>
          <p className="mt-1 text-xs text-muted">
            {selectedTasks.length === 0
              ? 'Keine Aufgaben an diesem Tag'
              : `${selectedTasks.filter((t) => t.status !== 'done').length} offen · ${selectedTasks.filter((t) => t.status === 'done').length} erledigt`}
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {selectedTasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-3 py-8 text-center">
              <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card2 text-muted">
                <CalendarDays className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium text-foreground">Der Tag ist frei</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">Plane eine Aufgabe oder nutze die Zeit zum Wiederholen.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {selectedTasks.map((task) => {
                const done = task.status === 'done';
                const overdue = isOverdue(task, today);
                return (
                  <li
                    key={task.id}
                    className={cn(
                      'rounded-xl border border-border bg-card2/60 p-2.5 transition-colors hover:border-primary/30',
                      done && 'opacity-65',
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5">
                        <Checkbox
                          checked={done}
                          onCheckedChange={() => onToggle(task)}
                          aria-label={done ? `„${task.title}“ wieder öffnen` : `„${task.title}“ als erledigt markieren`}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onEdit(task)}
                          className={cn(
                            'block w-full text-left text-[0.8125rem] font-medium leading-snug hover:text-primary',
                            done && 'text-muted line-through',
                          )}
                        >
                          {task.title}
                        </button>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.6875rem] text-muted">
                          <Badge variant={priorityBadgeVariant(task.priority)} className="px-1.5 py-0 text-[0.625rem]">
                            {PRIORITY_META[task.priority].label}
                          </Badge>
                          {task.dueDate ? (
                            <span className={cn('inline-flex items-center gap-1', overdue && !done && 'text-danger')}>
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {formatDueLabel(task.dueDate, today).label}
                            </span>
                          ) : null}
                          {task.estimatedMinutes > 0 ? <span>{formatMinutes(task.estimatedMinutes, true)}</span> : null}
                        </div>
                        <div className="mt-1 text-[0.6875rem] text-muted/80">Status: {STATUS_META[task.status].label}</div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-border/80 p-3">
          <Button className="w-full" variant="secondary" onClick={() => onNewAt(selectedKey)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Aufgabe an diesem Tag
          </Button>
        </div>
      </Card>
    </div>
  );
}
