import { useMemo, useState, type DragEvent, type KeyboardEvent } from 'react';
import { CalendarClock, Clock, GripVertical, ListChecks, Plus, Repeat2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { TaskItemMenu } from './TaskItemMenu';
import {
  formatDueLabel,
  isOverdue,
  PRIORITY_META,
  priorityBadgeVariant,
  STATUS_META,
  TASK_STATUS_ORDER,
  type Task,
  type TaskModule,
  type TaskStatus,
} from './types';

export interface TaskKanbanViewProps {
  tasks: Task[];
  modules: TaskModule[];
  onEdit: (task: Task) => void;
  onToggle: (task: Task) => void;
  onDelete: (task: Task) => void;
  onStartTimer: (task: Task) => void;
  onMoveStatus: (task: Task, status: TaskStatus) => void;
  onSplit: (task: Task) => void;
  onQuickAdd: (status: TaskStatus) => void;
}

export function TaskKanbanView({
  tasks,
  modules,
  onEdit,
  onToggle,
  onDelete,
  onStartTimer,
  onMoveStatus,
  onSplit,
  onQuickAdd,
}: TaskKanbanViewProps) {
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const moduleMap = useMemo(() => new Map(modules.map((m) => [m.id, m])), [modules]);
  const now = new Date();

  const byStatus = useMemo(() => {
    const map: Record<TaskStatus, Task[]> = { open: [], planned: [], in_progress: [], review: [], done: [] };
    for (const task of tasks) map[task.status].push(task);
    return map;
  }, [tasks]);

  const handleDragStart = (event: DragEvent<HTMLDivElement>, task: Task) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', task.id);
    setDraggingId(task.id);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOver(null);
  };

  const handleDragOver = (event: DragEvent<HTMLElement>, status: TaskStatus) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOver !== status) setDragOver(status);
  };

  const handleDrop = (event: DragEvent<HTMLElement>, status: TaskStatus) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain') || draggingId;
    setDragOver(null);
    setDraggingId(null);
    if (!id) return;
    const task = tasks.find((t) => t.id === id);
    if (task && task.status !== status) onMoveStatus(task, status);
  };

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
      {TASK_STATUS_ORDER.map((status) => {
        const meta = STATUS_META[status];
        const columnTasks = byStatus[status];
        const isOver = dragOver === status;
        return (
          <section
            key={status}
            aria-label={`Kanban-Spalte ${meta.label}`}
            onDragOver={(event) => handleDragOver(event, status)}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setDragOver((current) => (current === status ? null : current));
              }
            }}
            onDrop={(event) => handleDrop(event, status)}
            className={cn(
              'flex min-h-[360px] flex-col rounded-2xl border bg-card/70 transition-colors',
              isOver ? 'border-primary/60 bg-primary/[0.06] ring-2 ring-primary/20' : 'border-border',
            )}
          >
            <header className="flex items-center gap-2 border-b border-border/80 px-3 py-2.5">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: meta.color }} aria-hidden="true" />
              <h3 className="truncate text-[0.8125rem] font-semibold text-foreground">{meta.label}</h3>
              <Badge variant="neutral" className="px-1.5 py-0 text-[0.65rem] tabular-nums">
                {columnTasks.length}
              </Badge>
              <button
                type="button"
                onClick={() => onQuickAdd(status)}
                className="ml-auto flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                aria-label={`Neue Aufgabe in Spalte ${meta.label}`}
                title={`Neue Aufgabe in „${meta.label}“`}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <div className="flex flex-1 flex-col gap-2 p-2.5">
              {columnTasks.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border/80 px-3 py-8 text-center">
                  <p className="text-xs text-muted">{isOver ? 'Hier ablegen' : 'Keine Aufgaben'}</p>
                  {!isOver ? (
                    <button
                      type="button"
                      onClick={() => onQuickAdd(status)}
                      className="mt-2 text-xs font-medium text-primary hover:underline"
                    >
                      Aufgabe hinzufügen
                    </button>
                  ) : null}
                </div>
              ) : (
                columnTasks.map((task) => (
                  <KanbanCard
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
                  />
                ))
              )}
            </div>

            <footer className="border-t border-border/70 p-2">
              <button
                type="button"
                onClick={() => onQuickAdd(status)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-hover hover:text-foreground"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Aufgabe hinzufügen
              </button>
            </footer>
          </section>
        );
      })}
    </div>
  );
}

interface KanbanCardProps {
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
}

function KanbanCard({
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
}: KanbanCardProps) {
  const done = task.status === 'done';
  const due = formatDueLabel(task.dueDate, now);
  const overdue = isOverdue(task, now);
  const doneSubtasks = task.subtasks.filter((s) => s.done).length;
  const totalSubtasks = task.subtasks.length;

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
        'group cursor-grab rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-[border-color,box-shadow,opacity,transform] hover:border-primary/35 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] active:cursor-grabbing',
        dragging && 'scale-[0.98] opacity-45',
        done && 'bg-card2/60',
      )}
    >
      <div className="flex items-start gap-2">
        <span
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          className="mt-0.5 inline-flex"
        >
          <Checkbox
            checked={done}
            onCheckedChange={() => onToggle(task)}
            aria-label={done ? `„${task.title}“ wieder öffnen` : `„${task.title}“ als erledigt markieren`}
          />
        </span>
        <p
          className={cn(
            'min-w-0 flex-1 break-words text-[0.8125rem] font-medium leading-snug',
            done ? 'text-muted line-through decoration-muted/60' : 'text-foreground',
          )}
        >
          {task.title}
        </p>
        <TaskItemMenu
          task={task}
          onEdit={onEdit}
          onDelete={onDelete}
          onStartTimer={onStartTimer}
          onMoveStatus={onMoveStatus}
          onSplit={onSplit}
        />
      </div>

      {task.description ? <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">{task.description}</p> : null}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <Badge variant={priorityBadgeVariant(task.priority)}>{PRIORITY_META[task.priority].label}</Badge>
        {module ? (
          <span className="inline-flex max-w-full items-center gap-1.5 truncate text-[0.6875rem] text-muted">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: module.color }} aria-hidden="true" />
            <span className="truncate">{module.name}</span>
          </span>
        ) : null}
        {task.recurrence !== 'none' ? (
          <span className="inline-flex text-muted" title="Wiederkehrende Aufgabe">
            <Repeat2 className="h-3 w-3" aria-hidden="true" />
          </span>
        ) : null}
      </div>

      {task.dueDate || task.estimatedMinutes > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.6875rem] text-muted">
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
        </div>
      ) : null}

      {task.tags.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="rounded-md bg-hover/70 px-1.5 py-0.5 text-[0.65rem] text-muted">
              #{tag}
            </span>
          ))}
          {task.tags.length > 3 ? <span className="text-[0.65rem] text-muted">+{task.tags.length - 3}</span> : null}
        </div>
      ) : null}

      {totalSubtasks > 0 ? (
        <div className="mt-2.5 flex items-center gap-2">
          <ListChecks className="h-3 w-3 shrink-0 text-muted" aria-hidden="true" />
          <Progress value={doneSubtasks} max={totalSubtasks} size="sm" className="flex-1" />
          <span className="shrink-0 text-[0.65rem] tabular-nums text-muted">
            {doneSubtasks}/{totalSubtasks}
          </span>
        </div>
      ) : null}

      <div className="mt-2 hidden items-center justify-end text-[0.65rem] text-muted/70 group-hover:flex">
        <GripVertical className="mr-1 h-3 w-3" aria-hidden="true" />
        Ziehen zum Verschieben
      </div>
    </div>
  );
}
