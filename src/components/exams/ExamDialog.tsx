import { useEffect, useState } from 'react';
import { CalendarDays, ListChecks, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, extractErrorMessage } from '@/lib/api';
import { addDays, dateKey, formatDateTime } from '@/lib/format';
import { uid } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { Alert } from '@/components/ui/alert';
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
import { Slider } from '@/components/ui/slider';
import {
  PRIORITY_LABELS,
  TOPIC_STATUS_LABELS,
  TOPIC_STATUS_ORDER,
  type Exam,
  type ExamOptions,
  type ExamTopic,
  type TopicStatus,
} from './types';

interface TopicDraft {
  key: string;
  id?: string;
  name: string;
  difficulty: number;
  estimatedMinutes: number;
  knowledge: number;
  status: TopicStatus;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
}

interface ExamDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exam: Exam | null;
  options: ExamOptions;
  onSaved: () => void | Promise<void>;
  onRefresh?: () => void | Promise<void>;
}

interface ExamFormState {
  name: string;
  moduleId: string;
  semesterId: string;
  date: string;
  time: string;
  room: string;
  difficulty: number;
  priority: number;
  knowledge: number;
  estimatedHours: string;
  goalGrade: string;
  repeatDaysText: string;
  notes: string;
}

function emptyForm(): ExamFormState {
  return {
    name: '',
    moduleId: '',
    semesterId: '',
    date: dateKey(addDays(new Date(), 14)),
    time: '09:00',
    room: '',
    difficulty: 5,
    priority: 3,
    knowledge: 0,
    estimatedHours: '10',
    goalGrade: '',
    repeatDaysText: '1, 3, 7, 14',
    notes: '',
  };
}

function topicToDraft(topic: ExamTopic): TopicDraft {
  return {
    key: topic.id,
    id: topic.id,
    name: topic.name,
    difficulty: topic.difficulty,
    estimatedMinutes: topic.estimatedMinutes,
    knowledge: topic.knowledge,
    status: topic.status,
    lastReviewedAt: topic.lastReviewedAt,
    nextReviewAt: topic.nextReviewAt,
  };
}

function numberOr(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function ExamDialog({ open, onOpenChange, exam, options, onSaved, onRefresh }: ExamDialogProps) {
  const [form, setForm] = useState<ExamFormState>(emptyForm);
  const [topics, setTopics] = useState<TopicDraft[]>([]);
  const [removedTopicIds, setRemovedTopicIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [reviewingKey, setReviewingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (exam) {
      setForm({
        name: exam.name,
        moduleId: exam.moduleId ?? '',
        semesterId: exam.semesterId ?? '',
        date: exam.date,
        time: exam.time || '09:00',
        room: exam.room ?? '',
        difficulty: exam.difficulty,
        priority: exam.priority,
        knowledge: exam.knowledge,
        estimatedHours: String(exam.estimatedHours ?? 0),
        goalGrade: exam.goalGrade === null || exam.goalGrade === undefined ? '' : String(exam.goalGrade).replace('.', ','),
        repeatDaysText: (exam.repeatDays?.length ? exam.repeatDays : [1, 3, 7, 14]).join(', '),
        notes: exam.notes ?? '',
      });
      setTopics((exam.topics ?? []).map(topicToDraft));
    } else {
      setForm(emptyForm());
      setTopics([]);
    }
    setRemovedTopicIds([]);
    setSaving(false);
    setReviewingKey(null);
  }, [open, exam]);

  const patchForm = <K extends keyof ExamFormState>(key: K, value: ExamFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const addTopic = () => {
    setTopics((prev) => [
      ...prev,
      {
        key: uid(),
        name: '',
        difficulty: 5,
        estimatedMinutes: 60,
        knowledge: 0,
        status: 'offen',
        lastReviewedAt: null,
        nextReviewAt: null,
      },
    ]);
  };

  const patchTopic = (key: string, patch: Partial<TopicDraft>) => {
    setTopics((prev) => prev.map((topic) => (topic.key === key ? { ...topic, ...patch } : topic)));
  };

  const removeTopic = (topic: TopicDraft) => {
    if (topic.id) setRemovedTopicIds((prev) => [...prev, topic.id as string]);
    setTopics((prev) => prev.filter((item) => item.key !== topic.key));
  };

  const reviewTopic = async (topic: TopicDraft) => {
    if (!topic.id || reviewingKey) return;
    setReviewingKey(topic.key);
    try {
      const res = await api.post<{ topic: ExamTopic; intervalDays: number; nextReviewAt: string }>(
        `/exams/topics/${topic.id}/review`,
        {},
      );
      patchTopic(topic.key, {
        knowledge: res.topic.knowledge,
        status: res.topic.status,
        lastReviewedAt: res.topic.lastReviewedAt,
        nextReviewAt: res.topic.nextReviewAt,
      });
      toast.success(
        'Wiederholung vermerkt',
        `Nächste Wiederholung in ${res.intervalDays} ${res.intervalDays === 1 ? 'Tag' : 'Tagen'} (${formatDateTime(res.nextReviewAt)}).`,
      );
      await onRefresh?.();
    } catch (error) {
      toast.error('Wiederholung konnte nicht gespeichert werden', extractErrorMessage(error));
    } finally {
      setReviewingKey(null);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    const name = form.name.trim();
    if (!name) {
      toast.error('Prüfungsname fehlt', 'Bitte gib einen Namen für die Prüfung ein.');
      return;
    }
    if (!form.date) {
      toast.error('Datum fehlt', 'Bitte wähle ein Prüfungsdatum aus.');
      return;
    }
    const estimatedHours = Number(String(form.estimatedHours).replace(',', '.'));
    if (!Number.isFinite(estimatedHours) || estimatedHours < 0 || estimatedHours > 2000) {
      toast.error('Ungültige Lernstunden', 'Bitte gib geschätzte Lernstunden zwischen 0 und 2000 ein.');
      return;
    }
    let goalGrade: number | null = null;
    if (form.goalGrade.trim() !== '') {
      goalGrade = Number(form.goalGrade.replace(',', '.'));
      if (!Number.isFinite(goalGrade) || goalGrade < 1 || goalGrade > 5) {
        toast.error('Ungültige Zielnote', 'Die Zielnote muss zwischen 1,0 und 5,0 liegen.');
        return;
      }
    }
    const repeatDays = Array.from(
      new Set(
        form.repeatDaysText
          .split(/[,\s;]+/)
          .map((part) => Number(part.trim()))
          .filter((n) => Number.isFinite(n) && n >= 1 && n <= 180)
          .map((n) => Math.round(n)),
      ),
    ).sort((a, b) => a - b);
    if (repeatDays.length === 0) repeatDays.push(1, 3, 7, 14);
    const emptyTopicIndex = topics.findIndex((topic) => !topic.name.trim());
    if (emptyTopicIndex >= 0) {
      toast.error('Thema ohne Namen', `Bitte gib für Thema ${emptyTopicIndex + 1} einen Namen ein oder entferne es.`);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name,
        moduleId: form.moduleId || null,
        semesterId: form.semesterId || null,
        date: form.date,
        time: form.time || '09:00',
        room: form.room.trim(),
        difficulty: Math.min(10, Math.max(1, Math.round(form.difficulty))),
        priority: Math.min(5, Math.max(1, Math.round(form.priority))),
        knowledge: Math.min(100, Math.max(0, Math.round(form.knowledge))),
        estimatedHours: Math.round(estimatedHours * 100) / 100,
        goalGrade,
        repeatDays,
        notes: form.notes,
      };
      const saved = exam
        ? await api.patch<{ exam: Exam }>(`/exams/${exam.id}`, payload)
        : await api.post<{ exam: Exam }>('/exams', payload);
      const examId = saved.exam.id;

      for (const topicId of removedTopicIds) {
        await api.delete(`/exams/topics/${topicId}`);
      }
      for (const topic of topics) {
        const topicPayload = {
          name: topic.name.trim(),
          difficulty: Math.min(10, Math.max(1, Math.round(topic.difficulty))),
          estimatedMinutes: Math.min(6000, Math.max(5, Math.round(topic.estimatedMinutes))),
          knowledge: Math.min(100, Math.max(0, Math.round(topic.knowledge))),
          status: topic.status,
        };
        if (topic.id) {
          await api.patch(`/exams/topics/${topic.id}`, topicPayload);
        } else {
          await api.post(`/exams/${examId}/topics`, topicPayload);
        }
      }
      toast.success(exam ? 'Prüfung aktualisiert' : 'Prüfung angelegt', `${name} wurde gespeichert.`);
      await onSaved();
    } catch (error) {
      toast.error('Speichern fehlgeschlagen', extractErrorMessage(error));
      await onRefresh?.();
    } finally {
      setSaving(false);
    }
  };

  const moduleIsMissing = Boolean(form.moduleId) && !options.modules.some((m) => m.id === form.moduleId);
  const semesterIsMissing = Boolean(form.semesterId) && !options.semesters.some((s) => s.id === form.semesterId);

  return (
    <Dialog open={open} onOpenChange={(next) => (!saving ? onOpenChange(next) : undefined)}>
      <DialogContent size="xl" className="max-w-4xl">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card2 text-primary">
              <CalendarDays className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <DialogTitle>{exam ? 'Prüfung bearbeiten' : 'Neue Prüfung'}</DialogTitle>
              <DialogDescription>
                Trage Prüfungstermin, Lernaufwand und Themen ein. Der Lernplaner nutzt diese Angaben für deinen Plan.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5">
          <section>
            <h3 className="mb-2.5 text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-muted">Grunddaten</h3>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Prüfungsname *" htmlFor="exam-name" className="sm:col-span-2 lg:col-span-3">
                <Input
                  id="exam-name"
                  value={form.name}
                  onChange={(event) => patchForm('name', event.target.value)}
                  placeholder="z. B. Klausur Algorithmen und Datenstrukturen"
                  maxLength={160}
                  autoFocus
                />
              </Field>
              <Field label="Studienfach" htmlFor="exam-module">
                <Select
                  id="exam-module"
                  value={form.moduleId}
                  onChange={(event) => patchForm('moduleId', event.target.value)}
                >
                  <option value="">Kein Fach zugeordnet</option>
                  {moduleIsMissing ? <option value={form.moduleId}>{exam?.moduleName ?? 'Archiviertes Fach'}</option> : null}
                  {options.modules.map((module) => (
                    <option key={module.id} value={module.id}>
                      {module.name}
                    </option>
                  ))}
                </Select>
                {options.modules.length === 0 ? (
                  <p className="mt-1 text-xs text-muted">
                    Noch keine Module vorhanden – du kannst sie unter{' '}
                    <Link to="/module" className="text-primary hover:underline">
                      Studienmodule
                    </Link>{' '}
                    anlegen.
                  </p>
                ) : null}
              </Field>
              <Field label="Semester" htmlFor="exam-semester">
                <Select
                  id="exam-semester"
                  value={form.semesterId}
                  onChange={(event) => patchForm('semesterId', event.target.value)}
                >
                  <option value="">Kein Semester zugeordnet</option>
                  {semesterIsMissing ? <option value={form.semesterId}>Aktuelles Semester</option> : null}
                  {options.semesters.map((semester) => (
                    <option key={semester.id} value={semester.id}>
                      {semester.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Raum" htmlFor="exam-room">
                <Input
                  id="exam-room"
                  value={form.room}
                  onChange={(event) => patchForm('room', event.target.value)}
                  placeholder="z. B. Hörsaal B 101"
                  maxLength={120}
                />
              </Field>
              <Field label="Datum *" htmlFor="exam-date">
                <Input id="exam-date" type="date" value={form.date} onChange={(event) => patchForm('date', event.target.value)} />
              </Field>
              <Field label="Uhrzeit" htmlFor="exam-time">
                <Input id="exam-time" type="time" value={form.time} onChange={(event) => patchForm('time', event.target.value)} />
              </Field>
              <Field label="Persönliche Zielnote" htmlFor="exam-goal" hint="Optional, z. B. 2,0">
                <Input
                  id="exam-goal"
                  inputMode="decimal"
                  value={form.goalGrade}
                  onChange={(event) => patchForm('goalGrade', event.target.value)}
                  placeholder="z. B. 2,0"
                />
              </Field>
            </div>
          </section>

          <section>
            <h3 className="mb-2.5 text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-muted">
              Lernaufwand &amp; Priorität
            </h3>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border border-border bg-card2/50 p-3">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-muted">Schwierigkeit</span>
                  <span className="font-semibold tabular-nums text-foreground">{form.difficulty} / 10</span>
                </div>
                <Slider
                  value={[form.difficulty]}
                  onValueChange={([value]) => patchForm('difficulty', value)}
                  min={1}
                  max={10}
                  step={1}
                  aria-label="Schwierigkeit der Prüfung"
                />
              </div>
              <div className="rounded-xl border border-border bg-card2/50 p-3">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-muted">Aktueller Wissensstand</span>
                  <span className="font-semibold tabular-nums text-foreground">{form.knowledge} %</span>
                </div>
                <Slider
                  value={[form.knowledge]}
                  onValueChange={([value]) => patchForm('knowledge', value)}
                  min={0}
                  max={100}
                  step={5}
                  aria-label="Aktueller Wissensstand"
                />
              </div>
              <Field label="Priorität" htmlFor="exam-priority">
                <Select
                  id="exam-priority"
                  value={String(form.priority)}
                  onChange={(event) => patchForm('priority', numberOr(event.target.value, 3))}
                >
                  {[1, 2, 3, 4, 5].map((p) => (
                    <option key={p} value={p}>
                      {p} – {PRIORITY_LABELS[p]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Geschätzte benötigte Lernstunden" htmlFor="exam-hours" hint="Gesamter Aufwand bis zur Prüfung">
                <Input
                  id="exam-hours"
                  type="number"
                  min={0}
                  max={2000}
                  step={0.5}
                  value={form.estimatedHours}
                  onChange={(event) => patchForm('estimatedHours', event.target.value)}
                />
              </Field>
              <Field
                label="Gewünschte Wiederholungstage"
                htmlFor="exam-repeat"
                hint="Tage vor der Prüfung, kommagetrennt (z. B. 1, 3, 7, 14)"
                className="sm:col-span-2 lg:col-span-2"
              >
                <Input
                  id="exam-repeat"
                  value={form.repeatDaysText}
                  onChange={(event) => patchForm('repeatDaysText', event.target.value)}
                  placeholder="1, 3, 7, 14"
                />
              </Field>
            </div>
          </section>

          <section>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-muted">
                <ListChecks className="h-4 w-4" aria-hidden="true" />
                Themenliste
                <span className="rounded-full border border-border bg-card2 px-2 py-0.5 text-[0.65rem] font-medium normal-case tracking-normal text-muted">
                  {topics.length}
                </span>
              </h3>
              <Button type="button" variant="secondary" size="sm" onClick={addTopic}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Thema hinzufügen
              </Button>
            </div>
            {topics.length === 0 ? (
              <Alert tone="info" className="bg-card2/40">
                Noch keine Themen eingetragen. Der Lernplaner behandelt die Prüfung dann als einen großen Lernblock. Mit
                Themen wird der Plan deutlich genauer.
              </Alert>
            ) : (
              <div className="space-y-2.5">
                {topics.map((topic, index) => (
                  <div key={topic.key} className="rounded-xl border border-border bg-card2/45 p-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-card text-[0.7rem] font-semibold text-muted">
                        {index + 1}
                      </span>
                      <Input
                        value={topic.name}
                        onChange={(event) => patchTopic(topic.key, { name: event.target.value })}
                        placeholder="Thema, z. B. AVL-Bäume"
                        aria-label={`Name von Thema ${index + 1}`}
                        maxLength={200}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="shrink-0 text-muted hover:text-danger"
                        onClick={() => removeTopic(topic)}
                        aria-label={`Thema ${index + 1} entfernen`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                      <Field label="Schwierigkeit (1–10)" htmlFor={`topic-diff-${topic.key}`}>
                        <Input
                          id={`topic-diff-${topic.key}`}
                          type="number"
                          min={1}
                          max={10}
                          step={1}
                          value={topic.difficulty}
                          onChange={(event) =>
                            patchTopic(topic.key, {
                              difficulty: Math.min(10, Math.max(1, Math.round(numberOr(event.target.value, 5)))),
                            })
                          }
                        />
                      </Field>
                      <Field label="Aufwand (Min.)" htmlFor={`topic-min-${topic.key}`}>
                        <Input
                          id={`topic-min-${topic.key}`}
                          type="number"
                          min={5}
                          max={6000}
                          step={5}
                          value={topic.estimatedMinutes}
                          onChange={(event) =>
                            patchTopic(topic.key, {
                              estimatedMinutes: Math.min(6000, Math.max(5, Math.round(numberOr(event.target.value, 60)))),
                            })
                          }
                        />
                      </Field>
                      <Field label="Wissen (%)" htmlFor={`topic-know-${topic.key}`}>
                        <Input
                          id={`topic-know-${topic.key}`}
                          type="number"
                          min={0}
                          max={100}
                          step={5}
                          value={topic.knowledge}
                          onChange={(event) =>
                            patchTopic(topic.key, {
                              knowledge: Math.min(100, Math.max(0, Math.round(numberOr(event.target.value, 0)))),
                            })
                          }
                        />
                      </Field>
                      <Field label="Status" htmlFor={`topic-status-${topic.key}`}>
                        <Select
                          id={`topic-status-${topic.key}`}
                          value={topic.status}
                          onChange={(event) => patchTopic(topic.key, { status: event.target.value as TopicStatus })}
                        >
                          {TOPIC_STATUS_ORDER.map((status) => (
                            <option key={status} value={status}>
                              {TOPIC_STATUS_LABELS[status]}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <div className="flex flex-col justify-end">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="h-9 w-full"
                          disabled={!topic.id || reviewingKey === topic.key}
                          loading={reviewingKey === topic.key}
                          onClick={() => void reviewTopic(topic)}
                          title={topic.id ? 'Wiederholung jetzt vermerken' : 'Thema zuerst speichern'}
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Wiederholt
                        </Button>
                      </div>
                    </div>
                    <p className="mt-2 text-[0.6875rem] text-muted">
                      {topic.lastReviewedAt
                        ? `Zuletzt wiederholt: ${formatDateTime(topic.lastReviewedAt)}`
                        : 'Noch nicht wiederholt'}
                      {topic.nextReviewAt ? ` · Nächste Wiederholung: ${formatDateTime(topic.nextReviewAt)}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <Field label="Notizen zur Prüfung" htmlFor="exam-notes">
            <Textarea
              id="exam-notes"
              rows={2}
              value={form.notes}
              onChange={(event) => patchForm('notes', event.target.value)}
              placeholder="Zulassungsvoraussetzungen, Hilfsmittel, Hinweise zur Prüfung …"
            />
          </Field>
        </div>

        <DialogFooter className="border-t border-border pt-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Abbrechen
          </Button>
          <Button onClick={() => void handleSave()} loading={saving}>
            {exam ? 'Änderungen speichern' : 'Prüfung anlegen'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
