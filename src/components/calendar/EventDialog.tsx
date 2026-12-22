import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Pin,
  Repeat2,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input, Label, Select, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { api, extractErrorMessage } from '@/lib/api';
import { toast } from '@/stores/toast';
import { formatMinutes, toDateInput, toDateTimeLocal } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CalendarRecurrence, DisplayItem, ModuleOption } from './types';
import {
  COLOR_PRESETS,
  DISPLAY_TYPE_META,
  EVENT_TYPE_OPTIONS,
  RECURRENCE_OPTIONS,
  combineDateAndMinutes,
  dayKeyOf,
  formatLongDay,
  formatShortDate,
  formatTimeRange,
  parseDayKey,
  startOfLocalDay,
} from './utils';

interface EventDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: DisplayItem | null;
  defaultStart: Date | null;
  defaultEnd?: Date | null;
  modules: ModuleOption[];
  onSaved: () => void;
}

const WEEKDAY_CHIPS: { value: number; label: string }[] = [
  { value: 1, label: 'Mo' },
  { value: 2, label: 'Di' },
  { value: 3, label: 'Mi' },
  { value: 4, label: 'Do' },
  { value: 5, label: 'Fr' },
  { value: 6, label: 'Sa' },
  { value: 7, label: 'So' },
];

export function EventDialog({ open, onOpenChange, initial, defaultStart, defaultEnd, modules, onSaved }: EventDialogProps) {
  const navigate = useNavigate();
  const readOnly = Boolean(initial && !initial.editable);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [startValue, setStartValue] = useState('');
  const [endValue, setEndValue] = useState('');
  const [type, setType] = useState<DisplayItem['baseType']>('study');
  const [moduleId, setModuleId] = useState('');
  const [recurrence, setRecurrence] = useState<CalendarRecurrence>('none');
  const [recurrenceUntil, setRecurrenceUntil] = useState('');
  const [recurrenceDays, setRecurrenceDays] = useState<number[]>([]);
  const [fixed, setFixed] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [color, setColor] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSaving(false);
    setDeleteArmed(false);
    setDeleting(false);
    if (readOnly) return;

    const start = initial?.occurrence
      ? new Date(initial.occurrence.originalStartAt)
      : initial
        ? new Date(initial.startAt)
        : defaultStart ?? combineDateAndMinutes(new Date(), 9 * 60);
    const end = initial?.occurrence
      ? new Date(initial.occurrence.originalEndAt)
      : initial
        ? new Date(initial.endAt)
        : defaultEnd ?? new Date(start.getTime() + 60 * 60_000);
    const isAllDay = initial?.allDay ?? false;

    setTitle(initial?.title ?? '');
    setDescription(initial?.description ?? '');
    setAllDay(isAllDay);
    if (isAllDay) {
      const startKey = dayKeyOf(start);
      const endMinus = end.getTime() > start.getTime() ? new Date(end.getTime() - 60_000) : end;
      let endKey = dayKeyOf(endMinus);
      if (endKey < startKey) endKey = startKey;
      setStartValue(startKey);
      setEndValue(endKey);
    } else {
      // Falls ein ehemals ganztägiger Termin auf "nicht ganztägig" wechselt, Standardzeiten nutzen.
      const safeStart = start.getHours() === 0 && start.getMinutes() === 0 && initial?.allDay ? combineDateAndMinutes(start, 9 * 60) : start;
      const safeEnd = end.getTime() <= safeStart.getTime() ? new Date(safeStart.getTime() + 60 * 60_000) : end;
      setStartValue(toDateTimeLocal(safeStart));
      setEndValue(toDateTimeLocal(safeEnd));
    }
    setType(initial?.baseType ?? 'study');
    setModuleId(initial?.moduleId ?? '');
    setRecurrence(initial?.recurrence ?? 'none');
    setRecurrenceUntil(
      initial?.occurrence?.recurrenceUntil
        ? /^\d{4}-\d{2}-\d{2}$/.test(initial.occurrence.recurrenceUntil)
          ? initial.occurrence.recurrenceUntil
          : toDateInput(initial.occurrence.recurrenceUntil)
        : '',
    );
    setRecurrenceDays(initial?.occurrence?.recurrenceConfig?.days ?? []);
    setFixed(initial?.fixed ?? false);
    setCompleted(initial?.completed ?? false);
    setColor(initial?.occurrence?.color ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial, defaultStart, defaultEnd]);

  const handleAllDayToggle = (checked: boolean) => {
    setAllDay(checked);
    if (checked) {
      const s = startValue ? new Date(startValue) : new Date();
      const e = endValue ? new Date(endValue) : new Date(s.getTime() + 60 * 60_000);
      const sKey = toDateInput(s);
      let eKey = toDateInput(new Date(e.getTime() - 60_000));
      if (eKey < sKey) eKey = sKey;
      setStartValue(sKey);
      setEndValue(eKey);
    } else {
      const day = startValue && /^\d{4}-\d{2}-\d{2}$/.test(startValue) ? parseDayKey(startValue) : new Date();
      const s = combineDateAndMinutes(day, 9 * 60);
      setStartValue(toDateTimeLocal(s));
      setEndValue(toDateTimeLocal(new Date(s.getTime() + 60 * 60_000)));
    }
  };

  const handleStartChange = (value: string) => {
    setStartValue(value);
    if (!allDay && value) {
      const start = new Date(value);
      const end = endValue ? new Date(endValue) : null;
      if (Number.isFinite(start.getTime()) && (!end || !Number.isFinite(end.getTime()) || end.getTime() <= start.getTime())) {
        setEndValue(toDateTimeLocal(new Date(start.getTime() + 60 * 60_000)));
      }
    }
  };

  const toggleRecurrenceDay = (day: number) => {
    setRecurrenceDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)));
  };

  const handleSubmit = async () => {
    if (saving) return;
    setError('');
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Bitte gib einen Titel für den Termin ein.');
      return;
    }
    let startIso = '';
    let endIso = '';
    if (allDay) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startValue) || !/^\d{4}-\d{2}-\d{2}$/.test(endValue)) {
        setError('Bitte wähle ein gültiges Start- und Enddatum.');
        return;
      }
      if (endValue < startValue) {
        setError('Das Enddatum darf nicht vor dem Startdatum liegen.');
        return;
      }
      const s = parseDayKey(startValue);
      const e = parseDayKey(endValue);
      startIso = startOfLocalDay(s).toISOString();
      endIso = new Date(e.getFullYear(), e.getMonth(), e.getDate() + 1, 0, 0, 0, 0).toISOString();
    } else {
      const s = new Date(startValue);
      const e = new Date(endValue);
      if (!startValue || !endValue || Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) {
        setError('Bitte gib Beginn und Ende gültig an.');
        return;
      }
      if (e.getTime() <= s.getTime()) {
        setError('Das Ende muss nach dem Beginn liegen.');
        return;
      }
      startIso = s.toISOString();
      endIso = e.toISOString();
    }
    if (recurrence !== 'none' && recurrenceUntil) {
      if (recurrenceUntil < dayKeyOf(new Date(startIso))) {
        setError('„Wiederholung bis“ darf nicht vor dem ersten Termin liegen.');
        return;
      }
    }
    const payload = {
      title: cleanTitle,
      description: description.trim(),
      startAt: startIso,
      endAt: endIso,
      allDay,
      type,
      moduleId: moduleId || null,
      recurrence,
      recurrenceUntil: recurrence === 'none' || !recurrenceUntil ? null : recurrenceUntil,
      recurrenceConfig: recurrence === 'weekly' && recurrenceDays.length > 0 ? { days: recurrenceDays } : {},
      fixed,
      completed,
      color,
    };
    setSaving(true);
    try {
      if (initial && initial.kind === 'event') {
        await api.patch(`/calendar/events/${initial.refId}`, payload);
        toast.success('Termin gespeichert');
      } else {
        await api.post('/calendar/events', payload);
        toast.success('Termin erstellt');
      }
      onOpenChange(false);
      onSaved();
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error('Termin konnte nicht gespeichert werden', message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initial || deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/calendar/events/${initial.refId}`);
      toast.success('Termin gelöscht');
      onOpenChange(false);
      onSaved();
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error('Termin konnte nicht gelöscht werden', message);
    } finally {
      setDeleting(false);
      setDeleteArmed(false);
    }
  };

  if (readOnly && initial) {
    const meta = DISPLAY_TYPE_META[initial.type];
    const Icon = meta.icon;
    const start = new Date(initial.startMs);
    const end = new Date(initial.endMs);
    const isExam = initial.kind === 'exam';
    const isDeadline = initial.kind === 'deadline';
    const isSession = initial.kind === 'session';
    const when = initial.allDay
      ? `${formatLongDay(start)} · ganztägig`
      : `${formatLongDay(start)} · ${formatTimeRange(initial.startMs, initial.endMs)}`;
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent size="md">
          <DialogHeader>
            <div className="mb-1 flex items-start gap-3">
              <span
                className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  color: initial.color,
                  borderColor: `${initial.color}55`,
                  backgroundColor: `${initial.color}1f`,
                }}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <DialogTitle className="break-words">{initial.title}</DialogTitle>
                <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant="neutral"
                    style={{ color: initial.color, borderColor: `${initial.color}55`, backgroundColor: `${initial.color}14` }}
                  >
                    {isExam ? 'Prüfung' : isDeadline ? 'Abgabefrist' : isSession ? 'Abgeschlossene Lernsitzung' : meta.label}
                  </Badge>
                  {initial.moduleName ? <span>{initial.moduleName}</span> : null}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-2.5 rounded-xl border border-border bg-card2 px-3.5 py-3">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <div>
                <p className="font-medium text-foreground">{when}</p>
                {isExam && initial.rawExam ? (
                  <p className="mt-0.5 text-xs text-muted">
                    {initial.rawExam.room ? `Raum ${initial.rawExam.room}` : 'Kein Raum angegeben'} · Prüfungsdauer ca. 90 Min.
                  </p>
                ) : null}
                {isDeadline && initial.rawDeadline ? (
                  <p className="mt-0.5 text-xs text-muted">
                    {initial.rawDeadline.completed ? 'Bereits erledigt' : 'Noch offen'} · Priorität {initial.rawDeadline.priority}
                  </p>
                ) : null}
                {isSession && initial.rawSession ? (
                  <p className="mt-0.5 text-xs text-muted">
                    {formatMinutes(Math.round(initial.rawSession.focusSeconds / 60))} Fokuszeit
                    {initial.rawSession.mode ? ` · Modus ${initial.rawSession.mode}` : ''}
                  </p>
                ) : null}
              </div>
            </div>
            {initial.description ? (
              <div className="rounded-xl border border-border bg-card2 px-3.5 py-3">
                <p className="mb-1 text-xs font-medium text-muted">Beschreibung</p>
                <p className="whitespace-pre-wrap text-[0.8125rem] leading-relaxed text-foreground">{initial.description}</p>
              </div>
            ) : null}
            <p className="flex items-start gap-2 text-xs text-muted">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {isExam
                ? 'Prüfungstermine werden in der Prüfungsübersicht verwaltet.'
                : isDeadline
                  ? 'Abgabefristen stammen aus deinen Aufgaben und werden dort bearbeitet.'
                  : 'Abgeschlossene Lernsitzungen werden automatisch als tatsächliche Lernzeit aus dem Fokus-Timer übernommen.'}
            </p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Schließen
            </Button>
            {isExam ? (
              <Button onClick={() => { onOpenChange(false); navigate(`/pruefungen?open=${initial.refId}`); }}>
                Zu den Prüfungen <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            {isDeadline ? (
              <Button onClick={() => { onOpenChange(false); navigate(`/aufgaben?open=${initial.refId}`); }}>
                Zu den Aufgaben <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            {isSession ? (
              <Button onClick={() => { onOpenChange(false); navigate('/statistiken?tab=journal'); }}>
                Zur Sitzungshistorie <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  const isPlanBlock = initial?.source === 'plan';
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{initial ? 'Termin bearbeiten' : 'Neuer Termin'}</DialogTitle>
          <DialogDescription>
            {initial?.recurrence && initial.recurrence !== 'none'
              ? 'Wiederkehrender Termin: Änderungen gelten für die gesamte Serie.'
              : isPlanBlock
                ? 'Geplanter Lernblock. Sobald du ihn verschiebst oder die Dauer änderst, wird er automatisch für den Lernplaner fixiert.'
                : 'Lege Lernzeit, Vorlesungen, Pausen oder private Termine an.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field label="Titel" htmlFor="event-title">
            <Input
              id="event-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="z. B. Analysis – Übungsblatt 4"
              maxLength={200}
              autoFocus
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Termintyp" htmlFor="event-type">
              <Select id="event-type" value={type} onChange={(event) => setType(event.target.value as DisplayItem['baseType'])}>
                {EVENT_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Studienfach (optional)" htmlFor="event-module">
              <Select id="event-module" value={moduleId} onChange={(event) => setModuleId(event.target.value)}>
                <option value="">Kein Fach</option>
                {modules.map((module) => (
                  <option key={module.id} value={module.id}>
                    {module.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card2/60 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <Switch id="event-allday" checked={allDay} onCheckedChange={handleAllDayToggle} />
              <Label htmlFor="event-allday" className="mb-0 cursor-pointer text-[0.8125rem] text-foreground">
                Ganztägig
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted">Farbe</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setColor('')}
                  className={cn(
                    'flex h-6 items-center rounded-full border px-2 text-[0.65rem] font-medium transition-colors',
                    color === '' ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted hover:bg-hover',
                  )}
                  title="Standardfarbe des Termintyps"
                >
                  Auto
                </button>
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setColor(preset)}
                    className={cn(
                      'h-5 w-5 rounded-full border-2 transition-transform hover:scale-110',
                      color === preset ? 'border-foreground scale-110' : 'border-transparent',
                    )}
                    style={{ backgroundColor: preset }}
                    aria-label={`Farbe ${preset}`}
                    title={preset}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={allDay ? 'Startdatum' : 'Beginn'} htmlFor="event-start">
              <Input
                id="event-start"
                type={allDay ? 'date' : 'datetime-local'}
                value={startValue}
                onChange={(event) => (allDay ? setStartValue(event.target.value) : handleStartChange(event.target.value))}
              />
            </Field>
            <Field label={allDay ? 'Enddatum (inklusive)' : 'Ende'} htmlFor="event-end">
              <Input
                id="event-end"
                type={allDay ? 'date' : 'datetime-local'}
                value={endValue}
                min={allDay ? startValue : undefined}
                onChange={(event) => setEndValue(event.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Wiederholung" htmlFor="event-recurrence">
              <Select
                id="event-recurrence"
                value={recurrence}
                onChange={(event) => setRecurrence(event.target.value as CalendarRecurrence)}
              >
                {RECURRENCE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Wiederholung bis (optional)" htmlFor="event-until" hint={recurrence === 'none' ? 'Nur bei Wiederholung aktiv.' : 'Leer lassen für unbegrenzte Wiederholung.'}>
              <Input
                id="event-until"
                type="date"
                value={recurrenceUntil}
                min={allDay ? startValue : startValue ? startValue.slice(0, 10) : undefined}
                disabled={recurrence === 'none'}
                onChange={(event) => setRecurrenceUntil(event.target.value)}
              />
            </Field>
          </div>

          {recurrence === 'weekly' ? (
            <div>
              <Label>Wochentage (optional)</Label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_CHIPS.map((day) => {
                  const active = recurrenceDays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => toggleRecurrenceDay(day.value)}
                      aria-pressed={active}
                      className={cn(
                        'h-8 min-w-[42px] rounded-lg border px-2 text-xs font-medium transition-colors',
                        active
                          ? 'border-primary bg-primary/15 text-foreground'
                          : 'border-border bg-card2 text-muted hover:bg-hover hover:text-foreground',
                      )}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1 text-xs text-muted">Ohne Auswahl wiederholt sich der Termin am selben Wochentag wie der Start.</p>
            </div>
          ) : null}

          <Field label="Beschreibung (optional)" htmlFor="event-description">
            <Textarea
              id="event-description"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Themen, Materialien oder Notizen zum Termin …"
              maxLength={5000}
            />
          </Field>

          {(isPlanBlock || type === 'study') ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {isPlanBlock ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card2/60 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <Pin className="h-4 w-4 text-muted" aria-hidden="true" />
                    <div>
                      <Label htmlFor="event-fixed" className="mb-0 cursor-pointer text-[0.8125rem] text-foreground">
                        Für Lernplaner fixieren
                      </Label>
                      <p className="mt-0.5 text-[0.6875rem] text-muted">Fixierte Blöcke bleiben bei neuer Planung erhalten.</p>
                    </div>
                  </div>
                  <Switch id="event-fixed" checked={fixed} onCheckedChange={setFixed} />
                </div>
              ) : null}
              {type === 'study' ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card2/60 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-muted" aria-hidden="true" />
                    <div>
                      <Label htmlFor="event-completed" className="mb-0 cursor-pointer text-[0.8125rem] text-foreground">
                        Als erledigt markieren
                      </Label>
                      <p className="mt-0.5 text-[0.6875rem] text-muted">Verhindert die Anzeige als verpasster Lernblock.</p>
                    </div>
                  </div>
                  <Switch id="event-completed" checked={completed} onCheckedChange={setCompleted} />
                </div>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <p className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/8 px-3 py-2.5 text-xs text-danger" role="alert">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter className="justify-between">
          <div>
            {initial ? (
              deleteArmed ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-danger">Termin wirklich löschen?</span>
                  <Button variant="danger" size="sm" onClick={() => void handleDelete()} loading={deleting}>
                    Löschen
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeleteArmed(false)} disabled={deleting}>
                    Abbrechen
                  </Button>
                </div>
              ) : (
                <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setDeleteArmed(true)}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Löschen
                </Button>
              )
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving || deleting}>
              Abbrechen
            </Button>
            <Button onClick={() => void handleSubmit()} loading={saving} disabled={deleting}>
              {initial ? 'Speichern' : 'Termin erstellen'}
            </Button>
          </div>
        </DialogFooter>
        {initial?.recurrence && initial.recurrence !== 'none' ? (
          <p className="mt-2 flex items-center justify-end gap-1.5 text-[0.6875rem] text-muted">
            <Repeat2 className="h-3.5 w-3.5" aria-hidden="true" /> Serie:{' '}
            {RECURRENCE_OPTIONS.find((o) => o.value === initial.recurrence)?.label}
            {initial.occurrence?.recurrenceUntil ? ` bis ${formatShortDate(parseDayKey(initial.occurrence.recurrenceUntil.slice(0, 10)))}` : ''}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
