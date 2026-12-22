import { useEffect, useState } from 'react';
import { BookMarked, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import { api, extractErrorMessage } from '@/lib/api';
import { fromDateTimeLocal, toDateTimeLocal } from '@/lib/format';
import { toast } from '@/stores/toast';
import { TOPIC_STATUS_LABELS, type Topic } from './types';

interface TopicDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  moduleId: string;
  topic: Topic | null;
  onSaved: () => void | Promise<void>;
}

export function TopicDialog({ open, onOpenChange, moduleId, topic, onSaved }: TopicDialogProps) {
  const [name, setName] = useState('');
  const [difficulty, setDifficulty] = useState(5);
  const [estimatedMinutes, setEstimatedMinutes] = useState(60);
  const [knowledge, setKnowledge] = useState(0);
  const [status, setStatus] = useState<Topic['status']>('offen');
  const [nextReview, setNextReview] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    if (topic) {
      setName(topic.name);
      setDifficulty(topic.difficulty ?? 5);
      setEstimatedMinutes(topic.estimated_minutes ?? 60);
      setKnowledge(topic.knowledge ?? 0);
      setStatus((topic.status as Topic['status']) ?? 'offen');
      setNextReview(topic.next_review_at ? toDateTimeLocal(topic.next_review_at) : '');
    } else {
      setName('');
      setDifficulty(5);
      setEstimatedMinutes(60);
      setKnowledge(0);
      setStatus('offen');
      setNextReview('');
    }
  }, [open, topic]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Bitte gib einen Themennamen ein.');
      return;
    }
    const minutes = Number(estimatedMinutes);
    if (!Number.isFinite(minutes) || minutes < 0 || minutes > 100000) {
      setError('Der geschätzte Zeitaufwand muss zwischen 0 und 100.000 Minuten liegen.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: trimmed,
        difficulty: Math.min(10, Math.max(1, Math.round(Number(difficulty) || 5))),
        estimatedMinutes: Math.round(minutes),
        knowledge: Math.min(100, Math.max(0, Math.round(Number(knowledge) || 0))),
        status,
        nextReviewAt: nextReview ? fromDateTimeLocal(nextReview) : null,
      };
      if (topic) {
        await api.patch(`/topics/${topic.id}`, payload);
        toast.success('Thema aktualisiert', trimmed);
      } else {
        await api.post('/topics', { ...payload, moduleId });
        toast.success('Thema hinzugefügt', trimmed);
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error('Thema konnte nicht gespeichert werden', message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card2 text-primary">
              <BookMarked className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <DialogTitle>{topic ? 'Thema bearbeiten' : 'Neues Thema'}</DialogTitle>
          </div>
          <DialogDescription>
            Themen helfen dir, den Stoff in kleine Einheiten zu teilen und deinen Wissensstand im Blick zu behalten.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {error ? <Alert tone="danger" title="Eingabe prüfen">{error}</Alert> : null}

          <Field label="Thema" htmlFor="topic-name">
            <Input
              id="topic-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="z. B. Eigenwerte & Diagonalisierung"
              maxLength={200}
              autoFocus
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Status" htmlFor="topic-status">
              <Select id="topic-status" value={status} onChange={(event) => setStatus(event.target.value as Topic['status'])}>
                {(Object.keys(TOPIC_STATUS_LABELS) as Topic['status'][]).map((key) => (
                  <option key={key} value={key}>
                    {TOPIC_STATUS_LABELS[key]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Geschätzter Zeitaufwand (Minuten)" htmlFor="topic-minutes">
              <Input
                id="topic-minutes"
                type="number"
                min={0}
                max={100000}
                step={5}
                value={estimatedMinutes}
                onChange={(event) => setEstimatedMinutes(Number(event.target.value))}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="topic-difficulty" className="text-xs font-medium text-muted">
                  Schwierigkeit
                </label>
                <span className="rounded-md bg-card2 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-foreground">
                  {difficulty}/10
                </span>
              </div>
              <input
                id="topic-difficulty"
                type="range"
                min={1}
                max={10}
                step={1}
                value={difficulty}
                onChange={(event) => setDifficulty(Number(event.target.value))}
                className="w-full accent-[var(--primary)]"
              />
              <div className="mt-1 flex justify-between text-[0.65rem] text-muted">
                <span>Leicht</span>
                <span>Schwer</span>
              </div>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="topic-knowledge" className="text-xs font-medium text-muted">
                  Wissensstand
                </label>
                <span className="rounded-md bg-card2 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-foreground">
                  {knowledge} %
                </span>
              </div>
              <input
                id="topic-knowledge"
                type="range"
                min={0}
                max={100}
                step={5}
                value={knowledge}
                onChange={(event) => setKnowledge(Number(event.target.value))}
                className="w-full accent-[var(--primary)]"
              />
              <div className="mt-1 flex justify-between text-[0.65rem] text-muted">
                <span>Unsicher</span>
                <span>Sicher</span>
              </div>
            </div>
          </div>

          <Field
            label="Nächste Wiederholung (optional)"
            htmlFor="topic-next-review"
            hint="Leer lassen, wenn noch kein Wiederholungstermin geplant ist."
          >
            <Input
              id="topic-next-review"
              type="datetime-local"
              value={nextReview}
              onChange={(event) => setNextReview(event.target.value)}
            />
          </Field>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {topic ? 'Änderungen speichern' : 'Thema hinzufügen'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
