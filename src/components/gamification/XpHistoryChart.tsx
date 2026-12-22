import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDateShort, formatNumber } from '@/lib/format';

interface XpPoint {
  date: string;
  xp: number;
}

interface TooltipEntry {
  value?: number | string | (number | string)[];
}

function XpTooltip({ active, payload, label }: { active?: boolean; payload?: readonly TooltipEntry[]; label?: string | number }) {
  if (!active || !payload || payload.length === 0) return null;
  const raw = payload[0]?.value;
  const value = Array.isArray(raw) ? Number(raw[0] ?? 0) : Number(raw ?? 0);
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-xl">
      <p className="font-medium text-foreground">{formatDateShort(String(label ?? ''))}</p>
      <p className="mt-0.5 text-muted">
        <span className="font-semibold text-primary tabular-nums">{formatNumber(value)} XP</span> gesammelt
      </p>
    </div>
  );
}

export function XpHistoryChart({ data }: { data: XpPoint[] }) {
  return (
    <div className="h-[230px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="xpHistoryFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.34} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(value: string) => formatDateShort(value)}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={28}
          />
          <YAxis tickLine={false} axisLine={false} width={54} allowDecimals={false} tickFormatter={(value: number) => formatNumber(value)} />
          <Tooltip content={<XpTooltip />} cursor={{ stroke: 'var(--border)' }} />
          <Area
            type="monotone"
            dataKey="xp"
            name="XP"
            stroke="var(--primary)"
            strokeWidth={2}
            fill="url(#xpHistoryFill)"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0, fill: 'var(--primary)' }}
            isAnimationActive
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
