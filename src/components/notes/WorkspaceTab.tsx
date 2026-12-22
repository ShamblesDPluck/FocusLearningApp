import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CheckCircle2,
  FilePlus2,
  FileText,
  ListChecks,
  NotebookPen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Timer,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { Tooltip } from '@/components/ui/tooltip';
import { api, extractErrorMessage } from '@/lib/api';
import { formatClock, formatDateShort } from '@/lib/format';
import { cn, clamp } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { NoteEditorPanel } from './NoteEditorPanel';
import { PdfViewer } from './PdfViewer';
import { useNoteController } from './useNoteController';
import type {
  ModuleOption,
  Note,
  PdfMeta,
  TaskLite,
  TimerSessionLite,
  WorkspaceState,
} from './types';

interface WorkspaceTabProps {
  modules: ModuleOption[];
  pdfs: PdfMeta[];
  initialPdfId?: string;
  initialNoteId?: string;
  initialPage?: number;
  onOpenPdfTab?: () => void;
  onSelectionChange?: (selection: { pdfId: string; noteId: string }) => void;
}

function workspaceKey(moduleId: string): string {
  return `focusflow.workspace.${moduleId || 'all'}`;
}

function readStoredWorkspace(moduleId: string): WorkspaceState | null {
  try {
    const raw = localStorage.getItem(workspaceKey(moduleId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      pdfId: typeof parsed.pdfId === 'string' ? parsed.pdfId : '',
      noteId: typeof parsed.noteId === 'string' ? parsed.noteId : '',
      page: Number.isFinite(Number(parsed.page)) ? Math.max(1, Math.round(Number(parsed.page))) : 1,
      zoom: Number.isFinite(Number(parsed.zoom)) ? clamp(Number(parsed.zoom), 0.35, 4) : 1.1,
      splitRatio: Number.isFinite(Number(parsed.splitRatio)) ? clamp(Number(parsed.splitRatio), 25, 75) : 50,
      showTasks: Boolean(parsed.showTasks),
    };
  } catch {
    return null;
  }
}

function timerLabel(session: TimerSessionLite, nowMs: number): { text: string; label: string; tone: 'focus' | 'break' | 'paused' } {
  const isFocus = session.phase === 'focus';
  if (session.pendingGap) return { text: '–', label: 'Klärung nötig', tone: 'paused' };
  if (session.status === 'paused') {
    const seconds = session.remainingSeconds !== null ? Math.ceil(session.remainingSeconds / 1000) : session.focusSeconds;
    return {
      text: formatClock(seconds),
      label: session.awaitingPhaseSwitch ? 'Nächste Phase' : isFocus ? 'Pausiert' : 'Pause pausiert',
      tone: 'paused',
    };
  }
  if (isFocus) {
    if (session.phaseEndsAt) {
      return {
        text: formatClock(Math.max(0, Math.ceil((Date.parse(session.phaseEndsAt) - nowMs) / 1000))),
        label: 'Fokus',
        tone: 'focus',
      };
    }
    const started = session.phaseStartedAt ? Date.parse(session.phaseStartedAt) : nowMs;
    return {
      text: formatClock(session.focusSeconds + Math.max(0, Math.floor((nowMs - started) / 1000))),
      label: 'Fokus',
      tone: 'focus',
    };
  }
  const remaining = session.phaseEndsAt ? Math.max(0, Math.ceil((Date.parse(session.phaseEndsAt) - nowMs) / 1000)) : 0;
  return { text: formatClock(remaining), label: 'Pause', tone: 'break' };
}

export function WorkspaceTab({
  modules,
  pdfs,
  initialPdfId,
  initialNoteId,
  initialPage,
  onOpenPdfTab,
  onSelectionChange,
}: WorkspaceTabProps) {
  // Einmalige Initialwerte aus URL oder gespeichertem Arbeitsplatz.
  const bootstrap = useMemo(() => {
    const initialPdf = initialPdfId ? pdfs.find((p) => p.id === initialPdfId) : undefined;
    const moduleId = initialPdf?.moduleId ?? 'all';
    const stored = readStoredWorkspace(moduleId);
    const storedPdf = stored ? pdfs.find((p) => p.id === stored.pdfId) : undefined;
    const fallbackPdf = pdfs.find((p) => moduleId === 'all' || p.moduleId === moduleId) ?? pdfs[0];
    const pdfId = initialPdf?.id ?? storedPdf?.id ?? fallbackPdf?.id ?? '';
    const useStoredForPdf = Boolean(stored && storedPdf && storedPdf.id === pdfId && !initialPage);
    return {
      moduleId,
      pdfId,
      noteId: initialNoteId || (stored ? stored.noteId : ''),
      page: initialPage ?? (useStoredForPdf ? stored!.page : 1),
      zoom: useStoredForPdf ? stored!.zoom : undefined,
      splitRatio: stored?.splitRatio ?? 50,
      showTasks: stored?.showTasks ?? false,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [activeModuleId, setActiveModuleId] = useState(bootstrap.moduleId);
  const [selectedPdfId, setSelectedPdfId] = useState(bootstrap.pdfId);
  const [selectedNoteId, setSelectedNoteId] = useState(bootstrap.noteId);
  const [pdfInit, setPdfInit] = useState<{ pdfId: string; page: number; zoom?: number }>({
    pdfId: bootstrap.pdfId,
    page: bootstrap.page,
    zoom: bootstrap.zoom,
  });
  const [viewerNonce, setViewerNonce] = useState(0);
  const [splitRatio, setSplitRatio] = useState(bootstrap.splitRatio);
  const [showTasks, setShowTasks] = useState(bootstrap.showTasks);
  const [narrow, setNarrow] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 920px)').matches : false,
  );

  const [notes, setNotes] = useState<Note[]>([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [notesError, setNotesError] = useState<string | null>(null);

  const [tasks, setTasks] = useState<TaskLite[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useState<string | null>(null);

  const [session, setSession] = useState<TimerSessionLite | null>(null);
  const [timerOwned, setTimerOwned] = useState(false);
  const [timerBusy, setTimerBusy] = useState(false);
  const [, setTick] = useState(0);
  const timerOffsetRef = useRef(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const loadedKeyRef = useRef(workspaceKey(bootstrap.moduleId));
  const stateRef = useRef<WorkspaceState>({
    pdfId: bootstrap.pdfId,
    noteId: bootstrap.noteId,
    page: bootstrap.page,
    zoom: bootstrap.zoom ?? 1.1,
    splitRatio: bootstrap.splitRatio,
    showTasks: bootstrap.showTasks,
  });
  const persistTimerRef = useRef<number | null>(null);

  const { draft, status, selectNote: selectDraft, updateDraft, flushSave, forget } = useNoteController(setNotes);

  const activeModule = modules.find((m) => m.id === activeModuleId);
  const selectedPdf = pdfs.find((p) => p.id === selectedPdfId) ?? null;

  const notesForModule = useMemo(() => {
    const base = notes.filter((n) => activeModuleId === 'all' || n.moduleId === activeModuleId || n.id === draft?.id);
    if (draft && !base.some((n) => n.id === draft.id)) return [draft, ...base];
    return base;
  }, [notes, activeModuleId, draft]);

  // ---------- Arbeitsplatz speichern / wiederherstellen ----------
  const saveWorkspaceNow = useCallback((silent = true) => {
    try {
      localStorage.setItem(loadedKeyRef.current, JSON.stringify(stateRef.current));
      return true;
    } catch (error) {
      if (!silent) toast.error('Arbeitsplatz konnte nicht gespeichert werden', extractErrorMessage(error));
      return false;
    }
  }, []);

  const scheduleWorkspaceSave = useCallback(() => {
    if (persistTimerRef.current !== null) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      saveWorkspaceNow(true);
    }, 380);
  }, [saveWorkspaceNow]);

  // Zustandsänderungen in Ref spiegeln und verzögert sichern.
  useEffect(() => {
    stateRef.current = {
      ...stateRef.current,
      pdfId: selectedPdfId,
      noteId: draft?.id ?? selectedNoteId,
      splitRatio,
      showTasks,
    };
    scheduleWorkspaceSave();
  }, [selectedPdfId, draft?.id, selectedNoteId, splitRatio, showTasks, scheduleWorkspaceSave]);

  useEffect(() => {
    return () => {
      if (persistTimerRef.current !== null) window.clearTimeout(persistTimerRef.current);
      saveWorkspaceNow(true);
    };
  }, [saveWorkspaceNow]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 920px)');
    const onChange = () => setNarrow(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // ---------- Notizen laden ----------
  const loadNotes = useCallback(async () => {
    setNotesLoading(true);
    try {
      const res = await api.get<{ notes: Note[] }>('/notes');
      setNotes(res.notes ?? []);
      setNotesError(null);
    } catch (error) {
      setNotesError(extractErrorMessage(error));
    } finally {
      setNotesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  // Anfangsnotiz aus URL oder gespeichertem Arbeitsplatz auswählen.
  useEffect(() => {
    if (notesLoading) return;
    if (draft) return;
    const wantedId = selectedNoteId || stateRef.current.noteId;
    const wanted = wantedId ? notes.find((n) => n.id === wantedId) : null;
    if (wanted) {
      selectDraft(wanted);
      setSelectedNoteId(wanted.id);
      return;
    }
    const fallback = notes.find((n) => activeModuleId === 'all' || n.moduleId === activeModuleId) ?? null;
    if (fallback) {
      selectDraft(fallback);
      setSelectedNoteId(fallback.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, notesLoading, draft, activeModuleId]);

  // ---------- Aufgaben ----------
  const loadTasks = useCallback(async () => {
    setTasksLoading(true);
    try {
      const res = await api.get<{ tasks: TaskLite[] }>('/tasks', { view: 'all' });
      setTasks(res.tasks ?? []);
      setTasksError(null);
    } catch (error) {
      setTasksError(extractErrorMessage(error));
    } finally {
      setTasksLoading(false);
    }
  }, []);

  useEffect(() => {
    if (showTasks) void loadTasks();
  }, [showTasks, loadTasks]);

  const openTasks = useMemo(
    () =>
      tasks.filter(
        (task) =>
          task.status !== 'done' &&
          (activeModuleId === 'all' || !task.module_id || task.module_id === activeModuleId),
      ),
    [tasks, activeModuleId],
  );

  const completeTask = async (task: TaskLite) => {
    try {
      await api.patch(`/tasks/${task.id}`, { status: 'done' });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: 'done' } : t)));
      toast.success('Aufgabe erledigt', task.title);
    } catch (error) {
      toast.error('Aufgabe konnte nicht abgeschlossen werden', extractErrorMessage(error));
    }
  };

  // ---------- Kompakter Fokus-Timer ----------
  const refreshTimer = useCallback(async () => {
    try {
      let token: string | null = null;
      try {
        token = sessionStorage.getItem('focusflow.timer.ownerToken');
      } catch {
        token = null;
      }
      const res = await api.get<{ session: TimerSessionLite | null }>('/timer/current', {
        token: token || undefined,
      });
      if (res.session) {
        timerOffsetRef.current = res.session.serverNow
          ? Date.parse(res.session.serverNow) - performance.now()
          : Date.now() - performance.now();
        setSession(res.session);
        setTimerOwned(Boolean(token && res.session.owned));
      } else {
        setSession(null);
        setTimerOwned(false);
      }
    } catch {
      // Timer-Status ist optional; Fehler nicht störend anzeigen.
    }
  }, []);

  useEffect(() => {
    void refreshTimer();
    const poll = window.setInterval(() => void refreshTimer(), 20000);
    const onChanged = () => void refreshTimer();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshTimer();
    };
    window.addEventListener('focusflow:timer-changed', onChanged);
    window.addEventListener('focus', onChanged);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener('focusflow:timer-changed', onChanged);
      window.removeEventListener('focus', onChanged);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshTimer]);

  useEffect(() => {
    if (!session) return;
    const interval = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(interval);
  }, [session]);

  const timerNow = timerOffsetRef.current + performance.now();
  const timerInfo = session ? timerLabel(session, timerNow) : null;

  const controlTimer = async (action: 'pause' | 'resume') => {
    let token: string | null = null;
    try {
      token = sessionStorage.getItem('focusflow.timer.ownerToken');
    } catch {
      token = null;
    }
    if (!token) {
      toast.warning('Dieser Tab steuert die Sitzung nicht.', 'Öffne die Fokus-Seite, um den Timer zu bedienen.');
      return;
    }
    setTimerBusy(true);
    try {
      const res = await api.post<{ session: TimerSessionLite }>(`/timer/${action}`, { ownerToken: token });
      if (res.session && (res.session.requiresGapResolution || res.session.pendingGap)) {
        toast.warning('Abwesenheit erkannt', 'Bitte kläre auf der Fokus-Seite, ob die vergangene Zeit als Lernzeit zählt.');
        setSession(res.session);
      } else if (res.session?.status === 'completed' || res.session?.status === 'cancelled') {
        setSession(null);
      } else if (res.session) {
        setSession(res.session);
      }
      window.dispatchEvent(new CustomEvent('focusflow:timer-changed'));
    } catch (error) {
      toast.error('Timer konnte nicht bedient werden', extractErrorMessage(error));
      void refreshTimer();
    } finally {
      setTimerBusy(false);
    }
  };

  // ---------- Aktionen ----------
  const updateSelectionUrl = (pdfId: string, noteId: string) => {
    onSelectionChange?.({ pdfId, noteId });
  };

  const handleSelectNote = (note: Note) => {
    selectDraft(note);
    setSelectedNoteId(note.id);
    stateRef.current.noteId = note.id;
    scheduleWorkspaceSave();
    updateSelectionUrl(selectedPdfId, note.id);
  };

  const handleCreateNote = async () => {
    try {
      await flushSave(true);
      const res = await api.post<{ note: Note }>('/notes', {
        title: 'Unbenannte Notiz',
        content: '',
        moduleId: activeModuleId === 'all' ? null : activeModuleId,
      });
      setNotes((prev) => [res.note, ...prev]);
      selectDraft(res.note);
      setSelectedNoteId(res.note.id);
      stateRef.current.noteId = res.note.id;
      scheduleWorkspaceSave();
      updateSelectionUrl(selectedPdfId, res.note.id);
      toast.success('Neue Notiz angelegt');
    } catch (error) {
      toast.error('Notiz konnte nicht angelegt werden', extractErrorMessage(error));
    }
  };

  const handleDeleteNote = async (note: Note) => {
    try {
      await api.delete(`/notes/${note.id}`);
      forget(note.id);
      const remaining = notes.filter((n) => n.id !== note.id);
      setNotes(remaining);
      const next = remaining.find((n) => activeModuleId === 'all' || n.moduleId === activeModuleId) ?? remaining[0] ?? null;
      if (next) {
        selectDraft(next);
        setSelectedNoteId(next.id);
        stateRef.current.noteId = next.id;
      } else {
        setSelectedNoteId('');
        stateRef.current.noteId = '';
      }
      scheduleWorkspaceSave();
      toast.success('Notiz gelöscht');
    } catch (error) {
      toast.error('Notiz konnte nicht gelöscht werden', extractErrorMessage(error));
    }
  };

  const handleCreateNoteFromPage = async (pdf: PdfMeta, page: number, selectedText: string) => {
    try {
      await flushSave(true);
      const quote = selectedText.trim()
        ? `> ${selectedText.trim().split('\n').join('\n> ')}\n\n`
        : `Bezug: ${pdf.name}, Seite ${page}\n\n`;
      const res = await api.post<{ note: Note }>('/notes', {
        title: `${pdf.name} – Seite ${page}`,
        content: quote,
        moduleId: pdf.moduleId ?? (activeModuleId === 'all' ? null : activeModuleId),
        tags: ['PDF'],
      });
      setNotes((prev) => [res.note, ...prev]);
      selectDraft(res.note);
      setSelectedNoteId(res.note.id);
      stateRef.current.noteId = res.note.id;
      scheduleWorkspaceSave();
      updateSelectionUrl(selectedPdfId, res.note.id);
      toast.success('Notiz zur PDF-Seite erstellt', `„${res.note.title}“ ist mit Seite ${page} verknüpft.`);
    } catch (error) {
      toast.error('Notiz konnte nicht erstellt werden', extractErrorMessage(error));
    }
  };

  const applyStoredState = async (stored: WorkspaceState, targetModuleId: string) => {
    const storedPdf = pdfs.find((p) => p.id === stored.pdfId) ?? null;
    const storedNote = notes.find((n) => n.id === stored.noteId) ?? null;
    const nextPdf = storedPdf ?? pdfs.find((p) => targetModuleId === 'all' || p.moduleId === targetModuleId) ?? pdfs[0] ?? null;
    const nextNote = storedNote ?? notes.find((n) => targetModuleId === 'all' || n.moduleId === targetModuleId) ?? null;
    await flushSave(true);
    const nextPage = storedPdf ? stored.page : 1;
    const nextZoom = storedPdf ? stored.zoom : 1.1;
    stateRef.current = {
      pdfId: nextPdf?.id ?? '',
      noteId: nextNote?.id ?? '',
      page: nextPage,
      zoom: nextZoom,
      splitRatio: stored.splitRatio,
      showTasks: stored.showTasks,
    };
    setSelectedPdfId(nextPdf?.id ?? '');
    setPdfInit({ pdfId: nextPdf?.id ?? '', page: nextPage, zoom: nextPdf ? stored.zoom : undefined });
    setViewerNonce((n) => n + 1);
    setSplitRatio(stored.splitRatio);
    setShowTasks(stored.showTasks);
    if (nextNote) {
      selectDraft(nextNote);
      setSelectedNoteId(nextNote.id);
    } else {
      selectDraft(null);
      setSelectedNoteId('');
    }
    updateSelectionUrl(nextPdf?.id ?? '', nextNote?.id ?? '');
  };

  const handleModuleChange = async (newModuleId: string) => {
    if (newModuleId === activeModuleId) return;
    saveWorkspaceNow(true);
    const stored = readStoredWorkspace(newModuleId);
    loadedKeyRef.current = workspaceKey(newModuleId);
    setActiveModuleId(newModuleId);
    if (stored) {
      await applyStoredState(stored, newModuleId);
    } else {
      await flushSave(true);
      const nextPdf = pdfs.find((p) => newModuleId === 'all' || p.moduleId === newModuleId) ?? pdfs[0] ?? null;
      const nextNote = notes.find((n) => newModuleId === 'all' || n.moduleId === newModuleId) ?? null;
      stateRef.current = {
        pdfId: nextPdf?.id ?? '',
        noteId: nextNote?.id ?? '',
        page: 1,
        zoom: 1.1,
        splitRatio: 50,
        showTasks: false,
      };
      setSelectedPdfId(nextPdf?.id ?? '');
      setPdfInit({ pdfId: nextPdf?.id ?? '', page: 1, zoom: undefined });
      setViewerNonce((n) => n + 1);
      setSplitRatio(50);
      setShowTasks(false);
      if (nextNote) {
        selectDraft(nextNote);
        setSelectedNoteId(nextNote.id);
      } else {
        selectDraft(null);
        setSelectedNoteId('');
      }
      updateSelectionUrl(nextPdf?.id ?? '', nextNote?.id ?? '');
    }
    const modName = modules.find((m) => m.id === newModuleId)?.name ?? 'Allgemein';
    toast.info(`Arbeitsplatz: ${modName}`);
  };

  const handleSaveWorkspace = () => {
    if (saveWorkspaceNow(false)) {
      toast.success('Arbeitsplatz gespeichert', `Für ${activeModule?.name ?? 'Allgemein'} gespeichert.`);
    }
  };

  const handleRestoreWorkspace = async () => {
    const stored = readStoredWorkspace(activeModuleId);
    if (!stored) {
      toast.info('Kein gespeicherter Arbeitsplatz', `Für ${activeModule?.name ?? 'Allgemein'} wurde noch kein Arbeitsplatz gespeichert.`);
      return;
    }
    await applyStoredState(stored, activeModuleId);
    saveWorkspaceNow(true);
    toast.success('Arbeitsplatz wiederhergestellt');
  };

  const handlePdfChange = (raw: string) => {
    const id = raw || '';
    setSelectedPdfId(id);
    setPdfInit({ pdfId: id, page: 1, zoom: undefined });
    setViewerNonce((n) => n + 1);
    stateRef.current = { ...stateRef.current, pdfId: id, page: 1, zoom: 1.1 };
    scheduleWorkspaceSave();
    updateSelectionUrl(id, draft?.id ?? selectedNoteId);
  };

  const handlePdfStateChange = useCallback(
    (pdfState: { page: number; scale: number }) => {
      stateRef.current = { ...stateRef.current, page: pdfState.page, zoom: pdfState.scale };
      scheduleWorkspaceSave();
    },
    [scheduleWorkspaceSave],
  );

  // ---------- Split-Screen-Größe ----------
  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (narrow) return;
    event.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const onMove = (moveEvent: PointerEvent) => {
      const pct = clamp(((moveEvent.clientX - rect.left) / rect.width) * 100, 25, 75);
      stateRef.current.splitRatio = pct;
      setSplitRatio(pct);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      scheduleWorkspaceSave();
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleDividerKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const delta = event.key === 'ArrowLeft' ? -2 : 2;
      setSplitRatio((prev) => {
        const next = clamp(prev + delta, 25, 75);
        stateRef.current.splitRatio = next;
        return next;
      });
      scheduleWorkspaceSave();
    }
  };

  const viewerKey = selectedPdf
    ? `${selectedPdf.id}:${viewerNonce}:${pdfInit.pdfId === selectedPdf.id ? `${pdfInit.page}:${pdfInit.zoom ?? 'fit'}` : 'default'}`
    : 'none';

  return (
    <div className="flex h-[calc(100vh-205px)] min-h-[680px] flex-col gap-3">
      {/* Kompakte Werkzeugleiste */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Select
            value={activeModuleId}
            onChange={(event) => void handleModuleChange(event.target.value)}
            className="h-8 w-[172px] text-xs"
            aria-label="Studienfach für Lernarbeitsplatz"
          >
            <option value="all">Allgemein (alle Fächer)</option>
            {modules.map((mod) => (
              <option key={mod.id} value={mod.id}>
                {mod.name}
              </option>
            ))}
          </Select>
          <Select
            value={selectedPdfId}
            onChange={(event) => handlePdfChange(event.target.value)}
            className="h-8 w-[200px] text-xs"
            aria-label="PDF für Lernarbeitsplatz"
            disabled={pdfs.length === 0}
          >
            {pdfs.length === 0 ? <option value="">Kein PDF vorhanden</option> : null}
            {pdfs.map((pdf) => (
              <option key={pdf.id} value={pdf.id}>
                {pdf.name}
                {pdf.moduleName ? ` · ${pdf.moduleName}` : ''}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl border border-border bg-card2 px-2 py-1">
          {session && timerInfo ? (
            <>
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  timerInfo.tone === 'focus' ? 'animate-pulse-dot bg-success' : timerInfo.tone === 'break' ? 'bg-warning' : 'bg-muted',
                )}
                aria-hidden="true"
              />
              <span className="text-xs text-muted">{timerInfo.label}</span>
              <span className="min-w-[42px] text-xs font-semibold tabular-nums text-foreground">{timerInfo.text}</span>
              {timerOwned && session.status !== 'completed' && session.status !== 'cancelled' && !session.pendingGap ? (
                <Tooltip content={session.status === 'running' ? 'Timer pausieren' : 'Timer fortsetzen'}>
                  <button
                    type="button"
                    onClick={() => void controlTimer(session.status === 'running' ? 'pause' : 'resume')}
                    disabled={timerBusy}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-muted transition-colors hover:bg-hover hover:text-foreground disabled:opacity-50"
                    aria-label={session.status === 'running' ? 'Timer pausieren' : 'Timer fortsetzen'}
                  >
                    {session.status === 'running' ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  </button>
                </Tooltip>
              ) : null}
              <Tooltip content="Mini-Timer öffnen">
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('focusflow:open-mini-timer'))}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-muted transition-colors hover:bg-hover hover:text-foreground"
                  aria-label="Mini-Timer öffnen"
                >
                  <Timer className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              <Link
                to="/fokus"
                className="rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium text-primary hover:bg-primary/10"
              >
                Öffnen
              </Link>
            </>
          ) : (
            <>
              <Timer className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span className="text-xs text-muted">Kein aktiver Fokus-Timer</span>
              <Link
                to="/fokus"
                className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium text-primary hover:bg-primary/10"
              >
                Fokus starten <ArrowUpRight className="h-3 w-3" />
              </Link>
            </>
          )}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Button variant={showTasks ? 'subtle' : 'ghost'} size="sm" onClick={() => setShowTasks((v) => !v)} aria-pressed={showTasks}>
            <ListChecks className="h-3.5 w-3.5" /> Aufgaben
          </Button>
          <Button variant="ghost" size="sm" onClick={handleSaveWorkspace}>
            <Save className="h-3.5 w-3.5" /> Speichern
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void handleRestoreWorkspace()}>
            <RotateCcw className="h-3.5 w-3.5" /> Wiederherstellen
          </Button>
        </div>
      </div>

      {/* Split-Screen */}
      <div
        ref={containerRef}
        className={cn(
          'flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-border bg-card',
          narrow ? 'flex-col' : 'flex-row',
        )}
      >
        {/* Linke Seite: PDF */}
        <div
          className={cn('min-h-0 min-w-0 border-border', narrow ? 'flex-1 border-b' : 'shrink-0 border-r')}
          style={narrow ? undefined : { width: `${splitRatio}%` }}
        >
          {selectedPdf ? (
            <PdfViewer
              key={viewerKey}
              pdf={selectedPdf}
              initialPage={pdfInit.pdfId === selectedPdf.id ? pdfInit.page : undefined}
              initialZoom={pdfInit.pdfId === selectedPdf.id ? pdfInit.zoom : undefined}
              compact
              className="h-full"
              onStateChange={handlePdfStateChange}
              onCreateNoteFromPage={(page, text) => void handleCreateNoteFromPage(selectedPdf, page, text)}
            />
          ) : (
            <div className="flex h-full items-center justify-center p-5">
              <EmptyState
                icon={FileText}
                title="Kein PDF für den Arbeitsplatz"
                description="Importiere ein PDF in der PDF-Bibliothek, um es hier neben deinen Notizen zu lesen. Deine Notizen kannst du auch ohne PDF bearbeiten."
                action={
                  onOpenPdfTab ? (
                    <Button size="sm" onClick={onOpenPdfTab}>
                      <FilePlus2 className="h-4 w-4" /> PDF-Bibliothek öffnen
                    </Button>
                  ) : undefined
                }
                className="w-full max-w-lg border-0 bg-transparent"
              />
            </div>
          )}
        </div>

        {/* Trennlinie */}
        {!narrow ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Größe der Bereiche ändern"
            aria-valuemin={25}
            aria-valuemax={75}
            aria-valuenow={Math.round(splitRatio)}
            tabIndex={0}
            onPointerDown={startResize}
            onKeyDown={handleDividerKey}
            className="group flex w-1.5 shrink-0 cursor-col-resize items-center justify-center bg-border/60 transition-colors hover:bg-primary/40 focus-visible:bg-primary/50 focus-visible:outline-none"
            title="Ziehen, um die Größe der Bereiche zu ändern"
          >
            <span className="h-8 w-0.5 rounded-full bg-muted/50 group-hover:bg-foreground/70" aria-hidden="true" />
          </div>
        ) : null}

        {/* Rechte Seite: Notizen + optionale Aufgaben */}
        <div className={cn('flex min-h-0 min-w-0 flex-col', narrow ? 'flex-1' : 'flex-1')}>
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
              <NotebookPen className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Notizen
            </span>
            <Select
              value={draft?.id ?? ''}
              onChange={(event) => {
                const note = notesForModule.find((n) => n.id === event.target.value);
                if (note) handleSelectNote(note);
              }}
              className="h-8 max-w-[260px] flex-1 text-xs"
              aria-label="Notiz auswählen"
              disabled={notesForModule.length === 0}
            >
              {notesForModule.length === 0 ? <option value="">Keine Notiz vorhanden</option> : null}
              {notesForModule.map((note) => (
                <option key={note.id} value={note.id}>
                  {note.title || 'Unbenannte Notiz'}
                </option>
              ))}
            </Select>
            <Button size="xs" variant="secondary" onClick={() => void handleCreateNote()}>
              <Plus className="h-3.5 w-3.5" /> Neue Notiz
            </Button>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden">
            {notesLoading && !draft ? (
              <LoadingState label="Notizen werden geladen …" className="h-full" />
            ) : notesError && !draft ? (
              <div className="p-4">
                <EmptyState
                  icon={NotebookPen}
                  title="Notizen konnten nicht geladen werden"
                  description={notesError}
                  action={
                    <Button size="sm" onClick={() => void loadNotes()}>
                      Erneut versuchen
                    </Button>
                  }
                  compact
                />
              </div>
            ) : draft ? (
              <NoteEditorPanel
                draft={draft}
                status={status}
                modules={modules}
                folders={[]}
                compact
                onChange={updateDraft}
                onFlush={async () => {
                  await flushSave();
                }}
                onDelete={handleDeleteNote}
                onNew={() => void handleCreateNote()}
              />
            ) : (
              <div className="flex h-full items-center justify-center p-5">
                <EmptyState
                  icon={NotebookPen}
                  title="Noch keine Notiz ausgewählt"
                  description="Lege eine neue Notiz an oder wähle eine bestehende Notiz aus. Notizen werden automatisch lokal gespeichert."
                  action={
                    <Button size="sm" onClick={() => void handleCreateNote()}>
                      <Plus className="h-4 w-4" /> Neue Notiz
                    </Button>
                  }
                  className="w-full max-w-md border-0 bg-transparent"
                />
              </div>
            )}
          </div>

          {showTasks ? (
            <div className="flex h-[38%] min-h-[150px] max-h-[260px] shrink-0 flex-col border-t border-border bg-card2/35">
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <ListChecks className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Offene Aufgaben
                  {!tasksLoading && !tasksError ? (
                    <span className="rounded-full bg-hover px-1.5 py-0.5 text-[0.65rem] tabular-nums text-muted">{openTasks.length}</span>
                  ) : null}
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void loadTasks()}
                    className="text-[0.6875rem] text-muted hover:text-foreground"
                  >
                    Aktualisieren
                  </button>
                  <Link to="/aufgaben" className="text-[0.6875rem] font-medium text-primary hover:underline">
                    Alle Aufgaben
                  </Link>
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
                {tasksLoading ? (
                  <p className="px-2 py-3 text-xs text-muted">Aufgaben werden geladen …</p>
                ) : tasksError ? (
                  <p className="px-2 py-3 text-xs text-danger">{tasksError}</p>
                ) : openTasks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-1.5 py-5 text-center">
                    <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                    <p className="text-xs text-muted">
                      {activeModuleId === 'all' ? 'Keine offenen Aufgaben.' : 'Keine offenen Aufgaben für dieses Fach.'}
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-1">
                    {openTasks.map((task) => {
                      const overdue = task.due_date ? new Date(task.due_date).getTime() < Date.now() : false;
                      return (
                        <li key={task.id}>
                          <button
                            type="button"
                            onClick={() => void completeTask(task)}
                            className="group flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-hover/70"
                            title="Als erledigt markieren"
                          >
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border border-border bg-card text-transparent transition-colors group-hover:border-success group-hover:text-success">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-medium text-foreground">{task.title}</span>
                              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[0.65rem] text-muted">
                                {task.due_date ? (
                                  <span className={overdue ? 'text-danger' : undefined}>
                                    {overdue ? 'Überfällig · ' : 'Fällig '}
                                    {formatDateShort(task.due_date)}
                                  </span>
                                ) : null}
                                {task.module_id && activeModuleId === 'all' ? <span>Fachaufgabe</span> : null}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>

    </div>
  );
}
