import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { extractErrorMessage } from '@/lib/api';
import { toast } from '@/stores/toast';
import { cn } from '@/lib/utils';

export type SettingsUpdate = (patch: Record<string, unknown>) => Promise<unknown>;

export function SettingsSection({
  title,
  description,
  icon: Icon,
  children,
  footer,
  className,
  danger,
}: {
  title: string;
  description?: React.ReactNode;
  icon?: LucideIcon;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  danger?: boolean;
}) {
  return (
    <Card className={cn('overflow-visible', danger && 'border-danger/30', className)}>
      <CardHeader className="border-b border-border/70 pb-4">
        <div className="flex items-start gap-3">
          {Icon ? (
            <span className={cn('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card2', danger ? 'text-danger' : 'text-primary')}>
              <Icon className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
          ) : null}
          <div className="min-w-0">
            <h2 className="text-[0.95rem] font-semibold tracking-[-0.01em]">{title}</h2>
            {description ? <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-muted">{description}</p> : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5 p-5">{children}</CardContent>
      {footer ? <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/70 px-5 py-3.5">{footer}</div> : null}
    </Card>
  );
}

export function SettingsRow({
  label,
  description,
  children,
  htmlFor,
  className,
  stacked = false,
}: {
  label: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  htmlFor?: string;
  className?: string;
  stacked?: boolean;
}) {
  return (
    <div className={cn('grid gap-2', stacked ? 'grid-cols-1' : 'sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6', className)}>
      <div className="min-w-0">
        <Label htmlFor={htmlFor} className="mb-0.5 text-[0.8125rem] font-medium text-foreground">
          {label}
        </Label>
        {description ? <p className="text-xs leading-relaxed text-muted">{description}</p> : null}
      </div>
      <div className={cn('min-w-0', !stacked && 'sm:justify-self-end sm:w-auto')}>{children}</div>
    </div>
  );
}

export function ToggleSetting({
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
  id,
}: {
  label: React.ReactNode;
  description?: React.ReactNode;
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-5">
      <div className="min-w-0">
        <Label htmlFor={id} className="mb-0.5 text-[0.8125rem] font-medium text-foreground">
          {label}
        </Label>
        {description ? <p className="text-xs leading-relaxed text-muted">{description}</p> : null}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} />
    </div>
  );
}

export function NumberSetting({
  label,
  description,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  id,
  className,
}: {
  label: React.ReactNode;
  description?: React.ReactNode;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  id?: string;
  className?: string;
}) {
  return (
    <SettingsRow label={label} description={description} htmlFor={id} className={className}>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="number"
          value={Number.isFinite(value) ? value : ''}
          min={min}
          max={max}
          step={step}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) onChange(next);
          }}
          className="w-28 text-right tabular-nums"
        />
        {suffix ? <span className="min-w-9 text-xs text-muted">{suffix}</span> : null}
      </div>
    </SettingsRow>
  );
}

export function ColorSwatch({
  color,
  label,
  selected,
  onClick,
}: {
  color: string;
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={selected}
      className={cn(
        'flex h-9 w-9 items-center justify-center rounded-full border transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
        selected ? 'border-[var(--text)] ring-2 ring-[var(--ring)] ring-offset-2 ring-offset-[var(--card)]' : 'border-transparent',
      )}
      style={{ backgroundColor: color }}
    >
      <span className="sr-only">{label}</span>
    </button>
  );
}

export function SectionHint({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-border bg-card2/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted">{children}</p>;
}

export function useSaveAction() {
  const [saving, setSaving] = React.useState(false);
  const run = React.useCallback(
    async (action: () => Promise<unknown>, successMessage = 'Einstellungen gespeichert.') => {
      if (saving) return;
      setSaving(true);
      try {
        await action();
        toast.success(successMessage);
      } catch (error) {
        toast.error('Speichern fehlgeschlagen', extractErrorMessage(error));
      } finally {
        setSaving(false);
      }
    },
    [saving],
  );
  return { saving, run };
}

export function SaveButton({ saving, onClick, label = 'Speichern' }: { saving: boolean; onClick: () => void; label?: string }) {
  return (
    <Button onClick={onClick} loading={saving} size="sm">
      {label}
    </Button>
  );
}

export function AutoSaveHint() {
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted">
      <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
      Änderungen werden sofort gespeichert.
    </p>
  );
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
