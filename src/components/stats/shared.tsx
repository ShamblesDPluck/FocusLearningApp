import { useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Tooltip } from 'recharts';
import { Card } from '@/components/ui/card';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

export const CHART_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)',
];

export const tooltipContentStyle: CSSProperties = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 12,
  boxShadow: '0 16px 40px -18px rgba(0,0,0,0.55)',
  fontSize: 12,
  color: 'var(--text)',
  padding: '8px 12px',
};

export const tooltipLabelStyle: CSSProperties = {
  color: 'var(--text)',
  fontWeight: 600,
  marginBottom: 4,
};

export const tooltipItemStyle: CSSProperties = {
  color: 'var(--muted)',
  fontSize: 12,
  padding: 0,
};

export function shortDayLabel(dateKeyValue: string): string {
  if (!dateKeyValue || dateKeyValue.length < 10) return dateKeyValue;
  return `${dateKeyValue.slice(8, 10)}.${dateKeyValue.slice(5, 7)}.`;
}

export function longDayLabel(dateKeyValue: string): string {
  if (!dateKeyValue || dateKeyValue.length < 10) return dateKeyValue;
  const [y, m, d] = dateKeyValue.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export const WEEKDAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WEEKDAY_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

export function modeLabel(mode: string): string {
  const map: Record<string, string> = {
    pomodoro: 'Pomodoro',
    countdown: 'Countdown',
    stopwatch: 'Stoppuhr',
    flowtime: 'Flowtime',
    deep_work: 'Deep Work',
  };
  return map[mode] ?? (mode || 'Unbekannt');
}

export function formatRating(value: number | null | undefined): string {
  if (value === null || value === undefined) return '–';
  return `${formatNumber(value, 1)} / 5`;
}

export function ChartTooltip({
  valueFormatter,
  labelFormatter,
  suffix = ' Min.',
  hideLabel = false,
}: {
  valueFormatter?: (value: number, name: string) => string;
  labelFormatter?: (label: string) => string;
  suffix?: string;
  hideLabel?: boolean;
}) {
  return (
    <Tooltip
      contentStyle={tooltipContentStyle}
      labelStyle={tooltipLabelStyle}
      itemStyle={tooltipItemStyle}
      cursor={{ fill: 'var(--hover)', opacity: 0.45 }}
      wrapperStyle={{ outline: 'none', zIndex: 30 }}
      labelFormatter={(label) => (hideLabel ? '' : labelFormatter ? labelFormatter(String(label ?? '')) : String(label ?? ''))}
      formatter={(value, name) => {
        const numeric = Number(value);
        const label = String(name ?? '');
        return [valueFormatter ? valueFormatter(Number.isFinite(numeric) ? numeric : 0, label) : `${formatNumber(Number.isFinite(numeric) ? numeric : 0, 1)}${suffix}`, label];
      }}
    />
  );
}

export function ChartCard({
  title,
  description,
  actions,
  children,
  className,
  contentClassName,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <Card className={cn('flex min-w-0 flex-col p-5', className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">{title}</h3>
          {description ? <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </div>
      <div className={cn('min-w-0 flex-1', contentClassName)}>{children}</div>
    </Card>
  );
}

export function EmptyChart({ message, height = 240 }: { message: string; height?: number }) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card2/40 px-4 text-center"
      style={{ height }}
    >
      <p className="max-w-xs text-xs leading-relaxed text-muted">{message}</p>
    </div>
  );
}

export function DeltaBadge({ value, inverse = false }: { value: number; inverse?: boolean }) {
  const rounded = Math.round(value * 10) / 10;
  const positive = inverse ? rounded < 0 : rounded > 0;
  const negative = inverse ? rounded > 0 : rounded < 0;
  const sign = rounded > 0 ? '+' : '';
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-lg border px-1.5 py-0.5 text-[0.6875rem] font-medium tabular-nums',
        positive && 'border-success/25 bg-success/10 text-success',
        negative && 'border-danger/25 bg-danger/10 text-danger',
        !positive && !negative && 'border-border bg-card2 text-muted',
      )}
    >
      {sign}
      {formatNumber(rounded, 1)} %
    </span>
  );
}

/** Einfacher schwebender Tooltip für SVG-/CSS-Heatmaps. */
export function useHoverTip() {
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const bind = (text: string) => ({
    onMouseEnter: (event: React.MouseEvent) => setTip({ x: event.clientX, y: event.clientY, text }),
    onMouseMove: (event: React.MouseEvent) => setTip({ x: event.clientX, y: event.clientY, text }),
    onMouseLeave: () => setTip(null),
  });
  const node =
    tip && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="pointer-events-none fixed z-[220] max-w-[280px] rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium leading-snug text-foreground shadow-2xl"
            style={{
              left: Math.min(tip.x + 14, Math.max(8, window.innerWidth - 292)),
              top: Math.max(8, tip.y - 46),
            }}
            role="tooltip"
          >
            {tip.text}
          </div>,
          document.body,
        )
      : null;
  return { bind, node };
}

export function ChartLegend({ items }: { items: { name: string; color: string; value?: string }[] }) {
  return (
    <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {items.map((item) => (
        <li key={item.name} className="flex items-center gap-1.5 text-xs text-muted">
          <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: item.color }} aria-hidden="true" />
          <span className="truncate">{item.name}</span>
          {item.value ? <span className="tabular-nums text-foreground/80">{item.value}</span> : null}
        </li>
      ))}
    </ul>
  );
}
