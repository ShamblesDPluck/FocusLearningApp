import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Card } from './card';

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  hint?: React.ReactNode;
  trend?: { value: number; label?: string } | null;
  accent?: string;
  className?: string;
  onClick?: () => void;
}

export function StatCard({ label, value, icon: Icon, hint, trend, accent, className, onClick }: StatCardProps) {
  const trendValue = trend?.value;
  const trendDirection = trendValue === undefined || trendValue === null ? null : trendValue > 0 ? 'up' : trendValue < 0 ? 'down' : 'flat';
  const TrendIcon = trendDirection === 'up' ? ArrowUpRight : trendDirection === 'down' ? ArrowDownRight : Minus;
  const trendColor =
    trendDirection === 'up' ? 'text-success' : trendDirection === 'down' ? 'text-danger' : 'text-muted';
  return (
    <Card
      className={cn(
        'relative overflow-hidden p-4 transition-colors',
        onClick && 'cursor-pointer hover:border-primary/35 hover:bg-card',
        className,
      )}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      {accent ? (
        <span
          className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full opacity-[0.08] blur-2xl"
          style={{ backgroundColor: accent }}
          aria-hidden="true"
        />
      ) : null}
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-muted">{label}</p>
        {Icon ? (
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card2 text-muted"
            style={accent ? { color: accent, borderColor: `color-mix(in srgb, ${accent} 25%, transparent)` } : undefined}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <div className="mt-1.5 text-[1.55rem] font-semibold leading-tight tracking-[-0.02em] text-foreground tabular-nums">{value}</div>
      {trend || hint ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          {trendValue !== undefined && trendValue !== null ? (
            <span className={cn('inline-flex items-center gap-0.5 font-medium tabular-nums', trendColor)}>
              <TrendIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {Math.abs(Math.round(trendValue))} %
            </span>
          ) : null}
          {trend?.label ? <span className="text-muted">{trend.label}</span> : null}
          {hint ? <span className="text-muted">{hint}</span> : null}
        </div>
      ) : null}
    </Card>
  );
}
