import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type MouseEvent, type PointerEvent } from 'react';
import { Pin, Repeat2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { DisplayItem } from './types';
import {
  DAY_MINUTES,
  DISPLAY_TYPE_META,
  HOUR_HEIGHT,
  SNAP_MINUTES,
  addDaysDate,
  clampNumber,
  combineDateAndMinutes,
  dayKeyOf,
  formatHour,
  isoWeekdayMonFirst,
  itemStyle,
  layoutOverlaps,
  snapToStep,
  startOfLocalDay,
} from './utils';

interface DayWeekViewProps {
  days: Date[];
  items: DisplayItem[];
  loading?: boolean;
  onOpenDay?: (day: Date) => void;
  onCreateAt: (start: Date, end: Date) => void;
  onEditItem: (item: DisplayItem) => void;
  onMoveItem: (item: DisplayItem, newStart: Date, newEnd: Date) => void;
  onResizeItem: (item: DisplayItem, newEnd: Date) => void;
}

interface DayInfo {
  day: Date;
  key: string;
  dayStart: number;
  dayEnd: number;
  isToday: boolean;
  allDay: DisplayItem[];
  timed: { item: DisplayItem; startMs: number; endMs: number }[];
  layout: Map<string, { col: number; cols: number }>;
}

function timeLabel(ms: number): string {
  return new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

export function DayWeekView({
  days,
  items,
  loading = false,
  onOpenDay,
  onCreateAt,
  onEditItem,
  onMoveItem,
  onResizeItem,
}: DayWeekViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ itemKey: string; grabMin: number } | null>(null);
  const resizeRef = useRef<{ item: DisplayItem; startY: number; originalEnd: number; newEnd: number } | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ dayKey: string; minutes: number; itemKey: string } | null>(null);
  const [resizePreview, setResizePreview] = useState<{ key: string; endMs: number } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const singleDay = days.length === 1;
  const firstDayKey = days[0] ? dayKeyOf(days[0]) : '';

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = Math.max(0, 7.5 * HOUR_HEIGHT);
  }, [days.length, firstDayKey]);

  const todayKey = dayKeyOf(nowMs);

  const dayInfos = useMemo<DayInfo[]>(() => {
    return days.map((day) => {
      const localStart = startOfLocalDay(day);
      const nextDay = addDaysDate(localStart, 1);
      const dayStart = localStart.getTime();
      const dayEnd = nextDay.getTime();
      const key = dayKeyOf(day);
      const allDay = items.filter((item) => item.allDay && item.startMs < dayEnd && item.endMs > dayStart);
      const timed = items
        .filter((item) => !item.allDay && item.startMs < dayEnd && item.endMs > dayStart)
        .map((item) => ({
          item,
          startMs: Math.max(item.startMs, dayStart),
          endMs: Math.min(item.endMs, dayEnd),
        }))
        .sort((a, b) => a.startMs - b.startMs || b.endMs - a.endMs);
      const layout = layoutOverlaps(timed.map((entry) => ({ key: entry.item.key, startMs: entry.startMs, endMs: entry.endMs })));
      return {
        day,
        key,
        dayStart,
        dayEnd,
        isToday: key === todayKey,
        allDay,
        timed,
        layout,
      };
    });
  }, [days, items, todayKey]);

  const hasAllDay = dayInfos.some((info) => info.allDay.length > 0);
  const totalHeight = 24 * HOUR_HEIGHT;

  const handleDragStart = (event: DragEvent<HTMLDivElement>, item: DisplayItem) => {
    if (!item.editable) {
      event.preventDefault();
      return;
    }
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const grabMin = clampNumber(((event.clientY - rect.top) / HOUR_HEIGHT) * 60, 0, Math.max(0, (item.endMs - item.startMs) / 60_000));
    dragRef.current = { itemKey: item.key, grabMin };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', item.key);
    setDraggingKey(item.key);
  };

  const clearDrag = () => {
    dragRef.current = null;
    setDraggingKey(null);
    setDropTarget(null);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>, info: DayInfo) => {
    const drag = dragRef.current;
    if (!drag) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const item = items.find((entry) => entry.key === drag.itemKey);
    if (!item) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const y = event.clientY - rect.top;
    const durationMin = Math.min(DAY_MINUTES, Math.max(15, Math.round((item.endMs - item.startMs) / 60_000)));
    const maxStart = Math.max(0, DAY_MINUTES - durationMin);
    const snapped = clampNumber(snapToStep((y / HOUR_HEIGHT) * 60 - drag.grabMin, SNAP_MINUTES), 0, maxStart);
    setDropTarget((prev) =>
      prev && prev.dayKey === info.key && prev.minutes === snapped && prev.itemKey === drag.itemKey
        ? prev
        : { dayKey: info.key, minutes: snapped, itemKey: drag.itemKey },
    );
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>, info: DayInfo) => {
    const drag = dragRef.current;
    if (!drag) return;
    event.preventDefault();
    const item = items.find((entry) => entry.key === drag.itemKey);
    const target = dropTarget && dropTarget.dayKey === info.key ? dropTarget : null;
    clearDrag();
    if (!item || !item.editable) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const y = event.clientY - rect.top;
    const durationMs = item.endMs - item.startMs;
    const durationMin = Math.min(DAY_MINUTES, Math.max(15, Math.round(durationMs / 60_000)));
    const maxStart = Math.max(0, DAY_MINUTES - durationMin);
    const snapped =
      target?.minutes ??
      clampNumber(snapToStep((y / HOUR_HEIGHT) * 60 - drag.grabMin, SNAP_MINUTES), 0, maxStart);
    const newStart = combineDateAndMinutes(info.day, snapped);
    const newEnd = new Date(newStart.getTime() + durationMs);
    onMoveItem(item, newStart, newEnd);
  };

  const handleColumnClick = (event: MouseEvent<HTMLDivElement>, info: DayInfo) => {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const y = event.clientY - rect.top;
    const rawMinutes = (y / HOUR_HEIGHT) * 60;
    const snapped = clampNumber(Math.floor(rawMinutes / 30) * 30, 0, 23 * 60 + 30);
    const start = combineDateAndMinutes(info.day, snapped);
    onCreateAt(start, new Date(start.getTime() + 60 * 60_000));
  };

  const handleResizeStart = (event: PointerEvent<HTMLSpanElement>, item: DisplayItem) => {
    if (!item.editable) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer Capture kann in älteren Umgebungen fehlen.
    }
    resizeRef.current = { item, startY: event.clientY, originalEnd: item.endMs, newEnd: item.endMs };
    setResizePreview({ key: item.key, endMs: item.endMs });
  };

  const handleResizeMove = (event: PointerEvent<HTMLSpanElement>) => {
    const current = resizeRef.current;
    if (!current) return;
    const deltaMinutes = snapToStep(((event.clientY - current.startY) / HOUR_HEIGHT) * 60, SNAP_MINUTES);
    const minEnd = current.item.startMs + 15 * 60_000;
    const maxEnd = current.item.startMs + 24 * 60 * 60_000;
    const newEnd = clampNumber(current.originalEnd + deltaMinutes * 60_000, minEnd, maxEnd);
    current.newEnd = newEnd;
    setResizePreview({ key: current.item.key, endMs: newEnd });
  };

  const handleResizeEnd = (event: PointerEvent<HTMLSpanElement>) => {
    const current = resizeRef.current;
    resizeRef.current = null;
    setResizePreview(null);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignorieren
    }
    if (current && Math.abs(current.newEnd - current.originalEnd) >= 60_000) {
      onResizeItem(current.item, new Date(current.newEnd));
    }
  };

  const handleResizeCancel = () => {
    resizeRef.current = null;
    setResizePreview(null);
  };

  const weekdayShort = (day: Date) => day.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');
  const monthShort = (day: Date) => day.toLocaleDateString('de-DE', { month: 'short' }).replace('.', '');

  return (
    <Card className="relative overflow-hidden">
      {loading ? (
        <div className="pointer-events-none absolute right-4 top-3 z-40 flex items-center gap-2 rounded-full border border-border bg-card/90 px-3 py-1.5 text-xs text-muted shadow-lg backdrop-blur">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
          Aktualisieren …
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <div className={singleDay ? 'min-w-[520px]' : 'min-w-[940px]'}>
          {/* Tagesköpfe */}
          <div className="flex border-b border-border bg-card2/40">
            <div className="w-[58px] shrink-0" />
            {dayInfos.map((info) => (
              <div key={info.key} className="min-w-0 flex-1 border-l border-border px-2 py-2.5">
                {onOpenDay && !singleDay ? (
                  <button
                    type="button"
                    onClick={() => onOpenDay(info.day)}
                    className="group flex w-full items-center justify-center gap-2 rounded-lg px-1 py-0.5 text-center transition-colors hover:bg-hover/70"
                    title="Tagesansicht öffnen"
                  >
                    <span className="flex flex-col items-center leading-tight">
                      <span className={cn('text-[0.6875rem] font-medium uppercase tracking-[0.08em]', info.isToday ? 'text-primary' : 'text-muted')}>
                        {weekdayShort(info.day)}
                      </span>
                      <span className="mt-0.5 flex items-baseline gap-1">
                        <span
                          className={cn(
                            'flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-base font-semibold tabular-nums',
                            info.isToday ? 'bg-primary text-[var(--primary-foreground)]' : 'text-foreground group-hover:text-primary',
                          )}
                        >
                          {info.day.getDate()}
                        </span>
                        <span className="text-[0.6875rem] text-muted">{monthShort(info.day)}</span>
                      </span>
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center justify-center gap-2 text-center">
                    <span className={cn('text-sm font-semibold', info.isToday ? 'text-primary' : 'text-foreground')}>
                      {info.day.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}
                    </span>
                    {info.isToday ? (
                      <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-primary">
                        Heute
                      </span>
                    ) : null}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Ganztägige Termine */}
          {hasAllDay ? (
            <div className="flex border-b border-border bg-card2/20">
              <div className="flex w-[58px] shrink-0 items-start justify-end pr-2 pt-2 text-[0.625rem] font-medium uppercase tracking-wide text-muted">
                <span className="leading-tight">Ganz-<br />tägig</span>
              </div>
              {dayInfos.map((info) => (
                <div key={info.key} className="min-h-[38px] min-w-0 flex-1 space-y-1 border-l border-border px-1.5 py-1.5">
                  {info.allDay.map((item) => {
                    const meta = DISPLAY_TYPE_META[item.type];
                    const Icon = meta.icon;
                    return (
                      <button
                        key={`${info.key}-${item.key}`}
                        type="button"
                        onClick={() => onEditItem(item)}
                        className="flex w-full items-center gap-1.5 truncate rounded-md px-1.5 py-1 text-left text-[0.6875rem] font-medium transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                        style={itemStyle(item)}
                        title={`${item.title} · ganztägig`}
                      >
                        <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className={cn('truncate', item.status === 'completed' && 'line-through opacity-70')}>{item.title}</span>
                        {item.kind === 'deadline' ? <span className="ml-auto shrink-0 text-[0.6rem] opacity-80">Frist</span> : null}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : null}

          {/* Zeitraster */}
          <div ref={scrollRef} className="relative h-[calc(100vh-370px)] min-h-[480px] max-h-[840px] overflow-y-auto">
            <div className="flex" style={{ height: totalHeight }}>
              {/* Stundenspalte */}
              <div className="relative w-[58px] shrink-0 select-none">
                {Array.from({ length: 24 }, (_, hour) => (
                  <div
                    key={hour}
                    className="absolute right-2 -translate-y-1/2 text-[0.6875rem] font-medium tabular-nums text-muted"
                    style={{ top: hour * HOUR_HEIGHT }}
                  >
                    {hour === 0 ? '' : formatHour(hour)}
                  </div>
                ))}
              </div>

              {/* Tagesspalten */}
              {dayInfos.map((info) => {
                const previewForDay = dropTarget && dropTarget.dayKey === info.key ? dropTarget : null;
                const previewItem = previewForDay ? items.find((entry) => entry.key === previewForDay.itemKey) : null;
                const nowOffset = nowMs - info.dayStart;
                const showNow = info.isToday && nowOffset >= 0 && nowOffset <= info.dayEnd - info.dayStart;
                return (
                  <div
                    key={info.key}
                    data-day={info.key}
                    className={cn(
                      'relative min-w-0 flex-1 cursor-crosshair border-l border-border',
                      info.isToday && 'bg-primary/[0.025]',
                    )}
                    style={{
                      backgroundImage:
                        'linear-gradient(to bottom, var(--border) 1px, transparent 1px), linear-gradient(to bottom, transparent 50%, color-mix(in srgb, var(--border) 45%, transparent) 50%, color-mix(in srgb, var(--border) 45%, transparent) calc(50% + 1px), transparent calc(50% + 1px))',
                      backgroundSize: `100% ${HOUR_HEIGHT}px, 100% ${HOUR_HEIGHT}px`,
                    }}
                    onClick={(event) => handleColumnClick(event, info)}
                    onDragOver={(event) => handleDragOver(event, info)}
                    onDrop={(event) => handleDrop(event, info)}
                  >
                    {showNow ? (
                      <div
                        className="pointer-events-none absolute left-0 right-0 z-30 flex items-center"
                        style={{ top: (nowOffset / 3_600_000) * HOUR_HEIGHT }}
                        aria-hidden="true"
                      >
                        <span className="absolute -left-1 h-2 w-2 rounded-full bg-danger shadow-sm" />
                        <span className="h-px w-full bg-danger/80" />
                        <span className="absolute right-1 -top-2 rounded bg-danger px-1 text-[0.5625rem] font-semibold leading-4 text-white">
                          {timeLabel(nowMs)}
                        </span>
                      </div>
                    ) : null}

                    {previewItem && previewForDay ? (
                      <div
                        className="pointer-events-none absolute z-10 rounded-lg border border-dashed border-primary bg-primary/12"
                        style={{
                          top: (previewForDay.minutes / 60) * HOUR_HEIGHT,
                          height: Math.max(20, Math.min(previewItem.endMs - previewItem.startMs, 24 * 3_600_000) / 3_600_000 * HOUR_HEIGHT - 2),
                          left: 2,
                          right: 2,
                        }}
                      >
                        <span className="block px-1.5 pt-1 text-[0.625rem] font-medium text-primary">
                          {timeLabel(info.dayStart + previewForDay.minutes * 60_000)} · {previewItem.title}
                        </span>
                      </div>
                    ) : null}

                    {info.timed.map(({ item, startMs, endMs }) => {
                      const placement = info.layout.get(item.key) ?? { col: 0, cols: 1 };
                      const effectiveEndMs = resizePreview && resizePreview.key === item.key ? Math.max(item.startMs + 15 * 60_000, Math.min(resizePreview.endMs, info.dayEnd)) : endMs;
                      const top = ((startMs - info.dayStart) / 3_600_000) * HOUR_HEIGHT;
                      const height = Math.max(22, ((effectiveEndMs - startMs) / 3_600_000) * HOUR_HEIGHT - 2);
                      const meta = DISPLAY_TYPE_META[item.type];
                      const Icon = meta.icon;
                      const isBeingDragged = draggingKey === item.key;
                      const compact = height < 42;
                      const showLocation = height >= 68 && (item.moduleName || item.description);
                      const widthPct = 100 / placement.cols;
                      const style: CSSProperties = {
                        ...itemStyle(item),
                        top,
                        height,
                        left: `${placement.col * widthPct}%`,
                        width: `calc(${widthPct}% - 3px)`,
                        marginLeft: 1.5,
                        opacity: isBeingDragged ? 0.4 : 1,
                      };
                      return (
                        <div
                          key={`${info.key}-${item.key}`}
                          role="button"
                          tabIndex={0}
                          draggable={item.editable}
                          aria-label={`${item.title}, ${timeLabel(startMs)} bis ${timeLabel(effectiveEndMs)}${item.status === 'missed' ? ', verpasst' : ''}`}
                          onDragStart={(event) => handleDragStart(event, item)}
                          onDragEnd={clearDrag}
                          onClick={(event) => {
                            event.stopPropagation();
                            if (!resizeRef.current) onEditItem(item);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              event.stopPropagation();
                              onEditItem(item);
                            }
                          }}
                          className={cn(
                            'group absolute z-20 overflow-hidden rounded-lg text-left shadow-sm transition-shadow hover:z-30 hover:shadow-lg focus-visible:z-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                            item.editable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
                            resizePreview?.key === item.key && 'ring-2 ring-primary',
                          )}
                          style={style}
                          title={`${item.title} · ${timeLabel(item.startMs)}–${timeLabel(item.endMs)}${item.moduleName ? ` · ${item.moduleName}` : ''}${item.recurrence !== 'none' && item.kind === 'event' ? ' · wiederkehrend' : ''}`}
                        >
                          <div className="flex h-full min-h-0 flex-col px-1.5 py-1">
                            {compact ? (
                              <div className="flex min-w-0 items-center gap-1 text-[0.6875rem] font-semibold leading-none">
                                {item.kind !== 'event' ? <Icon className="h-3 w-3 shrink-0" aria-hidden="true" /> : null}
                                <span className="shrink-0 tabular-nums opacity-85">{timeLabel(startMs)}</span>
                                <span className="truncate">{item.title}</span>
                                {item.fixed && item.source === 'plan' ? <Pin className="h-2.5 w-2.5 shrink-0 opacity-75" aria-hidden="true" /> : null}
                              </div>
                            ) : (
                              <>
                                <div className="flex min-w-0 items-center gap-1 text-[0.6875rem] font-semibold leading-none opacity-90">
                                  {item.kind !== 'event' ? <Icon className="h-3 w-3 shrink-0" aria-hidden="true" /> : null}
                                  <span className="truncate tabular-nums">
                                    {timeLabel(startMs)}–{timeLabel(effectiveEndMs)}
                                  </span>
                                  {item.status === 'missed' ? <span className="shrink-0 rounded bg-danger/20 px-1 text-[0.5625rem] leading-4 text-danger">verpasst</span> : null}
                                  {item.type === 'session' ? <span className="shrink-0 rounded bg-success/20 px-1 text-[0.5625rem] leading-4 text-success">erfasst</span> : null}
                                  {item.fixed && item.source === 'plan' ? (
                                    <Pin className="ml-auto h-3 w-3 shrink-0 opacity-70" aria-label="Fixiert" />
                                  ) : item.recurrence !== 'none' && item.kind === 'event' ? (
                                    <Repeat2 className="ml-auto h-3 w-3 shrink-0 opacity-70" aria-label="Wiederkehrend" />
                                  ) : null}
                                </div>
                                <p className={cn('mt-0.5 min-w-0 break-words text-[0.75rem] font-medium leading-tight', height >= 58 ? 'line-clamp-2' : 'truncate')}>
                                  {item.title}
                                </p>
                                {showLocation ? (
                                  <p className="mt-auto truncate pt-1 text-[0.625rem] leading-none opacity-75">
                                    {item.moduleName || item.description}
                                  </p>
                                ) : null}
                              </>
                            )}
                          </div>

                          {item.editable ? (
                            <span
                              role="separator"
                              aria-label={`Dauer von ${item.title} anpassen`}
                              title="Ziehen, um die Dauer zu ändern"
                              draggable={false}
                              onDragStart={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                              }}
                              onPointerDown={(event) => handleResizeStart(event, item)}
                              onPointerMove={handleResizeMove}
                              onPointerUp={handleResizeEnd}
                              onPointerCancel={handleResizeCancel}
                              onClick={(event) => event.stopPropagation()}
                              className="absolute inset-x-0 bottom-0 z-30 flex h-2.5 cursor-ns-resize items-center justify-center opacity-0 transition-opacity hover:opacity-100 group-hover:opacity-100"
                            >
                              <span className="h-1 w-6 rounded-full bg-current opacity-40" aria-hidden="true" />
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function weekdayLabelForDay(day: Date): string {
  return `${isoWeekdayMonFirst(day)}`;
}
