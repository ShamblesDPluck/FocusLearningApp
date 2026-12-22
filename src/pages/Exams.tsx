import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Award,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  GraduationCap,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react';
import { api, extractErrorMessage } from '@/lib/api';
import { formatDateTime, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ExamDialog } from '@/components/exams/ExamDialog';
import { ExamsOverview } from '@/components/exams/ExamsOverview';
import { MockExamResult } from '@/components/exams/MockExamResult';
import { MockExamRunner } from '@/components/exams/MockExamRunner';
import { MockExamSetupDialog } from '@/components/exams/MockExamSetupDialog';
import {
  MOCK_STATUS_LABELS,
  type Exam,
  type ExamOptions,
  type FinishMockPayload,
  type MockExam,
} from '@/components/exams/types';
import { formatGrade } from '@/components/exams/utils';

type ExamsTab = 'overview' | 'mock';
const EMPTY_OPTIONS: ExamOptions = { modules: [], semesters: [], pdfs: [] };

function mockStatusBadge(status: MockExam['status']) {
  if (status === 'completed') return 'success' as const;
  if (status === 'running') return 'warning' as const;
  return 'neutral' as const;
}

function mockPercent(mock: MockExam): number | null {
  if (mock.points === null || mock.maxPoints === null || mock.maxPoints <= 0) return null;
  return (mock.points / mock.maxPoints) * 100;
}

export default function Exams() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: ExamsTab = searchParams.get('tab') === 'probeklausur' ? 'mock' : 'overview';
  const openExamParam = searchParams.get('open');

  const [options, setOptions] = useState<ExamOptions>(EMPTY_OPTIONS);
  const [exams, setExams] = useState<Exam[]>([]);
  const [mockExams, setMockExams] = useState<MockExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [examDialogOpen, setExamDialogOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [deleteExam, setDeleteExam] = useState<Exam | null>(null);
  const [deletingExam, setDeletingExam] = useState(false);

  const [mockSetupOpen, setMockSetupOpen] = useState(false);
  const [editingMock, setEditingMock] = useState<MockExam | null>(null);
  const [deleteMock, setDeleteMock] = useState<MockExam | null>(null);
  const [deletingMock, setDeletingMock] = useState(false);
  const [runningExam, setRunningExam] = useState<MockExam | null>(null);
  const [resultExam, setResultExam] = useState<MockExam | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [repeatingId, setRepeatingId] = useState<string | null>(null);

  const load = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [optRes, examsRes, mockRes] = await Promise.all([
        api.get<ExamOptions>('/exams/options'),
        api.get<{ exams: Exam[] }>('/exams'),
        api.get<{ mockExams: MockExam[] }>('/mock-exams'),
      ]);
      setOptions({
        modules: optRes.modules ?? [],
        semesters: optRes.semesters ?? [],
        pdfs: optRes.pdfs ?? [],
      });
      setExams(examsRes.exams ?? []);
      setMockExams(mockRes.mockExams ?? []);
      setLoadError(null);
    } catch (error) {
      setLoadError(extractErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
  }, [load]);

  // Laufende Simulation nach Reload automatisch fortsetzen.
  useEffect(() => {
    if (runningExam || resultExam) return;
    const running = mockExams.find((item) => item.status === 'running');
    if (running) setRunningExam(running);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mockExams]);

  // ?open=<examId> öffnet die Bearbeitung, sobald die Daten geladen sind.
  useEffect(() => {
    if (loading || !openExamParam) return;
    const found = exams.find((exam) => exam.id === openExamParam);
    if (found) {
      setEditingExam(found);
      setExamDialogOpen(true);
    }
    const next = new URLSearchParams(searchParams);
    next.delete('open');
    setSearchParams(next, { replace: true });
  }, [loading, openExamParam, exams, searchParams, setSearchParams]);

  const changeTab = (next: string) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'mock') params.set('tab', 'probeklausur');
    else params.delete('tab');
    setSearchParams(params, { replace: true });
  };

  const openNewExam = () => {
    setEditingExam(null);
    setExamDialogOpen(true);
  };

  const openEditExam = (exam: Exam) => {
    setEditingExam(exam);
    setExamDialogOpen(true);
  };

  const handleExamSaved = async () => {
    setExamDialogOpen(false);
    setEditingExam(null);
    await load();
  };

  const handleExamRefresh = async () => {
    await load();
  };

  const confirmDeleteExam = async () => {
    if (!deleteExam || deletingExam) return;
    setDeletingExam(true);
    try {
      await api.delete(`/exams/${deleteExam.id}`);
      toast.success('Prüfung gelöscht', `${deleteExam.name} wurde entfernt.`);
      setDeleteExam(null);
      await load();
    } catch (error) {
      toast.error('Löschen fehlgeschlagen', extractErrorMessage(error));
    } finally {
      setDeletingExam(false);
    }
  };

  const openNewMock = () => {
    setEditingMock(null);
    setMockSetupOpen(true);
  };

  const openEditMock = (mock: MockExam) => {
    setEditingMock(mock);
    setMockSetupOpen(true);
  };

  const handleMockSaved = async () => {
    setMockSetupOpen(false);
    setEditingMock(null);
    await load();
  };

  const confirmDeleteMock = async () => {
    if (!deleteMock || deletingMock) return;
    setDeletingMock(true);
    try {
      await api.delete(`/mock-exams/${deleteMock.id}`);
      toast.success('Probeklausur gelöscht', `${deleteMock.title} wurde entfernt.`);
      if (resultExam?.id === deleteMock.id) setResultExam(null);
      setDeleteMock(null);
      await load();
    } catch (error) {
      toast.error('Löschen fehlgeschlagen', extractErrorMessage(error));
    } finally {
      setDeletingMock(false);
    }
  };

  const handleStartMock = async (mock: MockExam) => {
    if (startingId) return;
    if (mock.status === 'running') {
      setRunningExam(mock);
      return;
    }
    const otherRunning = mockExams.find((item) => item.status === 'running' && item.id !== mock.id);
    if (otherRunning) {
      toast.warning(
        'Eine andere Probeklausur läuft noch',
        'Setze die laufende Simulation fort oder gib sie zuerst ab.',
      );
      setRunningExam(otherRunning);
      return;
    }
    setStartingId(mock.id);
    try {
      const res = await api.post<{ mockExam: MockExam }>(`/mock-exams/${mock.id}/start`, {});
      setRunningExam(res.mockExam);
      toast.info('Probeklausur gestartet', `${res.mockExam.durationMinutes} Minuten Bearbeitungszeit – viel Erfolg!`);
      await load();
    } catch (error) {
      toast.error('Start fehlgeschlagen', extractErrorMessage(error));
    } finally {
      setStartingId(null);
    }
  };

  const handleFinishMock = useCallback(
    async (payload: FinishMockPayload) => {
      const current = runningExam;
      if (!current) return;
      try {
        const res = await api.post<{ mockExam: MockExam }>(`/mock-exams/${current.id}/finish`, {
          taskMarks: payload.taskMarks,
          points: payload.points,
          maxPoints: payload.maxPoints,
        });
        setRunningExam(null);
        setResultExam(res.mockExam);
        if (payload.auto) {
          toast.warning(
            'Zeit abgelaufen – automatisch abgegeben',
            'Deine Antworten wurden gespeichert. Prüfe jetzt die Auswertung.',
          );
        } else {
          toast.success('Probeklausur abgegeben', 'Die Auswertung ist geöffnet.');
        }
        await load();
      } catch (error) {
        toast.error('Abgabe fehlgeschlagen', extractErrorMessage(error));
        throw error;
      }
    },
    [load, runningExam],
  );

  const handleResultUpdated = async (updated: MockExam) => {
    setResultExam(updated);
    await load();
  };

  const handleRepeatMock = async (mock: MockExam) => {
    if (repeatingId) return;
    setRepeatingId(mock.id);
    try {
      await api.post<{ mockExam: MockExam }>('/mock-exams', {
        title: mock.title,
        moduleId: mock.moduleId,
        examId: mock.examId,
        pdfFileId: mock.pdfFileId,
        solutionPdfFileId: mock.solutionPdfFileId,
        durationMinutes: mock.durationMinutes,
        timeWarnings: mock.timeWarnings,
        gradeScale: mock.gradeScale,
        taskMarks: (mock.taskMarks?.length ? mock.taskMarks : [{ no: 1, maxPoints: 10, earnedPoints: null, status: 'offen', note: '' }]).map(
          (task, index) => ({
            ...task,
            no: index + 1,
            earnedPoints: null,
            status: 'offen' as const,
            note: '',
          }),
        ),
        errorTopics: [],
        notes: '',
      });
      toast.success('Wiederholung angelegt', 'Der neue Versuch ist geplant und startbereit.');
      await load();
    } catch (error) {
      toast.error('Wiederholung konnte nicht angelegt werden', extractErrorMessage(error));
    } finally {
      setRepeatingId(null);
    }
  };

  const mockSummary = useMemo(() => {
    const completed = mockExams.filter((item) => item.status === 'completed');
    const planned = mockExams.filter((item) => item.status === 'planned');
    const running = mockExams.filter((item) => item.status === 'running');
    const percents = completed.map(mockPercent).filter((value): value is number => value !== null);
    const best = percents.length ? Math.max(...percents) : null;
    const average = percents.length ? percents.reduce((sum, value) => sum + value, 0) / percents.length : null;
    return { completed: completed.length, planned: planned.length, running: running.length, best, average };
  }, [mockExams]);

  return (
    <div>
      <PageHeader
        eyebrow="Prüfungsphase"
        title="Prüfungen"
        description={
          tab === 'overview'
            ? 'Behalte alle Prüfungen, deinen Lernfortschritt und den zeitlichen Puffer im Blick. Die Ampel bewertet ausschließlich deinen Lernplan.'
            : 'Simuliere Prüfungen unter realen Bedingungen mit Timer, Aufgabenübersicht, Notenschlüssel und anschließender Fehleranalyse.'
        }
        actions={
          tab === 'overview' ? (
            <Button onClick={openNewExam}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Neue Prüfung
            </Button>
          ) : (
            <Button onClick={openNewMock}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Neue Probeklausur
            </Button>
          )
        }
      />

      {loadError ? (
        <div className="mb-5">
          <ErrorState message={loadError} onRetry={() => void load(true)} />
        </div>
      ) : null}

      <Tabs value={tab} onValueChange={changeTab}>
        <TabsList aria-label="Prüfungsbereiche">
          <TabsTrigger value="overview">
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
            Prüfungsübersicht
            {exams.length > 0 ? (
              <span className="rounded-full bg-hover px-1.5 py-0.5 text-[0.65rem] font-semibold tabular-nums text-muted">
                {exams.length}
              </span>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="mock">
            <Timer className="h-4 w-4" aria-hidden="true" />
            Probeklausur
            {mockExams.length > 0 ? (
              <span className="rounded-full bg-hover px-1.5 py-0.5 text-[0.65rem] font-semibold tabular-nums text-muted">
                {mockExams.length}
              </span>
            ) : null}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-5">
          {loading && exams.length === 0 ? (
            <LoadingState label="Prüfungen werden geladen …" />
          ) : (
            <ExamsOverview
              exams={exams}
              loading={loading}
              onNew={openNewExam}
              onEdit={openEditExam}
              onDelete={(exam) => setDeleteExam(exam)}
            />
          )}
        </TabsContent>

        <TabsContent value="mock" className="mt-5">
          {loading && mockExams.length === 0 ? (
            <LoadingState label="Probeklausuren werden geladen …" />
          ) : (
            <div className="space-y-5">
              {mockExams.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Card className="flex items-center gap-3.5 p-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card2 text-success">
                      <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs text-muted">Abgeschlossene Versuche</p>
                      <p className="text-sm font-semibold tabular-nums text-foreground">
                        {mockSummary.completed} · {mockSummary.planned} geplant
                        {mockSummary.running > 0 ? ` · ${mockSummary.running} läuft` : ''}
                      </p>
                    </div>
                  </Card>
                  <Card className="flex items-center gap-3.5 p-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card2 text-primary">
                      <Award className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs text-muted">Bestes Ergebnis</p>
                      <p className="text-sm font-semibold tabular-nums text-foreground">
                        {mockSummary.best === null ? '–' : formatPercent(mockSummary.best, 1)}
                      </p>
                    </div>
                  </Card>
                  <Card className="flex items-center gap-3.5 p-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card2 text-warning">
                      <Clock className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs text-muted">Durchschnitt</p>
                      <p className="text-sm font-semibold tabular-nums text-foreground">
                        {mockSummary.average === null ? '–' : formatPercent(mockSummary.average, 1)}
                      </p>
                    </div>
                  </Card>
                </div>
              ) : null}

              {mockExams.length === 0 ? (
                <EmptyState
                  icon={Timer}
                  title="Noch keine Probeklausur angelegt"
                  description="Erstelle eine Prüfungssimulation mit PDF, Bearbeitungszeit, Aufgaben und Notenschlüssel. Nach der Abgabe erhältst du eine Auswertung mit Fehleranalyse und Vergleich zu früheren Versuchen."
                  action={
                    <Button onClick={openNewMock}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Erste Probeklausur anlegen
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {mockExams.map((mock) => {
                    const percent = mockPercent(mock);
                    const isRunning = mock.status === 'running';
                    const isCompleted = mock.status === 'completed';
                    return (
                      <Card key={mock.id} className="p-4">
                        <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
                          <div className="flex min-w-0 flex-1 items-start gap-3.5">
                            <span
                              className={cn(
                                'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border',
                                isCompleted
                                  ? 'border-success/25 bg-success/10 text-success'
                                  : isRunning
                                    ? 'border-warning/25 bg-warning/10 text-warning'
                                    : 'border-border bg-card2 text-primary',
                              )}
                            >
                              {isCompleted ? (
                                <Award className="h-5 w-5" aria-hidden="true" />
                              ) : isRunning ? (
                                <Clock className="h-5 w-5" aria-hidden="true" />
                              ) : (
                                <FileText className="h-5 w-5" aria-hidden="true" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="truncate text-[0.95rem] font-semibold text-foreground">{mock.title}</h3>
                                <Badge variant={mockStatusBadge(mock.status)}>{MOCK_STATUS_LABELS[mock.status]}</Badge>
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                                {mock.moduleName ? (
                                  <span className="inline-flex items-center gap-1.5">
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{ backgroundColor: mock.moduleColor || 'var(--primary)' }}
                                      aria-hidden="true"
                                    />
                                    {mock.moduleName}
                                  </span>
                                ) : null}
                                <span className="inline-flex items-center gap-1.5">
                                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                  {mock.durationMinutes} Min.
                                </span>
                                <span className="inline-flex max-w-[260px] items-center gap-1.5">
                                  <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span className="truncate">{mock.pdfName ?? 'Keine PDF'}</span>
                                </span>
                                {mock.completedAt ? (
                                  <span className="inline-flex items-center gap-1.5">
                                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                                    {formatDateTime(mock.completedAt)}
                                  </span>
                                ) : mock.startedAt ? (
                                  <span className="inline-flex items-center gap-1.5">
                                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                                    gestartet {formatDateTime(mock.startedAt)}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5">
                                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                                    angelegt {formatDateTime(mock.createdAt)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 xl:justify-end">
                            {isCompleted ? (
                              <div className="mr-2 flex items-center gap-4">
                                <div className="text-right">
                                  <p className="text-[0.65rem] uppercase tracking-wide text-muted">Ergebnis</p>
                                  <p className="text-sm font-semibold tabular-nums text-foreground">
                                    {percent === null ? '–' : formatPercent(Math.min(100, percent), 1)}
                                  </p>
                                </div>
                                <div className="text-right">
                                  <p className="text-[0.65rem] uppercase tracking-wide text-muted">Note</p>
                                  <p className="text-sm font-semibold tabular-nums text-primary">{formatGrade(mock.grade)}</p>
                                </div>
                              </div>
                            ) : null}

                            {isCompleted ? (
                              <Button variant="secondary" size="sm" onClick={() => setResultExam(mock)}>
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                Ergebnis
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                onClick={() => void handleStartMock(mock)}
                                loading={startingId === mock.id}
                              >
                                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                                {isRunning ? 'Fortsetzen' : 'Starten'}
                              </Button>
                            )}
                            {!isCompleted && !isRunning ? (
                              <Button variant="ghost" size="sm" onClick={() => openEditMock(mock)}>
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                Bearbeiten
                              </Button>
                            ) : null}
                            {isCompleted ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => void handleRepeatMock(mock)}
                                loading={repeatingId === mock.id}
                                title="Neuen Versuch mit gleichen Einstellungen anlegen"
                              >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                Wiederholen
                              </Button>
                            ) : null}
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="text-muted hover:text-danger"
                              onClick={() => setDeleteMock(mock)}
                              aria-label={`Probeklausur ${mock.title} löschen`}
                              title="Probeklausur löschen"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                        {isCompleted && mock.taskMarks.length > 0 ? (
                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-[0.6875rem] text-muted">
                            <span>
                              {mock.taskMarks.length} Aufgaben ·{' '}
                              {mock.taskMarks.filter((task) => task.status === 'erledigt').length} erledigt ·{' '}
                              {mock.taskMarks.filter((task) => task.status === 'schwer').length} schwer
                            </span>
                            {mock.errorTopics.length > 0 ? (
                              <span>Fehlerthemen: {mock.errorTopics.map((item) => item.topic).join(', ')}</span>
                            ) : null}
                            {mock.notes ? <span className="line-clamp-1 max-w-xl">Notiz: {mock.notes}</span> : null}
                          </div>
                        ) : null}
                      </Card>
                    );
                  })}
                </div>
              )}

              {mockExams.some((item) => item.status === 'completed') ? (
                <Alert tone="info">
                  Tipp: Über „Wiederholen“ legst du einen neuen Versuch mit identischen Einstellungen an. Die Ergebnisse
                  werden in der Auswertung automatisch miteinander verglichen.
                </Alert>
              ) : null}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <ExamDialog
        open={examDialogOpen}
        onOpenChange={(open) => {
          setExamDialogOpen(open);
          if (!open) setEditingExam(null);
        }}
        exam={editingExam}
        options={options}
        onSaved={handleExamSaved}
        onRefresh={handleExamRefresh}
      />

      <MockExamSetupDialog
        open={mockSetupOpen}
        onOpenChange={(open) => {
          setMockSetupOpen(open);
          if (!open) setEditingMock(null);
        }}
        mockExam={editingMock}
        options={options}
        exams={exams}
        onSaved={handleMockSaved}
      />

      <MockExamResult
        open={Boolean(resultExam)}
        mockExam={resultExam}
        allMockExams={mockExams}
        onClose={() => setResultExam(null)}
        onUpdated={handleResultUpdated}
      />

      {runningExam ? (
        <MockExamRunner
          key={runningExam.id}
          mockExam={runningExam}
          onFinish={handleFinishMock}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteExam)}
        onOpenChange={(open) => {
          if (!open) setDeleteExam(null);
        }}
        title="Prüfung löschen?"
        description={
          deleteExam
            ? `„${deleteExam.name}“ und alle zugehörigen Themen werden gelöscht. Bereits erfasste Lernzeit bleibt in den Sitzungen erhalten. Diese Aktion kann nicht rückgängig gemacht werden.`
            : ''
        }
        confirmLabel="Prüfung löschen"
        danger
        loading={deletingExam}
        onConfirm={confirmDeleteExam}
      />

      <ConfirmDialog
        open={Boolean(deleteMock)}
        onOpenChange={(open) => {
          if (!open) setDeleteMock(null);
        }}
        title="Probeklausur löschen?"
        description={
          deleteMock
            ? `„${deleteMock.title}“ samt Aufgabenstand, Ergebnis und Fehleranalyse wird gelöscht. Die PDF-Datei bleibt in deiner Dateiablage. Diese Aktion kann nicht rückgängig gemacht werden.`
            : ''
        }
        confirmLabel="Probeklausur löschen"
        danger
        loading={deletingMock}
        onConfirm={confirmDeleteMock}
      />
    </div>
  );
}
