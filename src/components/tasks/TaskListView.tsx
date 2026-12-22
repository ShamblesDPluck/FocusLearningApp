import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  ListChecks,
  Play,
  Plus,
  Repeat2,
  Timer,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { formatMinutes } from '@/lib/format';
import { TaskItemMenu } from './TaskItemMenu';
import {
  formatDueLabel,
  LIST_GROUP_META,
  LIST_GROUP_ORDER,
  listGroupFor,
  PRIORITY_META,
  priorityBadgeVariant,
  type ListGroupKey,
  type Task,
  type TaskModule,
  type TaskStatus,
} from './types';

export interface TaskListViewProps {
  tasks: Task[];
  modules: TaskModule[];
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onStartTimer: (task: Task) => void;
  onMoveStatus: (task: Task, status: TaskStatus) => void;
  onSplit: (task: Task) => void;
  onCreate: () => void;
}

export function TaskListView({
  tasks,
  modules,
  onToggle,
  onEdit,
  onDelete,
  onStartTimer,
  onMoveStatus,
  onSplit,
  onCreate,
}: TaskListViewProps) {
  const [showAllDone, setShowAllDone] = useState(false);

  const moduleMap = useMemo(() => new Map(modules.map((m) => [m.id, m])), [modules]);
  const now = new Date();

  const groups = useMemo(() => {
    const map = new Map<ListGroupKey, Task[]>();
    for (const task of tasks) {
      const key = listGroupFor(task, now);
      const list = map.get(key);
      if (list) list.push(task);
      else map.set(key, [task]);
    }
    return LIST_GROUP_ORDER.filter((key) => (map.get(key)?.length ?? 0) > 0).map((key) => ({
      key,
      meta: LIST_GROUP_META[key],
      tasks: map.get(key) ?? [],
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks]);

  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={CheckCircle2}
        title="Keine Aufgaben in dieser Ansicht"
        description="Passe die Filter an oder lege eine neue Aufgabe an, um loszulegen."
        action={
          <Button onClick={onCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Neue Aufgabe
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => {
        const isDoneGroup = group.key === 'done';
        const visibleTasks = isDoneGroup && !showAllDone ? group.tasks.slice(0, 8) : group.tasks;
        return (
          <section
            key={group.key}
            className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]"
            aria-label={group.meta.label}
          >
            <div className="flex items-center gap-2.5 border-b border-border/80 bg-card2/40 px-4 py-2.5">
              <span
                className={cn('h-2 w-2 rounded-full', group.key === 'overdue' && 'animate-pulse-dot')}
                style={{ backgroundColor: group.meta.accent }}
                aria-hidden="true"
              />
              <h3 className="text-[0.8125rem] font-semibold tracking-[-0.005em] text-foreground">{group.meta.label}</h3>
              <Badge variant="neutral" className="px-1.5 py-0 text-[0.65rem] tabular-nums">
                {group.tasks.length}
              </Badge>
              {group.key === 'overdue' ? (
                <span className="text-xs text-danger/90">Frist überschritten – jetzt priorisieren</span>
              ) : null}
            </div>

            <ul className="divide-y divide-border/60">
              {visibleTasks.map((task) => (
                <TaskListRow
                  key={task.id}
                  task={task}
                  module={task.moduleId ? moduleMap.get(task.moduleId) : undefined}
                  now={now}
                  onToggle={onToggle}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onStartTimer={onStartTimer}
                  onMoveStatus={onMoveStatus}
                  onSplit={onSplit}
                />
              ))}
            </ul>

            {isDoneGroup && group.tasks.length > 8 ? (
              <div className="border-t border-border/60 px-4 py-2.5 text-center">
                <Button variant="ghost" size="sm" onClick={() => setShowAllDone((v) => !v)}>
                  {showAllDone ? 'Weniger anzeigen' : `Alle ${group.tasks.length} erledigten Aufgaben anzeigen`}
                </Button>
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

interface TaskListRowProps {
  task: Task;
  module: TaskModule | undefined;
  now: Date;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onStartTimer: (task: Task) => void;
  onMoveStatus: (task: Task, status: TaskStatus) => void;
  onSplit: (task: Task) => void;
}

function TaskListRow({ task, module, now, onToggle, onEdit, onDelete, onStartTimer, onMoveStatus, onSplit }: TaskListRowProps) {
  const done = task.status === 'done';
  const due = formatDueLabel(task.dueDate, now);
  const doneSubtasks = task.subtasks.filter((s) => s.done).length;
  const totalSubtasks = task.subtasks.length;
  const totalTracked = task.actualMinutes > 0;

  return (
    <li className={cn('group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-hover/25', done && 'bg-card2/20')}>
      <div className="pt-0.5">
        <Tooltip content={done ? 'Als offen markieren' : 'Als erledigt markieren'}>
          <span className="inline-flex">
            <Checkbox
              checked={done}
              onCheckedChange={() => onToggle(task)}
              aria-label={done ? `„${task.title}“ wieder öffnen` : `„${task.title}“ als erledigt markieren`}
            />
          </span>
        </Tooltip>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <button
            type="button"
            onClick={() => onEdit(task)}
            className={cn(
              'max-w-full truncate text-left text-sm font-medium transition-colors hover:text-primary focus-visible:outline-none focus-visible:underline',
              done ? 'text-muted line-through decoration-muted/60' : 'text-foreground',
            )}
          >
            {task.title}
          </button>
          {task.recurrence !== 'none' ? (
            <Tooltip content={`Wiederholung: ${task.recurrence === 'daily' ? 'täglich' : task.recurrence === 'weekly' ? 'wöchentlich' : 'monatlich'}`}>
              <span className="inline-flex text-muted" aria-label="Wiederkehrende Aufgabe">
                <Repeat2 className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Tooltip>
          ) : null}
        </div>

        {task.description ? (
          <p className="mt-0.5 line-clamp-1 text-xs text-muted">{task.description}</p>
        ) : null}

        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {module ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: module.color }} aria-hidden="true" />
              {module.name}
            </span>
          ) : null}
          {task.dueDate ? (
            <span className={cn('inline-flex items-center gap-1', due.overdue && !done && 'font-medium text-danger')}>
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              {due.label}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-muted/80">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              {done ? 'Ohne Datum' : 'Ohne Datum'}
            </span>
          )}
          {task.estimatedMinutes > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {formatMinutes(task.estimatedMinutes, true)}
            </span>
          ) : null}
          {totalTracked ? (
            <span className="inline-flex items-center gap-1 text-success/90">
              <Timer className="h-3.5 w-3.5" aria-hidden="true" />
              {formatMinutes(task.actualMinutes, true)} erfasst
            </span>
          ) : null}
          {totalSubtasks > 0 ? (
            <span className="inline-flex items-center gap-1">
              <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
              {doneSubtasks}/{totalSubtasks} Teilschritte
            </span>
          ) : null}
          {task.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="rounded-md bg-hover/70 px-1.5 py-0.5 text-[0.6875rem] text-muted">
              #{tag}
            </span>
          ))}
          {task.tags.length > 3 ? <span className="text-[0.6875rem] text-muted">+{task.tags.length - 3}</span> : null}
        </div>

        {totalSubtasks > 0 ? (
          <div className="mt-2 flex max-w-[280px] items-center gap-2">
            <Progress value={doneSubtasks} max={totalSubtasks} size="sm" className="flex-1" />
            <span className="shrink-0 text-[0.6875rem] tabular-nums text-muted">
              {Math.round((doneSubtasks / totalSubtasks) * 100)} %
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Badge variant={priorityBadgeVariant(task.priority)} className="hidden sm:inline-flex">
          {PRIORITY_META[task.priority].label}
        </Badge>
        <Tooltip content="Timer für diese Aufgabe starten">
          <button
            type="button"
            onClick={() => onStartTimer(task)}
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-primary/12 hover:text-primary sm:flex"
            aria-label={`Timer für „${task.title}“ starten`}
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </Tooltip>
        <TaskItemMenu
          task={task}
          onEdit={onEdit}
          onDelete={onDelete}
          onStartTimer={onStartTimer}
          onMoveStatus={onMoveStatus}
          onSplit={onSplit}
        />
      </div>
    </li>
  );
}
