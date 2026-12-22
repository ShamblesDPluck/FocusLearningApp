import { useEffect, useState } from 'react';
import { AlertTriangle, Flag, Loader2, MousePointer2, Save, StickyNote, Timer } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Select, Textarea, Label } from '@/components/ui/input';
import { extractErrorMessage } from '@/lib/api';
import { formatDateTime, formatDurationLong, formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { useTimerStore } from '@/stores/timer';
import { phaseLabel } from './timerMath';
import type { PendingGap, TimerContextData, TimerDraft, TimerSession } from './types';

/* ------------------------------------------------------------------ */
/* Abwesenheitslücke                                                   */
/* ------------------------------------------------------------------ */

export function GapDialog({
  open,
  gap,
  busy,
  onResolve,
}: {
  open: boolean;
  gap: PendingGap | null;
  busy: boolean;
  onResolve: (accept: boolean) => void;
}) {
  if (!gap) return null;
  return (
    <Dialog open={open} onOpenChange={() => undefined}>
      <DialogContent
        size="md"
        hideClose
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-warning/12 text-warning">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <DialogTitle>Abwesenheit erkannt</DialogTitle>
              <DialogDescription>Dein Timer hat eine Lücke ohne Lebenszeichen bemerkt.</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid gap-2 rounded-xl border border-border bg-card2/70 p-3.5 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted">Letztes Lebenszeichen</p>
              <p className="mt-0.5 font-medium tabular-nums">{formatDateTime(gap.from)}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Rückkehr</p>
              <p className="mt-0.5 font-medium tabular-nums">{formatDateTime(gap.to)}</p>
            </div>
            <div className="sm:col-span-2 sm:border-t sm:border-border sm:pt-2.5">
              <p className="text-xs text-muted">Vergangene Zeit ohne Aktivität</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-warning">{formatDurationLong(gap.seconds)}</p>
            </div>
          </div>

          <Alert tone="info" title="Warum fragt FocusFlow?">
            Bei Ruhezustand, geschlossenem Browser oder längerer Abwesenheit kann FocusFlow nicht wissen, ob du weiter gelernt hast.
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
              <li><strong className="text-foreground">Als Lernzeit zählen:</strong> Die Lücke wird nach den Timer-Regeln verbucht. Pausen bleiben Pausen, ein abgelaufener Countdown zählt nie über sein Ende hinaus.</li>
              <li><strong className="text-foreground">Nicht zählen:</strong> Die Lücke wird verworfen. Die aktuelle Phase läuft mit derselben Restzeit ab jetzt weiter.</li>
            </ul>
          </Alert>
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onResolve(false)} disabled={busy}>
            Nicht als Lernzeit zählen
          </Button>
          <Button onClick={() => onResolve(true)} loading={busy}>
            Als Lernzeit zählen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Sitzung beenden                                                     */
/* ------------------------------------------------------------------ */

export function FinishDialog({
  open,
  onOpenChange,
  session,
  focusSeconds,
  busy,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: TimerSession | null;
  focusSeconds: number;
  busy: boolean;
  onConfirm: (action: 'complete' | 'cancel') => void;
}) {
  if (!session) return null;
  return (
    <Dialog open={open} onOpenChange={(next) => (!busy ? onOpenChange(next) : undefined)}>
      <DialogContent size="sm">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <Timer className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <DialogTitle>Sitzung beenden?</DialogTitle>
              <DialogDescription>{phaseLabel(session.phase, session.mode)} · {formatMinutes(Math.floor(focusSeconds / 60))} Fokuszeit bisher</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="space-y-2.5 rounded-xl border border-border bg-card2/60 p-3.5 text-[0.8125rem] leading-relaxed">
          <p>
            <strong className="text-foreground">Sitzung abschließen:</strong> Die tatsächliche Fokuszeit wird gespeichert und zählt für Statistik, XP und Ziele. Danach kannst du die Sitzung bewerten.
          </p>
          <p className="text-muted">
            <strong className="text-foreground">Verwerfen:</strong> Die Sitzung wird als abgebrochen gespeichert und nicht als Lernzeit gezählt.
          </p>
        </div>
        <DialogFooter className="flex-wrap">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            Weiter lernen
          </Button>
          <Button variant="ghost" className="text-danger hover:bg-danger/10" onClick={() => onConfirm('cancel')} disabled={busy}>
            Verwerfen
          </Button>
          <Button onClick={() => onConfirm('complete')} loading={busy}>
            Sitzung abschließen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Schnellnotiz                                                        */
/* ------------------------------------------------------------------ */

export function QuickNoteDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const session = useTimerStore((state) => state.session);
  const addNote = useTimerStore((state) => state.addNote);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setText('');
  }, [open]);

  const save = async () => {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      await addNote(clean);
      toast.success('Notiz gespeichert', 'Sie wurde an die laufende Sitzung angehängt.');
      onOpenChange(false);
    } catch (error) {
      toast.error('Notiz konnte nicht gespeichert werden', extractErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-warning/12 text-warning">
              <StickyNote className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <DialogTitle>Schnellnotiz</DialogTitle>
              <DialogDescription>Halte einen Gedanken fest, ohne deine Sitzung zu unterbrechen.</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        {!session ? (
          <Alert tone="info" title="Keine aktive Lernsitzung">
            Starte zuerst einen Fokus-Timer. Notizen werden direkt an die laufende Sitzung angehängt und erscheinen später im Lernjournal.
          </Alert>
        ) : (
          <>
            {session.notes ? (
              <div className="mb-3 max-h-28 overflow-y-auto rounded-xl border border-border bg-card2/60 p-3">
                <p className="mb-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">Bisherige Notizen</p>
                <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-muted">{session.notes}</p>
              </div>
            ) : null}
            <Textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                  event.preventDefault();
                  void save();
                }
              }}
              rows={4}
              autoFocus
              maxLength={4000}
              placeholder="z. B. „Definition von NP-Vollständigkeit noch einmal wiederholen“ …"
              aria-label="Schnellnotiz"
            />
            <p className="mt-1.5 text-[0.6875rem] text-muted">Strg + Enter speichert · Die Notiz wird mit Uhrzeit an die Sitzung angehängt.</p>
          </>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            Schließen
          </Button>
          {session ? (
            <Button onClick={() => void save()} loading={busy} disabled={!text.trim()}>
              Notiz speichern
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Ablenkung markieren                                                 */
/* ------------------------------------------------------------------ */

const DISTRACTION_PRESETS = ['Handy', 'Browser-Tab', 'Gespräch', 'Gedanke', 'Umgebung', 'Sonstiges'];

export function DistractionDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const session = useTimerStore((state) => state.session);
  const markDistraction = useTimerStore((state) => state.markDistraction);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setText('');
  }, [open]);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await markDistraction(text.trim());
      toast.info('Ablenkung markiert', 'Der Zähler dieser Sitzung wurde erhöht.');
      onOpenChange(false);
    } catch (error) {
      toast.error('Ablenkung konnte nicht vermerkt werden', extractErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-danger/12 text-danger">
              <Flag className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <DialogTitle>Ablenkung markieren</DialogTitle>
              <DialogDescription>Nur für dich – ohne Bewertung. So erkennst du später Muster.</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        {!session ? (
          <Alert tone="info" title="Keine aktive Lernsitzung">Ablenkungen können nur während einer laufenden Sitzung markiert werden.</Alert>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              {DISTRACTION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setText(preset)}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-xs transition-colors',
                    text === preset ? 'border-primary/45 bg-primary/12 text-primary' : 'border-border bg-card2 text-muted hover:bg-hover hover:text-foreground',
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>
            <Input
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Was hat dich abgelenkt? (optional)"
              maxLength={500}
              className="mt-3"
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void save();
                }
              }}
            />
            <p className="mt-1.5 text-xs text-muted">Bisher in dieser Sitzung markiert: {session.distractions}</p>
          </>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            Abbrechen
          </Button>
          {session ? (
            <Button variant="secondary" onClick={() => void save()} loading={busy}>
              <Flag className="h-4 w-4" /> Ablenkung markieren
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Aufgabe wechseln                                                    */
/* ------------------------------------------------------------------ */

export function SwitchTaskDialog({
  open,
  onOpenChange,
  context,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: TimerContextData;
}) {
  const session = useTimerStore((state) => state.session);
  const switchTask = useTimerStore((state) => state.switchTask);
  const [moduleId, setModuleId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [goal, setGoal] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const current = useTimerStore.getState().session;
    setModuleId(current?.moduleId ?? '');
    setTopicId(current?.topicId ?? '');
    setTaskId(current?.taskId ?? '');
    setGoal(current?.goal ?? '');
    if (current?.moduleId) void useTimerStore.getState().refreshContext(current.moduleId);
  }, [open]);

  const topics = context.topics.filter((topic) => topic.moduleId === moduleId);
  const tasks = moduleId ? context.tasks.filter((task) => !task.moduleId || task.moduleId === moduleId) : context.tasks;

  const handleModuleChange = (value: string) => {
    setModuleId(value);
    setTopicId('');
    setTaskId('');
    void useTimerStore.getState().refreshContext(value || undefined);
  };

  const handleTaskChange = (value: string) => {
    setTaskId(value);
    const task = context.tasks.find((item) => item.id === value);
    if (task?.moduleId && task.moduleId !== moduleId) {
      setModuleId(task.moduleId);
      setTopicId(task.topicId ?? '');
      void useTimerStore.getState().refreshContext(task.moduleId);
    } else if (task?.topicId) {
      setTopicId(task.topicId);
    }
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await switchTask({ taskId: taskId || null, topicId: topicId || null, moduleId: moduleId || null, goal });
      toast.success('Lernkontext gewechselt');
      onOpenChange(false);
    } catch (error) {
      toast.error('Kontext konnte nicht gewechselt werden', extractErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!busy ? onOpenChange(next) : undefined)}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Lernkontext wechseln</DialogTitle>
          <DialogDescription>Wechsle Fach, Thema oder Aufgabe, ohne die laufende Sitzung zu beenden.</DialogDescription>
        </DialogHeader>
        {!session ? (
          <Alert tone="info" title="Keine aktive Lernsitzung">Starte zuerst einen Fokus-Timer.</Alert>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="switch-module">Studienfach</Label>
              <Select id="switch-module" value={moduleId} onChange={(event) => handleModuleChange(event.target.value)}>
                <option value="">Kein Fach</option>
                {context.modules.map((module) => (
                  <option key={module.id} value={module.id}>{module.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="switch-topic">Unterthema</Label>
              <Select id="switch-topic" value={topicId} onChange={(event) => setTopicId(event.target.value)} disabled={!moduleId}>
                <option value="">{moduleId ? 'Kein Unterthema' : 'Erst Fach wählen'}</option>
                {topics.map((topic) => (
                  <option key={topic.id} value={topic.id}>{topic.name}</option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="switch-task">Aufgabe</Label>
              <Select id="switch-task" value={taskId} onChange={(event) => handleTaskChange(event.target.value)}>
                <option value="">Keine Aufgabe</option>
                {tasks.map((task) => (
                  <option key={task.id} value={task.id}>{task.title}</option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="switch-goal">Lernziel</Label>
              <Input id="switch-goal" value={goal} onChange={(event) => setGoal(event.target.value)} maxLength={500} placeholder="Was möchtest du in dieser Sitzung erreichen?" />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Abbrechen</Button>
          {session ? (
            <Button onClick={() => void save()} loading={busy}>Kontext übernehmen</Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Timer-Vorlage speichern                                             */
/* ------------------------------------------------------------------ */

export function SaveTemplateDialog({
  open,
  onOpenChange,
  draft,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: TimerDraft;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setName('');
  }, [open]);

  const save = async () => {
    const clean = name.trim();
    if (!clean) {
      toast.warning('Name fehlt', 'Gib deiner Vorlage einen Namen.');
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const template = await useTimerStore.getState().saveTemplate(clean, draft.mode, {
        pomodoro: draft.pomodoro,
        countdownMinutes: draft.countdownMinutes,
        deepWorkMinutes: draft.deepWorkMinutes,
        method: draft.method,
        goal: draft.goal,
      });
      toast.success('Vorlage gespeichert', `„${template.name}“ kann jetzt vor jeder Sitzung geladen werden.`);
      onOpenChange(false);
    } catch (error) {
      toast.error('Vorlage konnte nicht gespeichert werden', extractErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <Save className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <DialogTitle>Timer-Vorlage speichern</DialogTitle>
              <DialogDescription>Gespeichert werden Modus, Zeiteinstellungen, Lernmethode und Lernziel.</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <Label htmlFor="template-name">Name der Vorlage</Label>
        <Input
          id="template-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void save();
            }
          }}
          placeholder="z. B. Mathe – 50 Minuten tief"
          maxLength={80}
          autoFocus
        />
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Abbrechen</Button>
          <Button onClick={() => void save()} loading={busy} disabled={!name.trim()}>
            <Save className="h-4 w-4" /> Speichern
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Sitzung übernehmen (anderer Tab)                                   */
/* ------------------------------------------------------------------ */

export function NotOwnedNotice({ onClaim, busy }: { onClaim: () => void; busy: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-warning/25 bg-warning/10 p-6 text-center text-white">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-warning/15 text-warning">
        <AlertTriangle className="h-5 w-5" />
      </span>
      <div>
        <p className="text-base font-semibold">Sitzung läuft in einem anderen Tab</p>
        <p className="mt-1 max-w-md text-sm text-white/65">
          Eine aktive Lernsitzung kann immer nur von einem Tab gesteuert werden. Übernimm sie hier, um sie fortzusetzen – der bisherige Tab verliert dann die Steuerung.
        </p>
      </div>
      <button
        type="button"
        onClick={onClaim}
        disabled={busy}
        className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-[var(--primary-foreground)] transition-colors hover:brightness-110 disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MousePointer2 className="h-4 w-4" />}
        Sitzung übernehmen
      </button>
    </div>
  );
}

