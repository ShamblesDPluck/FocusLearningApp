import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  CalendarDays,
  Clock,
  NotebookPen,
  RefreshCw,
  Search,
  Smile,
  Target,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { StatCard } from '@/components/ui/stat-card';
import { api, extractErrorMessage } from '@/lib/api';
import { formatMinutes, formatNumber, formatTime, formatDateLong, parseDateKey } from '@/lib/format';
import { cn } from '@/lib/utils';
import { modeLabel } from './shared';
import type { JournalEntry, JournalResponse } from './types';

type JournalScope = 'journal' | 'history';

interface JournalStats {
  journalCount: number;
  avgConcentration: number | null;
  avgSatisfaction: number | null;
  avgSuccess: number | null;
}

function RatingScale({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-xl border border-border/70 bg-card2/50 px-3 py-2">
      <p className="text-[0.65rem] font-medium uppercase tracking-wider text-muted">{label}</p>
      {value === null ? (
        <p className="mt-1 text-sm font-medium text-muted">Nicht bewertet</p>
      ) : (
        <div className="mt-1.5 flex items-center gap-2">
          <span className="flex items-center gap-1" role="img" aria-label={`${label}: ${value} von 5`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <span
                key={n}
                className={cn(
                  'h-2.5 w-2.5 rounded-full',
                  n <= value ? 'bg-primary' : 'bg-hover ring-1 ring-border',
                )}
                aria-hidden="true"
              />
            ))}
          </span>
          <span className="text-xs font-semibold tabular-nums text-foreground">{value}/5</span>
        </div>
      )}
    </div>
  );
}

function TextBlock({ label, text, accent = false }: { label: string; text: string; accent?: boolean }) {
  if (!text.trim()) return null;
  return (
    <div className={cn('rounded-xl border p-3.5', accent ? 'border-primary/20 bg-primary/[0.04]' : 'border-border/70 bg-card2/40')}>
      <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1.5 whitespace-pre-wrap break-words text-[0.8125rem] leading-relaxed text-foreground/90">{text}</p>
    </div>
  );
}

function JournalEntryCard({ entry }: { entry: JournalEntry }) {
  const started = new Date(entry.startedAt);
  const day = String(started.getDate()).padStart(2, '0');
  const month = started.toLocaleDateString('de-DE', { month: 'short' });
  const year = started.getFullYear();
  const weekday = started.toLocaleDateString('de-DE', { weekday: 'short' });
  const hasRatings =
    entry.concentration !== null || entry.success !== null || entry.difficulty !== null || entry.satisfaction !== null;
  const color = entry.moduleColor && /^#[0-9a-fA-F]{6}$/.test(entry.moduleColor) ? entry.moduleColor : '#64748B';

  return (
    <article className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)] sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="flex shrink-0 flex-row items-center gap-2.5 sm:w-[76px] sm:flex-col sm:items-center sm:gap-0 sm:border-r sm:border-border sm:pr-4 sm:text-center">
          <span className="text-[1.6rem] font-semibold leading-none tabular-nums text-foreground">{day}</span>
          <span className="text-[0.6875rem] font-medium uppercase tracking-wider text-muted sm:mt-1">{month} {year}</span>
          <span className="text-[0.6875rem] text-muted sm:mt-0.5">{weekday}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            {entry.moduleName ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card2 px-2.5 py-1 text-xs font-medium text-foreground">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
                {entry.moduleName}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-border bg-card2 px-2.5 py-1 text-xs text-muted">Ohne Fach</span>
            )}
            {entry.taskTitle ? <span className="text-xs font-medium text-foreground/90">{entry.taskTitle}</span> : null}
            <span className="inline-flex items-center gap-1 text-xs tabular-nums text-muted">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {formatTime(entry.startedAt)}
              {entry.endedAt ? `–${formatTime(entry.endedAt)}` : ''} · {formatMinutes(entry.focusSeconds / 60)} Fokus
            </span>
            {entry.mode ? (
              <span className="rounded-md border border-border bg-card2 px-1.5 py-0.5 text-[0.65rem] text-muted">{modeLabel(entry.mode)}</span>
            ) : null}
            {entry.method ? (
              <span className="rounded-md border border-primary/20 bg-primary/8 px-1.5 py-0.5 text-[0.65rem] text-primary">{entry.method}</span>
            ) : null}
          </div>

          {entry.goal ? (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-muted">
              <Target className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span><span className="font-medium text-foreground/80">Lernziel:</span> {entry.goal}</span>
            </p>
          ) : null}

          <div className="mt-3.5">
            {hasRatings ? (
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                <RatingScale label="Konzentration" value={entry.concentration} />
                <RatingScale label="Lernerfolg" value={entry.success} />
                <RatingScale label="Schwierigkeit" value={entry.difficulty} />
                <RatingScale label="Zufriedenheit" value={entry.satisfaction} />
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border bg-card2/30 px-3.5 py-2.5 text-xs text-muted">
                Für diese Sitzung wurde keine Bewertung abgegeben.
              </p>
            )}
          </div>

          {(entry.learned ||
            entry.repeatText ||
            entry.nextStep ||
            entry.distractionText ||
            entry.note ||
            entry.breakSeconds > 0 ||
            entry.pauseSeconds > 0) && (
            <div className="mt-3 grid gap-2.5 md:grid-cols-2">
              <TextBlock label="Was habe ich gelernt?" text={entry.learned} accent />
              <TextBlock label="Was möchte ich als Nächstes bearbeiten?" text={entry.nextStep} accent />
              <TextBlock label="Was muss ich wiederholen?" text={entry.repeatText} />
              <TextBlock label="Was hat mich abgelenkt?" text={entry.distractionText} />
              {entry.note ? <TextBlock label="Notizen aus der Sitzung" text={entry.note} /> : null}
              {entry.breakSeconds > 0 || entry.pauseSeconds > 0 ? (
                <div className="rounded-xl border border-border/70 bg-card2/40 p-3.5 md:col-span-2">
                  <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted">Pausen &amp; Unterbrechungen</p>
                  <p className="mt-1.5 text-[0.8125rem] text-muted">
                    Pausen: {formatMinutes(entry.breakSeconds / 60)} · Manuelle Unterbrechungen: {formatMinutes(entry.pauseSeconds / 60)}
                  </p>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export function JournalTab() {
  const [scope, setScope] = useState<JournalScope>('journal');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [stats, setStats] = useState<JournalStats | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const requestId = useRef(0);
  const limit = 15;

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchPage = useCallback(
    async (offset: number, append: boolean) => {
      const id = ++requestId.current;
      if (append) setLoadingMore(true);
      else {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await api.get<JournalResponse>('/journal', {
          scope,
          q: debounced || undefined,
          limit,
          offset,
        });
        if (requestId.current !== id) return;
        setEntries((prev) => (append ? [...prev, ...res.entries] : res.entries));
        setTotal(res.total);
        setStats(res.stats);
      } catch (err) {
        if (requestId.current === id) setError(extractErrorMessage(err));
      } finally {
        if (requestId.current === id) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [scope, debounced],
  );

  useEffect(() => {
    void fetchPage(0, false);
  }, [fetchPage, retry]);

  // Neue Suche/Scope: alte Einträge sofort ausblenden, damit keine falschen Treffer sichtbar bleiben.
  useEffect(() => {
    setEntries([]);
    setTotal(0);
  }, [scope, debounced]);

  const hasMore = entries.length < total;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Journal-Einträge"
          value={formatNumber(stats?.journalCount ?? 0)}
          icon={NotebookPen}
          hint={`${formatNumber(total)} ${scope === 'journal' ? 'Journal-Einträge' : 'Sitzungen'} in der Ansicht`}
          accent="var(--chart-1)"
        />
        <StatCard
          label="Ø Konzentration"
          value={stats?.avgConcentration != null ? `${formatNumber(stats.avgConcentration, 1)} / 5` : '–'}
          icon={Brain}
          hint="Selbstbewertung 1–5"
          accent="var(--chart-5)"
        />
        <StatCard
          label="Ø Zufriedenheit"
          value={stats?.avgSatisfaction != null ? `${formatNumber(stats.avgSatisfaction, 1)} / 5` : '–'}
          icon={Smile}
          hint="Selbstbewertung 1–5"
          accent="var(--chart-2)"
        />
        <StatCard
          label="Ø Lernerfolg"
          value={stats?.avgSuccess != null ? `${formatNumber(stats.avgSuccess, 1)} / 5` : '–'}
          icon={Target}
          hint="Selbstbewertung 1–5"
          accent="var(--chart-3)"
        />
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <Segmented
          options={[
            { value: 'journal', label: 'Lernjournal', icon: BookOpen },
            { value: 'history', label: 'Sitzungshistorie', icon: CalendarDays },
          ]}
          value={scope}
          onChange={setScope}
          ariaLabel="Journal oder Sitzungshistorie"
        />
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="In Lernertrag, Wiederholung, Notizen, Ziel, Fach oder Aufgabe suchen …"
            className="pl-9 pr-9"
            aria-label="Journal und Sitzungshistorie durchsuchen"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-foreground"
              aria-label="Suche leeren"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setRetry((r) => r + 1)} disabled={loading} aria-label="Neu laden">
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden="true" />
          Aktualisieren
        </Button>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          {scope === 'journal'
            ? 'Chronologische Reflexionen zu deinen abgeschlossenen Lernsitzungen.'
            : 'Alle abgeschlossenen Lernsitzungen – durchsuchbar nach Fach, Aufgabe, Ziel und Notizen.'}
        </span>
        <span className="tabular-nums">
          {entries.length} von {total} {total === 1 ? 'Eintrag' : 'Einträgen'}
        </span>
      </div>

      {loading && entries.length === 0 ? (
        <LoadingState label={scope === 'journal' ? 'Lernjournal wird geladen …' : 'Sitzungshistorie wird geladen …'} />
      ) : error && entries.length === 0 ? (
        <ErrorState message={error} onRetry={() => setRetry((r) => r + 1)} />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title={debounced ? 'Keine passenden Einträge gefunden' : scope === 'journal' ? 'Noch keine Journal-Einträge' : 'Noch keine Lernsitzungen'}
          description={
            debounced
              ? `Für „${debounced}“ wurden keine passenden ${scope === 'journal' ? 'Journal-Einträge' : 'Sitzungen'} gefunden. Versuche einen anderen Suchbegriff.`
              : scope === 'journal'
                ? 'Bewerte eine abgeschlossene Lernsitzung im Auswertungsdialog. Was du gelernt hast, worauf du achten willst und was du wiederholen musst, erscheint anschließend hier.'
                : 'Sobald du deine erste Fokussitzung abschließt, findest du sie hier in der durchsuchbaren Historie.'
          }
        />
      ) : (
        <>
          {error ? (
            <div className="rounded-xl border border-warning/25 bg-warning/8 px-3.5 py-2.5 text-xs text-foreground" role="alert">
              {error}{' '}
              <button type="button" className="font-medium text-primary underline underline-offset-2" onClick={() => setRetry((r) => r + 1)}>
                Erneut versuchen
              </button>
            </div>
          ) : null}
          <div className="space-y-3">
            {entries.map((entry) => (
              <JournalEntryCard key={entry.id} entry={entry} />
            ))}
          </div>
          {hasMore ? (
            <div className="flex justify-center pt-1">
              <Button variant="secondary" onClick={() => void fetchPage(entries.length, true)} loading={loadingMore}>
                {loadingMore ? 'Weitere Einträge werden geladen …' : `Weitere Einträge laden (${total - entries.length} übrig)`}
              </Button>
            </div>
          ) : entries.length > 0 ? (
            <p className="pt-1 text-center text-[0.6875rem] text-muted">Alle passenden Einträge geladen.</p>
          ) : null}
        </>
      )}
    </div>
  );
}
