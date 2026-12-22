import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDateLong, formatDateShort } from '@/lib/format';
import type { ForecastPoint } from './types';

const tooltipStyle = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 12,
  boxShadow: '0 16px 40px -18px rgba(0,0,0,0.55)',
  fontSize: 12,
  color: 'var(--text)',
  padding: '8px 12px',
};

export function ForecastChart({ data, height = 220 }: { data: ForecastPoint[]; height?: number }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(value) => formatDateShort(String(value)).replace('.', '')}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
            minTickGap={18}
          />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={42} />
          <Tooltip
            contentStyle={tooltipStyle}
            labelStyle={{ color: 'var(--text)', fontWeight: 600, marginBottom: 4 }}
            itemStyle={{ color: 'var(--muted)', fontSize: 12, padding: 0 }}
            cursor={{ fill: 'var(--hover)', opacity: 0.45 }}
            labelFormatter={(label) => formatDateLong(String(label))}
            formatter={(value) => [`${Number(value)} Karten`, 'Fällig']}
          />
          <Bar dataKey="count" name="Fällige Karten" fill="var(--chart-1)" radius={[5, 5, 2, 2]} maxBarSize={26} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
