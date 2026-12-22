import { useEffect, useState } from 'react';
import { CalendarRange, FolderPlus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Alert } from '@/components/ui/alert';
import { api, extractErrorMessage } from '@/lib/api';
import { addDays, dateKey } from '@/lib/format';
import { toast } from '@/stores/toast';
import type { Semester } from './types';

interface SemesterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  semester: Semester | null;
  onSaved: (semester: Semester) => void | Promise<void>;
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getDate();
  result.setMonth(result.getMonth() + months);
  if (result.getDate() < day) result.setDate(0);
  return result;
}

function defaultsForNew(): { name: string; start_date: string; end_date: string; exam_start: string; exam_end: string; archived: boolean } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = addMonths(today, 6);
  const examStart = addDays(end, -21);
  return {
    name: '',
    start_date: dateKey(today),
    end_date: dateKey(end),
    exam_start: dateKey(examStart),
    exam_end: dateKey(end),
    archived: false,
  };
}

export function SemesterDialog({ open, onOpenChange, semester, onSaved }: SemesterDialogProps) {
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [examStart, setExamStart] = useState('');
  const [examEnd, setExamEnd] = useState('');
  const [archived, setArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (semester) {
      setName(semester.name);
      setStartDate(semester.start_date ?? '');
      setEndDate(semester.end_date ?? '');
      setExamStart(semester.exam_start ?? '');
      setExamEnd(semester.exam_end ?? '');
      setArchived(Boolean(semester.archived));
    } else {
      const defaults = defaultsForNew();
      setName(defaults.name);
      setStartDate(defaults.start_date);
      setEndDate(defaults.end_date);
      setExamStart(defaults.exam_start);
      setExamEnd(defaults.exam_end);
      setArchived(defaults.archived);
    }
  }, [open, semester]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Bitte gib einen Namen für das Semester ein.');
      return;
    }
    if (!startDate || !endDate) {
      setError('Start- und Enddatum sind erforderlich.');
      return;
    }
    if (startDate > endDate) {
      setError('Das Startdatum muss vor oder am Enddatum liegen.');
      return;
    }
    if (examStart && examEnd && examStart > examEnd) {
      setError('Der Beginn des Prüfungszeitraums muss vor oder am Ende liegen.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: trimmed,
        startDate,
        endDate,
        examStart: examStart || null,
        examEnd: examEnd || null,
        archived,
      };
      const res = semester
        ? await api.patch<{ semester: Semester }>(`/semesters/${semester.id}`, payload)
        : await api.post<{ semester: Semester }>('/semesters', payload);
      toast.success(semester ? 'Semester aktualisiert' : 'Semester angelegt', trimmed);
      await onSaved(res.semester);
      onOpenChange(false);
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error('Semester konnte nicht gespeichert werden', message);
    } finally {
      setSaving(false);
    }
  };

  const durationLabel = (() => {
    if (!startDate || !endDate || startDate > endDate) return null;
    const from = new Date(`${startDate}T00:00:00`);
    const to = new Date(`${endDate}T00:00:00`);
    const days = Math.round((to.getTime() - from.getTime()) / 86400000) + 1;
    if (!Number.isFinite(days) || days <= 0) return null;
    const weeks = Math.round((days / 7) * 10) / 10;
    return `${days} Tage · etwa ${weeks.toLocaleString('de-DE')} Wochen`;
  })();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card2 text-primary">
              {semester ? <CalendarRange className="h-4.5 w-4.5" aria-hidden="true" /> : <FolderPlus className="h-4.5 w-4.5" aria-hidden="true" />}
            </span>
            <DialogTitle>{semester ? 'Semester bearbeiten' : 'Neues Semester'}</DialogTitle>
          </div>
          <DialogDescription>
            Lege Zeitraum und Prüfungsphase fest. Module werden dem Semester zugeordnet und bleiben beim Archivieren vollständig erhalten.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {error ? <Alert tone="danger" title="Eingabe prüfen">{error}</Alert> : null}

          <Field label="Name des Semesters" htmlFor="semester-name">
            <Input
              id="semester-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="z. B. Wintersemester 2026/27"
              maxLength={120}
              autoFocus
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Startdatum" htmlFor="semester-start">
              <Input id="semester-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
            </Field>
            <Field label="Enddatum" htmlFor="semester-end">
              <Input id="semester-end" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
            </Field>
          </div>
          {durationLabel ? <p className="-mt-1.5 text-xs text-muted">{durationLabel}</p> : null}

          <div className="rounded-xl border border-border bg-card2/60 p-3.5">
            <p className="mb-3 text-xs font-medium text-foreground">Prüfungszeitraum <span className="font-normal text-muted">(optional)</span></p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Beginn" htmlFor="semester-exam-start">
                <Input id="semester-exam-start" type="date" value={examStart} onChange={(event) => setExamStart(event.target.value)} />
              </Field>
              <Field label="Ende" htmlFor="semester-exam-end">
                <Input id="semester-exam-end" type="date" value={examEnd} onChange={(event) => setExamEnd(event.target.value)} />
              </Field>
            </div>
            {(examStart || examEnd) && (
              <button
                type="button"
                onClick={() => {
                  setExamStart('');
                  setExamEnd('');
                }}
                className="mt-2 text-xs font-medium text-primary hover:underline"
              >
                Prüfungszeitraum entfernen
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card2/60 p-3.5">
            <div>
              <p className="text-sm font-medium text-foreground">Semester archivieren</p>
              <p className="mt-0.5 text-xs text-muted">
                Archivierte Semester bleiben mit allen Statistiken erhalten und werden in der Auswahl unter „Archiv“ geführt.
              </p>
            </div>
            <Switch checked={archived} onCheckedChange={setArchived} aria-label="Semester archivieren" />
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {semester ? 'Änderungen speichern' : 'Semester anlegen'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
