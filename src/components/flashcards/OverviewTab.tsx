import {
  AlertTriangle,
  BookOpen,
  Clock,
  Info,
  Layers,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { StatCard } from '@/components/ui/stat-card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatDateTime, formatMinutes, formatNumber } from '@/lib/format';
import { ForecastChart } from './ForecastChart';
import { RATING_COLORS, RATING_LABELS, type DeckWithCounts, type OverviewData } from './types';

interface OverviewTabProps {
  overview: OverviewData;
  onStartDeck: (deckId: string | null, practice: boolean) => void;
  onEditDeck: (deck: DeckWithCounts) => void;
  onDeleteDeck: (deck: DeckWithCounts) => void;
  onNewDeck: () => void;
  onImport: () => void;
  onGoToCards: () => void;
}

export function OverviewTab({
  overview,
  onStartDeck,
  onEditDeck,
  onDeleteDeck,
  onNewDeck,
  onImport,
  onGoToCards,
}: OverviewTabProps) {
  const { stats, decks, forecast, modules, recentReviews } = overview;
  const moduleName = (moduleId: string | null) => modules.find((module) => module.id === moduleId)?.name ?? null;

  if (decks.length === 0) {
    return (
      <EmptyState
        icon={Layers}
        title="Noch keine Karteikarten"
        description="Lege deinen ersten Stapel an und erstelle Karten mit Markdown, Formeln oder Lückentext. Du kannst auch eine bestehende CSV-Datei importieren."
        action={
          <>
            <Button onClick={onNewDeck}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Ersten Stapel anlegen
            </Button>
            <Button variant="secondary" onClick={onImport}>
              <Upload className="h-4 w-4" aria-hidden="true" /> CSV importieren
            </Button>
          </>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label="Heute fällig"
          value={formatNumber(stats.dueToday)}
          icon={Clock}
          accent="var(--primary)"
          hint={stats.dueToday > 0 ? 'Bereit zum Wiederholen' : 'Alles erledigt'}
        />
        <StatCard
          label="Neue Karten"
          value={formatNumber(stats.newCards)}
          icon={Plus}
          accent="var(--chart-5)"
          hint="Noch nie wiederholt"
        />
        <StatCard
          label="Gelernte Karten"
          value={formatNumber(stats.learnedCards)}
          icon={BookOpen}
          accent="var(--success)"
          hint={`von ${formatNumber(stats.totalCards)} Karten`}
        />
        <StatCard
          label="Schwierige Karten"
          value={formatNumber(stats.difficultCards)}
          icon={AlertTriangle}
          accent="var(--warning)"
          hint="Häufig vergessen"
        />
        <StatCard
          label="Karten-Lernzeit heute"
          value={formatMinutes(stats.flashcardMinutesToday)}
          icon={Clock}
          accent="var(--chart-2)"
          hint={`${formatNumber(stats.reviewedToday)} Wiederholungen`}
          className="col-span-2 md:col-span-1"
        />
      </div>

      {stats.totalCards === 0 ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-dashed border-border bg-card2/40 p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-foreground">Deine Stapel sind noch leer</p>
            <p className="mt-0.5 text-xs text-muted">Lege deine erste Karte an oder importiere eine CSV-Datei mit Vorder- und Rückseiten.</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button size="sm" onClick={onNewDeck}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Neuer Stapel
            </Button>
            <Button size="sm" variant="secondary" onClick={onImport}>
              <Upload className="h-3.5 w-3.5" aria-hidden="true" /> Import
            </Button>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="min-w-0 p-5 xl:col-span-2">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Wiederholungsprognose</h3>
              <p className="mt-0.5 text-xs text-muted">Fällige Karten in den nächsten 14 Tagen</p>
            </div>
            <Badge variant="neutral">FSRS-Planung</Badge>
          </div>
          <ForecastChart data={forecast} height={232} />
        </Card>

        <Card className="flex min-w-0 flex-col justify-between gap-4 p-5">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
                <Play className="h-4 w-4" aria-hidden="true" />
              </span>
              <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Jetzt lernen</h3>
            </div>
            {stats.dueToday > 0 ? (
              <p className="text-sm leading-relaxed text-muted">
                <span className="font-semibold text-foreground">{stats.dueToday} {stats.dueToday === 1 ? 'Karte ist' : 'Karten sind'} fällig.</span>{' '}
                Wiederhole sie jetzt, solange der Stoff frisch ist. Vergessene Karten kommen am Ende der Runde erneut.
              </p>
            ) : (
              <p className="text-sm leading-relaxed text-muted">
                Heute ist nichts fällig. Du kannst trotzdem alle Karten als Übung wiederholen – die Planung wird dabei ebenfalls aktualisiert.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => onStartDeck(null, false)} disabled={stats.dueToday === 0}>
              <Play className="h-4 w-4" aria-hidden="true" /> {stats.dueToday > 0 ? `${stats.dueToday} fällige lernen` : 'Nichts fällig'}
            </Button>
            <Button variant="secondary" onClick={() => onStartDeck(null, true)} disabled={stats.totalCards === 0}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Alle üben
            </Button>
          </div>
          <div className="flex items-start gap-2 rounded-xl border border-border bg-card2/60 p-3 text-[0.6875rem] leading-relaxed text-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Karten-Lernzeit wird aus der aktiven Review-Zeit separat erfasst. Sie wird nicht mit einer laufenden Fokus-Sitzung verrechnet und nie doppelt gezählt.
            </span>
          </div>
        </Card>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Deine Stapel</h3>
          <Button variant="ghost" size="sm" onClick={onGoToCards}>
            Alle Karten verwalten
          </Button>
        </div>
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {decks.map((deck) => {
            const learned = Math.max(0, deck.counts.total - deck.counts.new);
            const learnedPercent = deck.counts.total > 0 ? Math.round((learned / deck.counts.total) * 100) : 0;
            const mod = moduleName(deck.moduleId);
            return (
              <Card key={deck.id} className="group relative flex min-w-0 flex-col overflow-hidden p-4">
                <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: deck.color }} aria-hidden="true" />
                <div className="flex items-start justify-between gap-2 pl-1.5">
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-semibold text-foreground" title={deck.name}>{deck.name}</h4>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.6875rem] text-muted">
                      {mod ? <span>{mod}</span> : <span>Kein Fach zugeordnet</span>}
                      {deck.parentId ? <Badge variant="neutral">Unterstapel</Badge> : null}
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                        aria-label={`Aktionen für Stapel ${deck.name}`}
                      >
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => onEditDeck(deck)}>
                        <Pencil className="h-4 w-4" aria-hidden="true" /> Bearbeiten
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem danger onSelect={() => onDeleteDeck(deck)}>
                        <Trash2 className="h-4 w-4" aria-hidden="true" /> Löschen
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {deck.description ? (
                  <p className="mt-2 line-clamp-2 pl-1.5 text-xs leading-relaxed text-muted">{deck.description}</p>
                ) : null}

                <div className="mt-3 grid grid-cols-3 gap-2 pl-1.5">
                  <div className="rounded-lg border border-border bg-card2/70 px-2.5 py-2">
                    <p className="text-[0.65rem] uppercase tracking-wide text-muted">Fällig</p>
                    <p className="mt-0.5 text-base font-semibold tabular-nums text-primary">{deck.counts.due}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-card2/70 px-2.5 py-2">
                    <p className="text-[0.65rem] uppercase tracking-wide text-muted">Neu</p>
                    <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">{deck.counts.new}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-card2/70 px-2.5 py-2">
                    <p className="text-[0.65rem] uppercase tracking-wide text-muted">Gesamt</p>
                    <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">{deck.counts.total}</p>
                  </div>
                </div>

                <div className="mt-3 pl-1.5">
                  <div className="mb-1 flex items-center justify-between text-[0.6875rem] text-muted">
                    <span>Begonnen</span>
                    <span className="tabular-nums">{learnedPercent} %</span>
                  </div>
                  <Progress
                    value={learnedPercent}
                    size="sm"
                    indicatorStyle={{ backgroundColor: deck.color }}
                  />
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5 pl-1.5">
                  <Button
                    size="sm"
                    className="flex-1"
                    disabled={deck.counts.due === 0}
                    onClick={() => onStartDeck(deck.id, false)}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    {deck.counts.due > 0 ? `Lernen (${deck.counts.due})` : 'Nichts fällig'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={deck.counts.total === 0}
                    onClick={() => onStartDeck(deck.id, true)}
                    title="Alle Karten dieses Stapels üben"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Üben
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      <Card className="min-w-0 p-5">
        <CardHeader className="p-0 pb-3">
          <CardTitle>Letzte Wiederholungen</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {recentReviews.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-card2/40 px-4 py-6 text-center text-xs text-muted">
              Noch keine Wiederholungen. Sobald du Karten bewertest, erscheinen sie hier.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {recentReviews.map((review, index) => (
                <li key={`${review.reviewedAt}-${index}`} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span
                    className="inline-flex h-6 shrink-0 items-center rounded-full border px-2 text-[0.65rem] font-semibold"
                    style={{
                      color: RATING_COLORS[review.rating] ?? 'var(--muted)',
                      borderColor: `color-mix(in srgb, ${RATING_COLORS[review.rating] ?? 'var(--muted)'} 30%, transparent)`,
                      backgroundColor: `color-mix(in srgb, ${RATING_COLORS[review.rating] ?? 'var(--muted)'} 12%, transparent)`,
                    }}
                  >
                    {RATING_LABELS[review.rating] ?? `Bewertung ${review.rating}`}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.8125rem] text-foreground">{review.cardFront || 'Leere Karte'}</span>
                    <span className="block truncate text-[0.6875rem] text-muted">{review.deckName}</span>
                  </span>
                  <span className="hidden shrink-0 text-[0.6875rem] tabular-nums text-muted sm:block">{formatDateTime(review.reviewedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
