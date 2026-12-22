import * as React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EyeOff, GripVertical } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { WidgetDefinition } from './config';
import { WIDGET_GRID_CLASS, WIDGET_SIZE_LABELS } from './config';
import type { WidgetSize } from './types';

interface WidgetCardProps {
  definition: WidgetDefinition;
  size: WidgetSize;
  editMode: boolean;
  onHide: () => void;
  onResize: (size: WidgetSize) => void;
  children: React.ReactNode;
}

export function WidgetCard({ definition, size, editMode, onHide, onResize, children }: WidgetCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: definition.id,
    disabled: !editMode,
  });
  const Icon = definition.icon;
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <Card
      ref={setNodeRef}
      style={style}
      className={cn(
        'group/dashboard-widget flex min-w-0 flex-col overflow-hidden',
        WIDGET_GRID_CLASS[size],
        isDragging && 'relative z-20 shadow-2xl ring-2 ring-primary/50',
        editMode && 'ring-1 ring-primary/20',
      )}
    >
      <div className={cn('flex items-start gap-2 px-4 pb-2.5', editMode ? 'border-b border-primary/15 bg-primary/[0.035] pt-2.5' : 'pt-3.5')}>
        {editMode ? (
          <button
            type="button"
            className="mt-0.5 flex h-7 w-7 shrink-0 cursor-grab items-center justify-center rounded-lg border border-border bg-card2 text-muted hover:bg-hover hover:text-foreground active:cursor-grabbing"
            aria-label={`${definition.title} verschieben`}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-card2 text-primary">
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[0.8125rem] font-semibold leading-tight text-foreground">{definition.title}</h3>
          {editMode ? <p className="mt-0.5 truncate text-[0.65rem] text-muted">{definition.description}</p> : null}
        </div>
        {editMode ? (
          <div className="flex shrink-0 items-center gap-1">
            <div className="hidden items-center rounded-lg border border-border bg-card p-0.5 sm:flex" role="group" aria-label="Widget-Größe">
              {(['sm', 'md', 'lg'] as WidgetSize[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => onResize(option)}
                  className={cn(
                    'flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-[0.625rem] font-semibold transition-colors',
                    option === size ? 'bg-primary/15 text-primary' : 'text-muted hover:bg-hover hover:text-foreground',
                  )}
                  aria-label={`${WIDGET_SIZE_LABELS[option]} anzeigen`}
                  aria-pressed={option === size}
                  title={WIDGET_SIZE_LABELS[option]}
                >
                  {option === 'sm' ? 'S' : option === 'md' ? 'M' : 'L'}
                </button>
              ))}
            </div>
            <Tooltip content="Widget ausblenden">
              <button
                type="button"
                onClick={onHide}
                className="flex h-6 w-6 items-center justify-center rounded-md text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                aria-label={`${definition.title} ausblenden`}
              >
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
        ) : null}
      </div>
      <div className="min-w-0 flex-1 px-4 pb-4 pt-1">{children}</div>
    </Card>
  );
}
