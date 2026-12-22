import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/input';
import { api, extractErrorMessage } from '@/lib/api';
import { formatDate, formatNumber } from '@/lib/format';
import { toast } from '@/stores/toast';
import { deckPath, STATE_LABELS, type DeckWithCounts, type Flashcard } from './types';

interface CardsTabProps {
  decks: DeckWithCounts[];
  deckId: string | null;
  refreshKey: number;
  onSelectDeck: (deckId: string | null) => void;
  onEditCard: (card: Flashcard) => void;
  onNewCard: () => void;
  onCardsChanged: () => void;
}

type StatusFilter = 'all' | 'due' | 'new' | 'learned' | 'difficult' | 'suspended';

function isDifficult(card: Flashcard): boolean {
  return card.lapses >= 2 || (card.reps > 0 && card.difficulty >= 7);
}

function plainPreview(text: string, max = 120): string {
  const clean = text
    .replace(/```[\s\S]*?```/g, '[Code]')
    .replace(/[#*_`>$]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean || 'Leere Karte';
}

export function CardsTab({
  decks,
  deckId,
  refreshKey,
  onSelectDeck,
  onEditCard,
  onNewCard,
  onCardsChanged,
}: CardsTabProps) {
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [tag, setTag] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cardToDelete, setCardToDelete] = useState<Flashcard | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setTag('');
  }, [deckId]);

  const loadCards = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ cards: Flashcard[] }>('/flashcards/cards', {
        deckId: deckId ?? undefined,
        search: search || undefined,
        limit: 1000,
      });
      setCards(res.cards ?? []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [deckId, search]);

  useEffect(() => {
    void loadCards();
  }, [loadCards, refreshKey]);

  const allTags = useMemo(() => {
    const tags = new Set<string>();
    for (const card of cards) for (const t of card.tags) tags.add(t);
    return [...tags].sort((a, b) => a.localeCompare(b, 'de'));
  }, [cards]);

  const filtered = useMemo(() => {
    const now = Date.now();
    return cards.filter((card) => {
      if (status === 'suspended') {
        if (!card.suspended) return false;
      } else {
        if (card.suspended) return false;
        if (status === 'due' && !(Date.parse(card.due) <= now)) return false;
        if (status === 'new' && card.state !== 0) return false;
        if (status === 'learned' && card.reps <= 0) return false;
        if (status === 'difficult' && !isDifficult(card)) return false;
      }
      if (tag && !card.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return false;
      return true;
    });
  }, [cards, status, tag]);

  const hasActiveFilters = searchInput.trim() !== '' || status !== 'all' || tag !== '';

  const resetFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatus('all');
    setTag('');
  };

  const toggleSuspend = async (card: Flashcard) => {
    setBusyId(card.id);
    try {
      await api.patch(`/flashcards/cards/${card.id}`, { suspended: !card.suspended });
      toast.success(card.suspended ? 'Karte wieder aktiviert' : 'Karte ausgesetzt', card.suspended ? 'Die Karte ist wieder im Lernplan.' : 'Die Karte wird bis zur Reaktivierung nicht mehr abgefragt.');
      await loadCards();
      onCardsChanged();
    } catch (err) {
      toast.error('Aktion fehlgeschlagen', extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const deleteCard = async () => {
    if (!cardToDelete) return;
    try {
      await api.delete(`/flashcards/cards/${cardToDelete.id}`);
      toast.success('Karte gelöscht');
      setCardToDelete(null);
      await loadCards();
      onCardsChanged();
    } catch (err) {
      toast.error('Karte konnte nicht gelöscht werden', extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Karten durchsuchen (Vorder- oder Rückseite) …"
              className="pl-9"
              aria-label="Karten durchsuchen"
            />
          </div>
          <Select
            value={deckId ?? ''}
            onChange={(event) => onSelectDeck(event.target.value || null)}
            wrapperClassName="w-full sm:w-[200px]"
            aria-label="Nach Stapel filtern"
          >
            <option value="">Alle Stapel</option>
            {decks.map((deck) => (
              <option key={deck.id} value={deck.id}>
                {deckPath(deck.id, decks)} ({deck.counts.total})
              </option>
            ))}
          </Select>
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusFilter)}
            wrapperClassName="w-full sm:w-[160px]"
            aria-label="Nach Status filtern"
          >
            <option value="all">Alle Status</option>
            <option value="due">Heute fällig</option>
            <option value="new">Neu</option>
            <option value="learned">Gelernt</option>
            <option value="difficult">Schwierig</option>
            <option value="suspended">Ausgesetzt</option>
          </Select>
          <Select
            value={tag}
            onChange={(event) => setTag(event.target.value)}
            wrapperClassName="w-full sm:w-[150px]"
            aria-label="Nach Tag filtern"
          >
            <option value="">Alle Tags</option>
            {allTags.map((t) => (
              <option key={t} value={t}>#{t}</option>
            ))}
          </Select>
          {hasActiveFilters ? (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Filter zurücksetzen
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>
            {filtered.length} von {cards.length} {cards.length === 1 ? 'Karte' : 'Karten'} angezeigt
          </span>
          <Button size="sm" variant="secondary" onClick={onNewCard} disabled={decks.length === 0}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Neue Karte
          </Button>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Karten werden geladen …" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadCards()} />
      ) : filtered.length === 0 ? (
        hasActiveFilters ? (
          <EmptyState
            compact
            icon={Search}
            title="Keine Karten gefunden"
            description="Für die aktuellen Filter gibt es keine Treffer. Setze die Filter zurück oder wähle einen anderen Stapel."
            action={<Button variant="secondary" onClick={resetFilters}>Filter zurücksetzen</Button>}
          />
        ) : (
          <EmptyState
            compact
            icon={Plus}
            title={deckId ? 'Dieser Stapel enthält noch keine Karten' : 'Noch keine Karteikarten'}
            description="Erstelle deine erste Karte mit Markdown, Formeln, Code oder Lückentext. Alternativ kannst du eine CSV-Datei importieren."
            action={
              <Button onClick={onNewCard}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Erste Karte erstellen
              </Button>
            }
          />
        )
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]">
          <table className="w-full min-w-[880px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-card2/60 text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                <th className="px-4 py-3 font-semibold">Karte</th>
                <th className="px-4 py-3 font-semibold">Stapel</th>
                <th className="px-4 py-3 font-semibold">Fällig</th>
                <th className="px-4 py-3 font-semibold">Intervall</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Aktionen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((card) => {
                const dueMs = Date.parse(card.due);
                const dueNow = dueMs <= Date.now();
                const difficult = isDifficult(card);
                return (
                  <tr
                    key={card.id}
                    className="group align-top transition-colors hover:bg-hover/35"
                  >
                    <td className="max-w-[360px] px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onEditCard(card)}
                        className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-md"
                      >
                        <span className="line-clamp-2 text-[0.8125rem] font-medium leading-snug text-foreground">
                          {plainPreview(card.front)}
                        </span>
                        {card.type === 'cloze' ? (
                          <span className="mt-1 inline-flex items-center rounded-full bg-primary/12 px-1.5 py-0.5 text-[0.625rem] font-medium text-primary">Lückentext</span>
                        ) : null}
                        {card.tags.length > 0 ? (
                          <span className="mt-1.5 flex flex-wrap gap-1">
                            {card.tags.slice(0, 3).map((t) => (
                              <span key={t} className="rounded-full border border-border bg-card2 px-1.5 py-0.5 text-[0.625rem] text-muted">#{t}</span>
                            ))}
                            {card.tags.length > 3 ? <span className="text-[0.625rem] text-muted">+{card.tags.length - 3}</span> : null}
                          </span>
                        ) : null}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-1.5 text-xs text-muted">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: decks.find((d) => d.id === card.deckId)?.color ?? 'var(--muted)' }}
                          aria-hidden="true"
                        />
                        <span className="line-clamp-2 max-w-[150px]">{deckPath(card.deckId, decks)}</span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs">
                      <span className={dueNow ? 'font-medium text-primary' : 'text-muted'}>
                        {dueNow ? 'Jetzt fällig' : formatDate(card.due, { day: '2-digit', month: '2-digit', year: '2-digit' })}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted">
                      {card.scheduledDays > 0 ? `${formatNumber(card.scheduledDays, card.scheduledDays < 10 ? 1 : 0)} Tage` : '–'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {card.suspended ? (
                          <Badge variant="neutral">Ausgesetzt</Badge>
                        ) : (
                          <Badge variant={card.state === 0 ? 'default' : card.state === 2 ? 'success' : 'warning'}>
                            {STATE_LABELS[card.state] ?? 'Unbekannt'}
                          </Badge>
                        )}
                        {difficult && !card.suspended ? <Badge variant="danger">Schwierig</Badge> : null}
                        {card.reps > 0 ? <span className="self-center text-[0.65rem] text-muted">{card.reps}×</span> : null}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-0.5">
                        <button
                          type="button"
                          onClick={() => onEditCard(card)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                          aria-label="Karte bearbeiten"
                          title="Bearbeiten"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === card.id}
                          onClick={() => void toggleSuspend(card)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-40"
                          aria-label={card.suspended ? 'Karte wieder aktivieren' : 'Karte aussetzen'}
                          title={card.suspended ? 'Wieder aktivieren' : 'Aussetzen'}
                        >
                          {card.suspended ? <Eye className="h-3.5 w-3.5" aria-hidden="true" /> : <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCardToDelete(card)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-danger/10 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                          aria-label="Karte löschen"
                          title="Löschen"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={cardToDelete !== null}
        onOpenChange={(open) => { if (!open) setCardToDelete(null); }}
        title="Karteikarte löschen?"
        description={
          cardToDelete
            ? `Die Karte „${plainPreview(cardToDelete.front, 70)}“ und ihr Wiederholungsverlauf werden dauerhaft gelöscht.`
            : undefined
        }
        confirmLabel="Karte löschen"
        danger
        onConfirm={deleteCard}
      />
    </div>
  );
}
