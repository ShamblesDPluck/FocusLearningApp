import { Check, GitBranch, MoreHorizontal, Pencil, Play, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { STATUS_META, TASK_STATUS_ORDER, type Task, type TaskStatus } from './types';

export interface TaskItemMenuProps {
  task: Task;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onStartTimer: (task: Task) => void;
  onSplit: (task: Task) => void;
  onMoveStatus: (task: Task, status: TaskStatus) => void;
}

export function TaskItemMenu({ task, onEdit, onDelete, onStartTimer, onSplit, onMoveStatus }: TaskItemMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          aria-label={`Weitere Aktionen für „${task.title}“`}
          onClick={(event) => event.stopPropagation()}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56" onClick={(event) => event.stopPropagation()}>
        <DropdownMenuLabel>Aufgabe</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => onEdit(task)}>
          <Pencil className="h-4 w-4 text-muted" aria-hidden="true" />
          Bearbeiten
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onStartTimer(task)}>
          <Play className="h-4 w-4 text-muted" aria-hidden="true" />
          Timer starten
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onSplit(task)}>
          <GitBranch className="h-4 w-4 text-muted" aria-hidden="true" />
          In Lerneinheiten aufteilen
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_META[task.status].color }} />
            Verschieben nach
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {TASK_STATUS_ORDER.map((status) => (
              <DropdownMenuItem
                key={status}
                disabled={status === task.status}
                onSelect={() => {
                  if (status !== task.status) onMoveStatus(task, status);
                }}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_META[status].color }} />
                <span className="flex-1">{STATUS_META[status].label}</span>
                {status === task.status ? <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> : null}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem danger onSelect={() => onDelete(task)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Löschen
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
