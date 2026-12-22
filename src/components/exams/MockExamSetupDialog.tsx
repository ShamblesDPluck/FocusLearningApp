import { useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Timer, Trash2, Upload } from 'lucide-react';
import { api, extractErrorMessage } from '@/lib/api';
import { toast } from '@/stores/toast';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { GradeScaleEditor } from './GradeScaleEditor';
import type { Exam, ExamOptions, GradeThreshold, MockExam, PdfOption, TaskMark } from './types';
import { DEFAULT_GRADE_SCALE, normalizeTaskMarks } from './utils';

interface MockExamSetupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mockExam: MockExam | null;
  options: ExamOptions;
  exams: Exam[];
  onSaved: (exam: MockExam) => void | Promise<void>;
}

function defaultTasks(): TaskMark[] {
  return [{ no: 1, maxPoints: 10, earnedPoints: null, status: 'offen', note: '' }];
}

function resetTaskNumbers(tasks: TaskMark[]): TaskMark[] {
  return tasks.map((task, index) => ({ ...task, no: index + 1 }));
}

export function MockExamSetupDialog({ open, onOpenChange, mockExam, options, exams, onSaved }: MockExamSetupDialogProps) {
  const [title, setTitle] = useState('');
  const [moduleId, setModuleId] = useState('');
  const [examId, setExamId] = useState('');
  const [pdfFileId, setPdfFileId] = useState('');
  const [solutionPdfFileId, setSolutionPdfFileId] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('90');
  const [warningsText, setWarningsText] = useState('10, 5');
  const [gradeScale, setGradeScale] = useState<GradeThreshold[]>(() => DEFAULT_GRADE_SCALE.map((row) => ({ ...row })));
  const [taskMarks, setTaskMarks] = useState<TaskMark[]>(defaultTasks);
  const [localPdfs, setLocalPdfs] = useState<PdfOption[]>(options.pdfs ?? []);
  const [uploading, setUploading] = useState<'exam' | 'solution' | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLocalPdfs(options.pdfs ?? []);
    if (mockExam) {
      setTitle(mockExam.title);
      setModuleId(mockExam.moduleId ?? '');
      setExamId(mockExam.examId ?? '');
      setPdfFileId(mockExam.pdfFileId ?? '');
      setSolutionPdfFileId(mockExam.solutionPdfFileId ?? '');
      setDurationMinutes(String(mockExam.durationMinutes ?? 90));
      setWarningsText((mockExam.timeWarnings?.length ? mockExam.timeWarnings : [10, 5]).join(', '));
      setGradeScale(
        mockExam.gradeScale?.length
          ? mockExam.gradeScale.map((row) => ({ ...row }))
          : DEFAULT_GRADE_SCALE.map((row) => ({ ...row })),
      );
      setTaskMarks(mockExam.taskMarks?.length ? normalizeTaskMarks(mockExam.taskMarks) : defaultTasks());
    } else {
      setTitle('');
      setModuleId('');
      setExamId('');
      setPdfFileId('');
      setSolutionPdfFileId('');
      setDurationMinutes('90');
      setWarningsText('10, 5');
      setGradeScale(DEFAULT_GRADE_SCALE.map((row) => ({ ...row })));
      setTaskMarks(defaultTasks());
    }
    setUploading(null);
    setSaving(false);
  }, [open, mockExam, options.pdfs]);

  // Falls die PDF-Auswahl auf ein nicht (mehr) gelistetes Dokument zeigt, sichtbar halten.
  const examPdfMissing = Boolean(pdfFileId) && !localPdfs.some((pdf) => pdf.id === pdfFileId);
  const solutionPdfMissing = Boolean(solutionPdfFileId) && !localPdfs.some((pdf) => pdf.id === solutionPdfFileId);

  const totalMaxPoints = useMemo(
    () => taskMarks.reduce((sum, task) => sum + (Number(task.maxPoints) || 0), 0),
    [taskMarks],
  );

  const handleUpload = async (file: File | null, target: 'exam' | 'solution') => {
    if (!file) return;
    if (file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Nur PDF-Dateien', 'Bitte wähle eine PDF-Datei als Klausur oder Musterlösung aus.');
      return;
    }
    if (file.size > 110 * 1024 * 1024) {
      toast.error('Datei zu groß', 'PDF-Dateien dürfen höchstens 110 MB groß sein.');
      return;
    }
    setUploading(target);
    try {
      const res = await api.upload<{ pdf?: { id: string; uploadId?: string; upload_id?: string; name?: string } }>(
        '/files/upload?kind=pdf',
        file,
      );
      const pdf = res?.pdf;
      if (!pdf?.id) throw new Error('Der Server hat keine PDF-Metadaten zurückgegeben.');
      const newPdf: PdfOption = {
        id: pdf.id,
        uploadId: pdf.uploadId ?? pdf.upload_id ?? '',
        name: pdf.name ?? file.name,
        moduleId: null,
      };
      setLocalPdfs((prev) => [newPdf, ...prev.filter((item) => item.id !== newPdf.id)]);
      if (target === 'exam') setPdfFileId(newPdf.id);
      else setSolutionPdfFileId(newPdf.id);
      toast.success('PDF hochgeladen', `${newPdf.name} steht für die Probeklausur bereit.`);
    } catch (error) {
      toast.error('PDF-Upload fehlgeschlagen', extractErrorMessage(error));
    } finally {
      setUploading(null);
    }
  };

  const patchTask = (index: number, patch: Partial<TaskMark>) => {
    setTaskMarks((prev) =>
      resetTaskNumbers(
        prev.map((task, i) => {
          if (i !== index) return task;
          const next = { ...task, ...patch };
          if (patch.maxPoints !== undefined) {
            const max = Math.max(0, Number(patch.maxPoints) || 0);
            next.maxPoints = max;
            if (next.earnedPoints !== null && next.earnedPoints > max) next.earnedPoints = max;
          }
          return next;
        }),
      ),
    );
  };

  const handleSave = async () => {
    if (saving) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast.error('Titel fehlt', 'Bitte gib einen Titel für die Probeklausur ein.');
      return;
    }
    const duration = Math.round(Number(durationMinutes));
    if (!Number.isFinite(duration) || duration < 5 || duration > 600) {
      toast.error('Ungültige Dauer', 'Die Bearbeitungszeit muss zwischen 5 und 600 Minuten liegen.');
      return;
    }
    if (taskMarks.length === 0) {
      toast.error('Keine Aufgaben', 'Lege mindestens eine Aufgabe mit Maximalpunkten an.');
      return;
    }
    if (taskMarks.some((task) => !(Number(task.maxPoints) > 0))) {
      toast.error('Ungültige Punkte', 'Jede Aufgabe braucht mehr als 0 Maximalpunkte.');
      return;
    }
    const warnings = Array.from(
      new Set(
        warningsText
          .split(/[,\s;]+/)
          .map((part) => Number(part.trim()))
          .filter((n) => Number.isFinite(n) && n > 0 && n <= duration)
          .map((n) => Math.round(n)),
      ),
    ).sort((a, b) => b - a);
    const cleanScale = gradeScale
      .map((row) => ({
        grade: Math.min(5, Math.max(1, Math.round((Number(row.grade) || 5) * 10) / 10)),
        minPercent: Math.min(100, Math.max(0, Math.round(Number(row.minPercent) || 0))),
      }))
      .sort((a, b) => b.minPercent - a.minPercent);
    if (cleanScale.length === 0) {
      toast.error('Notenschlüssel fehlt', 'Lege mindestens eine Notenstufe an oder stelle den Standard wieder her.');
      return;
    }
    const cleanTasks = normalizeTaskMarks(taskMarks).map((task) => ({
      ...task,
      earnedPoints: mockExam ? task.earnedPoints : null,
      status: mockExam ? task.status : ('offen' as const),
      note: mockExam ? task.note : '',
    }));

    setSaving(true);
    try {
      const payload = {
        title: cleanTitle,
        moduleId: moduleId || null,
        examId: examId || null,
        pdfFileId: pdfFileId || null,
        solutionPdfFileId: solutionPdfFileId || null,
        durationMinutes: duration,
        timeWarnings: warnings,
        gradeScale: cleanScale,
        taskMarks: cleanTasks,
      };
      const saved = mockExam
        ? await api.patch<{ mockExam: MockExam }>(`/mock-exams/${mockExam.id}`, payload)
        : await api.post<{ mockExam: MockExam }>('/mock-exams', payload);
      toast.success(
        mockExam ? 'Probeklausur aktualisiert' : 'Probeklausur angelegt',
        mockExam ? `${cleanTitle} wurde gespeichert.` : `${cleanTitle} ist bereit zum Start.`,
      );
      await onSaved(saved.mockExam);
    } catch (error) {
      toast.error('Speichern fehlgeschlagen', extractErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const examPdfName = localPdfs.find((pdf) => pdf.id === pdfFileId)?.name;
  const solutionPdfName = localPdfs.find((pdf) => pdf.id === solutionPdfFileId)?.name;

  return (
    <Dialog open={open} onOpenChange={(next) => (!saving && !uploading ? onOpenChange(next) : undefined)}>
      <DialogContent size="xl" className="max-w-3xl">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card2 text-primary">
              <Timer className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <DialogTitle>{mockExam ? 'Probeklausur bearbeiten' : 'Neue Probeklausur'}</DialogTitle>
              <DialogDescription>
                Lege Klausur-PDF, Bearbeitungszeit, Aufgaben und Notenschlüssel fest. Während der Simulation läuft ein
                Prüfungstimer mit automatischer Abgabe.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5">
          <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Titel *" htmlFor="mock-title" className="sm:col-span-2">
              <Input
                id="mock-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="z. B. Probeklausur Algorithmen – SS 2026"
                maxLength={160}
                autoFocus
              />
            </Field>
            <Field label="Studienfach" htmlFor="mock-module">
              <Select id="mock-module" value={moduleId} onChange={(event) => setModuleId(event.target.value)}>
                <option value="">Kein Fach zugeordnet</option>
                {options.modules.map((module) => (
                  <option key={module.id} value={module.id}>
                    {module.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Bezug zur Prüfung (optional)" htmlFor="mock-exam-link" hint="Für den Vergleich mit früheren Versuchen">
              <Select id="mock-exam-link" value={examId} onChange={(event) => setExamId(event.target.value)}>
                <option value="">Keine Prüfung verknüpft</option>
                {exams.map((exam) => (
                  <option key={exam.id} value={exam.id}>
                    {exam.name} ({exam.date})
                  </option>
                ))}
              </Select>
            </Field>
          </section>

          <section>
            <h3 className="mb-2.5 text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-muted">Klausurunterlagen</h3>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label="Klausur-PDF" htmlFor="mock-pdf" hint={examPdfName ? `Ausgewählt: ${examPdfName}` : 'Optional – du kannst auch analog auf Papier schreiben'}>
                <div className="flex items-center gap-2">
                  <Select id="mock-pdf" value={pdfFileId} onChange={(event) => setPdfFileId(event.target.value)}>
                    <option value="">Keine PDF ausgewählt</option>
                    {examPdfMissing ? <option value={pdfFileId}>Aktuell verknüpfte PDF</option> : null}
                    {localPdfs.map((pdf) => (
                      <option key={pdf.id} value={pdf.id}>
                        {pdf.name}
                      </option>
                    ))}
                  </Select>
                  <label
                    htmlFor="mock-pdf-upload"
                    className={`${buttonVariants({ variant: 'secondary', size: 'icon' })} shrink-0 cursor-pointer ${uploading ? 'pointer-events-none opacity-50' : ''}`}
                    title="PDF hochladen"
                    aria-label="Klausur-PDF hochladen"
                  >
                    {uploading === 'exam' ? (
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
                    ) : (
                      <Upload className="h-4 w-4" aria-hidden="true" />
                    )}
                  </label>
                  <input
                    id="mock-pdf-upload"
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      event.target.value = '';
                      void handleUpload(file, 'exam');
                    }}
                    disabled={Boolean(uploading)}
                  />
                </div>
              </Field>
              <Field
                label="Musterlösungs-PDF (optional)"
                htmlFor="mock-solution-pdf"
                hint={solutionPdfName ? `Ausgewählt: ${solutionPdfName}` : 'Wird nach der Abgabe optional angezeigt'}
              >
                <div className="flex items-center gap-2">
                  <Select
                    id="mock-solution-pdf"
                    value={solutionPdfFileId}
                    onChange={(event) => setSolutionPdfFileId(event.target.value)}
                  >
                    <option value="">Keine Musterlösung</option>
                    {solutionPdfMissing ? <option value={solutionPdfFileId}>Aktuell verknüpfte PDF</option> : null}
                    {localPdfs.map((pdf) => (
                      <option key={pdf.id} value={pdf.id}>
                        {pdf.name}
                      </option>
                    ))}
                  </Select>
                  <label
                    htmlFor="mock-solution-upload"
                    className={`${buttonVariants({ variant: 'secondary', size: 'icon' })} shrink-0 cursor-pointer ${uploading ? 'pointer-events-none opacity-50' : ''}`}
                    title="Musterlösung hochladen"
                    aria-label="Musterlösungs-PDF hochladen"
                  >
                    {uploading === 'solution' ? (
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
                    ) : (
                      <Upload className="h-4 w-4" aria-hidden="true" />
                    )}
                  </label>
                  <input
                    id="mock-solution-upload"
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      event.target.value = '';
                      void handleUpload(file, 'solution');
                    }}
                    disabled={Boolean(uploading)}
                  />
                </div>
              </Field>
            </div>
          </section>

          <section>
            <h3 className="mb-2.5 text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-muted">Zeit &amp; Warnungen</h3>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label="Bearbeitungszeit (Minuten) *" htmlFor="mock-duration">
                <Input
                  id="mock-duration"
                  type="number"
                  min={5}
                  max={600}
                  step={5}
                  value={durationMinutes}
                  onChange={(event) => setDurationMinutes(event.target.value)}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[60, 90, 120, 180].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setDurationMinutes(String(value))}
                      className="rounded-lg border border-border bg-card2 px-2.5 py-1 text-[0.7rem] font-medium text-muted transition-colors hover:bg-hover hover:text-foreground"
                    >
                      {value} Min.
                    </button>
                  ))}
                </div>
              </Field>
              <Field
                label="Zeitwarnungen (Minuten vor Ende)"
                htmlFor="mock-warnings"
                hint="Kommagetrennt, z. B. 10, 5 – erscheint als Hinweis und Meldung"
              >
                <Input
                  id="mock-warnings"
                  value={warningsText}
                  onChange={(event) => setWarningsText(event.target.value)}
                  placeholder="10, 5"
                />
              </Field>
            </div>
          </section>

          <section>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-[0.8125rem] font-semibold uppercase tracking-[0.08em] text-muted">
                <FileText className="h-4 w-4" aria-hidden="true" />
                Aufgabenübersicht
                <span className="rounded-full border border-border bg-card2 px-2 py-0.5 text-[0.65rem] font-medium normal-case tracking-normal text-muted">
                  {taskMarks.length} Aufgaben · {totalMaxPoints} Punkte
                </span>
              </h3>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setTaskMarks((prev) =>
                    resetTaskNumbers([...prev, { no: prev.length + 1, maxPoints: 10, earnedPoints: null, status: 'offen', note: '' }]),
                  )
                }
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Aufgabe hinzufügen
              </Button>
            </div>
            <div className="space-y-2">
              {taskMarks.map((task, index) => (
                <div key={index} className="flex items-center gap-2.5 rounded-xl border border-border bg-card2/45 px-3 py-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-xs font-semibold text-muted">
                    {index + 1}
                  </span>
                  <span className="flex-1 text-[0.8125rem] text-foreground">Aufgabe {index + 1}</span>
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min={1}
                      max={1000}
                      step={1}
                      value={task.maxPoints}
                      onChange={(event) => patchTask(index, { maxPoints: Math.max(0, Number(event.target.value) || 0) })}
                      className="h-8 w-20 text-center tabular-nums"
                      aria-label={`Maximalpunkte für Aufgabe ${index + 1}`}
                    />
                    <span className="text-xs text-muted">Punkte</span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="text-muted hover:text-danger"
                    onClick={() => setTaskMarks((prev) => resetTaskNumbers(prev.filter((_, i) => i !== index)))}
                    disabled={taskMarks.length <= 1}
                    aria-label={`Aufgabe ${index + 1} entfernen`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>
          </section>

          <GradeScaleEditor value={gradeScale} onChange={setGradeScale} />
        </div>

        <DialogFooter className="border-t border-border pt-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving || Boolean(uploading)}>
            Abbrechen
          </Button>
          <Button onClick={() => void handleSave()} loading={saving} disabled={Boolean(uploading)}>
            {mockExam ? 'Änderungen speichern' : 'Probeklausur anlegen'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
