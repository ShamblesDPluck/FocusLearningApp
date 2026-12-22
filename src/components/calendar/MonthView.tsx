import { useMemo, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { Plus } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { DisplayItem } from './types';
import {
  DISPLAY_TYPE_META,
  addDaysDate,
  combineDateAndMinutes,
  dayKeyOf,
  hexToRgba,
  minutesOfLocalDay,
  monthGridItems,
  startOfLocalDay,
} from './utils';

interface MonthViewProps {
  days: Date[];
  monthIndex: number;
  items: DisplayItem[];
  loading?: boolean;
  onOpenDay: (day: Date) => void;
  onCreateAt: (start: Date, end: Date) => void;
  onEditItem: (item: DisplayItem) => void;
  onMoveItem: (item: DisplayItem, newStart: Date, newEnd: Date) => void;
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MAX_CHIPS = 3;

export function MonthView({ days, monthIndex, items, loading = false, onOpenDay, onCreateAt, onEditItem, onMoveItem }: MonthViewProps) {
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [dropKey, setDropKey] = useState<string | null>(null);
  const byDay = useMemo(() => monthGridItems(items, days), [items, days]);
  const todayKey = dayKeyOf(new Date());

  const handleDragStart = (event: DragEvent<HTMLDivElement>, item: DisplayItem) => {
    if (!item.editable) {
      event.preventDefault();
      return;
    }
    event.stopPropagation();
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-focusflow-calendar', JSON.stringify({ key: item.key }));
    event.dataTransfer.setData('text/plain', item.key);
    setDraggingKey(item.key);
  };

  const clearDrag = () => {
    setDraggingKey(null);
    setDropKey(null);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>, day: Date) => {
    event.preventDefault();
    let key = draggingKey;
    if (!key) {
      try {
        const raw = event.dataTransfer.getData('application/x-focusflow-calendar');
        if (raw) key = (JSON.parse(raw) as { key?: string }).key ?? null;
      } catch {
        key = event.dataTransfer.getData('text/plain') || null;
      }
    }
    clearDrag();
    if (!key) return;
    const item = items.find((entry) => entry.key === key);
    if (!item || !item.editable) return;
    const base = startOfLocalDay(day);
    const newStart = item.allDay ? base : combineDateAndMinutes(day, minutesOfLocalDay(new Date(item.startMs)));
    const duration = Math.max(15 * 60_000, item.endMs - item.startMs);
    const newEnd = new Date(newStart.getTime() + duration);
    if (newStart.getTime() === item.startMs) return;
    onMoveItem(item, newStart, newEnd);
  };

  const openCreateOnDay = (day: Date) => {
    const start = combineDateAndMinutes(day, 9 * 60);
    onCreateAt(start, new Date(start.getTime() + 60 * 60_000));
  };

  const handleCellDoubleClick = (event: MouseEvent<HTMLDivElement>, day: Date) => {
    const target = event.target as HTMLElement;
    if (target.closest('[data-calendar-chip]') || target.closest('button')) return;
    openCreateOnDay(day);
  };

  const handleChipKeyDown = (event: KeyboardEvent<HTMLDivElement>, item: DisplayItem) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onEditItem(item);
    }
  };

  return (
    <Card className="relative overflow-hidden">
      {loading ? (
        <div className="pointer-events-none absolute right-4 top-3 z-40 flex items-center gap-2 rounded-full border border-border bg-card/90 px-3 py-1.5 text-xs text-muted shadow-lg backdrop-blur">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
          Aktualisieren …
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <div className="min-w-[780px]">
          <div className="grid grid-cols-7 border-b border-border bg-card2/40">
            {WEEKDAYS.map((label) => (
              <div
                key={label}
                className={cn(
                  'px-2 py-2.5 text-center text-[0.6875rem] font-semibold uppercase tracking-[0.1em]',
                  label === 'Sa' || label === 'So' ? 'text-muted/70' : 'text-muted',
                )}
              >
                {label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {days.map((day) => {
              const key = dayKeyOf(day);
              const dayItems = byDay.get(key) ?? [];
              const visible = dayItems.slice(0, MAX_CHIPS);
              const hiddenCount = dayItems.length - visible.length;
              const isToday = key === todayKey;
              const inMonth = day.getMonth() === monthIndex;
              const isWeekend = day.getDay() === 0 || day.getDay() === 6;
              const isDropTarget = dropKey === key;

              return (
                <div
                  key={key}
                  data-calendar-day={key}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'move';
                    if (dropKey !== key) setDropKey(key);
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      setDropKey((prev) => (prev === key ? null : prev));
                    }
                  }}
                  onDrop={(event) => handleDrop(event, day)}
                  onDoubleClick={(event) => handleCellDoubleClick(event, day)}
                  className={cn(
                    'group relative flex min-h-[116px] flex-col gap-1 border-b border-r border-border p-1.5 transition-colors',
                    !inMonth && 'bg-card2/25',
                    isWeekend && inMonth && 'bg-card2/15',
                    isToday && 'bg-primary/[0.035]',
                    isDropTarget && 'bg-primary/[0.07] ring-2 ring-inset ring-primary/60',
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => onOpenDay(day)}
                      className={cn(
                        'flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                        isToday
                          ? 'bg-primary text-[var(--primary-foreground)]'
                          : inMonth
                            ? 'text-foreground hover:bg-hover'
                            : 'text-muted/60 hover:bg-hover hover:text-foreground',
                      )}
                      title="Tagesansicht öffnen"
                    >
                      {day.getDate()}
                    </button>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        openCreateOnDay(day);
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-muted opacity-0 transition-all hover:bg-hover hover:text-primary focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] group-hover:opacity-100"
                      aria-label={`Neuen Termin am ${day.toLocaleDateString('de-DE')} anlegen`}
                      title="Neuer Termin an diesem Tag"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    {visible.map((item) => {
                      const meta = DISPLAY_TYPE_META[item.type];
                      const Icon = meta.icon;
                      const isBeingDragged = draggingKey === item.key;
                      const chipStyle = {
                        backgroundColor: hexToRgba(item.color, item.status === 'missed' ? 0.07 : 0.14),
                        borderLeft: `3px solid ${item.color}`,
                        color: 'var(--text)',
                        outline: item.status === 'missed' ? `1px dashed ${hexToRgba(item.color, 0.55)}` : undefined,
                        outlineOffset: item.status === 'missed' ? '-1px' : undefined,
                        opacity: isBeingDragged ? 0.4 : 1,
                      };
                      return (
                        <div
                          key={item.key}
                          data-calendar-chip={item.key}
                          role="button"
                          tabIndex={0}
                          draggable={item.editable}
                          onDragStart={(event) => handleDragStart(event, item)}
                          onDragEnd={clearDrag}
                          onClick={(event) => {
                            event.stopPropagation();
                            onEditItem(item);
                          }}
                          onKeyDown={(event) => handleChipKeyDown(event, item)}
                          className={cn(
                            'flex w-full min-w-0 items-center gap-1 rounded-md px-1.5 py-[3px] text-left text-[0.6875rem] font-medium leading-tight transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                            item.editable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
                            item.status === 'completed' && 'line-through opacity-70',
                          )}
                          style={chipStyle}
                          title={`${item.title}${item.allDay ? ' · ganztägig' : ''}${item.status === 'missed' ? ' · verpasst' : ''}${item.moduleName ? ` · ${item.moduleName}` : ''}`}
                          aria-label={`${item.title}${item.allDay ? ', ganztägig' : `, ${new Date(item.startMs).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`}`}
                        >
                          {item.kind !== 'event' ? (
                            <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                          ) : null}
                          {!item.allDay ? (
                            <span className="shrink-0 tabular-nums opacity-70">
                              {new Date(item.startMs).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          ) : null}
                          <span className="truncate">{item.title}</span>
                        </div>
                      );
                    })}
                    {hiddenCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => onOpenDay(day)}
                        className="mt-auto w-fit rounded px-1.5 py-0.5 text-left text-[0.6875rem] font-medium text-muted transition-colors hover:bg-hover hover:text-foreground"
                      >
                        +{hiddenCount} weitere
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}

/** Hilfsfunktion für Semester-Miniaturen: Datum um n Tage verschieben. */
export function shiftDay(day: Date, amount: number): Date {
  return addDaysDate(day, amount);
}
