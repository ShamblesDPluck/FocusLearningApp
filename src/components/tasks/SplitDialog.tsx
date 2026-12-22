import { useEffect, useMemo, useState } from 'react';
import { GitBranch } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/input';
import { api, extractErrorMessage } from '@/lib/api';
import { formatMinutes } from '@/lib/format';
import { toast } from '@/stores/toast';
import { buildUnits, type Task } from './types';

export interface SplitDialogProps {
  task: Task | null;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}

const UNIT_SIZES = [15, 25, 45, 60, 90];

export function SplitDialog({ task, onOpenChange, onDone }: SplitDialogProps) {
  const [unitSize, setUnitSize] = useState('25');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (task) {
      setUnitSize('25');
      setError(null);
      setLoading(false);
    }
  }, [task]);

  const units = useMemo(
    () => (task ? buildUnits(task.estimatedMinutes, Number(unitSize), task.title) : []),
    [task, unitSize],
  );

  const handleSplit = async () => {
    if (!task || units.length === 0 || loading) return;
    setLoading(true);
    setError(null);
    let created = 0;
    try {
      for (const unit of units) {
        await api.post(`/tasks/${task.id}/subtasks`, {
          title: unit.title,
          estimatedMinutes: unit.estimatedMinutes,
        });
        created += 1;
      }
      toast.success(`${created} Lerneinheiten erstellt`, `Die Aufgabe wurde in ${units.length} überschaubare Einheiten aufgeteilt.`);
      onDone();
      onOpenChange(false);
    } catch (err) {
      setError(extractErrorMessage(err));
      if (created > 0) onDone();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={Boolean(task)} onOpenChange={(open) => (!loading ? onOpenChange(open) : undefined)}>
      <DialogContent size="md">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card2 text-primary">
              <GitBranch className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <DialogTitle>Aufgabe in Lerneinheiten aufteilen</DialogTitle>
          </div>
          <DialogDescription>
            Große Aufgaben werden leichter, wenn du sie in kleine, klar abgegrenzte Einheiten zerlegst. Die Einheiten werden als Unteraufgaben gespeichert.
          </DialogDescription>
        </DialogHeader>

        {task ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-card2/60 p-3.5">
              <p className="text-sm font-medium text-foreground">{task.title}</p>
              <p className="mt-1 text-xs text-muted">
                Geschätzte Bearbeitungszeit: {task.estimatedMinutes > 0 ? formatMinutes(task.estimatedMinutes) : 'nicht angegeben'}
                {task.estimatedMinutes > 0 ? ` · bereits ${task.subtasks.length} Unteraufgaben` : ''}
              </p>
            </div>

            {task.estimatedMinutes <= 0 ? (
              <div className="rounded-xl border border-warning/30 bg-warning/8 p-3.5 text-sm text-foreground" role="alert">
                Diese Aufgabe hat noch keine geschätzte Bearbeitungszeit. Bearbeite die Aufgabe und trage zuerst eine Dauer in Minuten ein.
              </div>
            ) : (
              <>
                <Field label="Länge einer Lerneinheit">
                  <Select value={unitSize} onChange={(e) => setUnitSize(e.target.value)} aria-label="Länge einer Lerneinheit">
                    {UNIT_SIZES.map((size) => (
                      <option key={size} value={size}>
                        {size} Minuten pro Einheit
                      </option>
                    ))}
                  </Select>
                </Field>

                <div>
                  <p className="mb-2 text-xs font-medium text-muted">
                    Vorschau · {units.length} {units.length === 1 ? 'Einheit' : 'Einheiten'}
                  </p>
                  <ul className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-border bg-card2/40 p-2">
                    {units.slice(0, 16).map((unit, index) => (
                      <li key={index} className="flex items-center justify-between gap-3 rounded-lg bg-card px-2.5 py-1.5 text-xs">
                        <span className="truncate text-foreground">{unit.title}</span>
                        <span className="shrink-0 tabular-nums text-muted">{unit.estimatedMinutes} Min.</span>
                      </li>
                    ))}
                    {units.length > 16 ? (
                      <li className="px-2.5 py-1 text-xs text-muted">… und {units.length - 16} weitere Einheiten</li>
                    ) : null}
                  </ul>
                </div>
              </>
            )}

            {error ? (
              <div className="rounded-xl border border-danger/30 bg-danger/8 px-3 py-2.5 text-sm text-danger" role="alert">
                {error}
              </div>
            ) : null}
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={loading}>
            Abbrechen
          </Button>
          <Button onClick={() => void handleSplit()} loading={loading} disabled={!task || units.length === 0}>
            {units.length > 0 ? `${units.length} ${units.length === 1 ? 'Einheit' : 'Einheiten'} anlegen` : 'Aufteilen'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
