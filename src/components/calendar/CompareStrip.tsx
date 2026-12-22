import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, CheckCircle2, Clock, Scale } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CalendarData, CalendarView } from './types';
import { buildComparisonBuckets, type ComparisonBucket } from './utils';

interface CompareStripProps {
  data: CalendarData;
  range: { from: Date; to: Date };
  view: CalendarView;
  moduleId: string;
}

interface TooltipEntry {
  name?: string;
  value?: number;
  dataKey?: string | number;
  color?: string;
  payload?: ComparisonBucket;
}

function ComparisonTooltip({ active, payload }: { active?: boolean; payload?: readonly TooltipEntry[] }) {
  if (!active || !payload || payload.length === 0) return null;
  const bucket = payload[0]?.payload ?? payload[0]?.payload;
  if (!bucket) return null;
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-2xl">
      <p className="mb-1.5 font-medium text-foreground">{bucket.fullLabel ?? bucket.label}</p>
      <p className="flex items-center justify-between gap-4 text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-primary" aria-hidden="true" /> Geplant
        </span>
        <span className="font-medium tabular-nums text-foreground">{formatMinutes(bucket.geplant)}</span>
      </p>
      <p className="mt-0.5 flex items-center justify-between gap-4 text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-success" aria-hidden="true" /> Tatsächlich
        </span>
        <span className="font-medium tabular-nums text-foreground">{formatMinutes(bucket.tatsaechlich)}</span>
      </p>
      <p className="mt-1.5 border-t border-border pt-1.5 text-[0.6875rem] text-muted">
        Differenz:{' '}
        <span className={bucket.tatsaechlich >= bucket.geplant ? 'text-success' : 'text-warning'}>
          {bucket.tatsaechlich - bucket.geplant >= 0 ? '+' : '−'}
          {formatMinutes(Math.abs(bucket.tatsaechlich - bucket.geplant))}
        </span>
      </p>
    </div>
  );
}

export function CompareStrip({ data, range, view, moduleId }: CompareStripProps) {
  const { buckets, plannedTotal, actualTotal, plannedCount } = useMemo(
    () => buildComparisonBuckets(data, range.from, range.to, view, moduleId),
    [data, range.from, range.to, view, moduleId],
  );
  const diff = actualTotal - plannedTotal;
  const ratio = plannedTotal > 0 ? Math.round((actualTotal / plannedTotal) * 100) : null;
  const hasData = buckets.some((bucket) => bucket.geplant > 0 || bucket.tatsaechlich > 0);

  return (
    <Card className="mb-4 p-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(300px,360px)_1fr] xl:items-center">
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Scale className="h-4 w-4 text-primary" aria-hidden="true" />
              Geplant vs. tatsächlich
            </h3>
            <span className="text-[0.6875rem] text-muted">
              {plannedCount} {plannedCount === 1 ? 'Lernblock' : 'Lernblöcke'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2">
            <div className="rounded-xl border border-border bg-card2/60 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
                <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Geplant
              </p>
              <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">{formatMinutes(plannedTotal)}</p>
            </div>
            <div className="rounded-xl border border-border bg-card2/60 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
                <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" /> Tatsächlich
              </p>
              <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">{formatMinutes(actualTotal)}</p>
            </div>
            <div className="rounded-xl border border-border bg-card2/60 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
                <Scale className="h-3.5 w-3.5 text-warning" aria-hidden="true" /> Differenz
              </p>
              <p
                className={cn(
                  'mt-0.5 text-base font-semibold tabular-nums',
                  diff === 0 ? 'text-foreground' : diff > 0 ? 'text-success' : 'text-warning',
                )}
              >
                {diff === 0 ? '0 Min.' : `${diff > 0 ? '+' : '−'}${formatMinutes(Math.abs(diff))}`}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card2/60 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
                <BarChart3 className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Erfüllung
              </p>
              <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">
                {ratio === null ? '–' : `${ratio} %`}
              </p>
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-4 text-[0.6875rem] text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-primary" aria-hidden="true" /> Geplante Lernzeit
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-success" aria-hidden="true" /> Abgeschlossene Fokuszeit
            </span>
          </div>
        </div>

        <div className="h-[122px] min-w-0" aria-label="Diagramm: geplante und tatsächliche Lernzeit im Vergleich">
          {hasData ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={buckets} margin={{ top: 6, right: 4, left: -24, bottom: 0 }} barGap={2}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                  minTickGap={8}
                  tick={{ fontSize: 10.5, fill: 'var(--muted)' }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={44}
                  tick={{ fontSize: 10.5, fill: 'var(--muted)' }}
                  tickFormatter={(value: number) => `${value}m`}
                />
                <RechartsTooltip content={<ComparisonTooltip />} cursor={{ fill: 'var(--hover)', opacity: 0.55 }} />
                <Bar dataKey="geplant" name="Geplant" fill="var(--primary)" radius={[3, 3, 0, 0]} maxBarSize={18} />
                <Bar dataKey="tatsaechlich" name="Tatsächlich" fill="var(--success)" radius={[3, 3, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-border bg-card2/30 text-xs text-muted">
              In diesem Zeitraum gibt es noch keine geplanten oder erfassten Lernzeiten.
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
