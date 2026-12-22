import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  Info,
  Layers,
  Play,
  RotateCcw,
  Square,
  Timer,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { api, extractErrorMessage } from '@/lib/api';
import { formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { resolveAssetUrl } from '@/components/layout/navigation';
import { MarkdownView } from './MarkdownView';
import {
  RATING_COLORS,
  RATING_LABELS,
  type DeckWithCounts,
  type Flashcard,
  type StudyRequest,
} from './types';

interface StudyTabProps {
  decks: DeckWithCounts[];
  deckId: string | null;
  request: StudyRequest | null;
  dueCount: number;
  totalCount: number;
  onSelectDeck: (deckId: string | null) => void;
  onExit: () => void;
  onSessionEnd: () => void;
}

interface SummaryData {
  learned: number;
  totalCards: number;
  answers: number;
  ratings: Record<number, number>;
  elapsedMs: number;
}

type Phase = 'idle' | 'studying' | 'summary';

function formatStudyTime(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} Sek.`;
  return formatMinutes(Math.max(1, Math.round(seconds / 60)));
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return false;
  return Boolean(el.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]'));
}

export function StudyTab({
  decks,
  deckId,
  request,
  dueCount,
  totalCount,
  onSelectDeck,
  onExit,
  onSessionEnd,
}: StudyTabProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [queue, setQueue] = useState<Flashcard[]>([]);
  const [initialTotal, setInitialTotal] = useState(0);
  const [learnedCount, setLearnedCount] = useState(0);
  const [answers, setAnswers] = useState(0);
  const [ratingCounts, setRatingCounts] = useState<Record<number, number>>({ 1: 0, 2: 0, 3: 0, 4: 0 });
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [activeDeckId, setActiveDeckId] = useState<string | null>(deckId);
  const [mode, setMode] = useState<'due' | 'practice'>('due');
  const [timerActive, setTimerActive] = useState(false);

  const shownAtRef = useRef(0);
  const uniqueDoneRef = useRef<Set<string>>(new Set());
  const ratingsRef = useRef<Record<number, number>>({ 1: 0, 2: 0, 3: 0, 4: 0 });
  const elapsedRef = useRef(0);
  const answersRef = useRef(0);
  const submittingRef = useRef(false);
  const lastRequestRef = useRef<{ deckId: string | null; practice: boolean }>({ deckId, practice: false });
  const lastHandledKeyRef = useRef(0);

  const deck = activeDeckId ? decks.find((d) => d.id === activeDeckId) ?? null : null;
  const selectedDeck = deckId ? decks.find((d) => d.id === deckId) ?? null : null;
  const current = queue[0] ?? null;

  useEffect(() => {
    let cancelled = false;
    api
      .get<{ session: { status: string } | null }>('/timer/current')
      .then((res) => {
        if (!cancelled) setTimerActive(Boolean(res.session && (res.session.status === 'running' || res.session.status === 'paused')));
      })
      .catch(() => {
        if (!cancelled) setTimerActive(false);
      });
    return () => {
      cancelled = true;
    };
  }, [phase]);

  const finishSession = useCallback(
    (notifyParent: boolean) => {
      setSummary({
        learned: uniqueDoneRef.current.size,
        totalCards: initialTotal,
        answers: answersRef.current,
        ratings: { ...ratingsRef.current },
        elapsedMs: elapsedRef.current,
      });
      setPhase('summary');
      setQueue([]);
      setRevealed(false);
      if (notifyParent) onSessionEnd();
    },
    [initialTotal, onSessionEnd],
  );

  const start = useCallback(
    async (targetDeckId: string | null, practice: boolean) => {
      setLoading(true);
      setError(null);
      lastRequestRef.current = { deckId: targetDeckId, practice };
      try {
        const res = practice
          ? await api.get<{ cards: Flashcard[] }>('/flashcards/cards', { deckId: targetDeckId ?? undefined, limit: 200 })
          : await api.get<{ cards: Flashcard[] }>('/flashcards/cards', { deckId: targetDeckId ?? undefined, due: 1, limit: 200 });
        const cards = (res.cards ?? []).filter((card) => !card.suspended);
        if (cards.length === 0) {
          setPhase('idle');
          toast.info(
            practice ? 'Keine Karten vorhanden' : 'Keine Karten fällig',
            practice
              ? 'Dieser Stapel enthält noch keine Karten.'
              : 'Alle Karten sind für später geplant. Du kannst stattdessen alle Karten üben.',
          );
          return;
        }
        uniqueDoneRef.current = new Set();
        ratingsRef.current = { 1: 0, 2: 0, 3: 0, 4: 0 };
        elapsedRef.current = 0;
        answersRef.current = 0;
        setActiveDeckId(targetDeckId);
        setMode(practice ? 'practice' : 'due');
        setQueue(cards);
        setInitialTotal(cards.length);
        setLearnedCount(0);
        setAnswers(0);
        setRatingCounts({ 1: 0, 2: 0, 3: 0, 4: 0 });
        setRevealed(false);
        setSummary(null);
        setPhase('studying');
        shownAtRef.current = performance.now();
      } catch (err) {
        const message = extractErrorMessage(err);
        setError(message);
        toast.error('Lernrunde konnte nicht gestartet werden', message);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Startanforderung von außen (z. B. Button „Lernen“ in der Übersicht)
  useEffect(() => {
    if (request && request.key !== lastHandledKeyRef.current) {
      lastHandledKeyRef.current = request.key;
      void start(request.deckId, request.practice);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.key]);

  const rate = useCallback(
    async (rating: number) => {
      if (!current || submittingRef.current || phase !== 'studying') return;
      submittingRef.current = true;
      setSubmitting(true);
      const elapsedMs = Math.round(Math.min(120000, Math.max(0, performance.now() - shownAtRef.current)));
      try {
        await api.post(`/flashcards/cards/${current.id}/review`, { rating, elapsedMs });
        elapsedRef.current += elapsedMs;
        answersRef.current += 1;
        ratingsRef.current = { ...ratingsRef.current, [rating]: (ratingsRef.current[rating] ?? 0) + 1 };
        setAnswers(answersRef.current);
        setRatingCounts({ ...ratingsRef.current });
        if (rating >= 2) {
          uniqueDoneRef.current.add(current.id);
          setLearnedCount(uniqueDoneRef.current.size);
        }
        const nextQueue = queue.slice(1);
        if (rating === 1) nextQueue.push(current);

        if (nextQueue.length === 0) {
          setQueue([]);
          setRevealed(false);
          setSummary({
            learned: uniqueDoneRef.current.size,
            totalCards: initialTotal,
            answers: answersRef.current,
            ratings: { ...ratingsRef.current },
            elapsedMs: elapsedRef.current,
          });
          setPhase('summary');
          onSessionEnd();
        } else {
          setQueue(nextQueue);
          setRevealed(false);
          shownAtRef.current = performance.now();
        }
      } catch (err) {
        toast.error('Bewertung konnte nicht gespeichert werden', extractErrorMessage(err));
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [current, initialTotal, onSessionEnd, phase, queue],
  );

  // Tastatursteuerung während der Lernrunde
  useEffect(() => {
    if (phase !== 'studying' || !current) return;
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      if (typeof document !== 'undefined' && document.querySelector('[data-radix-dialog-content]')) return;

      if (!revealed) {
        if (event.code === 'Space' || event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          setRevealed(true);
        }
        return;
      }
      if (['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault();
        void rate(Number(event.key));
        return;
      }
      if (event.code === 'Space' || event.key === ' ') event.preventDefault();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [current, phase, rate, revealed]);

  const exitToOverview = () => {
    if (answersRef.current > 0 && phase === 'studying') onSessionEnd();
    setPhase('idle');
    setQueue([]);
    setSummary(null);
    onExit();
  };

  const handleBack = () => {
    if (phase === 'studying' && current) {
      if (answersRef.current === 0) {
        exitToOverview();
      } else {
        finishSession(true);
      }
      return;
    }
    if (phase === 'summary') {
      setPhase('idle');
      setSummary(null);
      onExit();
      return;
    }
    onExit();
  };

  if (phase === 'idle') {
    return (
      <div className="space-y-4">
        {timerActive ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-primary/25 bg-primary/8 p-3.5 text-xs leading-relaxed text-muted">
            <Timer className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Ein Fokus-Timer läuft gerade. Deine Kartenzeit wird separat aus der Review-Dauer erfasst und nicht mit der Fokus-Sitzung doppelt gezählt.
            </span>
          </div>
        ) : null}

        <Card className="mx-auto max-w-2xl p-6 sm:p-8">
          <div className="flex flex-col items-center text-center">
            <span
              className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-card2"
              style={{ color: selectedDeck?.color ?? 'var(--primary)' }}
            >
              {selectedDeck ? <Layers className="h-6 w-6" aria-hidden="true" /> : <Layers className="h-6 w-6" aria-hidden="true" />}
            </span>
            <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-primary">Lernrunde</p>
            <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.02em]">
              {selectedDeck ? selectedDeck.name : 'Alle Stapel'}
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
              {selectedDeck?.description
                ? selectedDeck.description
                : 'Lerne fällige Karten nach dem FSRS-Algorithmus. Du bestimmst zuerst die Antwort und bewertest danach, wie leicht sie dir gefallen ist.'}
            </p>

            <div className="mt-5 grid w-full max-w-sm grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-card2/70 px-4 py-3">
                <p className="text-[0.6875rem] uppercase tracking-wide text-muted">Heute fällig</p>
                <p className="mt-0.5 text-2xl font-semibold tabular-nums text-primary">{dueCount}</p>
              </div>
              <div className="rounded-xl border border-border bg-card2/70 px-4 py-3">
                <p className="text-[0.6875rem] uppercase tracking-wide text-muted">Karten gesamt</p>
                <p className="mt-0.5 text-2xl font-semibold tabular-nums text-foreground">{totalCount}</p>
              </div>
            </div>

            {error ? <ErrorState className="mt-4 w-full text-left" message={error} onRetry={() => void start(lastRequestRef.current.deckId, lastRequestRef.current.practice)} /> : null}

            <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
              <Button size="lg" onClick={() => void start(deckId, false)} disabled={dueCount === 0 || loading} loading={loading && mode === 'due'}>
                <Play className="h-4 w-4" aria-hidden="true" />
                {dueCount > 0 ? `Fällige Karten lernen (${dueCount})` : 'Keine Karten fällig'}
              </Button>
              <Button size="lg" variant="secondary" onClick={() => void start(deckId, true)} disabled={totalCount === 0 || loading} loading={loading && mode === 'practice'}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Alle Karten üben ({totalCount})
              </Button>
            </div>

            {dueCount === 0 && totalCount > 0 ? (
              <p className="mt-3 text-xs text-muted">Im Übungsmodus werden alle Karten wiederholt; die FSRS-Planung wird dabei ebenfalls aktualisiert.</p>
            ) : null}

            <div className="mt-6 flex w-full items-start gap-2 rounded-xl border border-border bg-card2/50 p-3 text-left text-[0.6875rem] leading-relaxed text-muted">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Tastatur: <kbd className="rounded border border-border px-1">Leertaste</kbd> oder <kbd className="rounded border border-border px-1">Enter</kbd> zeigt die Antwort, <kbd className="rounded border border-border px-1">1</kbd>–<kbd className="rounded border border-border px-1">4</kbd> bewerten sie. „Vergessen“ reiht die Karte am Ende erneut ein.
              </span>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (phase === 'summary' && summary) {
    const totalAnswers = summary.answers;
    return (
      <Card className="mx-auto max-w-3xl p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-success/25 bg-success/10 text-success">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </span>
          <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-success">Runde beendet</p>
          <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.02em]">Stark gemacht!</h2>
          <p className="mt-1.5 max-w-md text-sm text-muted">
            {deck ? `Stapel „${deck.name}“ · ` : 'Alle Stapel · '}
            {mode === 'practice' ? 'Übungsmodus' : 'Fällige Karten'}
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-card2/70 p-4 text-center">
            <p className="text-[0.6875rem] uppercase tracking-wide text-muted">Gelernt</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
              {summary.learned}<span className="text-sm font-normal text-muted"> / {summary.totalCards}</span>
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card2/70 p-4 text-center">
            <p className="text-[0.6875rem] uppercase tracking-wide text-muted">Antworten</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{totalAnswers}</p>
          </div>
          <div className="rounded-xl border border-border bg-card2/70 p-4 text-center">
            <p className="text-[0.6875rem] uppercase tracking-wide text-muted">Dauer</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{formatStudyTime(summary.elapsedMs)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card2/70 p-4 text-center">
            <p className="text-[0.6875rem] uppercase tracking-wide text-muted">Quote</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
              {summary.totalCards > 0 ? Math.round((summary.learned / summary.totalCards) * 100) : 0} %
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          {[1, 2, 3, 4].map((rating) => {
            const count = summary.ratings[rating] ?? 0;
            const percent = totalAnswers > 0 ? Math.round((count / totalAnswers) * 100) : 0;
            return (
              <div key={rating} className="flex items-center gap-3">
                <span className="w-20 shrink-0 text-xs font-medium" style={{ color: RATING_COLORS[rating] }}>
                  {RATING_LABELS[rating]}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-hover">
                  <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${percent}%`, backgroundColor: RATING_COLORS[rating] }} />
                </div>
                <span className="w-16 shrink-0 text-right text-xs tabular-nums text-muted">{count}× · {percent} %</span>
              </div>
            );
          })}
        </div>

        <div className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
          <Button size="lg" onClick={() => void start(activeDeckId, mode === 'practice')} loading={loading}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Weiter lernen
          </Button>
          <Button size="lg" variant="secondary" onClick={() => { setPhase('idle'); setSummary(null); onExit(); }}>
            Zur Übersicht
          </Button>
        </div>
      </Card>
    );
  }

  if (!current) {
    return (
      <EmptyState
        icon={Layers}
        title="Keine Karte in der Warteschlange"
        description="Starte eine neue Lernrunde oder wähle einen anderen Stapel."
        action={<Button onClick={() => setPhase('idle')}>Zur Rundenauswahl</Button>}
      />
    );
  }

  const progressPercent = initialTotal > 0 ? (learnedCount / initialTotal) * 100 : 0;
  const dueLabel = Date.parse(current.due) <= Date.now() ? 'Jetzt fällig' : 'Geplant';
  const deckOfCard = decks.find((d) => d.id === current.deckId);
  const imageSrc = resolveAssetUrl(current.imageUrl);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {timerActive ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-primary/25 bg-primary/8 p-3 text-xs leading-relaxed text-muted">
          <Timer className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>Fokus-Timer läuft. Die Kartenzeit wird separat erfasst und nicht doppelt gezählt.</span>
        </div>
      ) : null}

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Button variant="ghost" size="icon-sm" onClick={handleBack} aria-label="Lernrunde beenden oder zurückkehren" title="Zurück">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: deckOfCard?.color ?? 'var(--primary)' }} aria-hidden="true" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-foreground">
                {activeDeckId ? decks.find((d) => d.id === activeDeckId)?.name ?? deckOfCard?.name ?? 'Stapel' : 'Alle Stapel'}
              </span>
              <span className="block text-[0.6875rem] text-muted">
                {mode === 'practice' ? 'Übungsmodus · alle Karten' : 'Fällige Karten nach FSRS'}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="neutral" className="tabular-nums">
              {learnedCount} / {initialTotal} gelernt
            </Badge>
            <Button variant="ghost" size="sm" onClick={handleBack} disabled={submitting}>
              <Square className="h-3.5 w-3.5" aria-hidden="true" /> Sitzung beenden
            </Button>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Progress value={progressPercent} size="sm" className="flex-1" />
          <span className="w-12 shrink-0 text-right text-[0.6875rem] tabular-nums text-muted">{Math.round(progressPercent)} %</span>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={current.type === 'cloze' ? 'default' : 'neutral'}>
              {current.type === 'cloze' ? 'Lückentext' : 'Karteikarte'}
            </Badge>
            {current.tags.map((tag) => (
              <span key={tag} className="rounded-full border border-border bg-card2 px-2 py-0.5 text-[0.65rem] text-muted">#{tag}</span>
            ))}
          </div>
          <div className="flex items-center gap-3 text-[0.6875rem] text-muted">
            <span>{dueLabel}</span>
            {current.state > 0 ? <span>· {current.reps} {current.reps === 1 ? 'Wiederholung' : 'Wiederholungen'}</span> : null}
            <span className="hidden sm:inline">· {queue.length} in Warteschlange</span>
          </div>
        </div>

        <div className="flex min-h-[240px] flex-col items-center justify-center px-5 py-8 sm:px-10 sm:py-10">
          <MarkdownView
            content={current.front}
            clozeMode={current.type === 'cloze' ? 'front' : 'none'}
            className="w-full max-w-2xl text-[1.02rem] leading-relaxed"
          />
          {imageSrc ? (
            <img
              src={imageSrc}
              alt="Bild zur Karteikarte"
              className="mt-5 max-h-64 max-w-full rounded-xl border border-border bg-card2 object-contain"
            />
          ) : null}
        </div>

        {revealed ? (
          <div className="border-t border-border bg-card2/45 px-5 py-6 sm:px-10">
            <p className="mb-3 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-success">Antwort</p>
            <div className="max-w-2xl">
              {current.type === 'cloze' ? (
                <>
                  <MarkdownView content={current.front} clozeMode="back" className="text-[1.02rem] leading-relaxed" />
                  {current.back.trim() ? (
                    <div className="mt-4 border-t border-border/70 pt-4">
                      <MarkdownView content={current.back} className="text-[0.9375rem] leading-relaxed" />
                    </div>
                  ) : null}
                </>
              ) : (
                <MarkdownView content={current.back} className="text-[1.02rem] leading-relaxed" />
              )}
            </div>
          </div>
        ) : null}

        <div className="border-t border-border px-5 py-4 sm:px-8">
          {!revealed ? (
            <div className="flex flex-col items-center gap-2">
              <Button size="lg" className="min-w-[240px]" onClick={() => setRevealed(true)}>
                <Eye className="h-4 w-4" aria-hidden="true" /> Antwort anzeigen
              </Button>
              <p className="text-[0.6875rem] text-muted">
                <kbd className="rounded border border-border bg-card2 px-1.5 py-0.5">Leertaste</kbd> oder <kbd className="rounded border border-border bg-card2 px-1.5 py-0.5">Enter</kbd>
              </p>
            </div>
          ) : (
            <div>
              <p className="mb-2.5 text-center text-[0.6875rem] text-muted">Wie gut hast du die Antwort gewusst?</p>
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((rating) => {
                  const color = RATING_COLORS[rating];
                  return (
                    <button
                      key={rating}
                      type="button"
                      disabled={submitting}
                      onClick={() => void rate(rating)}
                      className={cn(
                        'group flex flex-col items-center gap-1 rounded-xl border border-border bg-card2/70 px-3 py-3 text-center transition-all hover:-translate-y-0.5 hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:pointer-events-none disabled:opacity-50',
                      )}
                      style={{ borderTopColor: color, borderTopWidth: 2 }}
                    >
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-semibold" style={{ color }}>{RATING_LABELS[rating]}</span>
                        <kbd className="rounded border border-border bg-card px-1.5 py-0.5 text-[0.65rem] text-muted">{rating}</kbd>
                      </span>
                      <span className="w-full text-left text-[0.6875rem] leading-snug text-muted">
                        {rating === 1
                          ? 'Nicht gewusst – kommt erneut'
                          : rating === 2
                            ? 'Mit Mühe erinnert'
                            : rating === 3
                              ? 'Richtig erinnert'
                              : 'Sofort und mühelos'}
                      </span>
                    </button>
                  );
                })}
              </div>
              {submitting ? (
                <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-[0.6875rem] text-muted">
                  <Clock className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Bewertung wird gespeichert …
                </p>
              ) : null}
            </div>
          )}
        </div>
      </Card>

      <p className="px-1 text-center text-[0.6875rem] text-muted">
        Tipp: Bewerte ehrlich. „Vergessen“ ist kein Fehler – FSRS plant die Karte dann früher erneut ein.
      </p>
    </div>
  );
}
