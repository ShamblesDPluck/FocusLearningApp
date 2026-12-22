import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, BarChart3, BookOpen, Clock, Layers, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { StatCard } from '@/components/ui/stat-card';
import { api, extractErrorMessage } from '@/lib/api';
import { formatDateLong, formatDateShort, formatMinutes, formatNumber } from '@/lib/format';
import { ForecastChart } from './ForecastChart';
import type { OverviewData, ReviewHistoryPoint } from './types';

interface StatsTabProps {
  overview: OverviewData;
  onRefresh: () => void;
  onOpenCard: (cardId: string) => void;
}

const tooltipStyle = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 12,
  boxShadow: '0 16px 40px -18px rgba(0,0,0,0.55)',
  fontSize: 12,
  color: 'var(--text)',
  padding: '8px 12px',
};

export function StatsTab({ overview, onRefresh, onOpenCard }: StatsTabProps) {
  const [history, setHistory] = useState<ReviewHistoryPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { stats, forecast, difficultCardsList } = overview;

  const loadHistory = () => {
    setLoading(true);
    setError(null);
    api
      .get<{ reviews: ReviewHistoryPoint[] }>('/flashcards/reviews', { days: 30 })
      .then((res) => setHistory(res.reviews ?? []))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats.totalReviews]);

  const activeDays = history.filter((day) => day.count > 0).length;
  const maxDay = history.reduce((best, day) => (day.count > best.count ? day : best), { date: '', count: 0, avgRating: 0 });
  const averageReviewsPerActiveDay = activeDays > 0 ? history.reduce((sum, day) => sum + day.count, 0) / activeDays : 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Karten gesamt" value={formatNumber(stats.totalCards)} icon={Layers} accent="var(--primary)" hint={`${stats.suspendedCards} ausgesetzt`} />
        <StatCard label="Heute wiederholt" value={formatNumber(stats.reviewedToday)} icon={Clock} accent="var(--success)" hint={`${stats.totalReviews} insgesamt`} />
        <StatCard label="Karten-Lernzeit heute" value={formatMinutes(stats.flashcardMinutesToday)} icon={Clock} accent="var(--chart-2)" />
        <StatCard label="Karten-Lernzeit Woche" value={formatMinutes(stats.flashcardMinutesWeek)} icon={Clock} accent="var(--chart-5)" />
        <StatCard label="Schwierige Karten" value={formatNumber(stats.difficultCards)} icon={AlertTriangle} accent="var(--warning)" hint="Häufig vergessen" />
        <StatCard label="Aktive Lerntage (30 T.)" value={formatNumber(activeDays)} icon={BarChart3} accent="var(--chart-4)" hint={activeDays > 0 ? `Ø ${averageReviewsPerActiveDay.toFixed(1)} / Tag` : 'Noch keine Daten'} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="min-w-0 p-5">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Review-Verlauf (30 Tage)</h3>
              <p className="mt-0.5 text-xs text-muted">Anzahl beantworteter Karten pro Tag</p>
            </div>
            <Button variant="ghost" size="icon-sm" onClick={() => { loadHistory(); onRefresh(); }} aria-label="Statistik aktualisieren" title="Aktualisieren">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
          {loading ? (
            <LoadingState label="Verlauf wird geladen …" className="py-14" />
          ) : error ? (
            <ErrorState message={error} onRetry={loadHistory} />
          ) : history.every((day) => day.count === 0) ? (
            <div className="flex h-[230px] items-center justify-center rounded-xl border border-dashed border-border bg-card2/40 text-xs text-muted">
              Noch keine Wiederholungen in den letzten 30 Tagen.
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={history} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(value) => formatDateShort(String(value)).replace('.', '')}
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                    minTickGap={22}
                  />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={42} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelStyle={{ color: 'var(--text)', fontWeight: 600, marginBottom: 4 }}
                    itemStyle={{ color: 'var(--muted)', fontSize: 12, padding: 0 }}
                    cursor={{ fill: 'var(--hover)', opacity: 0.45 }}
                    labelFormatter={(label) => formatDateLong(String(label))}
                    formatter={(value, name) => [name === 'count' ? `${Number(value)} Wiederholungen` : `${Number(value)}`, name === 'count' ? 'Reviews' : 'Ø Bewertung']}
                  />
                  <Bar dataKey="count" name="count" fill="var(--chart-2)" radius={[5, 5, 2, 2]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          {!loading && !error && maxDay.count > 0 ? (
            <p className="mt-3 text-xs text-muted">
              Stärkster Tag: <span className="font-medium text-foreground">{formatDateLong(maxDay.date)}</span> mit {maxDay.count} Wiederholungen.
            </p>
          ) : null}
        </Card>

        <Card className="min-w-0 p-5">
          <div className="mb-3">
            <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Kommende Wiederholungen</h3>
            <p className="mt-0.5 text-xs text-muted">FSRS-Prognose für die nächsten 14 Tage – inklusive überfälliger Karten heute</p>
          </div>
          <ForecastChart data={forecast} height={240} />
        </Card>
      </div>

      <Card className="min-w-0 p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Schwierige Karten</h3>
            <p className="mt-0.5 text-xs text-muted">Karten mit vielen Fehlversuchen oder hoher FSRS-Schwierigkeit</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/25 bg-warning/10 px-2.5 py-1 text-[0.6875rem] font-medium text-warning">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> {stats.difficultCards} Karten
          </span>
        </div>
        {difficultCardsList.length === 0 ? (
          <EmptyState
            compact
            icon={BookOpen}
            title="Keine schwierigen Karten"
            description="Sobald eine Karte zweimal vergessen wurde oder eine hohe Schwierigkeit erreicht, erscheint sie hier."
          />
        ) : (
          <ul className="divide-y divide-border">
            {difficultCardsList.map((card) => (
              <li key={card.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5 first:pt-0 last:pb-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.8125rem] text-foreground">{card.front || 'Leere Karte'}</span>
                  <span className="block truncate text-[0.6875rem] text-muted">
                    {card.deckName} · {card.lapses} {card.lapses === 1 ? 'Fehlversuch' : 'Fehlversuche'} · Schwierigkeit {card.difficulty.toLocaleString('de-DE')}
                  </span>
                </span>
                <Button variant="secondary" size="xs" onClick={() => onOpenCard(card.id)}>
                  Bearbeiten
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
