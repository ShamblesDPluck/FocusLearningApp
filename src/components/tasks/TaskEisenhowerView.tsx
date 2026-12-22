import { useMemo, useState, type DragEvent, type KeyboardEvent } from 'react';
import { CalendarClock, CheckCircle2, Clock, Flag, Flame, GripVertical, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Tooltip } from '@/components/ui/tooltip';
import { formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { TaskItemMenu } from './TaskItemMenu';
import {
  formatDueLabel,
  isOverdue,
  PRIORITY_META,
  priorityBadgeVariant,
  type Task,
  type TaskModule,
  type TaskStatus,
} from './types';

type QuadrantKey = 'do' | 'plan' | 'efficient' | 'later';

interface QuadrantConfig {
  key: QuadrantKey;
  important: boolean;
  urgent: boolean;
  title: string;
  subtitle: string;
  hint: string;
  tone: 'danger' | 'primary' | 'warning' | 'muted';
}

const QUADRANTS: QuadrantConfig[] = [
  {
    key: 'do',
    important: true,
    urgent: true,
    title: 'Sofort erledigen',
    subtitle: 'Wichtig & dringend',
    hint: 'Heute anpacken – Frist nah oder Konsequenzen groß.',
    tone: 'danger',
  },
  {
    key: 'plan',
    important: true,
    urgent: false,
    title: 'Planen',
    subtitle: 'Wichtig & nicht dringend',
    hint: 'Termin setzen und in überschaubare Lerneinheiten aufteilen.',
    tone: 'primary',
  },
  {
    key: 'efficient',
    important: false,
    urgent: true,
    title: 'Effizient erledigen',
    subtitle: 'Nicht wichtig & dringend',
    hint: 'Kurz halten, bündeln oder abkürzen.',
    tone: 'warning',
  },
  {
    key: 'later',
    important: false,
    urgent: false,
    title: 'Später',
    subtitle: 'Nicht wichtig & nicht dringend',
    hint: 'Streichen oder ganz nach hinten schieben.',
    tone: 'muted',
  },
];

const TONES: Record<
  QuadrantConfig['tone'],
  { panel: string; active: string; dot: string; text: string; iconBox: string }
> = {
  danger: {
    panel: 'border-danger/20 bg-danger/[0.035]',
    active: 'border-danger/60 bg-danger/[0.07] ring-2 ring-danger/15',
    dot: 'bg-danger',
    text: 'text-danger',
    iconBox: 'border-danger/25 bg-danger/10 text-danger',
  },
  primary: {
    panel: 'border-primary/20 bg-primary/[0.035]',
    active: 'border-primary/60 bg-primary/[0.07] ring-2 ring-primary/15',
    dot: 'bg-primary',
    text: 'text-primary',
    iconBox: 'border-primary/25 bg-primary/10 text-primary',
  },
  warning: {
    panel: 'border-warning/20 bg-warning/[0.035]',
    active: 'border-warning/60 bg-warning/[0.07] ring-2 ring-warning/15',
    dot: 'bg-warning',
    text: 'text-warning',
    iconBox: 'border-warning/25 bg-warning/10 text-warning',
  },
  muted: {
    panel: 'border-border bg-card2/25',
    active: 'border-muted/60 bg-hover/50 ring-2 ring-border',
    dot: 'bg-muted',
    text: 'text-muted',
    iconBox: 'border-border bg-card2 text-muted',
  },
};

export interface TaskEisenhowerViewProps {
  tasks: Task[];
  modules: TaskModule[];
  onEdit: (task: Task) => void;
  onToggle: (task: Task) => void;
  onDelete: (task: Task) => void;
  onStartTimer: (task: Task) => void;
  onMoveStatus: (task: Task, status: TaskStatus) => void;
  onSplit: (task: Task) => void;
  onSetQuadrant: (task: Task, important: boolean, urgent: boolean) => void;
  onCreate: () => void;
}

export function TaskEisenhowerView({
  tasks,
  modules,
  onEdit,
  onToggle,
  onDelete,
  onStartTimer,
  onMoveStatus,
  onSplit,
  onSetQuadrant,
  onCreate,
}: TaskEisenhowerViewProps) {
  const [dragOver, setDragOver] = useState<QuadrantKey | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const moduleMap = useMemo(() => new Map(modules.map((m) => [m.id, m])), [modules]);
  const now = new Date();

  const visibleTasks = useMemo(
    () => tasks.filter((task) => showDone || task.status !== 'done'),
    [tasks, showDone],
  );

  const openCount = tasks.filter((task) => task.status !== 'done').length;

  const handleDragStart = (event: DragEvent<HTMLDivElement>, task: Task) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', task.id);
    setDraggingId(task.id);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOver(null);
  };

  const handleDrop = (event: DragEvent<HTMLElement>, quadrant: QuadrantConfig) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain') || draggingId;
    setDragOver(null);
    setDraggingId(null);
    if (!id) return;
    const task = visibleTasks.find((t) => t.id === id);
    if (!task) return;
    if (task.important !== quadrant.important || task.urgent !== quadrant.urgent) {
      onSetQuadrant(task, quadrant.important, quadrant.urgent);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/70 px-3.5 py-2.5">
        <p className="text-xs leading-relaxed text-muted">
          <span className="font-medium text-foreground">So funktioniert die Matrix:</span> Ziehe Aufgaben in den passenden
          Quadranten oder nutze die Schalter <span className="font-medium text-foreground">W</span> (wichtig) und{' '}
          <span className="font-medium text-foreground">D</span> (dringend) auf jeder Karte.
        </p>
        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs text-muted">
          <Switch checked={showDone} onCheckedChange={setShowDone} aria-label="Erledigte Aufgaben anzeigen" />
          Erledigte anzeigen
        </label>
      </div>

      {openCount === 0 && tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card2/30 px-6 py-10 text-center">
          <CheckCircle2 className="mb-2.5 h-6 w-6 text-muted" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">Noch keine Aufgaben zum Priorisieren</p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
            Lege Aufgaben an und ordne sie anschließend nach Wichtigkeit und Dringlichkeit.
          </p>
          <Button className="mt-4" size="sm" onClick={onCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Neue Aufgabe
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {QUADRANTS.map((quadrant) => {
            const tone = TONES[quadrant.tone];
            const quadrantTasks = visibleTasks.filter(
              (task) => task.important === quadrant.important && task.urgent === quadrant.urgent,
            );
            const isOver = dragOver === quadrant.key;
            const openInQuadrant = quadrantTasks.filter((t) => t.status !== 'done').length;

            return (
              <section
                key={quadrant.key}
                aria-label={`${quadrant.title} – ${quadrant.subtitle}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = 'move';
                  if (dragOver !== quadrant.key) setDragOver(quadrant.key);
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setDragOver((current) => (current === quadrant.key ? null : current));
                  }
                }}
                onDrop={(event) => handleDrop(event, quadrant)}
                className={cn(
                  'flex min-h-[300px] flex-col rounded-2xl border p-3.5 transition-[border-color,background-color,box-shadow]',
                  tone.panel,
                  isOver && tone.active,
                )}
              >
                <header className="mb-3 flex items-start gap-3">
                  <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border', tone.iconBox)}>
                    {quadrant.key === 'do' ? (
                      <Flame className="h-4.5 w-4.5" aria-hidden="true" />
                    ) : quadrant.key === 'plan' ? (
                      <CalendarClock className="h-4.5 w-4.5" aria-hidden="true" />
                    ) : quadrant.key === 'efficient' ? (
                      <Clock className="h-4.5 w-4.5" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[0.9375rem] font-semibold leading-tight text-foreground">{quadrant.title}</h3>
                      <span className={cn('inline-flex items-center gap-1 text-[0.6875rem] font-medium uppercase tracking-[0.08em]', tone.text)}>
                        <span className={cn('h-1.5 w-1.5 rounded-full', tone.dot)} aria-hidden="true" />
                        {quadrant.subtitle}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{quadrant.hint}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                    <Badge variant="neutral" className="tabular-nums">
                      {quadrantTasks.length}
                    </Badge>
                    {quadrantTasks.length > 0 ? (
                      <span className="text-[0.65rem] text-muted">{openInQuadrant} offen</span>
                    ) : null}
                  </div>
                </header>

                <div className="flex flex-1 flex-col gap-2">
                  {quadrantTasks.length === 0 ? (
                    <div
                      className={cn(
                        'flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed px-3 py-8 text-center text-xs transition-colors',
                        isOver ? 'border-primary/50 bg-primary/[0.05] text-primary' : 'border-border/80 text-muted',
                      )}
                    >
                      {isOver ? (
                        <span className="font-medium">Aufgabe hier ablegen</span>
                      ) : (
                        <>
                          <span>Keine Aufgaben in diesem Bereich</span>
                          <span className="mt-1 text-[0.6875rem] text-muted/70">Aufgaben hierher ziehen</span>
                        </>
                      )}
                    </div>
                  ) : (
                    quadrantTasks.map((task) => (
                      <EisenhowerCard
                        key={task.id}
                        task={task}
                        module={task.moduleId ? moduleMap.get(task.moduleId) : undefined}
                        now={now}
                        dragging={draggingId === task.id}
                        onDragStart={handleDragStart}
                        onDragEnd={handleDragEnd}
                        onEdit={onEdit}
                        onToggle={onToggle}
                        onDelete={onDelete}
                        onStartTimer={onStartTimer}
                        onMoveStatus={onMoveStatus}
                        onSplit={onSplit}
                        onSetQuadrant={onSetQuadrant}
                      />
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface EisenhowerCardProps {
  task: Task;
  module: TaskModule | undefined;
  now: Date;
  dragging: boolean;
  onDragStart: (event: DragEvent<HTMLDivElement>, task: Task) => void;
  onDragEnd: () => void;
  onEdit: (task: Task) => void;
  onToggle: (task: Task) => void;
  onDelete: (task: Task) => void;
  onStartTimer: (task: Task) => void;
  onMoveStatus: (task: Task, status: TaskStatus) => void;
  onSplit: (task: Task) => void;
  onSetQuadrant: (task: Task, important: boolean, urgent: boolean) => void;
}

function EisenhowerCard({
  task,
  module,
  now,
  dragging,
  onDragStart,
  onDragEnd,
  onEdit,
  onToggle,
  onDelete,
  onStartTimer,
  onMoveStatus,
  onSplit,
  onSetQuadrant,
}: EisenhowerCardProps) {
  const done = task.status === 'done';
  const due = formatDueLabel(task.dueDate, now);
  const overdue = isOverdue(task, now);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onEdit(task);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      draggable
      onDragStart={(event) => onDragStart(event, task)}
      onDragEnd={onDragEnd}
      onClick={() => onEdit(task)}
      onKeyDown={onKeyDown}
      className={cn(
        'group cursor-grab rounded-xl border border-border bg-card px-3 py-2.5 text-left shadow-sm transition-[border-color,box-shadow,opacity] hover:border-primary/35 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] active:cursor-grabbing',
        dragging && 'opacity-45',
        done && 'bg-card2/60 opacity-70',
      )}
    >
      <div className="flex items-start gap-2">
        <span
          className="mt-0.5 inline-flex"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <Checkbox
            checked={done}
            onCheckedChange={() => onToggle(task)}
            aria-label={done ? `„${task.title}“ wieder öffnen` : `„${task.title}“ als erledigt markieren`}
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className={cn('break-words text-[0.8125rem] font-medium leading-snug', done ? 'text-muted line-through' : 'text-foreground')}>
            {task.title}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.6875rem] text-muted">
            {module ? (
              <span className="inline-flex max-w-[140px] items-center gap-1.5 truncate">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: module.color }} aria-hidden="true" />
                <span className="truncate">{module.name}</span>
              </span>
            ) : null}
            {task.dueDate ? (
              <span className={cn('inline-flex items-center gap-1', overdue && !done && 'font-medium text-danger')}>
                <CalendarClock className="h-3 w-3" aria-hidden="true" />
                {due.label}
              </span>
            ) : null}
            {task.estimatedMinutes > 0 ? (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {formatMinutes(task.estimatedMinutes, true)}
              </span>
            ) : null}
            {task.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="rounded bg-hover/70 px-1 py-0.5 text-[0.625rem]">
                #{tag}
              </span>
            ))}
          </div>
        </div>
        <TaskItemMenu
          task={task}
          onEdit={onEdit}
          onDelete={onDelete}
          onStartTimer={onStartTimer}
          onMoveStatus={onMoveStatus}
          onSplit={onSplit}
        />
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2">
        <Badge variant={priorityBadgeVariant(task.priority)} className="px-1.5 py-0 text-[0.625rem]">
          {PRIORITY_META[task.priority].label}
        </Badge>
        <div className="ml-auto flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
          <Tooltip content={task.important ? 'Als „nicht wichtig“ markieren' : 'Als „wichtig“ markieren'}>
            <button
              type="button"
              onClick={() => onSetQuadrant(task, !task.important, task.urgent)}
              aria-pressed={task.important}
              aria-label={`Wichtigkeit von „${task.title}“ umschalten`}
              className={cn(
                'inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-[0.65rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                task.important
                  ? 'border-primary/30 bg-primary/12 text-primary'
                  : 'border-border bg-card2 text-muted hover:text-foreground',
              )}
            >
              <Flag className="h-3 w-3" aria-hidden="true" />W
            </button>
          </Tooltip>
          <Tooltip content={task.urgent ? 'Als „nicht dringend“ markieren' : 'Als „dringend“ markieren'}>
            <button
              type="button"
              onClick={() => onSetQuadrant(task, task.important, !task.urgent)}
              aria-pressed={task.urgent}
              aria-label={`Dringlichkeit von „${task.title}“ umschalten`}
              className={cn(
                'inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-[0.65rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                task.urgent
                  ? 'border-warning/30 bg-warning/12 text-warning'
                  : 'border-border bg-card2 text-muted hover:text-foreground',
              )}
            >
              <Flame className="h-3 w-3" aria-hidden="true" />D
            </button>
          </Tooltip>
        </div>
        <span className="hidden text-[0.625rem] text-muted/55 group-hover:inline-flex" aria-hidden="true">
          <GripVertical className="h-3 w-3" />
        </span>
      </div>
    </div>
  );
}
