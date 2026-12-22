import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, Layers, Play, Plus, Repeat, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input, Label, Select, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { api, extractErrorMessage } from '@/lib/api';
import { fromDateTimeLocal, toDateTimeLocal } from '@/lib/format';
import { uid } from '@/lib/utils';
import { toast } from '@/stores/toast';
import {
  buildUnits,
  PRIORITY_META,
  PRIORITY_ORDER,
  RECURRENCE_LABELS,
  STATUS_META,
  TASK_STATUS_ORDER,
  type Task,
  type TaskModule,
  type TaskPriority,
  type TaskRecurrence,
  type TaskStatus,
  type TaskTopic,
} from './types';

interface DraftSubtask {
  key: string;
  id?: string;
  title: string;
  done: boolean;
  estimatedMinutes: number;
  originalTitle?: string;
  originalDone?: boolean;
  originalEstimatedMinutes?: number;
}

export interface TaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: Task | null;
  modules: TaskModule[];
  topics: TaskTopic[];
  initialStatus?: TaskStatus;
  initialDueDate?: string | null;
  onSaved: (mode: 'created' | 'updated') => void;
}

const UNIT_SIZES = [15, 25, 45, 60];

export function TaskDialog({
  open,
  onOpenChange,
  task,
  modules,
  topics,
  initialStatus = 'open',
  initialDueDate = null,
  onSaved,
}: TaskDialogProps) {
  const navigate = useNavigate();
  const titleRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [moduleId, setModuleId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [status, setStatus] = useState<TaskStatus>('open');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [notes, setNotes] = useState('');
  const [recurrence, setRecurrence] = useState<TaskRecurrence>('none');
  const [important, setImportant] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [subtasks, setSubtasks] = useState<DraftSubtask[]>([]);
  const [unitSize, setUnitSize] = useState('25');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setTagInput('');
    setSaving(false);
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setModuleId(task.moduleId ?? '');
      setTopicId(task.topicId ?? '');
      setPriority(task.priority);
      setDueDate(task.dueDate ? toDateTimeLocal(task.dueDate) : '');
      setEstimatedMinutes(task.estimatedMinutes > 0 ? String(task.estimatedMinutes) : '');
      setStatus(task.status);
      setTags(task.tags);
      setNotes(task.notes);
      setRecurrence(task.recurrence);
      setImportant(task.important);
      setUrgent(task.urgent);
      setSubtasks(
        task.subtasks.map((s) => ({
          key: s.id,
          id: s.id,
          title: s.title,
          done: s.done,
          estimatedMinutes: s.estimatedMinutes,
          originalTitle: s.title,
          originalDone: s.done,
          originalEstimatedMinutes: s.estimatedMinutes,
        })),
      );
    } else {
      setTitle('');
      setDescription('');
      setModuleId('');
      setTopicId('');
      setPriority('medium');
      setDueDate(initialDueDate ? toDateTimeLocal(initialDueDate) : '');
      setEstimatedMinutes('');
      setStatus(initialStatus);
      setTags([]);
      setNotes('');
      setRecurrence('none');
      setImportant(false);
      setUrgent(false);
      setSubtasks([]);
    }
    setUnitSize('25');
    const timer = window.setTimeout(() => titleRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [open, task, initialStatus, initialDueDate]);

  const moduleTopics = useMemo(
    () => topics.filter((t) => t.moduleId === moduleId),
    [topics, moduleId],
  );

  const addTag = (raw: string) => {
    const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) return;
    setTags((prev) => {
      const next = [...prev];
      for (const part of parts) {
        const tag = part.slice(0, 40);
        if (next.length >= 20) break;
        if (!next.some((t) => t.toLowerCase() === tag.toLowerCase())) next.push(tag);
      }
      return next;
    });
    setTagInput('');
  };

  const removeTag = (tag: string) => setTags((prev) => prev.filter((t) => t !== tag));

  const handleModuleChange = (value: string) => {
    setModuleId(value);
    if (topicId && !topics.some((t) => t.id === topicId && t.moduleId === value)) {
      setTopicId('');
    }
  };

  const addDraftSubtask = () => {
    setSubtasks((prev) => [...prev, { key: uid(), title: '', done: false, estimatedMinutes: 0 }]);
  };

  const updateDraftSubtask = (key: string, patch: Partial<DraftSubtask>) => {
    setSubtasks((prev) => prev.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  };

  const removeDraftSubtask = (key: string) => {
    setSubtasks((prev) => prev.filter((s) => s.key !== key));
  };

  const splitIntoLessions = () => {
    const est = Number(estimatedMinutes);
    if (!Number.isFinite(est) || est <= 0) {
      setError('Bitte gib zuerst eine geschätzte Bearbeitungszeit in Minuten an.');
      return;
    }
    const units = buildUnits(est, Number(unitSize), title);
    if (units.length === 0) return;
    setError(null);
    setSubtasks((prev) => [
      ...prev,
      ...units.map((u) => ({ key: uid(), title: u.title, done: false, estimatedMinutes: u.estimatedMinutes })),
    ]);
  };

  const startTimer = () => {
    if (!task) return;
    onOpenChange(false);
    navigate(`/fokus?taskId=${encodeURIComponent(task.id)}&moduleId=${encodeURIComponent(moduleId || task.moduleId || '')}&start=1`);
  };

  const handleSubmit = async () => {
    if (saving) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Bitte gib einen Titel für die Aufgabe ein.');
      titleRef.current?.focus();
      return;
    }
    if (subtasks.some((s) => !s.title.trim())) {
      setError('Bitte gib allen Unteraufgaben einen Titel oder entferne sie.');
      return;
    }
    const est = Number(estimatedMinutes);
    if (estimatedMinutes !== '' && (!Number.isFinite(est) || est < 0)) {
      setError('Die geschätzte Bearbeitungszeit muss eine Zahl größer oder gleich 0 sein.');
      return;
    }
    const finalTags = tagInput.trim() ? Array.from(new Set([...tags, ...tagInput.split(',').map((t) => t.trim()).filter(Boolean)])) : tags;

    setSaving(true);
    setError(null);
    const payload = {
      title: cleanTitle,
      description,
      moduleId: moduleId || null,
      topicId: topicId || null,
      priority,
      dueDate: dueDate ? fromDateTimeLocal(dueDate) : null,
      estimatedMinutes: Math.max(0, Math.round(est || 0)),
      status,
      tags: finalTags,
      notes,
      recurrence,
      important,
      urgent,
    };

    let saved: Task;
    try {
      if (task) {
        const res = await api.patch<{ task: Task }>(`/tasks/${task.id}`, payload);
        saved = res.task;
      } else {
        const res = await api.post<{ task: Task }>('/tasks', payload);
        saved = res.task;
      }
    } catch (err) {
      setError(extractErrorMessage(err));
      setSaving(false);
      return;
    }

    try {
      const original = task?.subtasks ?? [];
      for (const orig of original) {
        if (!subtasks.some((s) => s.id === orig.id)) {
          await api.delete(`/tasks/subtasks/${orig.id}`);
        }
      }
      for (const draft of subtasks) {
        const data = {
          title: draft.title.trim(),
          done: draft.done,
          estimatedMinutes: Math.max(0, Math.round(Number(draft.estimatedMinutes) || 0)),
        };
        if (draft.id) {
          const changed =
            draft.originalTitle !== data.title ||
            draft.originalDone !== data.done ||
            draft.originalEstimatedMinutes !== data.estimatedMinutes;
          if (changed) await api.patch(`/tasks/subtasks/${draft.id}`, data);
        } else {
          await api.post(`/tasks/${saved.id}/subtasks`, data);
        }
      }
    } catch (err) {
      toast.error('Unteraufgaben konnten nicht vollständig gespeichert werden.', extractErrorMessage(err));
    }

    setSaving(false);
    onSaved(task ? 'updated' : 'created');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!saving ? onOpenChange(next) : undefined)}>
      <DialogContent size="lg" className="p-0">
        <div className="border-b border-border px-5 pb-4 pt-5">
          <DialogHeader className="mb-0">
            <DialogTitle>{task ? 'Aufgabe bearbeiten' : 'Neue Aufgabe'}</DialogTitle>
            <DialogDescription>
              {task
                ? 'Passe Details, Unteraufgaben, Priorität und Wiederholung an.'
                : 'Erfasse eine Lernaufgabe und plane sie direkt ein.'}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="space-y-4 px-5 py-4">
          {error ? (
            <div className="rounded-xl border border-danger/30 bg-danger/8 px-3 py-2.5 text-sm text-danger" role="alert">
              {error}
            </div>
          ) : null}

          <Field label="Titel *" htmlFor="task-title">
            <Input
              id="task-title"
              ref={titleRef}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="z. B. Übungsblatt 4 – Eigenwerte berechnen"
              maxLength={300}
              aria-invalid={Boolean(error && !title.trim())}
            />
          </Field>

          <Field label="Beschreibung" htmlFor="task-description">
            <Textarea
              id="task-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Worum geht es? Welche Kapitel oder Aufgabenteile sind wichtig?"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Studienfach">
              <Select value={moduleId} onChange={(e) => handleModuleChange(e.target.value)} aria-label="Studienfach">
                <option value="">Kein Fach</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Unterthema (optional)"
              hint={!moduleId ? 'Wähle zuerst ein Studienfach.' : moduleTopics.length === 0 ? 'Für dieses Fach sind noch keine Themen angelegt.' : undefined}
            >
              <Select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                disabled={!moduleId || moduleTopics.length === 0}
                aria-label="Unterthema"
              >
                <option value="">Kein Unterthema</option>
                {moduleTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Priorität">
              <Select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)} aria-label="Priorität">
                {PRIORITY_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_META[p].label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Fälligkeit">
              <Input
                type="datetime-local"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                aria-label="Fälligkeitsdatum"
              />
            </Field>
            <Field label="Geschätzte Zeit (Min.)" htmlFor="task-estimate">
              <Input
                id="task-estimate"
                type="number"
                min={0}
                step={5}
                inputMode="numeric"
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="z. B. 90"
              />
            </Field>
            <Field label="Status">
              <Select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)} aria-label="Status">
                {TASK_STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card2/60 p-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              In Lerneinheiten aufteilen
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Select
                value={unitSize}
                onChange={(e) => setUnitSize(e.target.value)}
                wrapperClassName="w-[130px]"
                aria-label="Größe einer Lerneinheit"
              >
                {UNIT_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size} Min. pro Einheit
                  </option>
                ))}
              </Select>
              <Button variant="secondary" size="sm" onClick={splitIntoLessions} disabled={!estimatedMinutes || Number(estimatedMinutes) <= 0}>
                Aufteilen
              </Button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tags" hint="Mit Enter oder Komma hinzufügen.">
              <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card2 px-2 py-1.5 focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-[var(--ring)]">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-xs text-primary"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      className="rounded-full p-0.5 hover:bg-primary/20"
                      aria-label={`Tag ${tag} entfernen`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <input
                  value={tagInput}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value.includes(',')) addTag(value);
                    else setTagInput(value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      addTag(tagInput);
                    } else if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
                      removeTag(tags[tags.length - 1]);
                    }
                  }}
                  onBlur={() => {
                    if (tagInput.trim()) addTag(tagInput);
                  }}
                  placeholder={tags.length === 0 ? 'z. B. Klausur, Beweise' : ''}
                  className="min-w-[90px] flex-1 bg-transparent px-1 py-0.5 text-sm outline-none placeholder:text-muted/65"
                  aria-label="Tag eingeben"
                />
              </div>
            </Field>
            <Field label="Wiederholung">
              <Select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as TaskRecurrence)}
                aria-label="Wiederholung"
              >
                {(Object.keys(RECURRENCE_LABELS) as TaskRecurrence[]).map((r) => (
                  <option key={r} value={r}>
                    {RECURRENCE_LABELS[r]}
                  </option>
                ))}
              </Select>
              {recurrence !== 'none' ? (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
                  <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                  Beim Erledigen wird automatisch die nächste Aufgabe angelegt.
                </p>
              ) : null}
            </Field>
          </div>

          <div className="grid gap-3 rounded-xl border border-border bg-card2/50 p-3.5 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-foreground">Wichtig</p>
                <p className="text-xs text-muted">Trägt wesentlich zum Lernerfolg bei.</p>
              </div>
              <Switch checked={important} onCheckedChange={setImportant} aria-label="Wichtig" />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-foreground">Dringend</p>
                <p className="text-xs text-muted">Hat eine nahe Frist oder blockiert anderes.</p>
              </div>
              <Switch checked={urgent} onCheckedChange={setUrgent} aria-label="Dringend" />
            </div>
          </div>

          <Field label="Notizen" htmlFor="task-notes">
            <Textarea
              id="task-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Lösungsweg, offene Fragen, Hinweise zur Bearbeitung …"
            />
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <Label className="mb-0">Unteraufgaben</Label>
                <p className="text-xs text-muted">
                  {subtasks.length > 0
                    ? `${subtasks.filter((s) => s.done).length} von ${subtasks.length} erledigt`
                    : 'Teile die Aufgabe in kleinere Schritte auf.'}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={addDraftSubtask}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Unteraufgabe
              </Button>
            </div>
            {subtasks.length > 0 ? (
              <ul className="space-y-2">
                {subtasks.map((subtask, index) => (
                  <li key={subtask.key} className="flex items-center gap-2 rounded-xl border border-border bg-card2/60 px-2.5 py-2">
                    <Checkbox
                      checked={subtask.done}
                      onCheckedChange={(checked) => updateDraftSubtask(subtask.key, { done: checked === true })}
                      aria-label={`Unteraufgabe ${index + 1} erledigt`}
                    />
                    <Input
                      value={subtask.title}
                      onChange={(e) => updateDraftSubtask(subtask.key, { title: e.target.value })}
                      placeholder="Titel der Unteraufgabe"
                      className="h-8 flex-1 bg-card text-sm"
                      aria-label={`Titel der Unteraufgabe ${index + 1}`}
                    />
                    <div className="flex w-[92px] shrink-0 items-center gap-1">
                      <Input
                        type="number"
                        min={0}
                        step={5}
                        value={subtask.estimatedMinutes > 0 ? subtask.estimatedMinutes : ''}
                        onChange={(e) =>
                          updateDraftSubtask(subtask.key, {
                            estimatedMinutes: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="h-8 bg-card px-2 text-right text-xs"
                        placeholder="Min."
                        aria-label={`Geschätzte Minuten der Unteraufgabe ${index + 1}`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeDraftSubtask(subtask.key)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                      aria-label={`Unteraufgabe ${index + 1} entfernen`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <button
                type="button"
                onClick={addDraftSubtask}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border px-3 py-3 text-xs text-muted transition-colors hover:border-primary/40 hover:bg-hover/40 hover:text-foreground"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Erste Unteraufgabe hinzufügen
              </button>
            )}
          </div>
        </div>

        <DialogFooter className="sticky bottom-0 justify-between border-t border-border bg-card px-5 py-3.5">
          <div className="flex items-center gap-2">
            {task ? (
              <Button variant="subtle" size="sm" onClick={startTimer}>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Timer starten
              </Button>
            ) : null}
            {task?.dueDate ? (
              <span className="hidden items-center gap-1.5 text-xs text-muted sm:inline-flex">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                Wiederholung: {RECURRENCE_LABELS[task.recurrence]}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
              Abbrechen
            </Button>
            <Button onClick={() => void handleSubmit()} loading={saving}>
              {task ? 'Änderungen speichern' : 'Aufgabe erstellen'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
