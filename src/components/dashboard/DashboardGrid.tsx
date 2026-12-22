import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import type { ReactNode } from 'react';
import type { WidgetLayout } from './types';

interface DashboardGridProps {
  layout: WidgetLayout[];
  onReorder: (activeId: string, overId: string) => void;
  children: ReactNode;
}

export function DashboardGrid({ layout, onReorder, children }: DashboardGridProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const visible = layout.filter((item) => item.visible);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    onReorder(String(active.id), String(over.id));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={visible.map((item) => item.id)} strategy={rectSortingStrategy}>
        <div className="grid auto-rows-min grid-cols-1 gap-3.5 lg:grid-cols-2 xl:grid-cols-6">{children}</div>
      </SortableContext>
    </DndContext>
  );
}
