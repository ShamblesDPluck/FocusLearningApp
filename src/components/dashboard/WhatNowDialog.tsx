import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Coffee,
  Layers,
  ListTodo,
  Loader2,
  RefreshCw,
  Sparkles,
  Target,
  Timer,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { api, extractErrorMessage } from '@/lib/api';
import { formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useSettings } from '@/stores/settings';
import { toast } from '@/stores/toast';
import type { Recommendation, WhatNowResponse } from './types';

const TIME_OPTIONS = [15, 25, 50, 90];

const TYPE_META: Record<Recommendation['type'], { label: string; icon: typeof ListTodo; tone: string }> = {
  task: { label: 'Aufgabe', icon: ListTodo, tone: 'text-primary bg-primary/10 border-primary/20' },
  topic: { label: 'Prüfungsthema', icon: BookOpen, tone: 'text-warning bg-warning/10 border-warning/20' },
  review: { label: 'Wiederholung', icon: RefreshCw, tone: 'text-[var(--chart-6)] bg-[var(--chart-6)]/10 border-[var(--chart-6)]/20' },
  cards: { label: 'Karteikarten', icon: Layers, tone: 'text-success bg-success/10 border-success/20' },
  start: { label: 'Fokussitzung', icon: Timer, tone: 'text-muted bg-card2 border-border' },
};

interface WhatNowDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMinutes?: number;
}

export function WhatNowDialog({ open, onOpenChange, initialMinutes = 50 }: WhatNowDialogProps) {
  const navigate = useNavigate();
  const settings = useSettings();
  const [available, setAvailable] = useState(initialMinutes);
  const [data, setData] = useState<WhatNowResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiAnswer, setAiAnswer] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!open) {
      setIndex(0);
      setAiAnswer('');
      setAiError(null);
      return;
    }
    setAvailable(initialMinutes);
  }, [open, initialMinutes]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setIndex(0);
    setAiAnswer('');
    setAiError(null);
    api
      .get<WhatNowResponse>('/assistant/what-now', { availableMinutes: available })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        if (!cancelled) setError(extractErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, available, reloadToken]);

  useEffect(() => {
    setAiAnswer('');
    setAiError(null);
  }, [index]);

  const queue = useMemo(() => {
    if (!data) return [];
    return data.recommendation ? [data.recommendation, ...data.alternatives] : data.alternatives;
  }, [data]);
  const current = queue[index % Math.max(1, queue.length)] ?? null;

  const start = (recommendation: Recommendation) => {
    onOpenChange(false);
    navigate(recommendation.actionPath || '/fokus');
  };

  const askLocalAi = async () => {
    if (!current || aiBusy) return;
    setAiBusy(true);
    setAiError(null);
    setAiAnswer('');
    try {
      const prompt = `Du bist ein ruhiger, sachlicher Lerncoach. Der Lernende hat ${available} Minuten Zeit. Empfohlen wird: ${current.title}${current.moduleName ? ` (${current.moduleName})` : ''}. Gründe: ${current.reasons.join(' ')}. Gib in maximal drei kurzen Sätzen einen konkreten nächsten Schritt und einen Hinweis, wie die Zeit sinnvoll aufgeteilt werden kann.`;
      const result = await api.post<{ answer: string }>('/assistant/ollama', { prompt });
      setAiAnswer(result.answer);
    } catch (err) {
      setAiError(extractErrorMessage(err));
    } finally {
      setAiBusy(false);
    }
  };

  const currentMeta = current ? TYPE_META[current.type] : null;
  const CurrentIcon = currentMeta?.icon ?? Sparkles;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
              <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <DialogTitle>Was soll ich jetzt lernen?</DialogTitle>
          </div>
          <DialogDescription>
            Der Lernassistent wählt aus deinen Aufgaben, Prüfungsthemen, Wiederholungen und Karteikarten den nächsten sinnvollen Schritt. Die Empfehlung basiert ausschließlich auf deinen lokalen Daten.
          </DialogDescription>
        </DialogHeader>

        <div className="mb-4">
          <p className="mb-1.5 text-xs font-medium text-muted">Wie viel Zeit hast du?</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Verfügbare Zeit">
            {TIME_OPTIONS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                onClick={() => setAvailable(minutes)}
                className={cn(
                  'h-8 rounded-lg border px-3 text-xs font-medium transition-colors',
                  available === minutes
                    ? 'border-primary/35 bg-primary/12 text-primary'
                    : 'border-border bg-card2 text-muted hover:bg-hover hover:text-foreground',
                )}
                aria-pressed={available === minutes}
              >
                {minutes} Min.
              </button>
            ))}
            <button
              type="button"
              onClick={() => setReloadToken((value) => value + 1)}
              disabled={loading}
              className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-muted hover:bg-hover hover:text-foreground disabled:opacity-50"
              aria-label="Neue Empfehlung berechnen"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden="true" />
              Neu berechnen
            </button>
          </div>
        </div>

        {error ? <Alert tone="danger" title="Empfehlung konnte nicht geladen werden">{error}</Alert> : null}

        {loading ? (
          <div className="flex min-h-[250px] flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card2/40 text-sm text-muted" role="status">
            <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
            <span>Ich sehe mir deine Lernlage an …</span>
          </div>
        ) : current ? (
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-2xl border border-border bg-card2/55 p-4">
              <span className="pointer-events-none absolute -right-10 -top-14 h-36 w-36 rounded-full bg-primary/[0.07] blur-2xl" aria-hidden="true" />
              <div className="relative">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[0.65rem] font-medium', currentMeta?.tone)}>
                    <CurrentIcon className="h-3 w-3" aria-hidden="true" />
                    {currentMeta?.label}
                  </span>
                  {current.moduleName ? (
                    <Badge variant="neutral" className="gap-1">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: current.moduleColor || 'var(--primary)' }} aria-hidden="true" />
                      {current.moduleName}
                    </Badge>
                  ) : null}
                  <span className="ml-auto text-xs tabular-nums text-muted">{formatMinutes(current.estimatedMinutes)}</span>
                </div>
                <h3 className="mt-3 text-lg font-semibold leading-snug tracking-[-0.015em] text-foreground">{current.title}</h3>
                <ul className="mt-3 space-y-1.5">
                  {current.reasons.map((reason, reasonIndex) => (
                    <li key={`${reason}-${reasonIndex}`} className="flex items-start gap-2 text-[0.78rem] leading-relaxed text-muted">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button onClick={() => start(current)}>
                    Jetzt starten
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  {queue.length > 1 ? (
                    <Button
                      variant="outline"
                      onClick={() => setIndex((value) => (value + 1) % queue.length)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Andere Empfehlung
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            {queue.length > 1 ? (
              <div>
                <p className="mb-2 text-xs font-medium text-muted">Alternative Vorschläge</p>
                <div className="space-y-1.5">
                  {queue.filter((item) => item.id !== current.id).slice(0, 3).map((alternative) => {
                    const meta = TYPE_META[alternative.type];
                    const AltIcon = meta.icon;
                    return (
                      <button
                        key={alternative.id}
                        type="button"
                        onClick={() => start(alternative)}
                        className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-card2/45 px-3 py-2 text-left transition-colors hover:border-primary/30 hover:bg-hover/50"
                      >
                        <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border', meta.tone)}>
                          <AltIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[0.78rem] font-medium text-foreground">{alternative.title}</span>
                          <span className="block truncate text-[0.65rem] text-muted">
                            {meta.label} · {formatMinutes(alternative.estimatedMinutes)}
                            {alternative.moduleName ? ` · ${alternative.moduleName}` : ''}
                          </span>
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {settings.privacy.ollamaEnabled ? (
              <div className="rounded-xl border border-border bg-card2/35 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-card text-primary">
                      <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-medium text-foreground">Lokale KI (Ollama)</p>
                      <p className="text-[0.65rem] text-muted">Optional – nur mit deiner ausdrücklichen Anfrage.</p>
                    </div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => void askLocalAi()} loading={aiBusy} disabled={aiBusy}>
                    Lokale KI fragen
                  </Button>
                </div>
                {aiError ? <p className="mt-2 text-xs text-danger">{aiError}</p> : null}
                {aiAnswer ? (
                  <p className="mt-3 whitespace-pre-wrap rounded-lg border border-border bg-card p-3 text-[0.78rem] leading-relaxed text-foreground">
                    {aiAnswer}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <EmptyState
            icon={Coffee}
            title="Gerade ist nichts Dringendes offen"
            description="Lege eine Aufgabe an, trage eine Prüfung ein oder starte eine freie Fokussitzung."
            action={
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => { onOpenChange(false); navigate('/aufgaben?new=1'); }}>
                  <ListTodo className="h-4 w-4" aria-hidden="true" /> Aufgabe anlegen
                </Button>
                <Button onClick={() => { onOpenChange(false); navigate('/fokus'); }}>
                  <Target className="h-4 w-4" aria-hidden="true" /> Fokus starten
                </Button>
              </div>
            }
          />
        )}

        <p className="mt-4 text-[0.65rem] leading-relaxed text-muted">
          Der Assistent ist regelbasiert und benötigt kein Internet. Er zeigt keine erfundene Bestehenswahrscheinlichkeit. Bei aktivierter lokaler KI werden nur die hier sichtbaren
          Empfehlungsdaten an deinen eingestellten Ollama-Dienst gesendet.
        </p>
        {error ? (
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setReloadToken((value) => value + 1)}>
            Erneut versuchen
          </Button>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
