import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarDays,
  Columns3,
  Grid2X2,
  List,
  ListTodo,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Segmented, type SegmentedOption } from '@/components/ui/segmented';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { TaskDialog } from '@/components/tasks/TaskDialog';
import { SplitDialog } from '@/components/tasks/SplitDialog';
import { TaskListView } from '@/components/tasks/TaskListView';
import { TaskKanbanView } from '@/components/tasks/TaskKanbanView';
import { TaskCalendarView } from '@/components/tasks/TaskCalendarView';
import { TaskEisenhowerView } from '@/components/tasks/TaskEisenhowerView';
import {
  matchesQuickFilter,
  PRIORITY_META,
  PRIORITY_ORDER,
  QUICK_FILTER_LABELS,
  QUICK_FILTER_ORDER,
  type Task,
  type TaskModule,
  type TaskPriority,
  type TaskQuickFilter,
  type TaskStatus,
  type TaskTopic,
  type TaskViewMode,
} from '@/components/tasks/types';
import { api, extractErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';

interface TaskDialogState {
  open: boolean;
  task: Task | null;
  initialStatus: TaskStatus;
  initialDueDate: string | null;
}

const VIEW_STORAGE_KEY = 'focusflow.tasks.view';

const VIEW_OPTIONS: SegmentedOption<TaskViewMode>[] = [
  { value: 'list', label: 'Liste', icon: List },
  { value: 'kanban', label: 'Kanban', icon: Columns3 },
  { value: 'calendar', label: 'Kalender', icon: CalendarDays },
  { value: 'eisenhower', label: 'Eisenhower', icon: Grid2X2 },
];

export default function Tasks() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [meta, setMeta] = useState<{ modules: TaskModule[]; topics: TaskTopic[] }>({ modules: [], topics: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [view, setView] = useState<TaskViewMode>(() => {
    try {
      const saved = localStorage.getItem(VIEW_STORAGE_KEY);
      if (saved === 'list' || saved === 'kanban' || saved === 'calendar' || saved === 'eisenhower') return saved;
    } catch {
      // localStorage nicht verfügbar
    }
    return 'list';
  });
  const [quickFilter, setQuickFilter] = useState<TaskQuickFilter>('all');
  const [moduleFilter, setModuleFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [dialogState, setDialogState] = useState<TaskDialogState>({
    open: false,
    task: null,
    initialStatus: 'open',
    initialDueDate: null,
  });
  const [splitTask, setSplitTask] = useState<Task | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState(false);

  const requestId = useRef(0);
  const hasLoadedOnce = useRef(false);

  // Suche entprellen.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearchQuery(searchInput.trim()), 260);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadMeta = useCallback(async () => {
    try {
      const res = await api.get<{ modules?: TaskModule[]; topics?: TaskTopic[] }>('/tasks/meta');
      setMeta({ modules: res.modules ?? [], topics: res.topics ?? [] });
    } catch {
      // Filter bleiben ohne Meta-Daten nutzbar; Fehler wird nicht blockierend angezeigt.
    }
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const loadTasks = useCallback(
    async (silent = false) => {
      const id = ++requestId.current;
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await api.get<{ tasks: Task[] }>('/tasks', {
          view: 'all',
          moduleId: moduleFilter || undefined,
          priority: priorityFilter || undefined,
          search: searchQuery || undefined,
        });
        if (requestId.current !== id) return;
        const list = (res.tasks ?? []).map((task) => ({
          ...task,
          tags: Array.isArray(task.tags) ? task.tags : [],
          subtasks: Array.isArray(task.subtasks) ? task.subtasks : [],
        }));
        setTasks(list);
        setError(null);
        hasLoadedOnce.current = true;
      } catch (err) {
        if (requestId.current !== id) return;
        setError(extractErrorMessage(err));
      } finally {
        if (requestId.current === id) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [moduleFilter, priorityFilter, searchQuery],
  );

  useEffect(() => {
    void loadTasks(hasLoadedOnce.current);
  }, [loadTasks]);

  const reload = useCallback(() => {
    void loadTasks(true);
  }, [loadTasks]);

  const consumeParams = useCallback(
    (keys: string[]) => {
      const next = new URLSearchParams(searchParams);
      let changed = false;
      for (const key of keys) {
        if (next.has(key)) {
          next.delete(key);
          changed = true;
        }
      }
      if (changed) setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const openCreate = useCallback((status: TaskStatus = 'open', dueDate: string | null = null) => {
    setDialogState({ open: true, task: null, initialStatus: status, initialDueDate: dueDate });
  }, []);

  const openEdit = useCallback((task: Task) => {
    setDialogState({ open: true, task, initialStatus: task.status, initialDueDate: task.dueDate });
  }, []);

  // URL-Parameter (?new=1, ?open=<id>) und globales Kürzel-Event auswerten.
  useEffect(() => {
    const isNew = searchParams.get('new');
    const openId = searchParams.get('open');
    if (isNew) {
      openCreate();
      consumeParams(['new']);
      return;
    }
    if (openId) {
      const existing = tasks.find((task) => task.id === openId);
      if (existing) {
        openEdit(existing);
        consumeParams(['open']);
        return;
      }
      consumeParams(['open']);
      api
        .get<{ task: Task }>(`/tasks/${openId}`)
        .then((res) => openEdit(res.task))
        .catch(() => toast.error('Aufgabe nicht gefunden.'));
    }
  }, [searchParams, tasks, consumeParams, openCreate, openEdit]);

  useEffect(() => {
    const handler = () => openCreate();
    window.addEventListener('focusflow:new-task', handler);
    return () => window.removeEventListener('focusflow:new-task', handler);
  }, [openCreate]);

  const changeView = (next: TaskViewMode) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // ignorieren
    }
  };

  const counts = useMemo(() => {
    const now = new Date();
    const result: Record<TaskQuickFilter, number> = {
      all: tasks.length,
      today: 0,
      tomorrow: 0,
      week: 0,
      overdue: 0,
      completed: 0,
    };
    for (const task of tasks) {
      for (const filter of QUICK_FILTER_ORDER) {
        if (filter !== 'all' && matchesQuickFilter(task, filter, now)) result[filter] += 1;
      }
    }
    return result;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const now = new Date();
    return tasks.filter((task) => matchesQuickFilter(task, quickFilter, now));
  }, [tasks, quickFilter]);

  const openCount = useMemo(() => tasks.filter((task) => task.status !== 'done').length, [tasks]);
  const hasActiveFilters = Boolean(moduleFilter || priorityFilter || searchInput.trim() || quickFilter !== 'all');

  const resetFilters = () => {
    setModuleFilter('');
    setPriorityFilter('');
    setSearchInput('');
    setSearchQuery('');
    setQuickFilter('all');
  };

  // --- Mutationen -----------------------------------------------------------

  const handleToggle = async (task: Task) => {
    const wasDone = task.status === 'done';
    const previous = tasks;
    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? {
              ...t,
              status: wasDone ? 'open' : 'done',
              completedAt: wasDone ? null : new Date().toISOString(),
            }
          : t,
      ),
    );
    try {
      const res = await api.post<{ task: Task; nextTask?: Task | null }>(`/tasks/${task.id}/toggle`);
      if (!wasDone) {
        if (res.nextTask) {
          toast.success('Aufgabe erledigt', `Nächste Wiederholung geplant: ${res.nextTask.dueDate ? new Date(res.nextTask.dueDate).toLocaleDateString('de-DE') : 'bald'}.`);
        } else {
          toast.success('Aufgabe erledigt');
        }
      }
      reload();
    } catch (err) {
      setTasks(previous);
      toast.error('Aufgabe konnte nicht aktualisiert werden.', extractErrorMessage(err));
    }
  };

  const handleMoveStatus = async (task: Task, status: TaskStatus) => {
    if (task.status === status) return;
    const previous = tasks;
    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? { ...t, status, completedAt: status === 'done' ? new Date().toISOString() : null }
          : t,
      ),
    );
    try {
      const res = await api.patch<{ task: Task; nextTask?: Task | null }>(`/tasks/${task.id}`, { status });
      if (status === 'done') {
        if (res.nextTask) {
          toast.success('Aufgabe erledigt', 'Die nächste Wiederholung wurde automatisch angelegt.');
        } else {
          toast.success('Aufgabe erledigt');
        }
      } else if (task.status === 'done') {
        toast.info('Aufgabe wieder geöffnet', `Neuer Status: ${status === 'open' ? 'Offen' : status === 'planned' ? 'Geplant' : status === 'in_progress' ? 'In Bearbeitung' : 'Wiederholen'}.`);
      }
      reload();
    } catch (err) {
      setTasks(previous);
      toast.error('Status konnte nicht geändert werden.', extractErrorMessage(err));
    }
  };

  const handleSetQuadrant = async (task: Task, important: boolean, urgent: boolean) => {
    const previous = tasks;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, important, urgent } : t)));
    try {
      const res = await api.patch<{ task: Task }>(`/tasks/${task.id}`, { important, urgent });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? res.task : t)));
    } catch (err) {
      setTasks(previous);
      toast.error('Priorisierung konnte nicht gespeichert werden.', extractErrorMessage(err));
    }
  };

  const handleStartTimer = (task: Task) => {
    navigate(`/fokus?taskId=${encodeURIComponent(task.id)}&moduleId=${encodeURIComponent(task.moduleId ?? '')}&start=1`);
  };

  const handleNewAt = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    const local = new Date(y, (m || 1) - 1, d || 1, 18, 0, 0, 0);
    openCreate('open', local.toISOString());
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/tasks/${deleteTarget.id}`);
      toast.success('Aufgabe gelöscht', `„${deleteTarget.title}“ wurde entfernt.`);
      setDeleteTarget(null);
      reload();
    } catch (err) {
      toast.error('Aufgabe konnte nicht gelöscht werden.', extractErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleSaved = (mode: 'created' | 'updated') => {
    toast.success(mode === 'created' ? 'Aufgabe erstellt' : 'Aufgabe aktualisiert');
    reload();
  };

  return (
    <div>
      <PageHeader
        title="Aufgaben"
        description="Plane, priorisiere und erledige deine Lernaufgaben. Jede Aufgabe lässt sich direkt mit dem Fokus-Timer starten."
        actions={
          <Button onClick={() => openCreate()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Neue Aufgabe
          </Button>
        }
      />

      <div className="mb-4 space-y-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-center gap-2">
            <Segmented
              options={VIEW_OPTIONS}
              value={view}
              onChange={changeView}
              ariaLabel="Ansicht der Aufgaben"
            />
            {refreshing ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted" role="status">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
                Aktualisiere …
              </span>
            ) : null}
          </div>

          <div className="flex flex-1 flex-wrap items-center gap-2 xl:justify-end">
            <div className="relative min-w-[190px] flex-1 sm:max-w-[280px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Aufgaben durchsuchen …"
                className="pl-9 pr-8"
                aria-label="Aufgaben durchsuchen"
              />
              {searchInput ? (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-foreground"
                  aria-label="Suche leeren"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            <Select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              wrapperClassName="w-[168px] shrink-0"
              aria-label="Nach Studienfach filtern"
            >
              <option value="">Alle Fächer</option>
              {meta.modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>

            <Select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              wrapperClassName="w-[146px] shrink-0"
              aria-label="Nach Priorität filtern"
            >
              <option value="">Alle Prioritäten</option>
              {PRIORITY_ORDER.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_META[p].label}
                </option>
              ))}
            </Select>

            {hasActiveFilters ? (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Zurücksetzen
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_FILTER_ORDER.map((filter) => {
            const active = quickFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setQuickFilter(filter)}
                aria-pressed={active}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                  active
                    ? 'border-primary/40 bg-primary/12 text-primary'
                    : filter === 'overdue' && counts.overdue > 0
                      ? 'border-danger/25 bg-danger/6 text-danger hover:bg-danger/12'
                      : 'border-border bg-card text-muted hover:bg-hover hover:text-foreground',
                )}
              >
                {filter === 'overdue' && counts.overdue > 0 ? <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                {QUICK_FILTER_LABELS[filter]}
                <span className={cn('text-[0.65rem] tabular-nums', active ? 'text-primary/80' : 'text-muted/75')}>{counts[filter]}</span>
              </button>
            );
          })}
          <span className="ml-auto hidden text-xs text-muted sm:inline">
            {openCount} offen · {counts.overdue} überfällig · {counts.today} heute fällig
          </span>
        </div>

        {error && tasks.length > 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-danger/25 bg-danger/8 px-3.5 py-2.5 text-xs text-foreground" role="alert">
            <span>Die Aufgaben konnten nicht aktualisiert werden: {error}</span>
            <Button variant="secondary" size="xs" onClick={reload}>
              Erneut versuchen
            </Button>
          </div>
        ) : null}
      </div>

      {loading && tasks.length === 0 && !error ? (
        <LoadingState label="Aufgaben werden geladen …" />
      ) : error && tasks.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadTasks(false)} />
      ) : (
        <>
          {view === 'list' ? (
            filteredTasks.length === 0 ? (
              tasks.length === 0 ? (
                <EmptyState
                  icon={ListTodo}
                  title="Noch keine Aufgaben"
                  description="Erfasse deine erste Lernaufgabe – mit Fach, Priorität, Fälligkeitsdatum und Unteraufgaben."
                  action={
                    <Button onClick={() => openCreate()}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Erste Aufgabe anlegen
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={ListTodo}
                  title="Keine Aufgaben in diesem Filter"
                  description="Für die gewählten Filter gibt es keine passenden Aufgaben. Setze die Filter zurück, um alle Aufgaben zu sehen."
                  action={
                    <Button variant="secondary" onClick={resetFilters}>
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Filter zurücksetzen
                    </Button>
                  }
                />
              )
            ) : (
              <TaskListView
                tasks={filteredTasks}
                modules={meta.modules}
                onToggle={(task) => void handleToggle(task)}
                onEdit={openEdit}
                onDelete={setDeleteTarget}
                onStartTimer={handleStartTimer}
                onMoveStatus={(task, status) => void handleMoveStatus(task, status)}
                onSplit={setSplitTask}
                onCreate={() => openCreate()}
              />
            )
          ) : null}

          {view === 'kanban' ? (
            <TaskKanbanView
              tasks={filteredTasks}
              modules={meta.modules}
              onEdit={openEdit}
              onToggle={(task) => void handleToggle(task)}
              onDelete={setDeleteTarget}
              onStartTimer={handleStartTimer}
              onMoveStatus={(task, status) => void handleMoveStatus(task, status)}
              onSplit={setSplitTask}
              onQuickAdd={(status) => openCreate(status)}
            />
          ) : null}

          {view === 'calendar' ? (
            <TaskCalendarView
              tasks={filteredTasks}
              onEdit={openEdit}
              onToggle={(task) => void handleToggle(task)}
              onNewAt={handleNewAt}
            />
          ) : null}

          {view === 'eisenhower' ? (
            <TaskEisenhowerView
              tasks={filteredTasks}
              modules={meta.modules}
              onEdit={openEdit}
              onToggle={(task) => void handleToggle(task)}
              onDelete={setDeleteTarget}
              onStartTimer={handleStartTimer}
              onMoveStatus={(task, status) => void handleMoveStatus(task, status)}
              onSplit={setSplitTask}
              onSetQuadrant={(task, important, urgent) => void handleSetQuadrant(task, important, urgent)}
              onCreate={() => openCreate()}
            />
          ) : null}
        </>
      )}

      <TaskDialog
        open={dialogState.open}
        onOpenChange={(open) => setDialogState((prev) => ({ ...prev, open }))}
        task={dialogState.task}
        modules={meta.modules}
        topics={meta.topics}
        initialStatus={dialogState.initialStatus}
        initialDueDate={dialogState.initialDueDate}
        onSaved={handleSaved}
      />

      <SplitDialog
        task={splitTask}
        onOpenChange={(open) => {
          if (!open) setSplitTask(null);
        }}
        onDone={reload}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
        title="Aufgabe löschen?"
        description={
          deleteTarget ? (
            <>
              Möchtest du die Aufgabe <span className="font-medium text-foreground">„{deleteTarget.title}“</span> wirklich löschen?
              {deleteTarget.subtasks.length > 0 ? ` ${deleteTarget.subtasks.length} Unteraufgaben werden ebenfalls entfernt.` : ''} Dies kann nicht rückgängig gemacht werden.
            </>
          ) : null
        }
        confirmLabel="Aufgabe löschen"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
