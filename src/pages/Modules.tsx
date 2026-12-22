import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ChevronDown,
  FolderKanban,
  Library,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Skeleton, EmptyState, ErrorState } from '@/components/ui/empty-state';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ModuleCard } from '@/components/modules/ModuleCard';
import { ModuleDialog } from '@/components/modules/ModuleDialog';
import { SemesterDialog } from '@/components/modules/SemesterDialog';
import { TemplatesDialog } from '@/components/modules/TemplatesDialog';
import { ModuleDetailDialog } from '@/components/modules/ModuleDetailDialog';
import { SemesterSummary, type SemesterSummaryData } from '@/components/modules/SemesterSummary';
import type {
  ImportTemplatesResponse,
  ModuleRow,
  ModulesResponse,
  Semester,
} from '@/components/modules/types';
import { api, extractErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';

interface DeleteTarget {
  kind: 'module' | 'semester';
  id: string;
  name: string;
}

export default function Modules() {
  const [data, setData] = useState<ModulesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string | null>(null);
  const [showArchivedSemesters, setShowArchivedSemesters] = useState(false);
  const [showArchivedModules, setShowArchivedModules] = useState(false);
  const [search, setSearch] = useState('');
  const [busySemester, setBusySemester] = useState(false);

  const [moduleDialogOpen, setModuleDialogOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<ModuleRow | null>(null);
  const [defaultSemesterId, setDefaultSemesterId] = useState<string | null>(null);
  const [semesterDialogOpen, setSemesterDialogOpen] = useState(false);
  const [editingSemester, setEditingSemester] = useState<Semester | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [detailModuleId, setDetailModuleId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const fetchData = useCallback(async (initial: boolean) => {
    if (initial) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await api.get<ModulesResponse>('/modules', { includeArchived: 'true' });
      setData(res);
      setError(null);
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(message);
      if (!initial) toast.error('Module konnten nicht aktualisiert werden', message);
    } finally {
      if (initial) setLoading(false);
      else setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchData(true);
  }, [fetchData]);

  const refresh = useCallback(async () => {
    await fetchData(false);
  }, [fetchData]);

  const semesters = data?.semesters ?? [];
  const modules = data?.modules ?? [];
  const nonArchivedSemesters = semesters.filter((semester) => !semester.archived);
  const archivedSemesters = semesters.filter((semester) => semester.archived);
  const activeDefaultId =
    data?.activeSemesterId ?? nonArchivedSemesters[0]?.id ?? 'all';
  const requestedSemesterId = selectedSemesterId ?? activeDefaultId;
  const effectiveSemesterId =
    requestedSemesterId === 'all'
      ? 'all'
      : semesters.some(
            (semester) => semester.id === requestedSemesterId && (showArchivedSemesters || !semester.archived),
          )
        ? requestedSemesterId
        : activeDefaultId;

  const selectedSemester =
    effectiveSemesterId !== 'all' ? semesters.find((semester) => semester.id === effectiveSemesterId) ?? null : null;

  const scopeModules =
    effectiveSemesterId === 'all' ? modules : modules.filter((module) => module.semester_id === effectiveSemesterId);
  const activeModules = scopeModules.filter((module) => !module.archived);
  const archivedModules = scopeModules.filter((module) => module.archived);

  const normalizedSearch = search.trim().toLowerCase();
  const matchesSearch = (module: ModuleRow) =>
    !normalizedSearch ||
    module.name.toLowerCase().includes(normalizedSearch) ||
    (module.description ?? '').toLowerCase().includes(normalizedSearch) ||
    (module.semester_id ? semesters.find((semester) => semester.id === module.semester_id)?.name ?? '' : '')
      .toLowerCase()
      .includes(normalizedSearch);

  const filteredActive = activeModules.filter(matchesSearch);
  const filteredArchived = archivedModules.filter(matchesSearch);

  const visibleSemesters = useMemo(
    () => [...nonArchivedSemesters, ...(showArchivedSemesters ? archivedSemesters : [])],
    [nonArchivedSemesters, archivedSemesters, showArchivedSemesters],
  );

  const summary = useMemo<SemesterSummaryData>(() => {
    const totalEcts = activeModules.reduce((sum, module) => sum + (Number(module.ects) || 0), 0);
    const invested = activeModules.reduce((sum, module) => sum + (module.stats?.investedMinutes ?? 0), 0);
    const target = activeModules.reduce((sum, module) => sum + (module.stats?.targetMinutes ?? 0), 0);
    const knowledgeValues = activeModules.map((module) => Number(module.knowledge) || 0);
    const knowledgeAvg =
      knowledgeValues.length > 0 ? knowledgeValues.reduce((sum, value) => sum + value, 0) / knowledgeValues.length : null;
    return {
      title: selectedSemester?.name ?? 'Alle Semester',
      subtitle: selectedSemester
        ? 'Semesterübersicht und Lernfortschritt auf einen Blick.'
        : semesters.length > 0
          ? `${semesters.length} ${semesters.length === 1 ? 'Semester' : 'Semester'} · ${activeModules.length} aktive Module`
          : 'Module ohne Semesterzuordnung.',
      semester: selectedSemester,
      moduleCount: activeModules.length,
      archivedCount: archivedModules.length,
      ects: totalEcts,
      investedMinutes: invested,
      targetMinutes: target,
      knowledgeAvg,
    };
  }, [activeModules, archivedModules.length, selectedSemester, semesters.length]);

  const semesterNameFor = (module: ModuleRow): string | undefined =>
    module.semester_id ? semesters.find((semester) => semester.id === module.semester_id)?.name : undefined;

  const semesterActiveCount = (semesterId: string): number =>
    modules.filter((module) => module.semester_id === semesterId && !module.archived).length;
  const semesterTotalCount = (semesterId: string): number =>
    modules.filter((module) => module.semester_id === semesterId).length;

  const openNewModule = () => {
    const preferred =
      selectedSemester && !selectedSemester.archived
        ? selectedSemester.id
        : (data?.activeSemesterId ?? nonArchivedSemesters[0]?.id ?? null);
    setEditingModule(null);
    setDefaultSemesterId(preferred);
    setModuleDialogOpen(true);
  };

  const openEditModule = (module: ModuleRow) => {
    setDetailModuleId(null);
    setEditingModule(module);
    setDefaultSemesterId(module.semester_id);
    setModuleDialogOpen(true);
  };

  const openNewSemester = () => {
    setEditingSemester(null);
    setSemesterDialogOpen(true);
  };

  const openEditSemester = () => {
    if (!selectedSemester) return;
    setEditingSemester(selectedSemester);
    setSemesterDialogOpen(true);
  };

  const handleSemesterSaved = async (semester: Semester) => {
    await refresh();
    setSelectedSemesterId(semester.id);
    if (semester.archived) setShowArchivedSemesters(true);
  };

  const handleModuleSaved = async () => {
    await refresh();
  };

  const handleTemplatesImported = async (result: ImportTemplatesResponse) => {
    await refresh();
    if (result.semesterId) {
      setSelectedSemesterId(result.semesterId);
      setShowArchivedSemesters(false);
    }
  };

  const handleArchiveToggleModule = async (module: ModuleRow) => {
    try {
      await api.patch(`/modules/${module.id}`, { archived: module.archived ? 0 : 1 });
      toast.success(
        module.archived ? 'Modul reaktiviert' : 'Modul archiviert',
        module.archived
          ? `${module.name} ist wieder in der aktiven Liste.`
          : `${module.name} bleibt mit allen Statistiken im Archiv erhalten.`,
      );
      await refresh();
    } catch (err) {
      toast.error('Modulstatus konnte nicht geändert werden', extractErrorMessage(err));
    }
  };

  const handleArchiveToggleSemester = async () => {
    if (!selectedSemester || busySemester) return;
    const willArchive = !selectedSemester.archived;
    setBusySemester(true);
    try {
      await api.patch(`/semesters/${selectedSemester.id}`, { archived: willArchive });
      toast.success(
        willArchive ? 'Semester archiviert' : 'Semester reaktiviert',
        selectedSemester.name,
      );
      if (willArchive) {
        setSelectedSemesterId(null);
      } else {
        setSelectedSemesterId(selectedSemester.id);
        setShowArchivedSemesters(true);
      }
      await refresh();
    } catch (err) {
      toast.error('Semesterstatus konnte nicht geändert werden', extractErrorMessage(err));
    } finally {
      setBusySemester(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'semester') {
        await api.delete(`/semesters/${deleteTarget.id}`);
        toast.success('Semester gelöscht', 'Die Module bleiben erhalten und sind nun ohne Semesterzuordnung.');
        setSelectedSemesterId(null);
      } else {
        await api.delete(`/modules/${deleteTarget.id}`);
        toast.success('Modul gelöscht', deleteTarget.name);
        if (detailModuleId === deleteTarget.id) setDetailModuleId(null);
      }
      await refresh();
      setDeleteTarget(null);
    } catch (err) {
      toast.error('Löschen fehlgeschlagen', extractErrorMessage(err));
    }
  };

  const handleEditFromDetail = (module: ModuleRow) => {
    setDetailModuleId(null);
    setEditingModule(module);
    setDefaultSemesterId(module.semester_id);
    setModuleDialogOpen(true);
  };

  const deleteDescription = deleteTarget
    ? deleteTarget.kind === 'semester'
      ? `Das Semester „${deleteTarget.name}“ wird gelöscht. Die zugehörigen Module bleiben erhalten und verlieren nur die Semesterzuordnung. Lernzeiten, Notizen und Statistiken bleiben bestehen.`
      : `Das Modul „${deleteTarget.name}“ und seine Themen werden gelöscht. Lernsitzungen, Aufgaben, Notizen und Karteikarten bleiben erhalten; ihre Modulzuordnung wird entfernt.`
    : '';

  const hasAnyData = semesters.length > 0 || modules.length > 0;

  return (
    <div>
      <PageHeader
        title="Studienmodule"
        description="Organisiere Semester, Fächer und Themen. Behalte Lernzeit, Wissensstand und verknüpfte Prüfungen, Aufgaben, Notizen und Karteikarten an einem Ort im Blick."
        actions={
          <>
            <Button variant="secondary" onClick={openNewSemester}>
              <FolderKanban className="h-4 w-4" aria-hidden="true" />
              Semester
            </Button>
            <Button variant="secondary" onClick={() => setTemplatesOpen(true)}>
              <Library className="h-4 w-4" aria-hidden="true" />
              Vorlagen importieren
            </Button>
            <Button onClick={openNewModule}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Neues Modul
            </Button>
          </>
        }
      />

      {loading && !data ? (
        <div>
          <Skeleton className="mb-5 h-[196px] rounded-2xl" />
          <div className="mb-3 flex items-center justify-between gap-3">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-9 w-[280px] rounded-xl" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-[348px] rounded-2xl" />
            ))}
          </div>
        </div>
      ) : error && !data ? (
        <ErrorState message={error} onRetry={() => void fetchData(true)} />
      ) : data ? (
        <>
          {error ? (
            <div className="mb-4">
              <Alert tone="warning" title="Daten konnten nicht vollständig aktualisiert werden">
                {error}
                <button
                  type="button"
                  onClick={() => void fetchData(false)}
                  className="ml-2 inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" /> Erneut versuchen
                </button>
              </Alert>
            </div>
          ) : null}

          {!hasAnyData ? (
            <Card className="overflow-hidden">
              <div className="grid gap-8 p-7 md:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
                <div>
                  <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/30 bg-primary/12 text-primary">
                    <Sparkles className="h-5.5 w-5.5" aria-hidden="true" />
                  </span>
                  <h2 className="text-[1.45rem] font-semibold tracking-[-0.02em] text-foreground">
                    Baue dein Studium in FocusFlow auf
                  </h2>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
                    Lege dein erstes Semester an oder importiere typische Informatik-Module mit passenden Themen. Anschließend kannst du
                    Lernzeit, Aufgaben, Prüfungen, Notizen und Karteikarten zentral mit jedem Modul verknüpfen.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-2">
                    <Button onClick={() => setTemplatesOpen(true)}>
                      <Library className="h-4 w-4" aria-hidden="true" />
                      Beispielmodule importieren
                    </Button>
                    <Button variant="secondary" onClick={openNewSemester}>
                      <FolderKanban className="h-4 w-4" aria-hidden="true" />
                      Semester anlegen
                    </Button>
                    <Button variant="ghost" onClick={openNewModule}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Einzelnes Modul
                    </Button>
                  </div>
                </div>
                <div className="grid gap-2.5">
                  {[
                    {
                      title: 'Semester & Archiv',
                      text: 'Vergangene Semester archivieren, ohne Lernhistorie zu verlieren.',
                      icon: Archive,
                    },
                    {
                      title: 'Themen & Wissensstand',
                      text: 'Stoff strukturieren, Fortschritt sichtbar machen und gezielt wiederholen.',
                      icon: BookOpenIcon,
                    },
                    {
                      title: 'Alles verknüpft',
                      text: 'Prüfungen, Aufgaben, Notizen und Karteikarten direkt am Modul.',
                      icon: Sparkles,
                    },
                  ].map((feature) => {
                    const Icon = feature.icon;
                    return (
                      <div key={feature.title} className="flex gap-3 rounded-xl border border-border bg-card2/50 p-3.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="text-sm font-medium text-foreground">{feature.title}</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-muted">{feature.text}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </Card>
          ) : (
            <>
              <div className="mb-4 flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
                <div
                  role="tablist"
                  aria-label="Semester auswählen"
                  className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveSemesterId === 'all'}
                    onClick={() => setSelectedSemesterId('all')}
                    className={cn(
                      'inline-flex h-8 shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                      effectiveSemesterId === 'all'
                        ? 'border-primary/35 bg-primary/12 text-foreground'
                        : 'border-border bg-card2/50 text-muted hover:bg-hover hover:text-foreground',
                    )}
                  >
                    <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                    Alle Semester
                    <span className="rounded-full bg-card px-1.5 py-0.5 text-[0.625rem] tabular-nums text-muted">
                      {modules.filter((module) => !module.archived).length}
                    </span>
                  </button>

                  {visibleSemesters.map((semester) => {
                    const active = effectiveSemesterId === semester.id;
                    return (
                      <button
                        key={semester.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedSemesterId(semester.id)}
                        className={cn(
                          'inline-flex h-8 shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                          active
                            ? 'border-primary/35 bg-primary/12 text-foreground'
                            : 'border-border bg-card2/50 text-muted hover:bg-hover hover:text-foreground',
                          semester.archived && !active && 'text-muted/75',
                        )}
                        title={semester.archived ? 'Archiviertes Semester' : semester.name}
                      >
                        {semester.archived ? (
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <span
                            className={cn('h-1.5 w-1.5 rounded-full', active ? 'bg-primary' : 'bg-muted/45')}
                            aria-hidden="true"
                          />
                        )}
                        <span className="max-w-[180px] truncate">{semester.name}</span>
                        <span className="rounded-full bg-card px-1.5 py-0.5 text-[0.625rem] tabular-nums text-muted">
                          {semesterActiveCount(semester.id)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {archivedSemesters.length > 0 ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowArchivedSemesters((value) => !value)}
                      className="text-xs text-muted hover:text-foreground"
                    >
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                      {showArchivedSemesters ? 'Archivierte Semester ausblenden' : 'Archivierte Semester anzeigen'}
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => void fetchData(false)}
                    disabled={refreshing || loading}
                    aria-label="Module aktualisieren"
                    title="Aktualisieren"
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} aria-hidden="true" />
                  </Button>
                </div>
              </div>

              <SemesterSummary
                summary={summary}
                busy={busySemester}
                onEdit={selectedSemester ? openEditSemester : undefined}
                onArchiveToggle={selectedSemester ? () => void handleArchiveToggleSemester() : undefined}
                onDelete={selectedSemester ? () => setDeleteTarget({ kind: 'semester', id: selectedSemester.id, name: selectedSemester.name }) : undefined}
              />

              <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-baseline gap-2">
                  <h2 className="text-base font-semibold text-foreground">Module</h2>
                  <span className="text-sm tabular-nums text-muted">({activeModules.length})</span>
                  {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" aria-label="Wird aktualisiert" /> : null}
                </div>
                <div className="relative w-full sm:w-[300px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Module durchsuchen …"
                    className="pl-9 pr-9"
                    aria-label="Module durchsuchen"
                  />
                  {search ? (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-foreground"
                      aria-label="Suche zurücksetzen"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              {filteredActive.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {filteredActive.map((module) => (
                    <ModuleCard
                      key={module.id}
                      module={module}
                      semesterName={semesterNameFor(module)}
                      onOpen={(item) => setDetailModuleId(item.id)}
                      onEdit={openEditModule}
                      onArchiveToggle={(item) => void handleArchiveToggleModule(item)}
                      onDelete={(item) => setDeleteTarget({ kind: 'module', id: item.id, name: item.name })}
                    />
                  ))}
                </div>
              ) : activeModules.length === 0 && normalizedSearch ? (
                <EmptyState
                  icon={Search}
                  title="Keine Module gefunden"
                  description={`Für „${search.trim()}“ gibt es in diesem Bereich keine Treffer. Versuche einen anderen Begriff.`}
                  action={
                    <Button variant="secondary" onClick={() => setSearch('')}>
                      Suche zurücksetzen
                    </Button>
                  }
                />
              ) : activeModules.length === 0 ? (
                archivedModules.length > 0 ? (
                  <EmptyState
                    icon={Archive}
                    title="Keine aktiven Module"
                    description={`In diesem Bereich gibt es ${archivedModules.length} archivierte ${archivedModules.length === 1 ? 'Modul' : 'Module'}. Reaktiviere ein Modul oder blende das Archiv ein.`}
                    action={
                      <>
                        <Button variant="secondary" onClick={() => setShowArchivedModules(true)}>
                          Archivierte Module anzeigen
                        </Button>
                        <Button onClick={openNewModule}>
                          <Plus className="h-4 w-4" aria-hidden="true" /> Neues Modul
                        </Button>
                      </>
                    }
                  />
                ) : (
                  <EmptyState
                    icon={Library}
                    title={selectedSemester ? 'Noch keine Module in diesem Semester' : 'Noch keine Module'}
                    description="Importiere passende Beispielmodule mit Themen oder lege dein erstes eigenes Modul an. Anschließend kannst du Lernzeit, Aufgaben und Prüfungen zuordnen."
                    action={
                      <>
                        <Button onClick={() => setTemplatesOpen(true)}>
                          <Library className="h-4 w-4" aria-hidden="true" /> Vorlagen importieren
                        </Button>
                        <Button variant="secondary" onClick={openNewModule}>
                          <Plus className="h-4 w-4" aria-hidden="true" /> Neues Modul
                        </Button>
                      </>
                    }
                  />
                )
              ) : (
                <EmptyState
                  icon={Search}
                  title="Keine Module gefunden"
                  description={`Für „${search.trim()}“ gibt es keine Treffer.`}
                  action={
                    <Button variant="secondary" onClick={() => setSearch('')}>
                      Suche zurücksetzen
                    </Button>
                  }
                />
              )}

              {filteredArchived.length > 0 ? (
                <section className="mt-8" aria-label="Archivierte Module">
                  <button
                    type="button"
                    onClick={() => setShowArchivedModules((value) => !value)}
                    aria-expanded={showArchivedModules}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left transition-colors hover:bg-hover/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Archive className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                      <span className="text-sm font-medium text-foreground">Archivierte Module</span>
                      <Badge variant="neutral">{filteredArchived.length}</Badge>
                      <span className="hidden truncate text-xs text-muted sm:inline">
                        Statistiken bleiben vollständig erhalten
                      </span>
                    </span>
                    <ChevronDown
                      className={cn('h-4 w-4 shrink-0 text-muted transition-transform', showArchivedModules && 'rotate-180')}
                      aria-hidden="true"
                    />
                  </button>

                  {showArchivedModules ? (
                    <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                      {filteredArchived.map((module) => (
                        <ModuleCard
                          key={module.id}
                          module={module}
                          semesterName={semesterNameFor(module)}
                          onOpen={(item) => setDetailModuleId(item.id)}
                          onEdit={openEditModule}
                          onArchiveToggle={(item) => void handleArchiveToggleModule(item)}
                          onDelete={(item) => setDeleteTarget({ kind: 'module', id: item.id, name: item.name })}
                        />
                      ))}
                    </div>
                  ) : null}
                </section>
              ) : null}

              {normalizedSearch && filteredArchived.length === 0 && activeModules.length > 0 ? (
                <p className="mt-4 text-xs text-muted">Die Suche berücksichtigt auch archivierte Module; aktuell gibt es dort keine Treffer.</p>
              ) : null}

              {archivedSemesters.length > 0 && showArchivedSemesters ? (
                <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted">
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  Archivierte Semester enthalten {archivedSemesters.reduce((sum, semester) => sum + semesterTotalCount(semester.id), 0)} Module.
                </p>
              ) : null}
            </>
          )}
        </>
      ) : null}

      <ModuleDialog
        open={moduleDialogOpen}
        onOpenChange={setModuleDialogOpen}
        module={editingModule}
        semesters={semesters}
        defaultSemesterId={defaultSemesterId}
        onSaved={handleModuleSaved}
      />

      <SemesterDialog
        open={semesterDialogOpen}
        onOpenChange={setSemesterDialogOpen}
        semester={editingSemester}
        onSaved={handleSemesterSaved}
      />

      <TemplatesDialog
        open={templatesOpen}
        onOpenChange={setTemplatesOpen}
        semesters={semesters}
        defaultSemesterId={
          selectedSemester && !selectedSemester.archived
            ? selectedSemester.id
            : (data?.activeSemesterId ?? nonArchivedSemesters[0]?.id ?? null)
        }
        onImported={handleTemplatesImported}
      />

      <ModuleDetailDialog
        open={Boolean(detailModuleId)}
        onOpenChange={(open) => {
          if (!open) setDetailModuleId(null);
        }}
        moduleId={detailModuleId}
        semesters={semesters}
        onChanged={refresh}
        onEditModule={handleEditFromDetail}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={deleteTarget?.kind === 'semester' ? 'Semester löschen?' : 'Modul löschen?'}
        description={deleteDescription}
        confirmLabel={deleteTarget?.kind === 'semester' ? 'Semester löschen' : 'Modul löschen'}
        danger
        onConfirm={handleDelete}
      />
    </div>
  );
}

function BookOpenIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}
