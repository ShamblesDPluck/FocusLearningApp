import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Armchair,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  FlipHorizontal2,
  Info,
  Moon,
  Package,
  Palette,
  RotateCw,
  Save,
  ShoppingBag,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Segmented } from '@/components/ui/segmented';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { RoomScene } from '@/components/room/RoomScene';
import { InventoryPanel, ShopPanel, StylePanel } from '@/components/room/RoomPanels';
import { clamp } from '@/lib/utils';
import { api, extractErrorMessage } from '@/lib/api';
import { useSettings } from '@/stores/settings';
import { toast } from '@/stores/toast';
import { formatCoins, makePlacement } from '@/components/room/roomUtils';
import type { RoomItem, RoomPlacement, RoomResponse } from '@/components/room/types';
import { cn } from '@/lib/utils';

type RoomPanel = 'inventar' | 'shop' | 'stil';
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export default function Room() {
  const appearance = useSettings().appearance;
  const animated = !appearance.reducedMotion;

  const [room, setRoom] = useState<RoomResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<RoomPanel>('inventar');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');

  const roomRef = useRef<RoomResponse | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const revRef = useRef(0);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const setRoomBoth = useCallback((next: RoomResponse) => {
    roomRef.current = next;
    setRoom(next);
  }, []);

  /** Aktualisiert lokale Raumdaten ohne Speichermarkierung (z. B. nach einem Kauf). */
  const updateRoomData = useCallback(
    (updater: (prev: RoomResponse) => RoomResponse) => {
      const prev = roomRef.current;
      if (!prev) return;
      setRoomBoth(updater(prev));
    },
    [setRoomBoth],
  );

  /** Ändert den Raumzustand und markiert ihn zum automatischen Speichern. */
  const mutateRoom = useCallback(
    (updater: (prev: RoomResponse) => RoomResponse) => {
      const prev = roomRef.current;
      if (!prev) return;
      const next = updater(prev);
      revRef.current += 1;
      dirtyRef.current = true;
      setDirty(true);
      setSaveStatus((status) => (status === 'saving' ? status : 'idle'));
      setRoomBoth(next);
    },
    [setRoomBoth],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<RoomResponse>('/room');
      const normalized: RoomResponse = {
        ...data,
        placements: Array.isArray(data.placements) ? data.placements : [],
        inventory: Array.isArray(data.inventory) ? data.inventory : [],
        items: Array.isArray(data.items) ? data.items : [],
        walls: Array.isArray(data.walls) ? data.walls : [],
        floors: Array.isArray(data.floors) ? data.floors : [],
        categories: Array.isArray(data.categories) ? data.categories : [],
      };
      revRef.current += 1;
      dirtyRef.current = false;
      setDirty(false);
      setSaveStatus('saved');
      setRoomBoth(normalized);
      setSelectedId(null);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [setRoomBoth]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveNow = useCallback(
    async (manual = false): Promise<void> => {
      async function run(showToast: boolean): Promise<void> {
        const current = roomRef.current;
        if (!current || savingRef.current) return;
        if (!dirtyRef.current) {
          if (showToast) toast.info('Alles gespeichert', 'Dein Lernzimmer ist bereits aktuell.');
          return;
        }
        savingRef.current = true;
        const rev = revRef.current;
        const payload = {
          placements: current.placements,
          wall: current.wall,
          floor: current.floor,
          dayMode: current.dayMode,
        };
        setSaveStatus('saving');
        let succeeded = false;
        try {
          const res = await api.put<{ ok: boolean; room: RoomResponse }>('/room/state', payload);
          succeeded = true;
          if (revRef.current === rev) {
            dirtyRef.current = false;
            setDirty(false);
          }
          updateRoomData((prev) => ({ ...prev, updatedAt: res.room?.updatedAt ?? prev.updatedAt }));
          setSaveStatus('saved');
          if (showToast) toast.success('Lernzimmer gespeichert', 'Deine Anordnung wurde lokal gesichert.');
        } catch (err) {
          setSaveStatus('error');
          toast.error('Lernzimmer konnte nicht gespeichert werden', extractErrorMessage(err));
        } finally {
          savingRef.current = false;
          if (succeeded && dirtyRef.current) {
            window.setTimeout(() => {
              if (dirtyRef.current && !savingRef.current) void run(false);
            }, 250);
          }
        }
      }
      await run(manual);
    },
    [updateRoomData],
  );

  // Automatisches Speichern (entprellt) bei jeder Änderung.
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => {
      if (!savingRef.current) void saveNow(false);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [dirty, room, saveNow]);

  // Auswahl zurücksetzen, wenn der Gegenstand nicht mehr existiert.
  useEffect(() => {
    if (!selectedId || !room) return;
    if (!room.placements.some((placement) => placement.instanceId === selectedId)) {
      setSelectedId(null);
    }
  }, [room, selectedId]);

  const selectedPlacement = useMemo(
    () => room?.placements.find((placement) => placement.instanceId === selectedId) ?? null,
    [room, selectedId],
  );
  const selectedItem = useMemo(
    () => (selectedPlacement && room ? room.items.find((item) => item.id === selectedPlacement.itemId) ?? null : null),
    [room, selectedPlacement],
  );

  /* ── Aktionen ─────────────────────────────────────────────── */

  const handleMove = useCallback(
    (instanceId: string, x: number, y: number) => {
      mutateRoom((prev) => ({
        ...prev,
        placements: prev.placements.map((placement) =>
          placement.instanceId === instanceId
            ? { ...placement, x: round1(clamp(x, 0, 100)), y: round1(clamp(y, 0, 100)) }
            : placement,
        ),
      }));
    },
    [mutateRoom],
  );

  const handlePlace = useCallback(
    (item: RoomItem) => {
      const current = roomRef.current;
      if (!current) return;
      if (!item.owned) {
        toast.info('Noch nicht im Besitz', `„${item.name}“ kannst du im Shop kaufen.`);
        return;
      }
      if ((item.placedCount ?? 0) > 0) {
        const existing = current.placements.find((placement) => placement.itemId === item.id);
        if (existing) setSelectedId(existing.instanceId);
        toast.info('Bereits platziert', `„${item.name}“ befindet sich schon im Zimmer und wurde ausgewählt.`);
        return;
      }
      if (current.placements.length >= current.maxPlacements) {
        toast.warning('Zimmer ist voll', `Es sind höchstens ${current.maxPlacements} Gegenstände gleichzeitig möglich.`);
        return;
      }
      const placement = makePlacement(item, current.placements, current.items);
      mutateRoom((prev) => ({
        ...prev,
        placements: [...prev.placements, placement],
        items: prev.items.map((entry) =>
          entry.id === item.id ? { ...entry, placedCount: (entry.placedCount ?? 0) + 1 } : entry,
        ),
      }));
      setSelectedId(placement.instanceId);
    },
    [mutateRoom],
  );

  const handleBuy = useCallback(
    async (item: RoomItem) => {
      if (buyingId) return;
      setBuyingId(item.id);
      try {
        const res = await api.post<{ ok: boolean; owned: boolean; balance: number; itemId: string }>('/room/buy', {
          itemId: item.id,
        });
        updateRoomData((prev) => ({
          ...prev,
          balance: res.balance,
          inventory: prev.inventory.includes(item.id) ? prev.inventory : [...prev.inventory, item.id],
          items: prev.items.map((entry) =>
            entry.id === item.id ? { ...entry, owned: true, placedCount: entry.placedCount ?? 0 } : entry,
          ),
          walls: prev.walls.map((entry) => (entry.id === item.id ? { ...entry, owned: true } : entry)),
          floors: prev.floors.map((entry) => (entry.id === item.id ? { ...entry, owned: true } : entry)),
        }));
        toast.success(`„${item.name}“ gekauft`, `Dir bleiben ${formatCoins(res.balance)}. Du findest den Gegenstand jetzt im Inventar.`);
      } catch (err) {
        toast.error('Kauf nicht möglich', extractErrorMessage(err));
      } finally {
        setBuyingId(null);
      }
    },
    [buyingId, updateRoomData],
  );

  const selectWall = useCallback(
    (item: RoomItem) => {
      if (!item.owned) {
        toast.info('Wandfarbe nicht im Besitz', `„${item.name}“ kannst du im Raumstil-Bereich kaufen.`);
        return;
      }
      mutateRoom((prev) => ({ ...prev, wall: item.id }));
    },
    [mutateRoom],
  );

  const selectFloor = useCallback(
    (item: RoomItem) => {
      if (!item.owned) {
        toast.info('Bodenbelag nicht im Besitz', `„${item.name}“ kannst du im Raumstil-Bereich kaufen.`);
        return;
      }
      mutateRoom((prev) => ({ ...prev, floor: item.id }));
    },
    [mutateRoom],
  );

  const toggleDayMode = useCallback(() => {
    mutateRoom((prev) => ({ ...prev, dayMode: !prev.dayMode }));
  }, [mutateRoom]);

  const updateSelected = useCallback(
    (updater: (placement: RoomPlacement) => RoomPlacement) => {
      const id = selectedIdRef.current;
      if (!id) return;
      mutateRoom((prev) => ({
        ...prev,
        placements: prev.placements.map((placement) => (placement.instanceId === id ? updater(placement) : placement)),
      }));
    },
    [mutateRoom],
  );

  const rotateSelected = useCallback(() => {
    updateSelected((placement) => ({ ...placement, rotation: (placement.rotation + 1) % 4 }));
  }, [updateSelected]);

  const flipSelected = useCallback(() => {
    updateSelected((placement) => ({ ...placement, flip: !placement.flip }));
  }, [updateSelected]);

  const moveLayer = useCallback(
    (delta: number) => {
      updateSelected((placement) => ({ ...placement, layer: clamp(placement.layer + delta, 0, 10) }));
    },
    [updateSelected],
  );

  const nudgeSelected = useCallback(
    (dx: number, dy: number) => {
      updateSelected((placement) => ({
        ...placement,
        x: round1(clamp(placement.x + dx, 0, 100)),
        y: round1(clamp(placement.y + dy, 0, 100)),
      }));
    },
    [updateSelected],
  );

  const removeSelected = useCallback(() => {
    const id = selectedIdRef.current;
    if (!id) return;
    const current = roomRef.current;
    const placement = current?.placements.find((entry) => entry.instanceId === id);
    if (!placement) return;
    mutateRoom((prev) => ({
      ...prev,
      placements: prev.placements.filter((entry) => entry.instanceId !== id),
      items: prev.items.map((item) =>
        item.id === placement.itemId ? { ...item, placedCount: Math.max(0, (item.placedCount ?? 0) - 1) } : item,
      ),
    }));
    setSelectedId(null);
  }, [mutateRoom]);

  // Tastatursteuerung für den ausgewählten Gegenstand.
  useEffect(() => {
    if (!selectedId) return;
    const handler = (event: KeyboardEvent) => {
      if (!selectedIdRef.current) return;
      const target = event.target as HTMLElement | null;
      if (target && typeof target.closest === 'function' && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();
      const current = roomRef.current;
      const placement = current?.placements.find((entry) => entry.instanceId === selectedIdRef.current);
      const item = placement ? current?.items.find((entry) => entry.id === placement.itemId) : null;
      const isPoster = item?.category === 'poster';
      if (key === 'r') {
        event.preventDefault();
        rotateSelected();
      } else if (key === 'f') {
        event.preventDefault();
        flipSelected();
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        removeSelected();
      } else if (event.key === 'Escape') {
        setSelectedId(null);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        nudgeSelected(-2, 0);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        nudgeSelected(2, 0);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        nudgeSelected(0, isPoster ? 2 : -2);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        nudgeSelected(0, isPoster ? -2 : 2);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [selectedId, rotateSelected, flipSelected, removeSelected, nudgeSelected]);

  const statusText =
    saveStatus === 'saving'
      ? 'Speichert …'
      : saveStatus === 'error'
        ? 'Speichern fehlgeschlagen'
        : dirty
          ? 'Ungespeicherte Änderungen'
          : 'Gespeichert';

  const headerActions = room ? (
    <div className="flex flex-wrap items-center gap-2">
      <span
        className="inline-flex h-9 items-center gap-2 rounded-xl border border-warning/25 bg-warning/10 px-3 text-sm font-semibold text-warning"
        title="Fokusmünzen – verdient durch abgeschlossene Lernzeit"
      >
        <Coins className="h-4 w-4" aria-hidden="true" />
        <span className="tabular-nums">{formatCoins(room.balance)}</span>
      </span>
      <Button
        variant="secondary"
        size="md"
        onClick={toggleDayMode}
        aria-label={room.dayMode ? 'Zur Nachtansicht wechseln' : 'Zur Tagesansicht wechseln'}
        title={room.dayMode ? 'Zur Nachtansicht wechseln' : 'Zur Tagesansicht wechseln'}
      >
        {room.dayMode ? <Moon className="h-4 w-4" aria-hidden="true" /> : <Sun className="h-4 w-4" aria-hidden="true" />}
        {room.dayMode ? 'Nachtansicht' : 'Tagesansicht'}
      </Button>
      <Button
        variant="default"
        size="md"
        onClick={() => void saveNow(true)}
        loading={saveStatus === 'saving'}
        disabled={saveStatus === 'saving'}
        aria-label="Lernzimmer speichern"
      >
        {saveStatus !== 'saving' ? <Save className="h-4 w-4" aria-hidden="true" /> : null}
        Raum speichern
      </Button>
    </div>
  ) : null;

  return (
    <div>
      <PageHeader
        icon={Armchair}
        eyebrow="Motivation"
        title="Lernzimmer"
        description="Gestalte deinen eigenen Rückzugsort zum Lernen. Dekoriere mit Gegenständen, die du durch echte Lernzeit freigeschaltet hast."
        actions={headerActions}
      />

      {loading && !room ? (
        <LoadingState label="Lernzimmer wird eingerichtet …" />
      ) : error && !room ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : room ? (
        <div className="space-y-4">
          {!room.enabled ? (
            <Alert tone="warning" title="Gamification ist deaktiviert">
              Fokusmünzen werden derzeit nicht verdient und der Shop ist gesperrt. Du kannst dein Zimmer weiterhin ansehen und dekorieren.{' '}
              <Link to="/einstellungen?tab=gamification" className="font-medium text-primary underline underline-offset-2">
                Gamification aktivieren
              </Link>
            </Alert>
          ) : null}

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_370px]">
            {/* Zimmeransicht */}
            <Card className="overflow-hidden p-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 px-4 py-3 sm:px-5">
                <p className="flex items-center gap-2 text-xs text-muted">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>Ziehe Gegenstände mit der Maus, um sie zu verschieben. Klicke sie an, um sie zu bearbeiten.</span>
                </p>
                <span
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 text-[0.6875rem] font-medium',
                    saveStatus === 'error' ? 'text-danger' : dirty ? 'text-warning' : 'text-muted',
                  )}
                  aria-live="polite"
                >
                  {saveStatus === 'saved' || (!dirty && saveStatus !== 'saving' && saveStatus !== 'error') ? (
                    <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  ) : (
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        saveStatus === 'error' ? 'bg-danger' : saveStatus === 'saving' ? 'bg-primary animate-pulse-dot' : 'bg-warning',
                      )}
                      aria-hidden="true"
                    />
                  )}
                  {statusText}
                </span>
              </div>

              <div className={cn('relative px-2 py-3 sm:px-5 sm:py-4', room.dayMode ? 'bg-card2/25' : 'bg-[#090b13]')}>
                <RoomScene
                  room={room}
                  selectedId={selectedId}
                  onSelect={(id) => setSelectedId(id)}
                  onMove={handleMove}
                  animated={animated}
                />
              </div>

              {selectedPlacement && selectedItem ? (
                <div className="flex flex-col gap-3 border-t border-border/80 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border"
                      style={{ backgroundColor: selectedItem.color }}
                      aria-hidden="true"
                    >
                      <span className="h-3 w-3 rounded-full bg-white/35" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{selectedItem.name}</p>
                      <p className="mt-0.5 text-[0.6875rem] leading-snug text-muted">
                        Ausgewählt · Pfeiltasten verschieben · R drehen · F spiegeln · Entf entfernen
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button variant="secondary" size="sm" onClick={rotateSelected} title="Drehen (R)">
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Drehen
                    </Button>
                    <Button variant="secondary" size="sm" onClick={flipSelected} title="Spiegeln (F)">
                      <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Spiegeln
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon-sm"
                      onClick={() => moveLayer(-1)}
                      disabled={selectedPlacement.layer <= 0}
                      aria-label="Eine Ebene nach hinten"
                      title="Eine Ebene nach hinten"
                    >
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon-sm"
                      onClick={() => moveLayer(1)}
                      disabled={selectedPlacement.layer >= 10}
                      aria-label="Eine Ebene nach vorn"
                      title="Eine Ebene nach vorn"
                    >
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={removeSelected}
                      className="text-danger hover:bg-danger/10 hover:text-danger"
                      title="Aus dem Zimmer entfernen (Entf) – bleibt im Inventar"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Entfernen
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/80 px-4 py-3 text-xs text-muted sm:px-5">
                  <span className="flex items-center gap-2">
                    <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Klicke einen Gegenstand im Zimmer an, um ihn zu bearbeiten, oder platziere ein neues Stück aus dem Inventar.
                  </span>
                  <span className="hidden shrink-0 text-[0.6875rem] sm:inline">Max. {room.maxPlacements} Gegenstände</span>
                </div>
              )}
            </Card>

            {/* Seitenpanel */}
            <div className="xl:sticky xl:top-[76px] xl:self-start">
              <Segmented
                fullWidth
                value={panel}
                onChange={setPanel}
                ariaLabel="Bereiche des Lernzimmers"
                options={[
                  { value: 'inventar', label: 'Inventar', icon: Package },
                  { value: 'shop', label: 'Shop', icon: ShoppingBag },
                  { value: 'stil', label: 'Raumstil', icon: Palette },
                ]}
              />
              <Card className="mt-3 flex flex-col overflow-hidden p-0">
                <div className="max-h-[calc(100vh-200px)] min-h-[320px] overflow-y-auto p-4">
                  {panel === 'inventar' ? (
                    <InventoryPanel room={room} onPlace={handlePlace} />
                  ) : panel === 'shop' ? (
                    <ShopPanel room={room} buyingId={buyingId} onBuy={(item) => void handleBuy(item)} />
                  ) : (
                    <StylePanel
                      room={room}
                      buyingId={buyingId}
                      onSelectWall={selectWall}
                      onSelectFloor={selectFloor}
                      onBuy={(item) => void handleBuy(item)}
                    />
                  )}
                </div>
              </Card>
              <p className="mt-2.5 px-1 text-[0.6875rem] leading-relaxed text-muted">
                Dein Zimmerstand wird automatisch lokal gespeichert. Fokusmünzen erhältst du ausschließlich für abgeschlossene Lernzeit – es gibt keine echten Zahlungen.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <EmptyState
          icon={Armchair}
          title="Kein Zimmer verfügbar"
          description="Das Lernzimmer konnte nicht geladen werden. Bitte versuche es erneut."
          action={<Button onClick={() => void load()}>Erneut laden</Button>}
        />
      )}
    </div>
  );
}
