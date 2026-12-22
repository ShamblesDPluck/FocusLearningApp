import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import type { GradeThreshold } from './types';
import { DEFAULT_GRADE_SCALE } from './utils';

interface GradeScaleEditorProps {
  value: GradeThreshold[];
  onChange: (next: GradeThreshold[]) => void;
}

export function GradeScaleEditor({ value, onChange }: GradeScaleEditorProps) {
  const rows = value.length ? value : DEFAULT_GRADE_SCALE;

  const updateRow = (index: number, patch: Partial<GradeThreshold>) => {
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  return (
    <div className="rounded-xl border border-border bg-card2/50 p-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[0.8125rem] font-medium text-foreground">Individueller Notenschlüssel</p>
          <p className="text-xs text-muted">Ab welchem Prozentwert wird welche Note vergeben?</p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => onChange(DEFAULT_GRADE_SCALE.map((row) => ({ ...row })))}
            title="Standard-Notenschlüssel wiederherstellen"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Standard
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={() =>
              onChange([...rows, { grade: 5.0, minPercent: 0 }].sort((a, b) => b.minPercent - a.minPercent))
            }
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Stufe
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {rows.map((row, index) => (
          <div key={index} className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-2">
            <div className="min-w-0 flex-1">
              <Label htmlFor={`grade-${index}`} className="mb-0.5 text-[0.65rem]">
                Note
              </Label>
              <Input
                id={`grade-${index}`}
                type="number"
                min={1}
                max={5}
                step={0.1}
                value={row.grade}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  updateRow(index, { grade: Number.isFinite(next) ? Math.min(5, Math.max(1, next)) : row.grade });
                }}
                className="h-8 text-center tabular-nums"
              />
            </div>
            <span className="mt-4 text-xs text-muted">ab</span>
            <div className="min-w-0 flex-1">
              <Label htmlFor={`percent-${index}`} className="mb-0.5 text-[0.65rem]">
                Prozent
              </Label>
              <Input
                id={`percent-${index}`}
                type="number"
                min={0}
                max={100}
                step={1}
                value={row.minPercent}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  updateRow(index, { minPercent: Number.isFinite(next) ? Math.min(100, Math.max(0, next)) : row.minPercent });
                }}
                className="h-8 text-center tabular-nums"
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="mt-4 text-muted hover:text-danger"
              onClick={() => onChange(rows.filter((_, i) => i !== index))}
              disabled={rows.length <= 1}
              aria-label={`Notenstufe ${row.grade} entfernen`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
