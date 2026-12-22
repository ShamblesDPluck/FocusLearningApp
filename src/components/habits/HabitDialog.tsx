import { useEffect, useState, type FormEvent } from 'react';
import { Check, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { api, extractErrorMessage } from '@/lib/api';
import { ACCENT_PRESETS } from '@/lib/settings';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { HabitIcon, HABIT_ICON_NAMES } from './HabitIcon';
import {
  HABIT_PERIOD_ADVERB,
  HABIT_PERIOD_LABELS,
  HABIT_TYPE_LABELS,
  HABIT_UNIT,
  isAutoHabit,
  type HabitPeriod,
  type HabitProgress,
  type HabitType,
} from './types';

const WEEKDAY_CHOICES = [
  { value: 1, label: 'Mo' },
  { value: 2, label: 'Di' },
  { value: 3, label: 'Mi' },
  { value: 4, label: 'Do' },
  { value: 5, label: 'Fr' },
  { value: 6, label: 'Sa' },
  { value: 7, label: 'So' },
];

const TYPE_OPTIONS: HabitType[] = ['study_minutes', 'sessions', 'tasks_done', 'cards_reviewed', 'module_days', 'manual'];
const PERIOD_OPTIONS: HabitPeriod[] = ['daily', 'weekly', 'monthly'];

interface FormState {
  name: string;
  description: string;
  type: HabitType;
  targetValue: string;
  period: HabitPeriod;
  moduleId: string;
  weekdays: number[];
  restDays: number[];
  color: string;
  icon: string;
  active: boolean;
}

function initialForm(habit: HabitProgress | null): FormState {
  if (habit) {
    return {
      name: habit.name,
      description: habit.description,
      type: habit.type,
      targetValue: String(habit.targetValue),
      period: habit.period,
      moduleId: habit.moduleId ?? '',
      weekdays: [...habit.weekdays],
      restDays: [...habit.restDays],
      color: habit.color,
      icon: habit.icon,
      active: habit.active,
    };
  }
  return {
    name: '',
    description: '',
    type: 'study_minutes',
    targetValue: '60',
    period: 'daily',
    moduleId: '',
    weekdays: [1, 2, 3, 4, 5, 6],
    restDays: [],
    color: '#818CF8',
    icon: 'Clock',
    active: true,
  };
}

export function HabitDialog({
  open,
  onOpenChange,
  habit,
  modules,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  habit: HabitProgress | null;
  modules: { id: string; name: string; color: string; archived: boolean }[];
  onSaved: () => void;
}) {
  const [form, setForm] = useState<FormState>(() => initialForm(habit));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(initialForm(habit));
      setError(null);
      setSaving(false);
    }
  }, [open, habit]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
  };

  const toggleNumber = (key: 'weekdays' | 'restDays', value: number) => {
    setForm((prev) => {
      const current = prev[key];
      const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value].sort((a, b) => a - b);
      return { ...prev, [key]: next };
    });
    setError(null);
  };

  const DEFAULT_TARGET: Record<HabitType, string> = {
    study_minutes: '60',
    sessions: '1',
    tasks_done: '5',
    cards_reviewed: '20',
    module_days: '3',
    manual: '1',
  };
  const AUTO_ICONS = ['Clock', 'Target', 'Layers', 'CheckSquare', 'CalendarDays', 'Timer', 'ClipboardCheck', 'NotebookPen'];

  const handleTypeChange = (nextType: HabitType) => {
    setForm((prev) => {
      // Beim Wechsel der Erfassungsart einen passenden Standard-Zielwert setzen,
      // damit z. B. aus 60 Lernminuten nicht plötzlich 60 Lerntage werden.
      const target = DEFAULT_TARGET[nextType];
      let icon = prev.icon;
      if (AUTO_ICONS.includes(prev.icon)) {
        if (nextType === 'study_minutes') icon = 'Clock';
        else if (nextType === 'cards_reviewed') icon = 'Layers';
        else if (nextType === 'tasks_done') icon = 'CheckSquare';
        else if (nextType === 'module_days') icon = 'CalendarDays';
        else if (nextType === 'sessions') icon = 'Timer';
        else if (nextType === 'manual') icon = 'NotebookPen';
      }
      return { ...prev, type: nextType, targetValue: target, icon };
    });
    setError(null);
  };

  const showModule = form.type === 'study_minutes' || form.type === 'sessions' || form.type === 'module_days';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setError('Bitte gib einen Namen für die Gewohnheit ein.');
      return;
    }
    const numericTarget = form.type === 'manual' ? 1 : Number(form.targetValue.replace(',', '.'));
    if (form.type !== 'manual' && (!Number.isFinite(numericTarget) || numericTarget <= 0)) {
      setError('Der Zielwert muss eine Zahl größer als 0 sein.');
      return;
    }
    if (form.weekdays.length === 0) {
      setError('Bitte wähle mindestens einen Wochentag aus.');
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      name,
      description: form.description.trim(),
      type: form.type,
      targetValue: numericTarget,
      period: form.period,
      moduleId: showModule && form.moduleId ? form.moduleId : null,
      weekdays: form.weekdays,
      restDays: form.restDays,
      color: form.color,
      icon: form.icon,
      active: form.active,
    };
    try {
      if (habit) {
        await api.patch(`/habits/${habit.id}`, payload);
        toast.success('Gewohnheit aktualisiert', name);
      } else {
        await api.post('/habits', payload);
        toast.success('Gewohnheit angelegt', name);
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const auto = isAutoHabit(form.type);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{habit ? 'Gewohnheit bearbeiten' : 'Neue Gewohnheit'}</DialogTitle>
          <DialogDescription>
            {auto
              ? 'Automatische Gewohnheiten werden aus deinen echten Lernsitzungen, Aufgaben oder Karteikarten berechnet.'
              : 'Manuelle Gewohnheiten bestätigst du selbst – zum Beispiel täglich oder einmal pro Woche.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="habit-name">Name *</Label>
              <Input
                id="habit-name"
                value={form.name}
                onChange={(e) => update('name', e.target.value)}
                placeholder="z. B. Täglich zwei Stunden lernen"
                maxLength={120}
                autoFocus
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="habit-description">Beschreibung</Label>
              <Textarea
                id="habit-description"
                value={form.description}
                onChange={(e) => update('description', e.target.value)}
                placeholder="Warum ist dir diese Gewohnheit wichtig? (optional)"
                rows={2}
                maxLength={1000}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="habit-type">Art der Erfassung</Label>
              <Select
                id="habit-type"
                value={form.type}
                onChange={(e) => handleTypeChange(e.target.value as HabitType)}
              >
                {TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {HABIT_TYPE_LABELS[type]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="habit-period">Zeitraum</Label>
              <Select
                id="habit-period"
                value={form.period}
                onChange={(e) => update('period', e.target.value as HabitPeriod)}
              >
                {PERIOD_OPTIONS.map((period) => (
                  <option key={period} value={period}>
                    {HABIT_PERIOD_LABELS[period]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="habit-target">
                Zielwert {form.type !== 'manual' ? `(${HABIT_UNIT[form.type]} ${HABIT_PERIOD_ADVERB[form.period]})` : ''}
              </Label>
              {form.type === 'manual' ? (
                <div className="flex h-9 items-center rounded-xl border border-border bg-card2 px-3 text-sm text-muted">
                  1 Bestätigung {HABIT_PERIOD_ADVERB[form.period]}
                </div>
              ) : (
                <Input
                  id="habit-target"
                  type="number"
                  min={form.type === 'module_days' || form.type === 'sessions' || form.type === 'tasks_done' || form.type === 'cards_reviewed' ? 1 : 1}
                  step={form.type === 'study_minutes' ? 5 : 1}
                  value={form.targetValue}
                  onChange={(e) => update('targetValue', e.target.value)}
                />
              )}
            </div>
            {showModule ? (
              <div>
                <Label htmlFor="habit-module">Studienfach (optional)</Label>
                <Select id="habit-module" value={form.moduleId} onChange={(e) => update('moduleId', e.target.value)}>
                  <option value="">{form.type === 'module_days' ? 'Alle Fächer' : 'Alle Fächer / ohne Zuordnung'}</option>
                  {modules.map((mod) => (
                    <option key={mod.id} value={mod.id}>
                      {mod.name}
                      {mod.archived ? ' (archiviert)' : ''}
                    </option>
                  ))}
                </Select>
              </div>
            ) : (
              <div className="flex items-end">
                <p className="rounded-xl border border-border bg-card2/60 px-3 py-2 text-xs leading-relaxed text-muted">
                  {form.type === 'tasks_done'
                    ? 'Zählt alle Aufgaben, die im Zeitraum als erledigt markiert wurden.'
                    : form.type === 'cards_reviewed'
                      ? 'Zählt alle Karteikarten-Wiederholungen im Zeitraum.'
                      : 'Du bestätigst diese Gewohnheit selbst für jede Periode.'}
                </p>
              </div>
            )}
          </div>

          <div className="grid gap-4 rounded-xl border border-border bg-card2/40 p-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium text-muted">Geplante Wochentage</p>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_CHOICES.map((day) => {
                  const selected = form.weekdays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleNumber('weekdays', day.value)}
                      className={cn(
                        'h-8 w-9 rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                        selected
                          ? 'border-primary/40 bg-primary/15 text-primary'
                          : 'border-border bg-card text-muted hover:bg-hover hover:text-foreground',
                      )}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[0.6875rem] leading-relaxed text-muted">
                {form.period === 'daily'
                  ? 'Nur an diesen Tagen wird die Gewohnheit fällig. Nicht gewählte Tage sind Ruhetage.'
                  : 'Bei wöchentlichen und monatlichen Gewohnheiten kannst du das Ziel an jedem Tag der Periode erreichen. Die Wochentage werden nur bei täglichen Gewohnheiten als Fälligkeit genutzt.'}
              </p>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium text-muted">Zusätzliche Ruhetage</p>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_CHOICES.map((day) => {
                  const selected = form.restDays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleNumber('restDays', day.value)}
                      className={cn(
                        'h-8 w-9 rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                        selected
                          ? 'border-warning/40 bg-warning/15 text-warning'
                          : 'border-border bg-card text-muted hover:bg-hover hover:text-foreground',
                      )}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[0.6875rem] leading-relaxed text-muted">
                Ruhetage unterbrechen deine Serie nicht und gelten nicht als verpasst – auch im Urlaubsmodus. Sie haben Vorrang vor geplanten Wochentagen.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <div>
              <p className="mb-2 text-xs font-medium text-muted">Farbe</p>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_PRESETS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => update('color', color)}
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                      form.color.toLowerCase() === color.toLowerCase() ? 'border-foreground' : 'border-transparent',
                    )}
                    style={{ backgroundColor: color }}
                    aria-label={`Farbe ${color}`}
                    aria-pressed={form.color.toLowerCase() === color.toLowerCase()}
                  >
                    {form.color.toLowerCase() === color.toLowerCase() ? <Check className="h-3.5 w-3.5 text-black/80" /> : null}
                  </button>
                ))}
              </div>
            </div>
            {habit ? (
              <div>
                <p className="mb-2 text-xs font-medium text-muted">Status</p>
                <label className="flex h-9 cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-card2 px-3 text-sm">
                  <Switch checked={form.active} onCheckedChange={(checked) => update('active', checked)} />
                  <span>{form.active ? 'Aktiv' : 'Inaktiv'}</span>
                </label>
              </div>
            ) : null}
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-muted">Symbol</p>
            <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-12">
              {HABIT_ICON_NAMES.map((iconName) => (
                <button
                  key={iconName}
                  type="button"
                  onClick={() => update('icon', iconName)}
                  aria-label={`Symbol ${iconName}`}
                  aria-pressed={form.icon === iconName}
                  className={cn(
                    'flex h-9 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                    form.icon === iconName
                      ? 'border-primary/45 bg-primary/15 text-primary'
                      : 'border-border bg-card text-muted hover:bg-hover hover:text-foreground',
                  )}
                >
                  <HabitIcon name={iconName} className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-border bg-card2/50 px-3.5 py-2.5 text-xs leading-relaxed text-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              {auto
                ? 'Der Fortschritt wird automatisch aus abgeschlossenen Lernsitzungen bzw. erfassten Aufgaben oder Karten berechnet. Du kannst eine Periode zusätzlich manuell bestätigen.'
                : 'Die Gewohnheit gilt für eine Periode als erfüllt, sobald du sie bestätigst. Eine erneute Bestätigung nimmt die manuelle Bestätigung zurück.'}
            </span>
          </div>

          {error ? (
            <p className="rounded-xl border border-danger/25 bg-danger/8 px-3.5 py-2.5 text-xs text-danger" role="alert">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
              Abbrechen
            </Button>
            <Button type="submit" loading={saving}>
              {habit ? 'Änderungen speichern' : 'Gewohnheit anlegen'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
