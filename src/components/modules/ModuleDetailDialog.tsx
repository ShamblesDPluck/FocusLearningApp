import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookMarked,
  CalendarDays,
  ExternalLink,
  GraduationCap,
  Layers,
  ListChecks,
  Loader2,
  NotebookPen,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Select } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { api, extractErrorMessage } from '@/lib/api';
import { formatDate, formatDateTime, formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { ModuleIcon } from './ModuleIcon';
import { TopicDialog } from './TopicDialog';
import {
  TOPIC_STATUS_LABELS,
  priorityLabel,
  type ModuleDetail,
  type ModuleRow,
  type Semester,
  type Topic,
} from './types';

interface ModuleDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  moduleId: string | null;
  semesters: Semester[];
  onChanged: () => void | Promise<void>;
  onEditModule: (module: ModuleRow) => void;
}

const TASK_STATUS_LABELS: Record<string, string> = {
  open: 'Offen',
  planned: 'Geplant',
  in_progress: 'In Bearbeitung',
  review: 'Wiederholen',
  done: 'Erledigt',
};

const TOPIC_BADGE: Record<Topic['status'], 'neutral' | 'default' | 'warning' | 'success'> = {
  offen: 'neutral',
  lernen: 'default',
  wiederholen: 'warning',
  erledigt: 'success',
};

export function ModuleDetailDialog({
  open,
  onOpenChange,
  moduleId,
  semesters,
  onChanged,
  onEditModule,
}: ModuleDetailDialogProps) {
  const [detail, setDetail] = useState<ModuleDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState('overview');
  const [topicDialogOpen, setTopicDialogOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);
  const [deleteTopicTarget, setDeleteTopicTarget] = useState<Topic | null>(null);
  const [updatingTopicId, setUpdatingTopicId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setDetail(null);
      setError(null);
      setTopicDialogOpen(false);
      setEditingTopic(null);
      setDeleteTopicTarget(null);
      return;
    }
    setTab('overview');
  }, [open, moduleId]);

  const loadDetail = useCallback(async () => {
    if (!moduleId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<ModuleDetail>(`/modules/${moduleId}`);
      setDetail(data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [moduleId]);

  useEffect(() => {
    if (!open || !moduleId) return;
    void loadDetail();
  }, [open, moduleId, reloadKey, loadDetail]);

  const refreshAll = async () => {
    setReloadKey((key) => key + 1);
    await onChanged();
  };

  const handleQuickStatus = async (topic: Topic, status: Topic['status']) => {
    if (status === topic.status || updatingTopicId) return;
    setUpdatingTopicId(topic.id);
    try {
      await api.patch(`/topics/${topic.id}`, { status });
      toast.success('Themenstatus aktualisiert', `${topic.name}: ${TOPIC_STATUS_LABELS[status]}`);
      await refreshAll();
    } catch (err) {
      toast.error('Status konnte nicht geändert werden', extractErrorMessage(err));
    } finally {
      setUpdatingTopicId(null);
    }
  };

  const handleDeleteTopic = async () => {
    if (!deleteTopicTarget) return;
    try {
      await api.delete(`/topics/${deleteTopicTarget.id}`);
      toast.success('Thema gelöscht', deleteTopicTarget.name);
      setDeleteTopicTarget(null);
      await refreshAll();
    } catch (err) {
      toast.error('Thema konnte nicht gelöscht werden', extractErrorMessage(err));
    }
  };

  const module = detail?.module ?? null;
  const archived = Boolean(module?.archived);
  const accent = module ? (archived ? 'var(--muted)' : module.color || '#818CF8') : 'var(--primary)';
  const semesterName = module?.semester_id ? semesters.find((semester) => semester.id === module.semester_id)?.name : '';
  const stats = module?.stats ?? null;
  const timePercent = stats && stats.targetMinutes > 0 ? Math.min(100, (stats.investedMinutes / stats.targetMinutes) * 100) : 0;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent size="full" className="p-0">
          {loading && !detail ? (
            <div className="p-6">
              <LoadingState label="Modul wird geladen …" />
            </div>
          ) : error && !detail ? (
            <div className="p-6">
              <DialogHeader>
                <DialogTitle>Modul konnte nicht geladen werden</DialogTitle>
                <DialogDescription>Bitte versuche es erneut.</DialogDescription>
              </DialogHeader>
              <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />
            </div>
          ) : module && detail && stats ? (
            <>
              <div className="sticky top-0 z-10 rounded-t-2xl border-b border-border bg-card/95 px-5 pb-4 pr-14 pt-5 backdrop-blur">
                <div className="flex items-start gap-3.5">
                  <span
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border"
                    style={{
                      backgroundColor: archived ? 'var(--card-2)' : `color-mix(in srgb, ${module.color || '#818CF8'} 16%, transparent)`,
                      borderColor: archived ? 'var(--border)' : `color-mix(in srgb, ${module.color || '#818CF8'} 34%, transparent)`,
                      color: accent,
                    }}
                  >
                    <ModuleIcon name={module.icon} className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <DialogTitle className="text-xl">{module.name}</DialogTitle>
                      {archived ? <Badge variant="neutral">Archiviert</Badge> : null}
                      <Badge variant="neutral">{module.ects > 0 ? `${module.ects} ECTS` : 'Ohne ECTS'}</Badge>
                      <Badge variant={module.priority >= 4 ? 'default' : 'outline'}>Priorität {priorityLabel(module.priority)}</Badge>
                    </div>
                    <DialogDescription className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span>{semesterName || 'Kein Semester zugeordnet'}</span>
                      <span aria-hidden="true">·</span>
                      <span>Schwierigkeit {module.difficulty}/10</span>
                      <span aria-hidden="true">·</span>
                      <span>{stats.sessionsCount} abgeschlossene {stats.sessionsCount === 1 ? 'Lernsitzung' : 'Lernsitzungen'}</span>
                    </DialogDescription>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-xl border border-border bg-card2/60 px-3 py-2">
                    <p className="text-[0.6875rem] text-muted">Lernzeit</p>
                    <p className="mt-0.5 truncate text-sm font-semibold tabular-nums text-foreground">
                      {formatMinutes(stats.investedMinutes)}
                      {stats.targetMinutes > 0 ? <span className="font-normal text-muted"> / {formatMinutes(stats.targetMinutes)}</span> : null}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-card2/60 px-3 py-2">
                    <p className="text-[0.6875rem] text-muted">Wissensstand</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">{stats.knowledge} %</p>
                  </div>
                  <div className="rounded-xl border border-border bg-card2/60 px-3 py-2">
                    <p className="text-[0.6875rem] text-muted">Themen erledigt</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                      {stats.topicsDone} / {stats.topicCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-card2/60 px-3 py-2">
                    <p className="text-[0.6875rem] text-muted">Aufgaben erledigt</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                      {stats.tasksDone} / {stats.taskCount}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-5">
                {error ? (
                  <Alert tone="warning" className="mb-4" title="Aktualisierung fehlgeschlagen">
                    {error}
                  </Alert>
                ) : null}

                <Tabs value={tab} onValueChange={setTab}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <TabsList>
                      <TabsTrigger value="overview">Übersicht</TabsTrigger>
                      <TabsTrigger value="topics">
                        Themen
                        <span className="ml-1 rounded-full bg-hover px-1.5 py-0.5 text-[0.65rem] tabular-nums text-muted">
                          {detail.topics.length}
                        </span>
                      </TabsTrigger>
                      <TabsTrigger value="relations">Beziehungen</TabsTrigger>
                    </TabsList>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onEditModule(module)}
                        disabled={loading && !detail}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Modul bearbeiten
                      </Button>
                    </div>
                  </div>

                  <TabsContent value="overview" className="mt-4">
                    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
                      <div className="space-y-4">
                        <section className="rounded-2xl border border-border bg-card2/40 p-4">
                          <h4 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted">Beschreibung</h4>
                          {module.description?.trim() ? (
                            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{module.description}</p>
                          ) : (
                            <p className="text-sm text-muted">Für dieses Modul ist noch keine Beschreibung hinterlegt.</p>
                          )}
                        </section>

                        <section className="rounded-2xl border border-border bg-card2/40 p-4">
                          <h4 className="mb-3 text-xs font-semibold uppercase tracking-[0.1em] text-muted">Fortschritt</h4>
                          <div className="space-y-4">
                            <div>
                              <div className="mb-1.5 flex items-baseline justify-between text-xs">
                                <span className="text-muted">Lernzeit</span>
                                <span className="font-medium tabular-nums text-foreground">
                                  {stats.targetMinutes > 0 ? `${Math.round(timePercent)} % des Ziels` : 'Kein Lernzeitziel festgelegt'}
                                </span>
                              </div>
                              <Progress
                                value={timePercent}
                                indicatorStyle={{ backgroundColor: accent }}
                                aria-label={`Lernzeitfortschritt ${Math.round(timePercent)} Prozent`}
                              />
                              <p className="mt-1.5 text-xs text-muted">
                                {formatMinutes(stats.investedMinutes)} gelernt
                                {stats.targetMinutes > 0 ? ` von ${formatMinutes(stats.targetMinutes)}` : ''}
                              </p>
                            </div>
                            <div>
                              <div className="mb-1.5 flex items-baseline justify-between text-xs">
                                <span className="text-muted">Wissensstand</span>
                                <span className="font-medium tabular-nums text-foreground">{stats.knowledge} %</span>
                              </div>
                              <Progress
                                value={stats.knowledge}
                                indicatorStyle={{ backgroundColor: archived ? 'var(--muted)' : 'var(--success)' }}
                                aria-label={`Wissensstand ${stats.knowledge} Prozent`}
                              />
                              <p className="mt-1.5 text-xs text-muted">
                                {stats.topicCount > 0
                                  ? `${stats.topicsDone} von ${stats.topicCount} Themen als erledigt markiert.`
                                  : 'Lege Themen an, um deinen Stoff strukturiert zu verfolgen.'}
                              </p>
                            </div>
                          </div>
                        </section>
                      </div>

                      <section className="rounded-2xl border border-border bg-card2/40 p-4">
                        <h4 className="mb-3 text-xs font-semibold uppercase tracking-[0.1em] text-muted">Moduldaten</h4>
                        <dl className="divide-y divide-border/70 text-sm">
                          {[
                            ['ECTS-Punkte', module.ects > 0 ? `${module.ects}` : '–'],
                            ['Schwierigkeit', `${module.difficulty} von 10`],
                            ['Priorität', priorityLabel(module.priority)],
                            ['Lernzeitziel', stats.targetMinutes > 0 ? formatMinutes(stats.targetMinutes) : 'Kein Ziel'],
                            ['Investierte Lernzeit', formatMinutes(stats.investedMinutes)],
                            ['Lernsitzungen', String(stats.sessionsCount)],
                            ['Semester', semesterName || 'Kein Semester'],
                            ['Farbe', module.color],
                            ['Symbol', module.icon],
                          ].map(([label, value]) => (
                            <div key={label} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                              <dt className="text-muted">{label}</dt>
                              <dd className="flex items-center gap-2 text-right font-medium text-foreground">
                                {label === 'Farbe' ? (
                                  <span
                                    className="inline-block h-3.5 w-3.5 rounded-full border border-border"
                                    style={{ backgroundColor: value }}
                                    aria-hidden="true"
                                  />
                                ) : null}
                                <span className={label === 'Farbe' || label === 'Symbol' ? 'font-mono text-xs text-muted' : ''}>{value}</span>
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    </div>
                  </TabsContent>

                  <TabsContent value="topics" className="mt-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm text-muted">
                        {detail.topics.length === 0
                          ? 'Noch keine Themen angelegt.'
                          : `${detail.topics.length} ${detail.topics.length === 1 ? 'Thema' : 'Themen'} · ${detail.topics.filter((topic) => topic.status === 'erledigt').length} erledigt`}
                      </p>
                      <Button
                        size="sm"
                        onClick={() => {
                          setEditingTopic(null);
                          setTopicDialogOpen(true);
                        }}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Thema hinzufügen
                      </Button>
                    </div>

                    {detail.topics.length === 0 ? (
                      <EmptyState
                        compact
                        icon={BookMarked}
                        title="Noch keine Themen"
                        description="Teile das Modul in überschaubare Themen auf. So erkennst du Fortschritt und kannst gezielt wiederholen."
                        action={
                          <Button
                            size="sm"
                            onClick={() => {
                              setEditingTopic(null);
                              setTopicDialogOpen(true);
                            }}
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" /> Erstes Thema anlegen
                          </Button>
                        }
                      />
                    ) : (
                      <ul className="space-y-2">
                        {detail.topics.map((topic) => {
                          const updating = updatingTopicId === topic.id;
                          const due = topic.next_review_at ? Date.parse(topic.next_review_at) <= Date.now() : false;
                          return (
                            <li
                              key={topic.id}
                              className="rounded-xl border border-border bg-card2/40 p-3.5 transition-colors hover:border-primary/25"
                            >
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={cn(
                                        'h-2 w-2 shrink-0 rounded-full',
                                        topic.status === 'erledigt'
                                          ? 'bg-success'
                                          : topic.status === 'wiederholen'
                                            ? 'bg-warning'
                                            : topic.status === 'lernen'
                                              ? 'bg-primary'
                                              : 'bg-muted/50',
                                      )}
                                      aria-hidden="true"
                                    />
                                    <p className="min-w-0 break-words text-sm font-medium text-foreground">{topic.name}</p>
                                    <Badge variant={TOPIC_BADGE[topic.status] ?? 'neutral'}>{TOPIC_STATUS_LABELS[topic.status] ?? topic.status}</Badge>
                                  </div>
                                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 pl-4 text-xs text-muted">
                                    <span>Schwierigkeit {topic.difficulty}/10</span>
                                    <span>·</span>
                                    <span>{formatMinutes(topic.estimated_minutes)} geschätzt</span>
                                    {topic.next_review_at ? (
                                      <>
                                        <span>·</span>
                                        <span className={cn('inline-flex items-center gap-1', due && 'font-medium text-warning')}>
                                          <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                                          Wiederholung {formatDateTime(topic.next_review_at)}
                                          {due ? ' (fällig)' : ''}
                                        </span>
                                      </>
                                    ) : null}
                                  </p>
                                  <div className="mt-2 flex items-center gap-2 pl-4">
                                    <Progress
                                      value={topic.knowledge}
                                      className="h-1.5 max-w-[260px]"
                                      indicatorStyle={{ backgroundColor: topic.status === 'erledigt' ? 'var(--success)' : 'var(--primary)' }}
                                      aria-label={`Wissensstand ${topic.name}: ${topic.knowledge} Prozent`}
                                    />
                                    <span className="shrink-0 text-[0.6875rem] tabular-nums text-muted">{topic.knowledge} %</span>
                                  </div>
                                </div>

                                <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:pl-2">
                                  <Select
                                    wrapperClassName="w-[138px]"
                                    className="h-8 text-xs"
                                    value={topic.status}
                                    disabled={updating}
                                    onChange={(event) => void handleQuickStatus(topic, event.target.value as Topic['status'])}
                                    aria-label={`Status von ${topic.name}`}
                                  >
                                    {(Object.keys(TOPIC_STATUS_LABELS) as Topic['status'][]).map((key) => (
                                      <option key={key} value={key}>
                                        {TOPIC_STATUS_LABELS[key]}
                                      </option>
                                    ))}
                                  </Select>
                                  {updating ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" aria-hidden="true" /> : null}
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    onClick={() => {
                                      setEditingTopic(topic);
                                      setTopicDialogOpen(true);
                                    }}
                                    aria-label={`${topic.name} bearbeiten`}
                                    title="Bearbeiten"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    onClick={() => setDeleteTopicTarget(topic)}
                                    aria-label={`${topic.name} löschen`}
                                    title="Löschen"
                                    className="text-muted hover:text-danger"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Button>
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </TabsContent>

                  <TabsContent value="relations" className="mt-4">
                    <div className="grid gap-4 lg:grid-cols-2">
                      <section className="rounded-2xl border border-border bg-card2/40 p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            <GraduationCap className="h-4 w-4 text-muted" aria-hidden="true" />
                            Prüfungen
                            <Badge variant="neutral">{detail.exams.length}</Badge>
                          </h4>
                          <Link to="/pruefungen" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                            Öffnen <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </div>
                        {detail.exams.length === 0 ? (
                          <p className="text-sm text-muted">Keine Prüfungen mit diesem Modul verknüpft.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {detail.exams.map((exam) => (
                              <li key={exam.id}>
                                <Link
                                  to={`/pruefungen?open=${exam.id}`}
                                  className="flex items-center justify-between gap-3 rounded-lg border border-transparent px-2 py-1.5 text-sm transition-colors hover:border-border hover:bg-card"
                                >
                                  <span className="min-w-0 truncate font-medium text-foreground">{exam.name}</span>
                                  <span className="shrink-0 text-xs tabular-nums text-muted">{formatDate(exam.date, { day: '2-digit', month: '2-digit', year: 'numeric' })}</span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>

                      <section className="rounded-2xl border border-border bg-card2/40 p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            <ListChecks className="h-4 w-4 text-muted" aria-hidden="true" />
                            Aufgaben
                            <Badge variant="neutral">{detail.tasks.length}</Badge>
                          </h4>
                          <Link to="/aufgaben" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                            Öffnen <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </div>
                        {detail.tasks.length === 0 ? (
                          <p className="text-sm text-muted">Keine Aufgaben mit diesem Modul verknüpft.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {detail.tasks.map((task) => (
                              <li key={task.id}>
                                <Link
                                  to={`/aufgaben?open=${task.id}`}
                                  className="flex items-center justify-between gap-3 rounded-lg border border-transparent px-2 py-1.5 text-sm transition-colors hover:border-border hover:bg-card"
                                >
                                  <span className={cn('min-w-0 truncate font-medium', task.status === 'done' ? 'text-muted line-through' : 'text-foreground')}>
                                    {task.title}
                                  </span>
                                  <span className="shrink-0 text-xs text-muted">
                                    {task.status === 'done' && task.due_date
                                      ? `Erledigt`
                                      : task.due_date
                                        ? `Fällig ${formatDate(task.due_date, { day: '2-digit', month: '2-digit' })}`
                                        : TASK_STATUS_LABELS[task.status] ?? task.status}
                                  </span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>

                      <section className="rounded-2xl border border-border bg-card2/40 p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            <NotebookPen className="h-4 w-4 text-muted" aria-hidden="true" />
                            Notizen
                            <Badge variant="neutral">{stats.noteCount}</Badge>
                          </h4>
                          <Link to="/notizen" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                            Öffnen <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </div>
                        {detail.notes.length === 0 ? (
                          <p className="text-sm text-muted">Keine Notizen mit diesem Modul verknüpft.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {detail.notes.map((note) => (
                              <li key={note.id}>
                                <Link
                                  to={`/notizen?note=${note.id}`}
                                  className="flex items-center justify-between gap-3 rounded-lg border border-transparent px-2 py-1.5 text-sm transition-colors hover:border-border hover:bg-card"
                                >
                                  <span className="min-w-0 truncate font-medium text-foreground">{note.title || 'Unbenannte Notiz'}</span>
                                  <span className="shrink-0 text-xs text-muted">{formatDate(note.updated_at, { day: '2-digit', month: '2-digit' })}</span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>

                      <section className="rounded-2xl border border-border bg-card2/40 p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            <Layers className="h-4 w-4 text-muted" aria-hidden="true" />
                            Karteikarten
                            <Badge variant="neutral">{stats.cardCount}</Badge>
                          </h4>
                          <Link to="/karteikarten" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                            Öffnen <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </div>
                        {detail.decks.length === 0 ? (
                          <p className="text-sm text-muted">Keine Karteikarten-Stapel mit diesem Modul verknüpft.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {detail.decks.map((deck) => (
                              <li key={deck.id}>
                                <Link
                                  to="/karteikarten"
                                  className="flex items-center justify-between gap-3 rounded-lg border border-transparent px-2 py-1.5 text-sm transition-colors hover:border-border hover:bg-card"
                                >
                                  <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: deck.color || '#818CF8' }} aria-hidden="true" />
                                    <span className="truncate">{deck.name}</span>
                                  </span>
                                  <span className="shrink-0 text-xs tabular-nums text-muted">{deck.card_count} Karten</span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    </div>
                  </TabsContent>
                </Tabs>

                <div className="mt-5 flex items-center justify-between border-t border-border/70 pt-3 text-[0.6875rem] text-muted">
                  <span>Zuletzt aktualisiert: {formatDateTime(module.updated_at)}</span>
                  <button
                    type="button"
                    onClick={() => setReloadKey((key) => key + 1)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 hover:bg-hover hover:text-foreground"
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden="true" />
                    Aktualisieren
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {moduleId ? (
        <TopicDialog
          open={topicDialogOpen}
          onOpenChange={setTopicDialogOpen}
          moduleId={moduleId}
          topic={editingTopic}
          onSaved={refreshAll}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTopicTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTopicTarget(null);
        }}
        title="Thema löschen?"
        description={
          deleteTopicTarget
            ? `Das Thema „${deleteTopicTarget.name}“ wird dauerhaft gelöscht. Lernsitzungen und Aufgaben bleiben erhalten.`
            : ''
        }
        confirmLabel="Thema löschen"
        danger
        onConfirm={handleDeleteTopic}
      />
    </>
  );
}
