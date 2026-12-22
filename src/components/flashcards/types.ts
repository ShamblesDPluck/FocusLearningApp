export interface Deck {
  id: string;
  name: string;
  parentId: string | null;
  moduleId: string | null;
  description: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeckCounts {
  total: number;
  due: number;
  new: number;
  learning: number;
  review: number;
  suspended: number;
  difficult: number;
}

export interface DeckWithCounts extends Deck {
  counts: DeckCounts;
}

export interface Flashcard {
  id: string;
  deckId: string;
  front: string;
  back: string;
  type: 'basic' | 'cloze' | string;
  tags: string[];
  imageUrl: string;
  suspended: boolean;
  due: string;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  learningSteps: number;
  state: number;
  lastReview: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ModuleOption {
  id: string;
  name: string;
  color: string;
}

export interface FlashcardStats {
  totalCards: number;
  dueToday: number;
  newCards: number;
  learnedCards: number;
  difficultCards: number;
  suspendedCards: number;
  reviewedToday: number;
  flashcardMinutesToday: number;
  flashcardMinutesWeek: number;
  totalReviews: number;
}

export interface ForecastPoint {
  date: string;
  count: number;
}

export interface RecentReview {
  reviewedAt: string;
  rating: number;
  cardFront: string;
  deckName: string;
}

export interface DifficultCard {
  id: string;
  front: string;
  deckId: string;
  deckName: string;
  lapses: number;
  difficulty: number;
  due: string;
}

export interface OverviewData {
  decks: DeckWithCounts[];
  stats: FlashcardStats;
  forecast: ForecastPoint[];
  modules: ModuleOption[];
  recentReviews: RecentReview[];
  difficultCardsList: DifficultCard[];
}

export interface ReviewHistoryPoint {
  date: string;
  count: number;
  avgRating: number;
}

export interface ImportResult {
  imported: number;
  skipped: number;
  deckId: string;
  errors: string[];
}

export interface StudyRequest {
  key: number;
  deckId: string | null;
  practice: boolean;
}

export const RATING_LABELS: Record<number, string> = {
  1: 'Vergessen',
  2: 'Schwer',
  3: 'Gut',
  4: 'Einfach',
};

export const RATING_COLORS: Record<number, string> = {
  1: 'var(--danger)',
  2: 'var(--warning)',
  3: 'var(--success)',
  4: 'var(--primary)',
};

export const STATE_LABELS: Record<number, string> = {
  0: 'Neu',
  1: 'Lernen',
  2: 'Wiederholen',
  3: 'Nachlernen',
};

export function deckPath(deckId: string, decks: Deck[]): string {
  const byId = new Map(decks.map((deck) => [deck.id, deck]));
  const names: string[] = [];
  let current = byId.get(deckId);
  let guard = 0;
  while (current && guard < 20) {
    names.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : undefined;
    guard += 1;
  }
  return names.join(' / ') || 'Unbekannter Stapel';
}
