import { useEffect, useState } from 'react';
import { CheckCircle2, Flag, Layers, Play, RotateCcw, StickyNote, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea, Label } from '@/components/ui/input';
import { api, extractErrorMessage } from '@/lib/api';
import { formatDurationLong, formatMinutes, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { useTimerStore } from '@/stores/timer';
import { modeLabel } from './timerMath';
import type { TimerSession } from './types';

const RATING_LABELS: Record<number, string> = {
  1: 'sehr niedrig',
  2: 'niedrig',
  3: 'mittel',
  4: 'hoch',
  5: 'sehr hoch',
};

function RatingScale({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <div className="rounded-xl border border-border bg-card2/60 p-3.5">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <div>
          <p className="text-[0.8125rem] font-medium text-foreground">{label}</p>
          <p className="text-[0.6875rem] text-muted">{hint}</p>
        </div>
        <span className="text-xs tabular-nums text-muted">{value ? `${value}/5 · ${RATING_LABELS[value]}` : 'optional'}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5" role="group" aria-label={label}>
        {[1, 2, 3, 4, 5].map((rating) => {
          const active = value === rating;
          return (
            <button
              key={rating}
              type="button"
              aria-pressed={active}
              aria-label={`${label}: ${rating} von 5 (${RATING_LABELS[rating]})`}
              onClick={() => onChange(active ? null : rating)}
              className={cn(
                'flex h-9 items-center justify-center rounded-lg border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                active
                  ? 'border-primary bg-primary text-[var(--primary-foreground)]'
                  : 'border-border bg-card text-muted hover:bg-hover hover:text-foreground',
              )}
            >
              {rating}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SummaryDialog({
  completed,
  onClose,
  onStartNext,
}: {
  completed: TimerSession | null;
  onClose: () => void;
  onStartNext: (session: TimerSession) => void | Promise<void>;
}) {
  const context = useTimerStore((state) => state.context);
  const saveJournal = useTimerStore((state) => state.saveJournal);
  const dismissCompleted = useTimerStore((state) => state.dismissCompleted);

  const [concentration, setConcentration] = useState<number | null>(null);
  const [success, setSuccess] = useState<number | null>(null);
  const [learned, setLearned] = useState('');
  const [markTask, setMarkTask] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!completed) return;
    setConcentration(completed.concentration ?? null);
    setSuccess(completed.success ?? null);
    setLearned(completed.learned || '');
    setMarkTask(false);
    setSaving(false);
  }, [completed?.id]);

  if (!completed) return null;

  const moduleName = completed.moduleId ? context.modules.find((m) => m.id === completed.moduleId)?.name : null;
  const taskTitle = completed.taskId ? context.tasks.find((t) => t.id === completed.taskId)?.title : null;
  const topicName = completed.topicId ? context.topics.find((t) => t.id === completed.topicId)?.name : null;
  const pauseTotal = completed.breakSeconds + completed.pauseSeconds;

  const handleSave = async (startNext: boolean) => {
    if (!completed || saving) return;
    setSaving(true);
    try {
      await saveJournal({
        sessionId: completed.id,
        concentration,
        success,
        learned: learned.trim(),
      });
      if (markTask && completed.taskId) {
        try {
          await api.patch(`/tasks/${completed.taskId}`, { status: 'done' });
          toast.success('Aufgabe abgeschlossen');
        } catch (error) {
          toast.error('Aufgabe konnte nicht abgeschlossen werden', extractErrorMessage(error));
        }
      }
      dismissCompleted();
      if (startNext) {
        await onStartNext(completed);
      } else {
        onClose();
      }
    } catch (error) {
      toast.error('Bewertung konnte nicht gespeichert werden', extractErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(completed)} onOpenChange={(open) => (!open && !saving ? void handleSave(false) : undefined)}>
      <DialogContent size="lg" hideClose>
        <DialogHeader>
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-success/12 text-success">
              <CheckCircle2 className="h-5.5 w-5.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="flex flex-wrap items-center gap-2">
                Sitzung abgeschlossen
                {completed.endedEarly ? (
                  <span className="rounded-full border border-warning/25 bg-warning/10 px-2 py-0.5 text-[0.6875rem] font-medium text-warning">vorzeitig beendet</span>
                ) : null}
              </DialogTitle>
              <DialogDescription>
                {modeLabel(completed.mode)}
                {moduleName ? ` · ${moduleName}` : ''}
                {` · ${formatTime(completed.startedAt)}–${formatTime(completed.endedAt)}`}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-card2/70 p-3">
            <div className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
              <Timer className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Tatsächliche Lernzeit
            </div>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{formatDurationLong(completed.focusSeconds)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card2/70 p-3">
            <div className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
              <RotateCcw className="h-3.5 w-3.5 text-warning" aria-hidden="true" /> Pausen gesamt
            </div>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{formatDurationLong(pauseTotal)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card2/70 p-3">
            <div className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
              <Flag className="h-3.5 w-3.5 text-danger" aria-hidden="true" /> Ablenkungen
            </div>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{completed.distractions}</p>
          </div>
          <div className="rounded-xl border border-border bg-card2/70 p-3">
            <div className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-muted">
              <Layers className="h-3.5 w-3.5 text-muted" aria-hidden="true" /> {completed.mode === 'pomodoro' ? 'Durchgänge' : 'Fokuszeit geplant'}
            </div>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
              {completed.mode === 'pomodoro'
                ? `${completed.roundsCompleted}/${completed.roundsPlanned}`
                : completed.plannedSeconds > 0
                  ? formatMinutes(Math.round(completed.plannedSeconds / 60))
                  : 'Ohne Limit'}
            </p>
          </div>
        </div>

        {(taskTitle || topicName || completed.goal) ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
            {taskTitle ? <span className="focus-chip border-border bg-card2 text-foreground">Aufgabe: {taskTitle}</span> : null}
            {topicName ? <span className="focus-chip border-border bg-card2 text-foreground">Thema: {topicName}</span> : null}
            {completed.goal ? <span className="min-w-0 truncate">Ziel: {completed.goal}</span> : null}
          </div>
        ) : null}

        {completed.notes ? (
          <div className="mt-3 rounded-xl border border-border bg-card2/60 p-3">
            <p className="mb-1 flex items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
              <StickyNote className="h-3.5 w-3.5" aria-hidden="true" /> Notizen während der Sitzung
            </p>
            <p className="max-h-24 overflow-y-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground/90">{completed.notes}</p>
          </div>
        ) : null}

        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <RatingScale
              label="Konzentration"
              hint="Wie fokussiert warst du?"
              value={concentration}
              onChange={setConcentration}
            />
            <RatingScale
              label="Lernerfolg"
              hint="Wie viel hast du geschafft?"
              value={success}
              onChange={setSuccess}
            />
          </div>

          <div>
            <Label htmlFor="summary-learned">Notizen &amp; Was hast du gelernt? (optional)</Label>
            <Textarea
              id="summary-learned"
              value={learned}
              onChange={(event) => setLearned(event.target.value)}
              rows={3}
              maxLength={5000}
              placeholder="Kurz festhalten: wichtigste Erkenntnis, offene Fragen, was du wiederholen möchtest …"
            />
          </div>

          {completed.taskId ? (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-card2/50 p-3 text-sm">
              <Checkbox
                checked={markTask}
                onCheckedChange={(checked) => setMarkTask(checked === true)}
                className="mt-0.5"
                aria-label="Verknüpfte Aufgabe als erledigt markieren"
              />
              <span className="min-w-0">
                <span className="block font-medium text-foreground">Verknüpfte Aufgabe abschließen</span>
                <span className="mt-0.5 block truncate text-xs text-muted">{taskTitle ?? 'Aufgabe'}</span>
              </span>
            </label>
          ) : null}
        </div>

        <DialogFooter className="mt-5 flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Button variant="secondary" onClick={() => void handleSave(true)} disabled={saving} className="w-full sm:w-auto">
            <Play className="h-4 w-4" /> Nächste Sitzung starten
          </Button>
          <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Button variant="ghost" onClick={() => void handleSave(false)} disabled={saving}>
              Überspringen
            </Button>
            <Button onClick={() => void handleSave(false)} loading={saving}>
              Bewertung speichern
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
