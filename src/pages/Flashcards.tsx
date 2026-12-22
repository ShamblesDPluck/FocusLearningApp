import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  ChevronDown,
  Download,
  Layers,
  LayoutDashboard,
  Play,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { api, downloadFromApi, extractErrorMessage } from '@/lib/api';
import { toast } from '@/stores/toast';
import { deckPath, type Deck, type DeckWithCounts, type Flashcard, type ImportResult, type OverviewData, type StudyRequest } from '@/components/flashcards/types';
import { DeckSidebar } from '@/components/flashcards/DeckSidebar';
import { OverviewTab } from '@/components/flashcards/OverviewTab';
import { StudyTab } from '@/components/flashcards/StudyTab';
import { CardsTab } from '@/components/flashcards/CardsTab';
import { StatsTab } from '@/components/flashcards/StatsTab';
import { DeckDialog } from '@/components/flashcards/DeckDialog';
import { CardDialog } from '@/components/flashcards/CardDialog';
import { ImportDialog } from '@/components/flashcards/ImportDialog';

type TabKey = 'overview' | 'study' | 'cards' | 'stats';
const VALID_TABS: TabKey[] = ['overview', 'study', 'cards', 'stats'];

interface DeckDialogState {
  open: boolean;
  deck: DeckWithCounts | null;
  parentId: string | null;
}

export default function Flashcards() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (() => {
    const tab = searchParams.get('tab');
    return tab && VALID_TABS.includes(tab as TabKey) ? (tab as TabKey) : 'overview';
  })();

  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [cardsRefreshKey, setCardsRefreshKey] = useState(0);
  const [studyRequest, setStudyRequest] = useState<StudyRequest | null>(null);
  const [deckDialog, setDeckDialog] = useState<DeckDialogState>({ open: false, deck: null, parentId: null });
  const [cardDialog, setCardDialog] = useState<{ open: boolean; card: Flashcard | null }>({ open: false, card: null });
  const [importOpen, setImportOpen] = useState(false);
  const [deckToDelete, setDeckToDelete] = useState<DeckWithCounts | null>(null);
  const [exporting, setExporting] = useState(false);
  const studyKeyRef = useRef(0);

  const loadOverview = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await api.get<OverviewData>('/flashcards/overview');
      setOverview(data);
      setError(null);
    } catch (err) {
      const message = extractErrorMessage(err);
      if (silent) {
        toast.error('Aktualisierung fehlgeschlagen', message);
      } else {
        setError(message);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  // Auswahl zurücksetzen, wenn der Stapel gelöscht wurde.
  useEffect(() => {
    if (overview && selectedDeckId && !overview.decks.some((deck) => deck.id === selectedDeckId)) {
      setSelectedDeckId(null);
    }
  }, [overview, selectedDeckId]);

  const setTabParam = useCallback(
    (tab: TabKey) => {
      setActiveTab(tab);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (tab === 'overview') next.delete('tab');
          else next.set('tab', tab);
          next.delete('card');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleTabChange = (value: string) => {
    const tab = VALID_TABS.includes(value as TabKey) ? (value as TabKey) : 'overview';
    if (tab === activeTab) return;
    if (activeTab === 'study' && tab !== 'study') {
      void loadOverview(true);
      setCardsRefreshKey((key) => key + 1);
    }
    setTabParam(tab);
  };

  // URL-Parameter (?tab=…, ?card=…) auch bei Navigation innerhalb der Seite auswerten.
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && VALID_TABS.includes(tabParam as TabKey) && tabParam !== activeTab) {
      setActiveTab(tabParam as TabKey);
    }
    const cardParam = searchParams.get('card');
    if (cardParam) {
      let cancelled = false;
      api
        .get<{ card: Flashcard }>(`/flashcards/cards/${encodeURIComponent(cardParam)}`)
        .then((res) => {
          if (cancelled) return;
          setSelectedDeckId(res.card.deckId);
          setCardDialog({ open: true, card: res.card });
        })
        .catch((err) => {
          if (!cancelled) toast.error('Karte konnte nicht geöffnet werden', extractErrorMessage(err));
        })
        .finally(() => {
          if (cancelled) return;
          setSearchParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              next.delete('card');
              return next;
            },
            { replace: true },
          );
        });
      return () => {
        cancelled = true;
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const reloadAll = () => {
    void loadOverview(true);
    setCardsRefreshKey((key) => key + 1);
  };

  const startStudy = (deckId: string | null, practice: boolean) => {
    setSelectedDeckId(deckId);
    studyKeyRef.current += 1;
    setStudyRequest({ key: Date.now() + studyKeyRef.current, deckId, practice });
    setTabParam('study');
  };

  const openNewDeck = () => setDeckDialog({ open: true, deck: null, parentId: null });
  const openEditDeck = (deck: DeckWithCounts) => setDeckDialog({ open: true, deck, parentId: null });
  const openSubdeck = (deck: DeckWithCounts) => setDeckDialog({ open: true, deck: null, parentId: deck.id });

  const confirmDeleteDeck = async () => {
    if (!deckToDelete) return;
    try {
      await api.delete(`/flashcards/decks/${deckToDelete.id}`);
      toast.success('Stapel gelöscht', `„${deckToDelete.name}“ und alle enthaltenen Karten wurden entfernt.`);
      if (selectedDeckId === deckToDelete.id) setSelectedDeckId(null);
      setDeckToDelete(null);
      reloadAll();
    } catch (err) {
      toast.error('Stapel konnte nicht gelöscht werden', extractErrorMessage(err));
      throw err;
    }
  };

  const openNewCard = () => {
    if (!overview || overview.decks.length === 0) {
      toast.info('Zuerst einen Stapel anlegen', 'Karten brauchen einen Stapel. Lege jetzt deinen ersten Stapel an.');
      setDeckDialog({ open: true, deck: null, parentId: null });
      return;
    }
    setCardDialog({ open: true, card: null });
  };

  const openEditCard = (card: Flashcard) => setCardDialog({ open: true, card });

  const openCardById = async (cardId: string) => {
    try {
      const res = await api.get<{ card: Flashcard }>(`/flashcards/cards/${encodeURIComponent(cardId)}`);
      openEditCard(res.card);
    } catch (err) {
      toast.error('Karte konnte nicht geöffnet werden', extractErrorMessage(err));
    }
  };

  const handleDeckSaved = (deck: Deck, created: boolean) => {
    setSelectedDeckId(deck.id);
    reloadAll();
    if (created) setCardsRefreshKey((key) => key + 1);
  };

  const handleCardSaved = () => reloadAll();

  const handleImported = (result: ImportResult) => {
    setSelectedDeckId(result.deckId);
    reloadAll();
  };

  const exportCsv = async (deckId?: string) => {
    setExporting(true);
    try {
      const path = deckId ? `/flashcards/export?deckId=${encodeURIComponent(deckId)}` : '/flashcards/export';
      await downloadFromApi(path, deckId ? 'focusflow-stapel.csv' : 'focusflow-karten.csv');
      toast.success('Export gestartet', deckId ? 'Der gewählte Stapel wird als CSV gespeichert.' : 'Alle Karten werden als CSV gespeichert.');
    } catch (err) {
      toast.error('Export fehlgeschlagen', extractErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const decks = overview?.decks ?? [];
  const selectedDeck = selectedDeckId ? decks.find((deck) => deck.id === selectedDeckId) ?? null : null;
  const selectedDue = selectedDeck ? selectedDeck.counts.due : overview?.stats.dueToday ?? 0;
  const selectedTotal = selectedDeck ? selectedDeck.counts.total : overview?.stats.totalCards ?? 0;

  return (
    <div>
      <PageHeader
        icon={Layers}
        eyebrow="Spaced Repetition"
        title="Karteikarten"
        description="Lerne mit verteilten Wiederholungen nach FSRS. Unterstützt Markdown, Formeln, Codeblöcke, Lückentexte, Bilder sowie CSV-Import und -Export."
        actions={
          <>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => { void loadOverview(true); setCardsRefreshKey((key) => key + 1); }}
              aria-label="Karteikarten aktualisieren"
              title="Aktualisieren"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="secondary" onClick={openNewDeck}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Neuer Stapel
            </Button>
            <Button variant="secondary" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden="true" /> Import
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" loading={exporting} disabled={exporting || !overview || overview.stats.totalCards === 0} title={overview && overview.stats.totalCards === 0 ? 'Noch keine Karten zum Exportieren' : 'Als CSV exportieren'}>
                  <Download className="h-4 w-4" aria-hidden="true" /> Export
                  <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
                <DropdownMenuLabel>CSV-Export</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => void exportCsv()}>
                  <Download className="h-4 w-4" aria-hidden="true" /> Alle Stapel exportieren
                </DropdownMenuItem>
                {decks.length > 0 ? <DropdownMenuSeparator /> : null}
                {decks.map((deck) => (
                  <DropdownMenuItem key={deck.id} onSelect={() => void exportCsv(deck.id)}>
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: deck.color }} aria-hidden="true" />
                    <span className="truncate">{deck.name}</span>
                    <span className="ml-auto pl-2 text-[0.65rem] tabular-nums text-muted">{deck.counts.total}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button onClick={openNewCard}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Neue Karte
            </Button>
          </>
        }
      />

      {loading && !overview ? (
        <LoadingState label="Karteikarten werden geladen …" />
      ) : error && !overview ? (
        <ErrorState message={error} onRetry={() => void loadOverview()} />
      ) : overview ? (
        <div className="grid items-start gap-5 lg:grid-cols-[252px_minmax(0,1fr)]">
          <DeckSidebar
            decks={overview.decks}
            selectedDeckId={selectedDeckId}
            totalDue={overview.stats.dueToday}
            totalNew={overview.stats.newCards}
            totalCards={overview.stats.totalCards}
            onSelect={setSelectedDeckId}
            onNewDeck={openNewDeck}
            onEditDeck={openEditDeck}
            onDeleteDeck={setDeckToDelete}
            onAddSubdeck={openSubdeck}
          />

          <div className="min-w-0">
            {selectedDeck ? (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card2/45 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: selectedDeck.color }} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{deckPath(selectedDeck.id, overview.decks)}</p>
                    <p className="text-[0.6875rem] text-muted">
                      {selectedDeck.counts.due} fällig · {selectedDeck.counts.new} neu · {selectedDeck.counts.total} Karten gesamt
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => setSelectedDeckId(null)}>Alle Stapel anzeigen</Button>
                  <Button size="sm" onClick={() => startStudy(selectedDeck.id, false)} disabled={selectedDeck.counts.due === 0}>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" /> Lernen
                  </Button>
                </div>
              </div>
            ) : null}

            <Tabs value={activeTab} onValueChange={handleTabChange} className="min-w-0">
              <TabsList>
                <TabsTrigger value="overview">
                  <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" /> Übersicht
                </TabsTrigger>
                <TabsTrigger value="study">
                  <Play className="h-3.5 w-3.5" aria-hidden="true" /> Lernen
                  {selectedDue > 0 ? (
                    <span className="ml-0.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[0.625rem] font-semibold tabular-nums text-primary">
                      {selectedDue}
                    </span>
                  ) : null}
                </TabsTrigger>
                <TabsTrigger value="cards">
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" /> Karten
                </TabsTrigger>
                <TabsTrigger value="stats">
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" /> Statistik
                </TabsTrigger>
              </TabsList>

              <TabsContent value="overview">
                <OverviewTab
                  overview={overview}
                  onStartDeck={startStudy}
                  onEditDeck={openEditDeck}
                  onDeleteDeck={setDeckToDelete}
                  onNewDeck={openNewDeck}
                  onImport={() => setImportOpen(true)}
                  onGoToCards={() => handleTabChange('cards')}
                />
              </TabsContent>

              <TabsContent value="study">
                <StudyTab
                  decks={overview.decks}
                  deckId={selectedDeckId}
                  request={studyRequest}
                  dueCount={selectedDue}
                  totalCount={selectedTotal}
                  onSelectDeck={setSelectedDeckId}
                  onExit={() => { setTabParam('overview'); void loadOverview(true); }}
                  onSessionEnd={() => void loadOverview(true)}
                />
              </TabsContent>

              <TabsContent value="cards">
                <CardsTab
                  decks={overview.decks}
                  deckId={selectedDeckId}
                  refreshKey={cardsRefreshKey}
                  onSelectDeck={setSelectedDeckId}
                  onEditCard={openEditCard}
                  onNewCard={openNewCard}
                  onCardsChanged={() => void loadOverview(true)}
                />
              </TabsContent>

              <TabsContent value="stats">
                <StatsTab overview={overview} onRefresh={() => void loadOverview(true)} onOpenCard={(id) => void openCardById(id)} />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      ) : (
        <EmptyState icon={Layers} title="Keine Daten verfügbar" description="Die Karteikarten-Übersicht konnte nicht geladen werden." />
      )}

      <DeckDialog
        open={deckDialog.open}
        onOpenChange={(open) => { if (!open) setDeckDialog({ open: false, deck: null, parentId: null }); }}
        deck={deckDialog.deck}
        parentId={deckDialog.parentId}
        decks={overview?.decks ?? []}
        modules={overview?.modules ?? []}
        onSaved={handleDeckSaved}
      />

      <CardDialog
        open={cardDialog.open}
        onOpenChange={(open) => { if (!open) setCardDialog({ open: false, card: null }); }}
        card={cardDialog.card}
        defaultDeckId={selectedDeckId}
        decks={overview?.decks ?? []}
        onSaved={handleCardSaved}
      />

      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        decks={overview?.decks ?? []}
        defaultDeckId={selectedDeckId}
        onImported={handleImported}
      />

      <ConfirmDialog
        open={deckToDelete !== null}
        onOpenChange={(open) => { if (!open) setDeckToDelete(null); }}
        title="Stapel löschen?"
        description={
          deckToDelete
            ? `Der Stapel „${deckToDelete.name}“ wird mit allen enthaltenen Karten und Unterstapeln dauerhaft gelöscht. Der Wiederholungsverlauf dieser Karten geht verloren.`
            : undefined
        }
        confirmLabel="Stapel löschen"
        danger
        onConfirm={confirmDeleteDeck}
      />
    </div>
  );
}
