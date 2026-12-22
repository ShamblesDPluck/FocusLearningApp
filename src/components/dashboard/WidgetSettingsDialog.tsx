import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { WIDGET_DEFS, WIDGET_SIZE_LABELS } from './config';
import type { WidgetLayout, WidgetSize } from './types';

interface WidgetSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  layout: WidgetLayout[];
  onChange: (layout: WidgetLayout[]) => void;
  onReset: () => void;
}

export function WidgetSettingsDialog({ open, onOpenChange, layout, onChange, onReset }: WidgetSettingsDialogProps) {
  const visibleCount = layout.filter((item) => item.visible).length;
  const byId = new Map(layout.map((item) => [item.id, item]));

  const update = (id: string, patch: Partial<WidgetLayout>) => {
    onChange(layout.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card2 text-primary">
              <SlidersHorizontal className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <DialogTitle>Dashboard-Widgets anpassen</DialogTitle>
          </div>
          <DialogDescription>
            {visibleCount} von {WIDGET_DEFS.length} Widgets sichtbar. Größe und Sichtbarkeit werden lokal gespeichert. Die Reihenfolge änderst du im
            Anpassen-Modus per Ziehgriff.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[55vh] overflow-y-auto rounded-xl border border-border">
          <ul className="divide-y divide-border">
            {WIDGET_DEFS.map((definition) => {
              const item = byId.get(definition.id) ?? { id: definition.id, visible: true, size: definition.defaultSize };
              const Icon = definition.icon;
              return (
                <li key={definition.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card2 text-muted">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.8125rem] font-medium text-foreground">{definition.title}</p>
                    <p className="truncate text-[0.68rem] text-muted">{definition.description}</p>
                  </div>
                  <Select
                    value={item.size}
                    onChange={(event) => update(definition.id, { size: event.target.value as WidgetSize })}
                    className="h-8 w-[106px] text-xs"
                    aria-label={`Größe für ${definition.title}`}
                    disabled={!item.visible}
                  >
                    {(['sm', 'md', 'lg'] as WidgetSize[]).map((size) => (
                      <option key={size} value={size}>
                        {WIDGET_SIZE_LABELS[size]}
                      </option>
                    ))}
                  </Select>
                  <Switch
                    checked={item.visible}
                    onCheckedChange={(checked) => update(definition.id, { visible: checked })}
                    aria-label={`${definition.title} anzeigen`}
                  />
                </li>
              );
            })}
          </ul>
        </div>

        <DialogFooter className="justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onReset();
              onOpenChange(false);
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Layout zurücksetzen
          </Button>
          <Button onClick={() => onOpenChange(false)}>Fertig</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
