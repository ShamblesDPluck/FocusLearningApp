import { useEffect, useState } from 'react';
import { BookOpen, Check, Loader2, Palette, Shapes } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Alert } from '@/components/ui/alert';
import { api, extractErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { ModuleIcon } from './ModuleIcon';
import {
  MODULE_COLORS,
  MODULE_ICON_KEYS,
  PRIORITY_LABELS,
  type ModuleRow,
  type Semester,
} from './types';

interface ModuleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  module: ModuleRow | null;
  semesters: Semester[];
  defaultSemesterId?: string | null;
  onSaved: (module: ModuleRow) => void | Promise<void>;
}

export function ModuleDialog({ open, onOpenChange, module, semesters, defaultSemesterId, onSaved }: ModuleDialogProps) {
  const [name, setName] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [color, setColor] = useState<string>(MODULE_COLORS[0]);
  const [icon, setIcon] = useState('BookOpen');
  const [description, setDescription] = useState('');
  const [ects, setEcts] = useState('0');
  const [difficulty, setDifficulty] = useState(5);
  const [priority, setPriority] = useState(3);
  const [targetHours, setTargetHours] = useState('0');
  const [knowledge, setKnowledge] = useState(0);
  const [archived, setArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    if (module) {
      setName(module.name);
      setSemesterId(module.semester_id ?? '');
      setColor(module.color || MODULE_COLORS[0]);
      setIcon(module.icon || 'BookOpen');
      setDescription(module.description ?? '');
      setEcts(String(module.ects ?? 0));
      setDifficulty(module.difficulty ?? 5);
      setPriority(module.priority ?? 3);
      setTargetHours(String(Math.round(((module.target_minutes ?? 0) / 60) * 100) / 100));
      setKnowledge(module.knowledge ?? 0);
      setArchived(Boolean(module.archived));
    } else {
      setName('');
      const available = semesters.filter((semester) => !semester.archived);
      const preferred = defaultSemesterId && available.some((semester) => semester.id === defaultSemesterId) ? defaultSemesterId : '';
      setSemesterId(preferred || (available[0]?.id ?? ''));
      setColor(MODULE_COLORS[0]);
      setIcon('BookOpen');
      setDescription('');
      setEcts('0');
      setDifficulty(5);
      setPriority(3);
      setTargetHours('0');
      setKnowledge(0);
      setArchived(false);
    }
  }, [open, module, semesters, defaultSemesterId]);

  const iconOptions = MODULE_ICON_KEYS.includes(icon) ? MODULE_ICON_KEYS : [icon, ...MODULE_ICON_KEYS];
  const colorOptions = MODULE_COLORS.some((option) => option.toLowerCase() === color.toLowerCase())
    ? MODULE_COLORS
    : [color, ...MODULE_COLORS];
  const targetMinutesPreview = Math.round((Number(targetHours) || 0) * 60);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Bitte gib einen Namen für das Modul ein.');
      return;
    }
    const ectsNumber = Number(ects);
    if (!Number.isFinite(ectsNumber) || ectsNumber < 0 || ectsNumber > 60) {
      setError('ECTS müssen zwischen 0 und 60 liegen.');
      return;
    }
    const hoursNumber = Number(targetHours);
    if (!Number.isFinite(hoursNumber) || hoursNumber < 0 || hoursNumber > 10000) {
      setError('Das Lernzeitziel muss zwischen 0 und 10.000 Stunden liegen.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: trimmed,
        semesterId: semesterId || null,
        color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#818CF8',
        icon: icon || 'BookOpen',
        description: description.trim(),
        ects: Math.round(ectsNumber * 2) / 2,
        difficulty: Math.min(10, Math.max(1, Math.round(Number(difficulty) || 5))),
        priority: Math.min(5, Math.max(1, Math.round(Number(priority) || 3))),
        targetMinutes: Math.round(hoursNumber * 60),
        knowledge: Math.min(100, Math.max(0, Math.round(Number(knowledge) || 0))),
        archived,
      };
      const res = module
        ? await api.patch<{ module: ModuleRow }>(`/modules/${module.id}`, payload)
        : await api.post<{ module: ModuleRow }>('/modules', payload);
      toast.success(module ? 'Modul aktualisiert' : 'Modul angelegt', trimmed);
      await onSaved(res.module);
      onOpenChange(false);
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error('Modul konnte nicht gespeichert werden', message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`,
                borderColor: `color-mix(in srgb, ${color} 35%, transparent)`,
                color,
              }}
            >
              <ModuleIcon name={icon} className="h-4.5 w-4.5" />
            </span>
            <DialogTitle>{module ? 'Modul bearbeiten' : 'Neues Studienmodul'}</DialogTitle>
          </div>
          <DialogDescription>
            Lege Fach, Umfang und Lernziele fest. Farbe und Symbol helfen dir, das Modul im gesamten Dashboard wiederzuerkennen.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {error ? <Alert tone="danger" title="Eingabe prüfen">{error}</Alert> : null}

          <div className="grid gap-4 sm:grid-cols-[1fr_240px]">
            <Field label="Modulname" htmlFor="module-name">
              <Input
                id="module-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="z. B. Datenbanksysteme"
                maxLength={140}
                autoFocus
              />
            </Field>
            <Field label="Semester" htmlFor="module-semester">
              <Select id="module-semester" value={semesterId} onChange={(event) => setSemesterId(event.target.value)}>
                <option value="">Kein Semester</option>
                {semesters
                  .filter((semester) => !semester.archived || semester.id === module?.semester_id)
                  .map((semester) => (
                    <option key={semester.id} value={semester.id}>
                      {semester.name}
                      {semester.archived ? ' (Archiv)' : ''}
                    </option>
                  ))}
              </Select>
            </Field>
          </div>

          <Field label="Beschreibung" htmlFor="module-description" hint="Kurze Notiz zu Inhalten und Zielen des Moduls.">
            <Textarea
              id="module-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              maxLength={4000}
              placeholder="Worum geht es in diesem Modul?"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="ECTS-Punkte" htmlFor="module-ects">
              <Input
                id="module-ects"
                type="number"
                min={0}
                max={60}
                step={0.5}
                value={ects}
                onChange={(event) => setEcts(event.target.value)}
              />
            </Field>
            <Field label="Priorität" htmlFor="module-priority">
              <Select id="module-priority" value={String(priority)} onChange={(event) => setPriority(Number(event.target.value))}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <option key={value} value={value}>
                    {PRIORITY_LABELS[value]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Lernzeitziel (Stunden)" htmlFor="module-target" hint={targetMinutesPreview > 0 ? `${targetMinutesPreview} Minuten` : '0 = kein Ziel'}>
              <Input
                id="module-target"
                type="number"
                min={0}
                max={10000}
                step={0.5}
                value={targetHours}
                onChange={(event) => setTargetHours(event.target.value)}
              />
            </Field>
          </div>

          <div className="grid gap-4 rounded-xl border border-border bg-card2/50 p-3.5 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="module-difficulty" className="text-xs font-medium text-muted">
                  Schwierigkeit
                </label>
                <span className="rounded-md bg-card px-1.5 py-0.5 text-xs font-semibold tabular-nums text-foreground">
                  {difficulty}/10
                </span>
              </div>
              <input
                id="module-difficulty"
                type="range"
                min={1}
                max={10}
                step={1}
                value={difficulty}
                onChange={(event) => setDifficulty(Number(event.target.value))}
                className="w-full accent-[var(--primary)]"
              />
              <div className="mt-1 flex justify-between text-[0.65rem] text-muted">
                <span>Leicht</span>
                <span>Sehr anspruchsvoll</span>
              </div>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="module-knowledge" className="text-xs font-medium text-muted">
                  Aktueller Wissensstand
                </label>
                <span className="rounded-md bg-card px-1.5 py-0.5 text-xs font-semibold tabular-nums text-foreground">
                  {knowledge} %
                </span>
              </div>
              <input
                id="module-knowledge"
                type="range"
                min={0}
                max={100}
                step={5}
                value={knowledge}
                onChange={(event) => setKnowledge(Number(event.target.value))}
                className="w-full accent-[var(--primary)]"
              />
              <div className="mt-1 flex justify-between text-[0.65rem] text-muted">
                <span>Am Anfang</span>
                <span>Sicher</span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-border bg-card2/50 p-3.5">
              <div className="mb-2.5 flex items-center gap-2">
                <Palette className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <p className="text-xs font-medium text-foreground">Farbe</p>
                <span className="ml-auto font-mono text-[0.6875rem] text-muted">{color.toUpperCase()}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {colorOptions.map((option) => {
                  const selected = option.toLowerCase() === color.toLowerCase();
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setColor(option)}
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--card2)]',
                        selected && 'ring-2 ring-foreground/70 ring-offset-2 ring-offset-[var(--card2)]',
                      )}
                      style={{ backgroundColor: option }}
                      aria-label={`Farbe ${option}`}
                      aria-pressed={selected}
                    >
                      {selected ? <Check className="h-3.5 w-3.5 text-[#0B0D12]" strokeWidth={3} aria-hidden="true" /> : null}
                    </button>
                  );
                })}
                <label
                  className="relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-border bg-card text-muted hover:border-primary"
                  title="Eigene Farbe wählen"
                >
                  <span className="text-sm leading-none">+</span>
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : '#818CF8'}
                    onChange={(event) => setColor(event.target.value)}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    aria-label="Eigene Farbe wählen"
                  />
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card2/50 p-3.5">
              <div className="mb-2.5 flex items-center gap-2">
                <Shapes className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <p className="text-xs font-medium text-foreground">Symbol</p>
                <span className="ml-auto truncate pl-2 text-[0.6875rem] text-muted">{icon}</span>
              </div>
              <div className="grid grid-cols-8 gap-1.5">
                {iconOptions.map((option) => {
                  const selected = option === icon;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setIcon(option)}
                      className={cn(
                        'flex h-8 w-8 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                        selected ? 'border-transparent bg-card text-foreground shadow-sm ring-2 ring-[var(--primary)]' : 'border-border bg-card text-muted hover:bg-hover hover:text-foreground',
                      )}
                      style={selected ? { color, backgroundColor: `color-mix(in srgb, ${color} 14%, var(--card))` } : undefined}
                      aria-label={`Symbol ${option}`}
                      aria-pressed={selected}
                      title={option}
                    >
                      <ModuleIcon name={option} className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card2/50 p-3.5">
            <div>
              <p className="text-sm font-medium text-foreground">Modul archivieren</p>
              <p className="mt-0.5 text-xs text-muted">
                Archivierte Module verschwinden aus der aktiven Liste, ihre Lernzeit und Statistiken bleiben aber erhalten.
              </p>
            </div>
            <Switch checked={archived} onCheckedChange={setArchived} aria-label="Modul archivieren" />
          </div>

          <DialogFooter>
            {module && iconOptions.length > 0 ? (
              <span className="mr-auto hidden items-center gap-2 text-xs text-muted sm:flex">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Änderungen werden sofort in allen Auswertungen berücksichtigt.
              </span>
            ) : null}
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {module ? 'Änderungen speichern' : 'Modul anlegen'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
