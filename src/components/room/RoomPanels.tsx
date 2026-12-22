import { useMemo, useState } from 'react';
import { Check, Coins, Lock, Package, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { ItemThumbnail } from './ItemGraphics';
import { formatCoins } from './roomUtils';
import type { RoomItem, RoomResponse } from './types';
import { cn } from '@/lib/utils';

/* ───────────────────────── Inventar ───────────────────────── */

interface InventoryPanelProps {
  room: RoomResponse;
  onPlace: (item: RoomItem) => void;
}

export function InventoryPanel({ room, onPlace }: InventoryPanelProps) {
  const owned = useMemo(
    () => room.items.filter((item) => item.owned && item.category !== 'wall' && item.category !== 'floor'),
    [room.items],
  );
  const categories = room.categories.filter((category) => category.id !== 'wall' && category.id !== 'floor');
  const atMax = room.placements.length >= room.maxPlacements;
  const totalOwned = owned.length;
  const totalItems = room.items.filter((item) => item.category !== 'wall' && item.category !== 'floor').length;

  if (owned.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-muted">
        <Package className="mx-auto mb-2 h-6 w-6 opacity-60" aria-hidden="true" />
        Dein Inventar ist noch leer. Im Shop findest du Gegenstände für dein Lernzimmer.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Dein Inventar</h3>
          <p className="mt-0.5 text-xs text-muted">
            {totalOwned} von {totalItems} Gegenständen im Besitz · {room.placements.length}/{room.maxPlacements} platziert
          </p>
        </div>
      </div>

      {atMax ? (
        <Alert tone="warning" title="Maximale Anzahl erreicht">
          Es sind höchstens {room.maxPlacements} Gegenstände gleichzeitig im Zimmer. Entferne einen Gegenstand, um Platz zu schaffen.
        </Alert>
      ) : null}

      {categories.map((category) => {
        const items = owned.filter((item) => item.category === category.id);
        if (items.length === 0) return null;
        return (
          <section key={category.id} aria-label={category.name}>
            <h4 className="mb-2 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-muted">
              {category.name}
              <span className="ml-1.5 font-normal normal-case tracking-normal opacity-70">({items.length})</span>
            </h4>
            <div className="grid grid-cols-2 gap-2">
              {items.map((item) => {
                const placed = (item.placedCount ?? 0) > 0;
                const disabled = placed || atMax;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onPlace(item)}
                    disabled={disabled}
                    title={
                      placed
                        ? `${item.name} ist bereits im Zimmer platziert.`
                        : atMax
                          ? 'Maximale Anzahl Gegenstände erreicht.'
                          : `${item.name} im Zimmer platzieren`
                    }
                    className={cn(
                      'group flex flex-col rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                      placed
                        ? 'border-primary/25 bg-primary/8'
                        : disabled
                          ? 'cursor-not-allowed border-border/60 bg-card2/40 opacity-55'
                          : 'border-border bg-card2/60 hover:border-primary/35 hover:bg-hover',
                    )}
                    aria-label={placed ? `${item.name} – bereits platziert` : `${item.name} platzieren`}
                  >
                    <span className="flex h-16 w-full items-center justify-center">
                      <ItemThumbnail item={item} className="h-full w-full" />
                    </span>
                    <span className="mt-1.5 flex items-start justify-between gap-1.5">
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-medium text-foreground">{item.name}</span>
                        <span className="mt-0.5 block text-[0.65rem] leading-snug text-muted">
                          {placed ? 'Im Zimmer' : 'Zum Platzieren klicken'}
                        </span>
                      </span>
                      {placed ? (
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[var(--primary-foreground)]">
                          <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      <p className="border-t border-border/70 pt-3 text-[0.6875rem] leading-relaxed text-muted">
        Klicke einen Gegenstand an, um ihn zu platzieren. Im Zimmer kannst du ihn anschließend per Ziehen verschieben, drehen, spiegeln oder entfernen.
      </p>
    </div>
  );
}

/* ───────────────────────── Shop ───────────────────────── */

interface ShopPanelProps {
  room: RoomResponse;
  buyingId: string | null;
  onBuy: (item: RoomItem) => void;
}

export function ShopPanel({ room, buyingId, onBuy }: ShopPanelProps) {
  const [categoryId, setCategoryId] = useState<string>('desk');
  const items = room.items.filter((item) => item.category === categoryId);
  const shopDisabled = !room.enabled;

  return (
    <div className="space-y-3">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <ShoppingCart className="h-4 w-4 text-primary" aria-hidden="true" />
          Fokus-Shop
        </h3>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          Fokusmünzen verdienst du ausschließlich durch abgeschlossene Lernzeit. Es gibt keine echten Zahlungen.
        </p>
      </div>

      {shopDisabled ? (
        <Alert tone="warning" title="Shop nicht verfügbar">
          Gamification ist deaktiviert. Aktivierst du sie in den Einstellungen, kannst du wieder Fokusmünzen verdienen und einkaufen.
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Shop-Kategorien">
        {room.categories.map((category) => {
          const count = room.items.filter((item) => item.category === category.id).length;
          if (count === 0) return null;
          return (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={categoryId === category.id}
              onClick={() => setCategoryId(category.id)}
              className={cn(
                'inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[0.7rem] font-medium transition-colors',
                categoryId === category.id
                  ? 'border-primary/30 bg-primary/12 text-primary'
                  : 'border-border bg-card2 text-muted hover:bg-hover hover:text-foreground',
              )}
            >
              {category.name}
              <span className="tabular-nums opacity-65">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {items.map((item) => {
          const owned = Boolean(item.owned);
          const tooExpensive = room.balance < item.price;
          const canBuy = !owned && !tooExpensive && room.enabled;
          const busy = buyingId === item.id;
          return (
            <div
              key={item.id}
              className={cn(
                'flex flex-col rounded-xl border p-3 transition-colors',
                owned ? 'border-success/25 bg-success/5' : 'border-border bg-card2/60',
              )}
            >
              <div className="flex h-20 items-center justify-center rounded-lg bg-card/60">
                <ItemThumbnail item={item} className="h-full w-full" />
              </div>
              <div className="mt-2.5 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-xs font-semibold leading-snug text-foreground">{item.name}</h4>
                  {owned ? <Badge variant="success" className="shrink-0">Besitz</Badge> : null}
                </div>
                <p className="mt-1 line-clamp-2 text-[0.6875rem] leading-relaxed text-muted">{item.description}</p>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1 text-xs font-semibold tabular-nums',
                    owned ? 'text-muted' : tooExpensive ? 'text-danger' : 'text-warning',
                  )}
                >
                  {item.price === 0 ? (
                    'Kostenlos'
                  ) : (
                    <>
                      <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.price}
                    </>
                  )}
                </span>
                {owned ? (
                  <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium text-success">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" /> Gekauft
                  </span>
                ) : (
                  <Button
                    size="xs"
                    variant={canBuy ? 'default' : 'secondary'}
                    disabled={!canBuy || busy}
                    loading={busy}
                    onClick={() => onBuy(item)}
                    title={
                      !room.enabled
                        ? 'Gamification ist deaktiviert.'
                        : tooExpensive
                          ? `Dir fehlen ${formatCoins(item.price - room.balance)}.`
                          : `${item.name} für ${item.price} Fokusmünzen kaufen`
                    }
                    aria-label={tooExpensive ? `${item.name} – zu wenig Fokusmünzen` : `${item.name} kaufen`}
                  >
                    {tooExpensive ? (
                      <>
                        <Lock className="h-3 w-3" aria-hidden="true" /> Zu wenig
                      </>
                    ) : (
                      'Kaufen'
                    )}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="border-t border-border/70 pt-3 text-[0.6875rem] leading-relaxed text-muted">
        Aktuelles Guthaben: <span className="font-medium text-foreground tabular-nums">{formatCoins(room.balance)}</span>. Gekaufte Gegenstände stehen dir dauerhaft im Inventar zur Verfügung.
      </p>
    </div>
  );
}

/* ───────────────────────── Raumstil ───────────────────────── */

interface StylePanelProps {
  room: RoomResponse;
  buyingId: string | null;
  onSelectWall: (item: RoomItem) => void;
  onSelectFloor: (item: RoomItem) => void;
  onBuy: (item: RoomItem) => void;
}

export function StylePanel({ room, buyingId, onSelectWall, onSelectFloor, onBuy }: StylePanelProps) {
  const renderSwatch = (item: RoomItem, active: boolean, onSelect: (item: RoomItem) => void, kind: 'wall' | 'floor') => {
    const owned = Boolean(item.owned);
    const tooExpensive = room.balance < item.price;
    const busy = buyingId === item.id;
    return (
      <div
        key={item.id}
        className={cn(
          'flex items-center gap-3 rounded-xl border p-2.5 transition-colors',
          active ? 'border-primary/40 bg-primary/8' : 'border-border bg-card2/50',
        )}
      >
        <button
          type="button"
          onClick={() => (owned ? onSelect(item) : undefined)}
          disabled={!owned}
          aria-label={owned ? `${item.name} auswählen` : `${item.name} noch nicht gekauft`}
          aria-pressed={active}
          className={cn(
            'relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
            active ? 'border-primary' : 'border-border',
            owned ? 'cursor-pointer' : 'cursor-not-allowed opacity-75',
          )}
          style={{ backgroundColor: item.color }}
        >
          {kind === 'floor' ? (
            <span className="absolute inset-0 opacity-40" style={{ backgroundImage: `repeating-linear-gradient(135deg, transparent 0 5px, ${item.accent ?? '#000'} 5px 6px)` }} />
          ) : (
            <span className="absolute inset-x-0 bottom-0 h-2.5" style={{ backgroundColor: item.accent ?? 'rgba(255,255,255,0.25)' }} />
          )}
          {active ? (
            <span className="absolute right-0.5 top-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-primary text-[var(--primary-foreground)]">
              <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
            </span>
          ) : null}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-foreground">{item.name}</p>
          <p className="mt-0.5 text-[0.65rem] text-muted">
            {active ? 'Aktiv' : owned ? 'Im Besitz – klicken zum Anwenden' : `${item.price} Fokusmünzen`}
          </p>
        </div>
        {!owned ? (
          <Button
            size="xs"
            variant="secondary"
            disabled={!room.enabled || tooExpensive || busy}
            loading={busy}
            onClick={() => onBuy(item)}
            title={tooExpensive ? `Dir fehlen ${formatCoins(item.price - room.balance)}.` : `Für ${item.price} Fokusmünzen kaufen`}
          >
            {tooExpensive ? <Lock className="h-3 w-3" aria-hidden="true" /> : <Coins className="h-3 w-3" aria-hidden="true" />}
            {item.price}
          </Button>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-foreground">Wandfarbe</h3>
        <p className="mt-0.5 text-xs text-muted">Verändert die Stimmung deines Lernzimmers.</p>
        <div className="mt-2.5 space-y-2">
          {room.walls.map((item) => renderSwatch(item, room.wall === item.id, onSelectWall, 'wall'))}
        </div>
      </div>
      <div>
        <h3 className="text-sm font-semibold text-foreground">Bodenbelag</h3>
        <p className="mt-0.5 text-xs text-muted">Wähle den Boden passend zu deinem Stil.</p>
        <div className="mt-2.5 space-y-2">
          {room.floors.map((item) => renderSwatch(item, room.floor === item.id, onSelectFloor, 'floor'))}
        </div>
      </div>
    </div>
  );
}
