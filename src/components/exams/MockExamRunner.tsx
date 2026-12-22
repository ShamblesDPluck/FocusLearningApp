import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  Flag,
  Maximize2,
  Minimize2,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { formatClock, formatTime } from '@/lib/format';
import { toast } from '@/stores/toast';
import type { FinishMockPayload, MockExam, TaskMark, TaskMarkStatus } from './types';
import { normalizeTaskMarks, sumTaskMarks } from './utils';

interface MockExamRunnerProps {
  mockExam: MockExam;
  onFinish: (payload: FinishMockPayload) => Promise<void>;
}

function initialTasks(exam: MockExam): TaskMark[] {
  if (Array.isArray(exam.taskMarks) && exam.taskMarks.length > 0) {
    return normalizeTaskMarks(exam.taskMarks);
  }
  return [{ no: 1, maxPoints: 10, earnedPoints: null, status: 'offen', note: '' }];
}

function renumber(tasks: TaskMark[]): TaskMark[] {
  return tasks.map((task, index) => ({ ...task, no: index + 1 }));
}

export function MockExamRunner({ mockExam, onFinish }: MockExamRunnerProps) {
  const [taskMarks, setTaskMarks] = useState<TaskMark[]>(() => initialTasks(mockExam));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const startedMsRef = useRef<number>(Date.parse(mockExam.startedAt ?? '') || Date.now());
  const totalMs = Math.max(1, mockExam.durationMinutes * 60 * 1000);
  const deadlineMs = startedMsRef.current + totalMs;
  const remainingMs = Math.max(0, deadlineMs - nowMs);
  const elapsedMs = Math.min(totalMs, Math.max(0, nowMs - startedMsRef.current));

  const marksRef = useRef(taskMarks);
  marksRef.current = taskMarks;
  const submittingRef = useRef(false);
  const finishedRef = useRef(false);
  const firedWarningsRef = useRef<Set<number>>(new Set());

  const warnings = useMemo(() => {
    const list = Array.isArray(mockExam.timeWarnings) && mockExam.timeWarnings.length ? mockExam.timeWarnings : [10, 5];
    return [...list].filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => b - a);
  }, [mockExam.timeWarnings]);

  const { points, maxPoints } = useMemo(() => sumTaskMarks(taskMarks), [taskMarks]);
  const counts = useMemo(
    () => ({
      open: taskMarks.filter((task) => task.status === 'offen').length,
      difficult: taskMarks.filter((task) => task.status === 'schwer').length,
      done: taskMarks.filter((task) => task.status === 'erledigt').length,
    }),
    [taskMarks],
  );

  const submit = async (auto: boolean) => {
    if (submittingRef.current || finishedRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    const current = marksRef.current;
    const totals = sumTaskMarks(current);
    try {
      await onFinish({
        taskMarks: current,
        points: totals.points,
        maxPoints: totals.maxPoints,
        auto,
      });
      finishedRef.current = true;
      setConfirmOpen(false);
    } catch {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // Uhr läuft unabhängig vom PDF-Rendering.
  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(interval);
  }, []);

  // Zeitwarnungen und automatische Abgabe.
  useEffect(() => {
    if (remainingMs <= 0) {
      setConfirmOpen(false);
      void submit(true);
      return;
    }
    for (const minutes of warnings) {
      if (!firedWarningsRef.current.has(minutes) && remainingMs <= minutes * 60000) {
        firedWarningsRef.current.add(minutes);
        const unit = minutes === 1 ? 'Minute' : 'Minuten';
        setAlertMessage(
          `Noch ${minutes} ${unit} – plane das Fertigstellen deiner Antworten ein. Um ${formatTime(deadlineMs)} Uhr wird automatisch abgegeben.`,
        );
        toast.warning(`Noch ${minutes} ${unit}`, `Die Abgabe erfolgt automatisch um ${formatTime(deadlineMs)} Uhr.`);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingMs, warnings, deadlineMs]);

  // Browser-Titel, Vollbildstatus und Warnung beim versehentlichen Schließen.
  useEffect(() => {
    const previousTitle = document.title;
    document.title = `Klausur läuft · ${mockExam.title} – FocusFlow`;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (finishedRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    const onFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    onFullscreenChange();
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => undefined);
    }
    return () => {
      document.title = previousTitle;
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => undefined);
      }
    };
  }, [mockExam.title]);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast.info('Vollbild nicht verfügbar', 'Die Simulation läuft weiterhin im vollflächigen Prüfungsmodus.');
    }
  };

  const patchMark = (index: number, patch: Partial<TaskMark>) => {
    setTaskMarks((prev) =>
      renumber(
        prev.map((task, i) => {
          if (i !== index) return task;
          const next = { ...task, ...patch };
          next.maxPoints = Math.max(0, Math.round((Number(next.maxPoints) || 0) * 100) / 100);
          if (next.earnedPoints !== null) {
            next.earnedPoints = Math.min(
              next.maxPoints,
              Math.max(0, Math.round((Number(next.earnedPoints) || 0) * 100) / 100),
            );
          }
          return next;
        }),
      ),
    );
  };

  const setStatus = (index: number, status: TaskMarkStatus) => {
    const task = taskMarks[index];
    if (!task) return;
    if (status === 'erledigt' && task.earnedPoints === null) {
      patchMark(index, { status, earnedPoints: task.maxPoints });
    } else {
      patchMark(index, { status });
    }
  };

  const addTask = () => {
    setTaskMarks((prev) =>
      renumber([...prev, { no: prev.length + 1, maxPoints: 10, earnedPoints: null, status: 'offen', note: '' }]),
    );
  };

  const removeTask = (index: number) => {
    setTaskMarks((prev) => (prev.length <= 1 ? prev : renumber(prev.filter((_, i) => i !== index))));
  };

  const warningLimitMs = Math.max(...warnings, 10) * 60000;
  const dangerLimitMs = (Math.min(...warnings, 5) || 5) * 60000;
  const timerTone = remainingMs <= dangerLimitMs ? 'danger' : remainingMs <= warningLimitMs ? 'warning' : 'normal';
  const progressPercent = Math.min(100, Math.max(0, (elapsedMs / totalMs) * 100));
  const pdfUrl = mockExam.pdfUploadId ? `/api/files/${mockExam.pdfUploadId}/raw` : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[160] flex flex-col bg-bg text-foreground"
      role="dialog"
      aria-modal="true"
      aria-label={`Probeklausur ${mockExam.title}`}
    >
      <header className="flex h-[60px] shrink-0 items-center gap-3 border-b border-border bg-card px-4 sm:px-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider text-primary sm:inline-flex">
              <FileText className="h-3 w-3" aria-hidden="true" />
              Probeklausur
            </span>
            <h1 className="truncate text-[0.95rem] font-semibold tracking-[-0.01em] text-foreground">{mockExam.title}</h1>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted">
            {mockExam.moduleName ? `${mockExam.moduleName} · ` : ''}
            Bearbeitungszeit {mockExam.durationMinutes} Minuten
            {elapsedMs > 0 ? ` · vergangen ${formatClock(elapsedMs / 1000)}` : ''}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <div className="flex flex-col items-end">
            <div
              className={cn(
                'flex items-center gap-1.5 text-[1.35rem] font-semibold leading-none tabular-nums tracking-[-0.01em]',
                timerTone === 'danger'
                  ? 'text-danger'
                  : timerTone === 'warning'
                    ? 'text-warning'
                    : 'text-foreground',
              )}
              aria-live="off"
              aria-label={`Verbleibende Zeit: ${formatClock(Math.ceil(remainingMs / 1000))}`}
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              {formatClock(Math.ceil(remainingMs / 1000))}
            </div>
            <div className="mt-1 hidden w-36 sm:block">
              <Progress
                value={progressPercent}
                size="sm"
                indicatorClassName={cn(
                  timerTone === 'danger' ? 'bg-danger' : timerTone === 'warning' ? 'bg-warning' : 'bg-primary',
                )}
                aria-label="Verstrichene Bearbeitungszeit"
              />
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? 'Vollbild beenden' : 'Vollbild aktivieren'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" aria-hidden="true" /> : <Maximize2 className="h-4 w-4" aria-hidden="true" />}
            <span className="hidden md:inline">{isFullscreen ? 'Vollbild beenden' : 'Vollbild'}</span>
          </Button>
          <Button variant="danger" size="sm" onClick={() => setConfirmOpen(true)} loading={submitting}>
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            Abgeben
          </Button>
        </div>
      </header>

      {alertMessage ? (
        <div className="flex shrink-0 items-start gap-2.5 border-b border-warning/25 bg-warning/10 px-4 py-2.5 text-sm text-foreground sm:px-5" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <p className="min-w-0 flex-1 leading-snug">{alertMessage}</p>
          <button
            type="button"
            onClick={() => setAlertMessage(null)}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-foreground"
            aria-label="Zeitwarnung ausblenden"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="flex min-h-[42vh] flex-1 flex-col bg-card2/30 lg:min-h-0" aria-label="Klausurunterlagen">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card/70 px-4 py-2 text-xs text-muted">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{mockExam.pdfName ?? 'Keine PDF verknüpft'}</span>
            </span>
            <span className="shrink-0 tabular-nums">Abgabe um {formatTime(deadlineMs)} Uhr</span>
          </div>
          {pdfUrl ? (
            <iframe
              key={pdfUrl}
              src={pdfUrl}
              title={`Klausur-PDF: ${mockExam.pdfName ?? mockExam.title}`}
              className="min-h-0 w-full flex-1 border-0 bg-[#2b2d31]"
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card text-muted">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium text-foreground">Keine Klausur-PDF verknüpft</p>
              <p className="max-w-sm text-xs leading-relaxed text-muted">
                Bearbeite die Aufgaben analog auf Papier oder einem zweiten Bildschirm. Trage deine Ergebnisse rechts in
                der Aufgabenübersicht ein.
              </p>
            </div>
          )}
        </section>

        <aside
          className="flex max-h-[46vh] w-full shrink-0 flex-col border-t border-border bg-card lg:max-h-none lg:w-[380px] lg:border-l lg:border-t-0 xl:w-[410px]"
          aria-label="Aufgabenübersicht"
        >
          <div className="shrink-0 border-b border-border p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[0.8125rem] font-semibold text-foreground">Aufgabenübersicht</h2>
              <span className="text-[0.6875rem] text-muted">
                {counts.done} erledigt · {counts.open} offen · {counts.difficult} schwer
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <span className="text-xs text-muted">Erreichte Punkte</span>
              <span className="text-lg font-semibold tabular-nums leading-none text-foreground">
                {points.toLocaleString('de-DE', { maximumFractionDigits: 2 })}
                <span className="text-xs font-normal text-muted"> / {maxPoints.toLocaleString('de-DE', { maximumFractionDigits: 2 })}</span>
              </span>
            </div>
            <Progress
              value={maxPoints > 0 ? (points / maxPoints) * 100 : 0}
              className="mt-2"
              size="sm"
              indicatorClassName="bg-success"
              aria-label="Erreichte Punkte"
            />
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {taskMarks.map((task, index) => (
              <div key={task.no} className="rounded-xl border border-border bg-card2/45 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md border border-border bg-card px-1.5 text-[0.7rem] font-semibold tabular-nums text-muted">
                      {task.no}
                    </span>
                    <span className="truncate text-[0.8125rem] font-medium text-foreground">Aufgabe {task.no}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setStatus(index, 'offen')}
                      aria-label={`Aufgabe ${task.no} als offen markieren`}
                      aria-pressed={task.status === 'offen'}
                      title="Offen / noch zu bearbeiten"
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-lg border transition-colors',
                        task.status === 'offen'
                          ? 'border-primary/35 bg-primary/12 text-primary'
                          : 'border-border bg-card text-muted hover:bg-hover hover:text-foreground',
                      )}
                    >
                      <Circle className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus(index, 'schwer')}
                      aria-label={`Aufgabe ${task.no} als schwer markieren`}
                      aria-pressed={task.status === 'schwer'}
                      title="Schwierig / unsicher"
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-lg border transition-colors',
                        task.status === 'schwer'
                          ? 'border-warning/35 bg-warning/12 text-warning'
                          : 'border-border bg-card text-muted hover:bg-hover hover:text-foreground',
                      )}
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus(index, 'erledigt')}
                      aria-label={`Aufgabe ${task.no} als erledigt markieren`}
                      aria-pressed={task.status === 'erledigt'}
                      title="Erledigt"
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-lg border transition-colors',
                        task.status === 'erledigt'
                          ? 'border-success/35 bg-success/12 text-success'
                          : 'border-border bg-card text-muted hover:bg-hover hover:text-foreground',
                      )}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTask(index)}
                      disabled={taskMarks.length <= 1}
                      aria-label={`Aufgabe ${task.no} entfernen`}
                      title="Aufgabe entfernen"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-muted transition-colors hover:border-danger/25 hover:bg-danger/10 hover:text-danger disabled:pointer-events-none disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-[0.65rem] font-medium text-muted">Erreicht</span>
                    <Input
                      type="number"
                      min={0}
                      max={task.maxPoints}
                      step={0.5}
                      value={task.earnedPoints ?? ''}
                      onChange={(event) => {
                        const raw = event.target.value;
                        patchMark(index, { earnedPoints: raw === '' ? null : Number(raw) });
                      }}
                      placeholder="–"
                      className="h-8 text-center tabular-nums"
                      aria-label={`Erreichte Punkte für Aufgabe ${task.no}`}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[0.65rem] font-medium text-muted">Maximalpunkte</span>
                    <Input
                      type="number"
                      min={0}
                      max={1000}
                      step={0.5}
                      value={task.maxPoints}
                      onChange={(event) => patchMark(index, { maxPoints: Number(event.target.value) || 0 })}
                      className="h-8 text-center tabular-nums"
                      aria-label={`Maximalpunkte für Aufgabe ${task.no}`}
                    />
                  </label>
                </div>
                <Input
                  value={task.note}
                  onChange={(event) => patchMark(index, { note: event.target.value })}
                  placeholder="Notiz oder Thema (z. B. AVL-Bäume) …"
                  maxLength={1000}
                  className="mt-2 h-8 text-xs"
                  aria-label={`Notiz zu Aufgabe ${task.no}`}
                />
              </div>
            ))}
            <Button type="button" variant="secondary" size="sm" className="w-full" onClick={addTask}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Aufgabe hinzufügen
            </Button>
          </div>
        </aside>
      </div>

      {confirmOpen ? (
        <div className="fixed inset-0 z-[190] flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label="Klausur abgeben">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/12 text-warning">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-foreground">Probeklausur jetzt abgeben?</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  Es {counts.open + counts.difficult === 1 ? 'ist noch' : 'sind noch'}{' '}
                  <span className="font-medium text-foreground">{counts.open + counts.difficult}</span>{' '}
                  {counts.open + counts.difficult === 1 ? 'Aufgabe' : 'Aufgaben'} nicht als erledigt markiert. Nach der
                  Abgabe kannst du Punkte, Notenschlüssel und Fehleranalyse noch anpassen.
                </p>
                <p className="mt-2 text-xs text-muted">
                  Verbleibende Zeit: <span className="font-medium tabular-nums text-foreground">{formatClock(Math.ceil(remainingMs / 1000))}</span> ·
                  Punkte: <span className="font-medium tabular-nums text-foreground">{points} / {maxPoints}</span>
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmOpen(false)} disabled={submitting}>
                Weiter bearbeiten
              </Button>
              <Button variant="danger" onClick={() => void submit(false)} loading={submitting}>
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Jetzt abgeben
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
