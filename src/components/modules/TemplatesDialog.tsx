import { useEffect, useMemo, useState } from 'react';
import { Check, Library, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { LoadingState } from '@/components/ui/empty-state';
import { api, extractErrorMessage } from '@/lib/api';
import { formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { ModuleIcon } from './ModuleIcon';
import { priorityLabel, type ImportTemplatesResponse, type ModuleTemplate, type Semester } from './types';

interface TemplatesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  semesters: Semester[];
  defaultSemesterId?: string | null;
  onImported: (result: ImportTemplatesResponse) => void | Promise<void>;
}

export function TemplatesDialog({ open, onOpenChange, semesters, defaultSemesterId, onImported }: TemplatesDialogProps) {
  const [templates, setTemplates] = useState<ModuleTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [semesterChoice, setSemesterChoice] = useState<string>('__new__');
  const [newSemesterName, setNewSemesterName] = useState('Aktuelles Semester');
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const activeSemesters = useMemo(() => semesters.filter((semester) => !semester.archived), [semesters]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setImporting(false);
    setLoading(true);
    setLoadError(null);
    let cancelled = false;
    api
      .get<{ templates: ModuleTemplate[] }>('/modules/templates')
      .then((res) => {
        if (cancelled) return;
        const list = res.templates ?? [];
        setTemplates(list);
        setSelected(new Set(list.map((template) => template.id)));
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(extractErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    const preferred = defaultSemesterId && activeSemesters.some((semester) => semester.id === defaultSemesterId) ? defaultSemesterId : '__new__';
    setSemesterChoice(preferred);
    setNewSemesterName('Aktuelles Semester');
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reloadKey]);

  const allSelected = templates.length > 0 && templates.every((template) => selected.has(template.id));
  const selectedTemplates = templates.filter((template) => selected.has(template.id));
  const selectedEcts = selectedTemplates.reduce((sum, template) => sum + template.ects, 0);
  const selectedTopics = selectedTemplates.reduce((sum, template) => sum + template.topics.length, 0);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(templates.map((template) => template.id)));
  };

  const handleImport = async () => {
    if (importing) return;
    if (selected.size === 0) {
      setError('Bitte wähle mindestens eine Vorlage aus.');
      return;
    }
    const targetIsNew = semesterChoice === '__new__';
    const targetName = newSemesterName.trim();
    if (targetIsNew && !targetName) {
      setError('Bitte gib einen Namen für das neue Semester ein.');
      return;
    }
    setImporting(true);
    setError(null);
    try {
      const payload = {
        names: selectedTemplates.map((template) => template.id),
        ...(targetIsNew ? { semesterName: targetName } : { semesterId: semesterChoice }),
      };
      const res = await api.post<ImportTemplatesResponse>('/modules/import-templates', payload);
      const message =
        res.skipped > 0
          ? `${res.imported} Module importiert, ${res.skipped} bereits vorhandene übersprungen.`
          : `${res.imported} ${res.imported === 1 ? 'Modul' : 'Module'} mit Themen angelegt.`;
      toast.success('Vorlagen importiert', message);
      await onImported(res);
      onOpenChange(false);
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error('Import fehlgeschlagen', message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="flex max-h-[90vh] flex-col overflow-hidden">
        <DialogHeader className="shrink-0">
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card2 text-primary">
              <Library className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <DialogTitle>Beispielmodule importieren</DialogTitle>
          </div>
          <DialogDescription>
            Wähle typische Informatik-Module aus. Passende Themen und Lernziele werden automatisch angelegt und können danach frei angepasst werden.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <LoadingState label="Vorlagen werden geladen …" className="py-10" />
        ) : loadError ? (
          <div className="space-y-3 py-3">
            <Alert tone="danger" title="Vorlagen konnten nicht geladen werden">{loadError}</Alert>
            <Button variant="secondary" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Erneut versuchen
            </Button>
          </div>
        ) : (
          <>
            <div className="mb-2.5 flex shrink-0 flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted">
                <span className="font-semibold text-foreground">{selected.size}</span> von {templates.length} Vorlagen ausgewählt
                {selected.size > 0 ? ` · ${selectedEcts} ECTS · ${selectedTopics} Themen` : ''}
              </p>
              <Button variant="outline" size="xs" onClick={toggleAll}>
                {allSelected ? 'Auswahl aufheben' : 'Alle auswählen'}
              </Button>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {templates.map((template) => {
                const checked = selected.has(template.id);
                return (
                  <label
                    key={template.id}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors',
                      checked ? 'border-primary/35 bg-primary/[0.06]' : 'border-border bg-card2/40 hover:bg-hover/40',
                    )}
                  >
                    <span className="relative mt-0.5 flex shrink-0 items-center justify-center">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(template.id)}
                        className="peer sr-only"
                      />
                      <span
                        className={cn(
                          'flex h-4.5 w-4.5 items-center justify-center rounded-[6px] border transition-colors',
                          checked ? 'border-primary bg-primary text-[var(--primary-foreground)]' : 'border-border bg-card',
                        )}
                        aria-hidden="true"
                      >
                        {checked ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                      </span>
                    </span>
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${template.color} 14%, transparent)`,
                        borderColor: `color-mix(in srgb, ${template.color} 30%, transparent)`,
                        color: template.color,
                      }}
                    >
                      <ModuleIcon name={template.icon} className="h-4.5 w-4.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-medium text-foreground">{template.name}</span>
                        <Badge variant="neutral">{template.ects} ECTS</Badge>
                        <Badge variant="neutral">Schwierigkeit {template.difficulty}/10</Badge>
                        <Badge variant="outline">Priorität {priorityLabel(template.priority)}</Badge>
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted">{template.description}</span>
                      <span className="mt-1.5 block text-[0.6875rem] text-muted/90">
                        {template.topics.length} Themen · Lernzeitziel {formatMinutes(template.targetMinutes)} ·{' '}
                        {template.topics.slice(0, 3).map((topic) => topic.name).join(', ')}
                        {template.topics.length > 3 ? ' …' : ''}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="mt-4 shrink-0 rounded-xl border border-border bg-card2/50 p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Zielsemester" htmlFor="template-semester">
                  <Select id="template-semester" value={semesterChoice} onChange={(event) => setSemesterChoice(event.target.value)}>
                    {activeSemesters.map((semester) => (
                      <option key={semester.id} value={semester.id}>
                        {semester.name}
                      </option>
                    ))}
                    <option value="__new__">Neues Semester anlegen</option>
                  </Select>
                </Field>
                {semesterChoice === '__new__' ? (
                  <Field
                    label="Name des neuen Semesters"
                    htmlFor="template-semester-name"
                    hint="Ein bestehendes, aktives Semester mit gleichem Namen wird wiederverwendet."
                  >
                    <Input
                      id="template-semester-name"
                      value={newSemesterName}
                      onChange={(event) => setNewSemesterName(event.target.value)}
                      maxLength={120}
                      placeholder="Aktuelles Semester"
                    />
                  </Field>
                ) : (
                  <div className="flex items-end pb-2 text-xs leading-relaxed text-muted">
                    Die Module werden dem ausgewählten Semester hinzugefügt. Bereits vorhandene Module mit gleichem Namen werden übersprungen.
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {error ? <Alert tone="danger" className="mt-3 shrink-0" title="Import nicht möglich">{error}</Alert> : null}

        <DialogFooter className="mt-4 shrink-0 border-t border-border/70 pt-4">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={importing}>
            Abbrechen
          </Button>
          <Button type="button" onClick={() => void handleImport()} disabled={importing || loading || Boolean(loadError) || selected.size === 0}>
            {importing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Library className="h-4 w-4" aria-hidden="true" />}
            {selected.size > 0 ? `${selected.size} ${selected.size === 1 ? 'Vorlage' : 'Vorlagen'} importieren` : 'Vorlagen importieren'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
