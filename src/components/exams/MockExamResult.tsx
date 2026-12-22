import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Layers,
  ListTodo,
  Minus,
  Plus,
  Save,
  TrendingDown,
  TrendingUp,
  Trash2,
} from 'lucide-react';
import { api, extractErrorMessage } from '@/lib/api';
import { formatDateTime, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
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
import { Input, Select, Textarea } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { GradeScaleEditor } from './GradeScaleEditor';
import type { ErrorTopic, GradeThreshold, MockExam, TaskMark, TaskMarkStatus } from './types';
import {
  DEFAULT_GRADE_SCALE,
  durationMinutesBetween,
  formatDurationMinutes,
  formatGrade,
  gradeForPercent,
  normalizeTaskMarks,
  sumTaskMarks,
} from './utils';

interface MockExamResultProps {
  open: boolean;
  mockExam: MockExam | null;
  allMockExams: MockExam[];
  onClose: () => void;
  onUpdated: (exam: MockExam) => void | Promise<void>;
}

function tasksFromExam(exam: MockExam | null): TaskMark[] {
  if (exam && Array.isArray(exam.taskMarks) && exam.taskMarks.length > 0) return normalizeTaskMarks(exam.taskMarks);
  return [{ no: 1, maxPoints: 10, earnedPoints: null, status: 'offen', note: '' }];
}

function percentOf(exam: MockExam | null): number | null {
  if (!exam || exam.points === null || exam.maxPoints === null || exam.maxPoints <= 0) return null;
  return (exam.points / exam.maxPoints) * 100;
}

function attemptLabel(index: number): string {
  return `Versuch ${index + 1}`;
}

export function MockExamResult({ open, mockExam, allMockExams, onClose, onUpdated }: MockExamResultProps) {
  const [points, setPoints] = useState('0');
  const [maxPoints, setMaxPoints] = useState('0');
  const [gradeScale, setGradeScale] = useState<GradeThreshold[]>(() => DEFAULT_GRADE_SCALE.map((row) => ({ ...row })));
  const [taskMarks, setTaskMarks] = useState<TaskMark[]>(() => tasksFromExam(null));
  const [errorTopics, setErrorTopics] = useState<ErrorTopic[]>([]);
  const [notes, setNotes] = useState('');
  const [showScale, setShowScale] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [saving, setSaving] = useState(false);
  const [converting, setConverting] = useState<'tasks' | 'cards' | null>(null);
  const [createdTasks, setCreatedTasks] = useState(0);
  const [createdCards, setCreatedCards] = useState(0);

  useEffect(() => {
    if (!open || !mockExam) return;
    const tasks = tasksFromExam(mockExam);
    const sums = sumTaskMarks(tasks);
    setTaskMarks(tasks);
    setPoints(String(mockExam.points ?? sums.points));
    setMaxPoints(String(mockExam.maxPoints ?? sums.maxPoints));
    setGradeScale(
      mockExam.gradeScale?.length
        ? mockExam.gradeScale.map((row) => ({ ...row }))
        : DEFAULT_GRADE_SCALE.map((row) => ({ ...row })),
    );
    setErrorTopics((mockExam.errorTopics ?? []).map((item) => ({ ...item })));
    setNotes(mockExam.notes ?? '');
    setShowScale(false);
    setShowSolution(false);
    setSaving(false);
    setConverting(null);
    setCreatedTasks(0);
    setCreatedCards(0);
  }, [open, mockExam]);

  const pointsNumber = Number(String(points).replace(',', '.'));
  const maxNumber = Number(String(maxPoints).replace(',', '.'));
  const validNumbers = Number.isFinite(pointsNumber) && Number.isFinite(maxNumber) && maxNumber >= 0 && pointsNumber >= 0;
  const rawPercent = validNumbers && maxNumber > 0 ? (pointsNumber / maxNumber) * 100 : null;
  const clampedPercent = rawPercent === null ? null : Math.min(100, Math.max(0, rawPercent));
  const computedGrade = gradeForPercent(clampedPercent, gradeScale);
  const actualDuration = mockExam
    ? durationMinutesBetween(mockExam.startedAt, mockExam.completedAt, mockExam.durationMinutes)
    : 0;
  const overdue = rawPercent !== null && rawPercent > 100.01;

  const wrongTasks = useMemo(
    () =>
      taskMarks.filter((task) => {
        const lost = task.earnedPoints === null || task.earnedPoints < task.maxPoints;
        return task.status !== 'erledigt' || lost;
      }),
    [taskMarks],
  );

  const attempts = useMemo(() => {
    if (!mockExam) return [];
    const titleKey = mockExam.title.trim().toLowerCase();
    const earlier = allMockExams
      .filter(
        (item) =>
          item.id !== mockExam.id &&
          item.status === 'completed' &&
          ((Boolean(mockExam.examId) && item.examId === mockExam.examId) || item.title.trim().toLowerCase() === titleKey),
      )
      .sort((a, b) => (a.completedAt ?? a.createdAt).localeCompare(b.completedAt ?? b.createdAt));
    const current = {
      id: mockExam.id,
      label: earlier.length ? attemptLabel(earlier.length) : attemptLabel(0),
      date: mockExam.completedAt ?? mockExam.updatedAt,
      percent: rawPercent,
      grade: computedGrade,
      duration: actualDuration,
      points: pointsNumber,
      maxPoints: maxNumber,
      current: true,
    };
    const history = earlier.map((item, index) => {
      const percent = percentOf(item);
      return {
        id: item.id,
        label: attemptLabel(index),
        date: item.completedAt ?? item.createdAt,
        percent,
        grade: item.grade ?? gradeForPercent(percent === null ? null : Math.min(100, Math.max(0, percent)), item.gradeScale),
        duration: durationMinutesBetween(item.startedAt, item.completedAt, item.durationMinutes),
        points: item.points ?? 0,
        maxPoints: item.maxPoints ?? 0,
        current: false,
      };
    });
    return [...history, current];
  }, [allMockExams, computedGrade, actualDuration, maxNumber, mockExam, pointsNumber, rawPercent]);

  const previousAttempt = useMemo(() => {
    const earlier = attempts.filter((attempt) => !attempt.current && attempt.percent !== null);
    return earlier.length ? earlier[earlier.length - 1] : null;
  }, [attempts]);

  const percentDelta =
    previousAttempt && previousAttempt.percent !== null && rawPercent !== null
      ? rawPercent - previousAttempt.percent
      : null;

  if (!mockExam) {
    return null;
  }

  const patchMark = (index: number, patch: Partial<TaskMark>) => {
    setTaskMarks((prev) => {
      const next = prev
        .map((task, i) => {
          if (i !== index) return task;
          const updated = { ...task, ...patch };
          updated.maxPoints = Math.max(0, Math.round((Number(updated.maxPoints) || 0) * 100) / 100);
          if (updated.earnedPoints !== null) {
            updated.earnedPoints = Math.min(
              updated.maxPoints,
              Math.max(0, Math.round((Number(updated.earnedPoints) || 0) * 100) / 100),
            );
          }
          return updated;
        })
        .map((task, i) => ({ ...task, no: i + 1 }));
      const sums = sumTaskMarks(next);
      setPoints(String(sums.points));
      setMaxPoints(String(sums.maxPoints));
      return next;
    });
  };

  const addTask = () => {
    setTaskMarks((prev) => {
      const next = [
        ...prev,
        { no: prev.length + 1, maxPoints: 10, earnedPoints: null, status: 'offen' as TaskMarkStatus, note: '' },
      ].map((task, i) => ({ ...task, no: i + 1 }));
      const sums = sumTaskMarks(next);
      setPoints(String(sums.points));
      setMaxPoints(String(sums.maxPoints));
      return next;
    });
  };

  const removeTask = (index: number) => {
    setTaskMarks((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, i) => i !== index).map((task, i) => ({ ...task, no: i + 1 }));
      const sums = sumTaskMarks(next);
      setPoints(String(sums.points));
      setMaxPoints(String(sums.maxPoints));
      return next;
    });
  };

  const addErrorTopic = () => {
    setErrorTopics((prev) => [...prev, { topic: '', errors: 1, note: '' }]);
  };

  const patchErrorTopic = (index: number, patch: Partial<ErrorTopic>) => {
    setErrorTopics((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const removeErrorTopic = (index: number) => {
    setErrorTopics((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (saving) return;
    if (!Number.isFinite(pointsNumber) || !Number.isFinite(maxNumber) || pointsNumber < 0 || maxNumber < 0) {
      toast.error('Ungültige Punkte', 'Bitte gib gültige Punkte und Maximalpunkte ein.');
      return;
    }
    if (pointsNumber > maxNumber) {
      toast.error('Punkte über Maximum', 'Die erreichten Punkte dürfen die Maximalpunkte nicht überschreiten.');
      return;
    }
    const cleanScale = gradeScale
      .map((row) => ({
        grade: Math.min(5, Math.max(1, Math.round((Number(row.grade) || 5) * 10) / 10)),
        minPercent: Math.min(100, Math.max(0, Math.round(Number(row.minPercent) || 0))),
      }))
      .sort((a, b) => b.minPercent - a.minPercent);
    const cleanErrors = errorTopics
      .map((item) => ({
        topic: item.topic.trim(),
        errors: Math.max(0, Math.round(Number(item.errors) || 0)),
        note: item.note.trim(),
      }))
      .filter((item) => item.topic.length > 0);

    setSaving(true);
    try {
      const res = await api.patch<{ mockExam: MockExam }>(`/mock-exams/${mockExam.id}`, {
        points: pointsNumber,
        maxPoints: maxNumber,
        grade: computedGrade ?? 5.0,
        gradeScale: cleanScale.length ? cleanScale : DEFAULT_GRADE_SCALE,
        taskMarks: normalizeTaskMarks(taskMarks),
        errorTopics: cleanErrors,
        notes,
      });
      toast.success('Ergebnis gespeichert', 'Leistung, Fehleranalyse und Notizen wurden aktualisiert.');
      await onUpdated(res.mockExam);
      onClose();
    } catch (error) {
      toast.error('Speichern fehlgeschlagen', extractErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleConvert = async (kind: 'tasks' | 'cards') => {
    if (converting || wrongTasks.length === 0) return;
    setConverting(kind);
    try {
      const payload =
        kind === 'tasks'
          ? {
              tasks: wrongTasks.map((task) => ({
                title: `Probeklausur ${mockExam.title}: Aufgabe ${task.no}`.slice(0, 300),
                moduleId: mockExam.moduleId,
                estimatedMinutes: 20,
              })),
            }
          : {
              cards: wrongTasks.map((task) => ({
                front: `Probeklausur ${mockExam.title}: Aufgabe ${task.no}${task.note ? ` – ${task.note}` : ''}`.slice(0, 2000),
                back: `Lösung ergänzen: ${task.note || 'Siehe Musterlösung oder Skript.'}`.slice(0, 2000),
              })),
            };
      const res = await api.post<{ createdTasks: { id: string }[]; createdCards: { id: string }[] }>(
        `/mock-exams/${mockExam.id}/convert`,
        payload,
      );
      if (kind === 'tasks') {
        setCreatedTasks(res.createdTasks.length);
        toast.success(
          `${res.createdTasks.length} ${res.createdTasks.length === 1 ? 'Lernaufgabe' : 'Lernaufgaben'} angelegt`,
          'Du findest sie in der Aufgabenverwaltung.',
        );
      } else {
        setCreatedCards(res.createdCards.length);
        toast.success(
          `${res.createdCards.length} ${res.createdCards.length === 1 ? 'Karteikarte' : 'Karteikarten'} angelegt`,
          'Du findest sie im Karteikartenstapel zur Probeklausur.',
        );
      }
    } catch (error) {
      toast.error('Umwandlung fehlgeschlagen', extractErrorMessage(error));
    } finally {
      setConverting(null);
    }
  };

  const solutionUrl = mockExam.solutionPdfUploadId ? `/api/files/${mockExam.solutionPdfUploadId}/raw` : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!saving && !next) onClose();
      }}
    >
      <DialogContent size="xl" className="max-w-5xl">
        <DialogHeader>
          <div className="mb-1 flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card2 text-warning">
              <Award className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <DialogTitle>Ergebnis der Probeklausur</DialogTitle>
              <DialogDescription>
                <span className="font-medium text-foreground">{mockExam.title}</span>
                {mockExam.moduleName ? ` · ${mockExam.moduleName}` : ''}
                {mockExam.completedAt ? ` · abgegeben am ${formatDateTime(mockExam.completedAt)}` : ''}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card2/50 p-3.5">
              <p className="text-xs text-muted">Prozentuale Leistung</p>
              <p className="mt-1 text-[1.5rem] font-semibold leading-tight tabular-nums text-foreground">
                {rawPercent === null ? '–' : formatPercent(rawPercent, 1)}
              </p>
              {overdue ? <p className="mt-0.5 text-[0.6875rem] text-danger">Mehr als 100 % – prüfe die Punkte.</p> : null}
            </div>
            <div className="rounded-xl border border-border bg-card2/50 p-3.5">
              <p className="text-xs text-muted">Note (eigener Schlüssel)</p>
              <p className="mt-1 text-[1.5rem] font-semibold leading-tight tabular-nums text-primary">
                {formatGrade(computedGrade)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card2/50 p-3.5">
              <p className="text-xs text-muted">Punkte</p>
              <p className="mt-1 text-[1.5rem] font-semibold leading-tight tabular-nums text-foreground">
                {Number.isFinite(pointsNumber) ? pointsNumber.toLocaleString('de-DE', { maximumFractionDigits: 2 }) : '–'}
                <span className="text-sm font-normal text-muted">
                  {' '}
                  / {Number.isFinite(maxNumber) ? maxNumber.toLocaleString('de-DE', { maximumFractionDigits: 2 }) : '–'}
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card2/50 p-3.5">
              <p className="text-xs text-muted">Bearbeitungszeit</p>
              <p className="mt-1 text-[1.5rem] font-semibold leading-tight tabular-nums text-foreground">
                {formatDurationMinutes(actualDuration)}
              </p>
              <p className="mt-0.5 text-[0.6875rem] text-muted">von {mockExam.durationMinutes} Min. geplant</p>
            </div>
          </div>

          <section className="rounded-xl border border-border bg-card2/35 p-4">
            <h3 className="mb-3 text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-muted">
              Leistung &amp; Aufgaben
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:max-w-md">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Erreichte Punkte</span>
                <Input
                  type="number"
                  min={0}
                  step={0.5}
                  value={points}
                  onChange={(event) => setPoints(event.target.value)}
                  className="tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Maximalpunkte</span>
                <Input
                  type="number"
                  min={0}
                  step={0.5}
                  value={maxPoints}
                  onChange={(event) => setMaxPoints(event.target.value)}
                  className="tabular-nums"
                />
              </label>
            </div>
            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between text-xs text-muted">
                <span>Aufgabenstand</span>
                <span>
                  {taskMarks.filter((task) => task.status === 'erledigt').length} von {taskMarks.length} erledigt
                </span>
              </div>
              <Progress
                value={taskMarks.length ? (taskMarks.filter((task) => task.status === 'erledigt').length / taskMarks.length) * 100 : 0}
                size="sm"
                indicatorClassName="bg-success"
              />
            </div>
            <div className="mt-3 space-y-2">
              {taskMarks.map((task, index) => (
                <div key={index} className="rounded-xl border border-border bg-card p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[0.8125rem] font-medium text-foreground">
                      <span className="flex h-6 min-w-6 items-center justify-center rounded-md border border-border bg-card2 px-1.5 text-[0.7rem] font-semibold tabular-nums text-muted">
                        {task.no}
                      </span>
                      Aufgabe {task.no}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Select
                        value={task.status}
                        onChange={(event) => patchMark(index, { status: event.target.value as TaskMarkStatus })}
                        className="h-8 w-[8.5rem] text-xs"
                        aria-label={`Status von Aufgabe ${task.no}`}
                      >
                        <option value="offen">Offen</option>
                        <option value="schwer">Schwer</option>
                        <option value="erledigt">Erledigt</option>
                      </Select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted hover:text-danger"
                        onClick={() => removeTask(index)}
                        disabled={taskMarks.length <= 1}
                        aria-label={`Aufgabe ${task.no} entfernen`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-[6.5rem_6.5rem_1fr]">
                    <Input
                      type="number"
                      min={0}
                      max={task.maxPoints}
                      step={0.5}
                      value={task.earnedPoints ?? ''}
                      onChange={(event) =>
                        patchMark(index, { earnedPoints: event.target.value === '' ? null : Number(event.target.value) })
                      }
                      placeholder="Erreicht"
                      className="h-8 tabular-nums"
                      aria-label={`Erreichte Punkte für Aufgabe ${task.no}`}
                    />
                    <Input
                      type="number"
                      min={0}
                      max={1000}
                      step={0.5}
                      value={task.maxPoints}
                      onChange={(event) => patchMark(index, { maxPoints: Number(event.target.value) || 0 })}
                      placeholder="Max."
                      className="h-8 tabular-nums"
                      aria-label={`Maximalpunkte für Aufgabe ${task.no}`}
                    />
                    <Input
                      value={task.note}
                      onChange={(event) => patchMark(index, { note: event.target.value })}
                      placeholder="Thema / Notiz"
                      className="col-span-2 h-8 text-xs sm:col-span-1"
                      aria-label={`Notiz zu Aufgabe ${task.no}`}
                    />
                  </div>
                </div>
              ))}
              <Button type="button" variant="secondary" size="sm" onClick={addTask}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Aufgabe hinzufügen
              </Button>
            </div>

            <div className="mt-4">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowScale((value) => !value)}>
                {showScale ? 'Notenschlüssel ausblenden' : 'Notenschlüssel bearbeiten'}
              </Button>
              {showScale ? (
                <div className="mt-3">
                  <GradeScaleEditor value={gradeScale} onChange={setGradeScale} />
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted">
                  Aktuell: {[...gradeScale]
                    .sort((a, b) => b.minPercent - a.minPercent)
                    .slice(0, 4)
                    .map((row) => `${formatGrade(row.grade)} ab ${row.minPercent} %`)
                    .join(' · ')}
                  {gradeScale.length > 4 ? ' · …' : ''}
                </p>
              )}
            </div>
          </section>

          <section>
            <h3 className="mb-2.5 text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-muted">Musterlösung</h3>
            {solutionUrl ? (
              <div className="rounded-xl border border-border bg-card2/35 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm text-foreground">
                    <FileText className="h-4 w-4 text-muted" aria-hidden="true" />
                    Musterlösungs-PDF ist verknüpft
                  </span>
                  <Button variant="secondary" size="sm" onClick={() => setShowSolution((value) => !value)}>
                    {showSolution ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                    {showSolution ? 'Musterlösung ausblenden' : 'Musterlösung anzeigen'}
                  </Button>
                </div>
                {showSolution ? (
                  <iframe
                    src={solutionUrl}
                    title={`Musterlösung: ${mockExam.title}`}
                    className="mt-3 h-[420px] w-full rounded-xl border border-border bg-[#2b2d31]"
                  />
                ) : null}
              </div>
            ) : (
              <p className="rounded-xl border border-border bg-card2/35 p-3.5 text-sm text-muted">
                Für diese Probeklausur ist keine Musterlösungs-PDF verknüpft. Du kannst sie beim Bearbeiten der Klausur
                nachtragen.
              </p>
            )}
          </section>

          <section>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-muted">
                Themenbezogene Fehleranalyse
              </h3>
              <Button type="button" variant="secondary" size="sm" onClick={addErrorTopic}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Thema hinzufügen
              </Button>
            </div>
            {errorTopics.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-card2/30 p-3.5 text-sm text-muted">
                Halte fest, bei welchen Themen Fehler passiert sind. So erkennst du Muster über mehrere Versuche.
              </p>
            ) : (
              <div className="space-y-2">
                {errorTopics.map((item, index) => (
                  <div key={index} className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-card2/35 p-2.5 sm:grid-cols-[1.2fr_6rem_1.6fr_auto]">
                    <Input
                      value={item.topic}
                      onChange={(event) => patchErrorTopic(index, { topic: event.target.value })}
                      placeholder="Thema, z. B. AVL-Rotationen"
                      aria-label={`Fehlerthema ${index + 1}`}
                    />
                    <Input
                      type="number"
                      min={0}
                      max={999}
                      step={1}
                      value={item.errors}
                      onChange={(event) => patchErrorTopic(index, { errors: Math.max(0, Number(event.target.value) || 0) })}
                      className="tabular-nums"
                      aria-label={`Fehleranzahl für Thema ${index + 1}`}
                    />
                    <Input
                      value={item.note}
                      onChange={(event) => patchErrorTopic(index, { note: event.target.value })}
                      placeholder="Notiz (z. B. Rotation verwechselt)"
                      aria-label={`Notiz zu Fehlerthema ${index + 1}`}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-muted hover:text-danger"
                      onClick={() => removeErrorTopic(index)}
                      aria-label={`Fehlerthema ${index + 1} entfernen`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h3 className="mb-2.5 flex items-center gap-2 text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-muted">
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              Vergleich mit früheren Versuchen
            </h3>
            {attempts.length <= 1 ? (
              <Alert tone="info">
                Dies ist der erste abgeschlossene Versuch für diese Prüfung. Sobald du eine Wiederholung schreibst,
                werden die Ergebnisse hier direkt verglichen.
              </Alert>
            ) : (
              <div className="rounded-xl border border-border bg-card2/35 p-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium text-foreground">Entwicklung:</span>
                  {percentDelta === null ? (
                    <span className="text-muted">Nicht genug Daten für einen Vergleich.</span>
                  ) : percentDelta > 0.05 ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-success">
                      <TrendingUp className="h-4 w-4" aria-hidden="true" />
                      +{formatPercent(percentDelta, 1)} gegenüber dem vorherigen Versuch
                    </span>
                  ) : percentDelta < -0.05 ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-danger">
                      <TrendingDown className="h-4 w-4" aria-hidden="true" />
                      {formatPercent(percentDelta, 1)} gegenüber dem vorherigen Versuch
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-muted">
                      <Minus className="h-4 w-4" aria-hidden="true" />
                      Unverändert gegenüber dem vorherigen Versuch
                    </span>
                  )}
                </div>

                <div className="mt-4 space-y-2.5">
                  {attempts.map((attempt) => (
                    <div key={attempt.id} className="grid grid-cols-[5.5rem_1fr_4rem] items-center gap-3">
                      <span className={cn('truncate text-xs', attempt.current ? 'font-semibold text-foreground' : 'text-muted')}>
                        {attempt.label}
                        {attempt.current ? ' (aktuell)' : ''}
                      </span>
                      <div className="h-2.5 overflow-hidden rounded-full bg-hover">
                        <div
                          className={cn('h-full rounded-full', attempt.current ? 'bg-primary' : 'bg-muted/70')}
                          style={{ width: `${attempt.percent === null ? 0 : Math.min(100, Math.max(0, attempt.percent))}%` }}
                        />
                      </div>
                      <span className="text-right text-xs font-medium tabular-nums text-foreground">
                        {attempt.percent === null ? '–' : formatPercent(attempt.percent, 0)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 overflow-x-auto rounded-xl border border-border">
                  <table className="w-full min-w-[520px] text-left text-xs">
                    <thead className="bg-card2 text-muted">
                      <tr>
                        <th className="px-3 py-2 font-medium">Versuch</th>
                        <th className="px-3 py-2 font-medium">Datum</th>
                        <th className="px-3 py-2 font-medium">Punkte</th>
                        <th className="px-3 py-2 font-medium">Prozent</th>
                        <th className="px-3 py-2 font-medium">Note</th>
                        <th className="px-3 py-2 font-medium">Dauer</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {attempts.map((attempt) => (
                        <tr key={attempt.id} className={cn(attempt.current && 'bg-primary/6')}>
                          <td className="px-3 py-2 font-medium text-foreground">
                            {attempt.label} {attempt.current ? '· aktuell' : ''}
                          </td>
                          <td className="px-3 py-2 text-muted">
                            {attempt.date ? formatDateTime(attempt.date) : '–'}
                          </td>
                          <td className="px-3 py-2 tabular-nums text-foreground">
                            {attempt.points.toLocaleString('de-DE', { maximumFractionDigits: 2 })} /{' '}
                            {attempt.maxPoints.toLocaleString('de-DE', { maximumFractionDigits: 2 })}
                          </td>
                          <td className="px-3 py-2 tabular-nums text-foreground">
                            {attempt.percent === null ? '–' : formatPercent(Math.min(100, attempt.percent), 1)}
                          </td>
                          <td className="px-3 py-2 tabular-nums text-foreground">{formatGrade(attempt.grade)}</td>
                          <td className="px-3 py-2 tabular-nums text-muted">{formatDurationMinutes(attempt.duration)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card2/35 p-4">
            <h3 className="mb-1.5 flex items-center gap-2 text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-muted">
              <Clock className="h-4 w-4" aria-hidden="true" />
              Nacharbeiten
            </h3>
            {wrongTasks.length === 0 ? (
              <Alert tone="success" title="Keine offenen oder fehlerhaften Aufgaben">
                Alle Aufgaben sind als erledigt mit voller Punktzahl markiert. Trage bei Bedarf oben Korrekturen ein.
              </Alert>
            ) : (
              <>
                <p className="text-sm leading-relaxed text-muted">
                  {wrongTasks.length} {wrongTasks.length === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} noch offen, als schwer
                  markiert oder nicht vollständig gelöst. Übernimm sie direkt als Lernaufgaben oder Karteikarten:
                </p>
                <ul className="mt-2.5 flex flex-wrap gap-1.5">
                  {wrongTasks.map((task) => (
                    <li
                      key={task.no}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1 text-[0.7rem] text-foreground"
                    >
                      <span className="font-semibold tabular-nums text-muted">Aufgabe {task.no}</span>
                      {task.note ? <span className="max-w-[220px] truncate text-muted">· {task.note}</span> : null}
                    </li>
                  ))}
                </ul>
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleConvert('tasks')}
                    loading={converting === 'tasks'}
                    disabled={createdTasks > 0 || converting !== null}
                  >
                    {createdTasks > 0 ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                    ) : (
                      <ListTodo className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {createdTasks > 0 ? `${createdTasks} Lernaufgaben angelegt` : 'Als Lernaufgaben anlegen'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleConvert('cards')}
                    loading={converting === 'cards'}
                    disabled={createdCards > 0 || converting !== null}
                  >
                    {createdCards > 0 ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                    ) : (
                      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {createdCards > 0 ? `${createdCards} Karteikarten angelegt` : 'Als Karteikarten anlegen'}
                  </Button>
                </div>
              </>
            )}
          </section>

          <section>
            <h3 className="mb-2 text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-muted">Notizen zum Versuch</h3>
            <Textarea
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Was lief gut? Was nimmst du dir für die nächste Probeklausur vor? Zeitmanagement, Rechenwege, Formulierungen …"
            />
          </section>
        </div>

        <DialogFooter className="border-t border-border pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Schließen
          </Button>
          <Button onClick={() => void handleSave()} loading={saving}>
            <Save className="h-4 w-4" aria-hidden="true" />
            Änderungen speichern
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
