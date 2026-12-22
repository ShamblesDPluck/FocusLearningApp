import { useMemo, type ReactNode } from 'react';
import {
  Folder,
  FolderPlus,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { DeckWithCounts } from './types';

interface DeckSidebarProps {
  decks: DeckWithCounts[];
  selectedDeckId: string | null;
  totalDue: number;
  totalNew: number;
  totalCards: number;
  onSelect: (deckId: string | null) => void;
  onNewDeck: () => void;
  onEditDeck: (deck: DeckWithCounts) => void;
  onDeleteDeck: (deck: DeckWithCounts) => void;
  onAddSubdeck: (deck: DeckWithCounts) => void;
}

export function DeckSidebar({
  decks,
  selectedDeckId,
  totalDue,
  totalNew,
  totalCards,
  onSelect,
  onNewDeck,
  onEditDeck,
  onDeleteDeck,
  onAddSubdeck,
}: DeckSidebarProps) {
  const roots = useMemo(() => {
    const byParent = new Map<string | null, DeckWithCounts[]>();
    const existing = new Set(decks.map((deck) => deck.id));
    for (const deck of decks) {
      const parent = deck.parentId && existing.has(deck.parentId) ? deck.parentId : null;
      const list = byParent.get(parent) ?? [];
      list.push(deck);
      byParent.set(parent, list);
    }
    for (const list of byParent.values()) list.sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return byParent;
  }, [decks]);

  const renderTree = (parentId: string | null, depth: number, guard = 0): ReactNode => {
    if (guard > 25) return null;
    const items = roots.get(parentId) ?? [];
    return items.map((deck) => {
      const active = selectedDeckId === deck.id;
      return (
        <li key={deck.id}>
          <div
            className={cn(
              'group flex items-center gap-1 rounded-xl pr-1 transition-colors',
              active ? 'bg-primary/12' : 'hover:bg-hover/60',
            )}
            style={{ paddingLeft: 6 + depth * 14 }}
          >
            <button
              type="button"
              onClick={() => onSelect(deck.id)}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-lg py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              aria-current={active ? 'true' : undefined}
            >
              <Folder
                className={cn('h-4 w-4 shrink-0', active ? 'text-primary' : 'text-muted')}
                style={{ color: active ? undefined : deck.color }}
                aria-hidden="true"
              />
              <span className={cn('min-w-0 flex-1 truncate text-[0.8125rem] font-medium', active ? 'text-foreground' : 'text-muted group-hover:text-foreground')}>
                {deck.name}
              </span>
              {deck.counts.due > 0 ? (
                <span className="shrink-0 rounded-full bg-primary/15 px-1.5 py-0.5 text-[0.65rem] font-semibold tabular-nums text-primary" title={`${deck.counts.due} fällig`}>
                  {deck.counts.due}
                </span>
              ) : null}
              {deck.counts.new > 0 ? (
                <span className="shrink-0 rounded-full border border-border bg-card px-1.5 py-0.5 text-[0.65rem] tabular-nums text-muted" title={`${deck.counts.new} neu`}>
                  {deck.counts.new}
                </span>
              ) : null}
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted opacity-0 transition hover:bg-hover hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] group-hover:opacity-100 data-[state=open]:opacity-100"
                  aria-label={`Aktionen für Stapel ${deck.name}`}
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onAddSubdeck(deck)}>
                  <FolderPlus className="h-4 w-4" aria-hidden="true" /> Unterstapel anlegen
                </DropdownMenuItem>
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
          {renderTree(deck.id, depth + 1, guard + 1)}
        </li>
      );
    });
  };

  return (
    <Card className="flex min-w-0 flex-col p-3 lg:sticky lg:top-[76px] lg:max-h-[calc(100vh-100px)]">
      <div className="mb-2 flex items-center justify-between gap-2 px-1.5 pt-1">
        <h2 className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-muted">Stapel</h2>
        <Button variant="ghost" size="icon-xs" onClick={onNewDeck} aria-label="Neuen Stapel anlegen" title="Neuen Stapel anlegen">
          <Plus className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={cn(
            'flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
            selectedDeckId === null ? 'bg-primary/12 text-foreground' : 'text-muted hover:bg-hover/60 hover:text-foreground',
          )}
        >
          <Layers className={cn('h-4 w-4 shrink-0', selectedDeckId === null ? 'text-primary' : 'text-muted')} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium">Alle Stapel</span>
          {totalDue > 0 ? (
            <span className="shrink-0 rounded-full bg-primary/15 px-1.5 py-0.5 text-[0.65rem] font-semibold tabular-nums text-primary">{totalDue}</span>
          ) : null}
          <span className="shrink-0 rounded-full border border-border bg-card px-1.5 py-0.5 text-[0.65rem] tabular-nums text-muted" title={`${totalCards} Karten`}>
            {totalNew > 0 ? `+${totalNew}` : totalCards}
          </span>
        </button>

        {decks.length > 0 ? (
          <ul className="mt-1 space-y-0.5">{renderTree(null, 0)}</ul>
        ) : (
          <p className="px-2.5 py-4 text-xs leading-relaxed text-muted">
            Noch keine Stapel. Lege deinen ersten Stapel an, um Karten zu erstellen oder zu importieren.
          </p>
        )}
      </div>
      <div className="mt-3 border-t border-border/70 px-1.5 pt-3">
        <Button variant="secondary" size="sm" className="w-full justify-start" onClick={onNewDeck}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Neuer Stapel
        </Button>
        <p className="mt-2.5 px-0.5 text-[0.6875rem] leading-relaxed text-muted">
          {decks.length} Stapel · {totalCards} {totalCards === 1 ? 'Karte' : 'Karten'}
        </p>
      </div>
    </Card>
  );
}
