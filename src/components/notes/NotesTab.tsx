import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Star,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { api, extractErrorMessage } from '@/lib/api';
import { formatDateShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { NoteEditorPanel } from './NoteEditorPanel';
import { useNoteController } from './useNoteController';
import type { ModuleOption, Note, NoteFolder } from './types';

interface NotesTabProps {
  modules: ModuleOption[];
  initialNoteId?: string;
  onNoteSelected?: (id: string | null) => void;
}

type FolderFilter = string; // 'all' | 'favorite' | 'none' | folderId

function makeSnippet(content: string): string {
  const text = content
    .replace(/```[\s\S]*?```/g, ' [Code] ')
    .replace(/\$\$?[\s\S]*?\$\$?/g, ' [Formel] ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' [Bild] ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return 'Keine Vorschau vorhanden';
  return text.length > 120 ? `${text.slice(0, 120)}…` : text;
}

function countByFolder(folders: NoteFolder[]): Map<string, NoteFolder[]> {
  const map = new Map<string, NoteFolder[]>();
  for (const folder of folders) {
    const key = folder.parentId ?? '__root__';
    const list = map.get(key) ?? [];
    list.push(folder);
    map.set(key, list);
  }
  for (const list of map.values()) list.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return map;
}

export function NotesTab({ modules, initialNoteId, onNoteSelected }: NotesTabProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [folders, setFolders] = useState<NoteFolder[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [loadingFolders, setLoadingFolders] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [folderFilter, setFolderFilter] = useState<FolderFilter>('all');
  const [moduleFilter, setModuleFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [mobileShowList, setMobileShowList] = useState(true);

  const [folderDialog, setFolderDialog] = useState<{ open: boolean; folder: NoteFolder | null; parentId: string | null }>({
    open: false,
    folder: null,
    parentId: null,
  });
  const [folderName, setFolderName] = useState('');
  const [folderParent, setFolderParent] = useState('');
  const [folderSaving, setFolderSaving] = useState(false);
  const [deleteFolder, setDeleteFolder] = useState<NoteFolder | null>(null);
  const [deletingFolder, setDeletingFolder] = useState(false);

  const { draft, status, selectNote: selectDraft, updateDraft, flushSave, forget } = useNoteController(setNotes);
  const initialHandledRef = useRef<string | null>(null);

  const loadFolders = useCallback(async () => {
    setLoadingFolders(true);
    try {
      const res = await api.get<{ folders: NoteFolder[] }>('/notes/folders');
      setFolders(res.folders ?? []);
    } catch (err) {
      toast.error('Ordner konnten nicht geladen werden', extractErrorMessage(err));
    } finally {
      setLoadingFolders(false);
    }
  }, []);

  const loadNotes = useCallback(async () => {
    setLoadingNotes(true);
    try {
      const res = await api.get<{ notes: Note[] }>('/notes', {
        folderId:
          folderFilter === 'all' || folderFilter === 'favorite' ? undefined : folderFilter,
        favorite: folderFilter === 'favorite' ? 1 : undefined,
        moduleId: moduleFilter || undefined,
        tag: tagFilter || undefined,
        search: debouncedSearch || undefined,
      });
      setNotes(res.notes ?? []);
      setError(null);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoadingNotes(false);
    }
  }, [folderFilter, moduleFilter, tagFilter, debouncedSearch]);

  useEffect(() => {
    void loadFolders();
  }, [loadFolders]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 260);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Externe Notizauswahl (URL / globale Suche) übernehmen.
  useEffect(() => {
    if (loadingNotes) return;
    if (initialNoteId) {
      if (initialHandledRef.current === initialNoteId) {
        // Falls die Notiz bereits geladen ist, aber der Entwurf leer ist (z. B. nach Löschen).
        if (!draft) {
          const local = notes.find((n) => n.id === initialNoteId);
          if (local) {
            selectDraft(local);
            setMobileShowList(false);
          }
        }
        return;
      }
      initialHandledRef.current = initialNoteId;
      const local = notes.find((n) => n.id === initialNoteId);
      if (local) {
        selectDraft(local);
        setMobileShowList(false);
        return;
      }
      let cancelled = false;
      api
        .get<{ note: Note }>(`/notes/${initialNoteId}`)
        .then((res) => {
          if (cancelled) return;
          setNotes((prev) => (prev.some((n) => n.id === res.note.id) ? prev : [res.note, ...prev]));
          selectDraft(res.note);
          setMobileShowList(false);
        })
        .catch(() => {
          // Nicht gefundene Notiz: Auswahl verwerfen.
        });
      return () => {
        cancelled = true;
      };
    }
    if (!draft && notes.length > 0) {
      selectDraft(notes[0]);
    }
    return undefined;
  }, [notes, loadingNotes, initialNoteId, draft, selectDraft]);

  const handleSelectNote = (note: Note) => {
    if (draft?.id === note.id) {
      setMobileShowList(false);
      return;
    }
    selectDraft(note);
    initialHandledRef.current = note.id;
    onNoteSelected?.(note.id);
    setMobileShowList(false);
  };

  const handleCreateNote = async () => {
    try {
      await flushSave(true);
      const folderId = folderFilter !== 'all' && folderFilter !== 'favorite' && folderFilter !== 'none' ? folderFilter : null;
      const res = await api.post<{ note: Note }>('/notes', {
        title: 'Unbenannte Notiz',
        content: '',
        folderId,
        moduleId: moduleFilter || null,
        tags: tagFilter ? [tagFilter] : [],
      });
      setNotes((prev) => [res.note, ...prev]);
      setFolderFilter((prev) => (prev === 'favorite' ? 'all' : prev));
      selectDraft(res.note);
      initialHandledRef.current = res.note.id;
      onNoteSelected?.(res.note.id);
      setMobileShowList(false);
      void loadFolders();
      toast.success('Neue Notiz angelegt');
    } catch (err) {
      toast.error('Notiz konnte nicht angelegt werden', extractErrorMessage(err));
    }
  };

  const handleDeleteNote = async (note: Note) => {
    try {
      await api.delete(`/notes/${note.id}`);
      forget(note.id);
      const remaining = notes.filter((n) => n.id !== note.id);
      setNotes(remaining);
      if (remaining.length > 0) {
        selectDraft(remaining[0]);
        initialHandledRef.current = remaining[0].id;
        onNoteSelected?.(remaining[0].id);
      } else {
        onNoteSelected?.(null);
      }
      setMobileShowList(true);
      void loadFolders();
      toast.success('Notiz gelöscht');
    } catch (err) {
      toast.error('Notiz konnte nicht gelöscht werden', extractErrorMessage(err));
    }
  };

  const openCreateFolder = (parentId?: string | null) => {
    setFolderDialog({ open: true, folder: null, parentId: parentId ?? null });
    setFolderName('');
    setFolderParent(parentId ?? '');
  };

  const openEditFolder = (folder: NoteFolder) => {
    setFolderDialog({ open: true, folder, parentId: folder.parentId });
    setFolderName(folder.name);
    setFolderParent(folder.parentId ?? '');
  };

  const saveFolder = async () => {
    const name = folderName.trim();
    if (!name) {
      toast.warning('Bitte gib einen Ordnernamen ein.');
      return;
    }
    setFolderSaving(true);
    try {
      if (folderDialog.folder) {
        await api.patch(`/notes/folders/${folderDialog.folder.id}`, { name, parentId: folderParent || null });
        toast.success('Ordner aktualisiert');
      } else {
        await api.post('/notes/folders', { name, parentId: folderParent || null });
        toast.success('Ordner angelegt');
      }
      setFolderDialog({ open: false, folder: null, parentId: null });
      await loadFolders();
      await loadNotes();
    } catch (err) {
      toast.error('Ordner konnte nicht gespeichert werden', extractErrorMessage(err));
    } finally {
      setFolderSaving(false);
    }
  };

  const confirmDeleteFolder = async () => {
    if (!deleteFolder) return;
    setDeletingFolder(true);
    try {
      await api.delete(`/notes/folders/${deleteFolder.id}`);
      if (folderFilter === deleteFolder.id) setFolderFilter('all');
      toast.success(`Ordner „${deleteFolder.name}“ gelöscht`, 'Enthaltene Notizen bleiben erhalten und sind nun ohne Ordner.');
      setDeleteFolder(null);
      await loadFolders();
      await loadNotes();
    } catch (err) {
      toast.error('Ordner konnte nicht gelöscht werden', extractErrorMessage(err));
    } finally {
      setDeletingFolder(false);
    }
  };

  const tree = useMemo(() => countByFolder(folders), [folders]);
  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const note of notes) {
      for (const tag of note.tags) {
        map.set(tag, (map.get(tag) ?? 0) + 1);
      }
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de')).slice(0, 18);
  }, [notes]);

  const folderOptions = useMemo(() => {
    const options: { id: string; label: string }[] = [];
    const walk = (parentKey: string, depth: number, visited: Set<string>) => {
      for (const folder of tree.get(parentKey) ?? []) {
        if (visited.has(folder.id)) continue;
        visited.add(folder.id);
        options.push({ id: folder.id, label: `${'– '.repeat(depth)}${folder.name}` });
        walk(folder.id, depth + 1, visited);
      }
    };
    walk('__root__', 0, new Set());
    return options;
  }, [tree]);

  const renderFolderNode = (folder: NoteFolder, depth: number, visited: Set<string>) => {
    if (visited.has(folder.id) || depth > 12) return null;
    visited.add(folder.id);
    const children = tree.get(folder.id) ?? [];
    const active = folderFilter === folder.id;
    return (
      <li key={folder.id}>
        <div
          className={cn(
            'group flex items-center gap-0.5 rounded-lg pr-1 transition-colors',
            active ? 'bg-primary/12' : 'hover:bg-hover/70',
          )}
        >
          <button
            type="button"
            onClick={() => setFolderFilter(folder.id)}
            className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-[0.8125rem] focus-visible:outline-none"
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            title={folder.name}
          >
            {active ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
            )}
            <span className={cn('truncate', active ? 'font-medium text-foreground' : 'text-muted group-hover:text-foreground')}>
              {folder.name}
            </span>
            <span className="ml-auto shrink-0 text-[0.65rem] tabular-nums text-muted/80">{folder.noteCount}</span>
          </button>
          <button
            type="button"
            onClick={() => openEditFolder(folder)}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted opacity-0 transition-opacity hover:bg-hover hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
            aria-label={`Ordner ${folder.name} bearbeiten`}
          >
            <Pencil className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteFolder(folder)}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted opacity-0 transition-opacity hover:bg-danger/10 hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"
            aria-label={`Ordner ${folder.name} löschen`}
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
        {children.length > 0 ? <ul>{children.map((child) => renderFolderNode(child, depth + 1, visited))}</ul> : null}
      </li>
    );
  };

  const folderTreeVisited = new Set<string>();

  return (
    <div className="flex h-[calc(100vh-225px)] min-h-[600px] flex-col gap-3 xl:flex-row">
      {/* Ordner & Filter */}
      <aside className="hidden w-[214px] shrink-0 flex-col overflow-hidden rounded-2xl border border-border bg-card xl:flex">
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3">
          <p className="mb-1.5 px-1 text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-muted/80">Bibliothek</p>
          <button
            type="button"
            onClick={() => setFolderFilter('all')}
            className={cn(
              'flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[0.8125rem] transition-colors',
              folderFilter === 'all' ? 'bg-primary/12 font-medium text-foreground' : 'text-muted hover:bg-hover/70 hover:text-foreground',
            )}
          >
            <NotebookPen className={cn('h-3.5 w-3.5', folderFilter === 'all' && 'text-primary')} aria-hidden="true" />
            Alle Notizen
          </button>
          <button
            type="button"
            onClick={() => setFolderFilter('favorite')}
            className={cn(
              'flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[0.8125rem] transition-colors',
              folderFilter === 'favorite' ? 'bg-primary/12 font-medium text-foreground' : 'text-muted hover:bg-hover/70 hover:text-foreground',
            )}
          >
            <Star className={cn('h-3.5 w-3.5', folderFilter === 'favorite' ? 'fill-warning text-warning' : '')} aria-hidden="true" />
            Favoriten
          </button>

          <div className="mt-4 flex items-center justify-between px-1">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-muted/80">Ordner</p>
            <button
              type="button"
              onClick={() => openCreateFolder(folderFilter !== 'all' && folderFilter !== 'favorite' && folderFilter !== 'none' ? folderFilter : null)}
              className="flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-foreground"
              aria-label="Neuen Ordner anlegen"
              title="Neuen Ordner anlegen"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
          </div>
          {loadingFolders ? (
            <p className="px-2 py-2 text-xs text-muted">Ordner werden geladen …</p>
          ) : folders.length === 0 ? (
            <p className="px-2 py-1.5 text-xs leading-relaxed text-muted">Noch keine Ordner. Lege einen Ordner an, um Notizen zu strukturieren.</p>
          ) : (
            <ul className="mt-1 space-y-0.5">
              {(tree.get('__root__') ?? []).map((folder) => renderFolderNode(folder, 0, folderTreeVisited))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => setFolderFilter('none')}
            className={cn(
              'mt-1 flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
              folderFilter === 'none' ? 'bg-primary/12 font-medium text-foreground' : 'text-muted hover:bg-hover/70 hover:text-foreground',
            )}
          >
            <Folder className="h-3.5 w-3.5" aria-hidden="true" />
            Ohne Ordner
          </button>

          <div className="mt-4 border-t border-border px-1 pt-3">
            <Label htmlFor="notes-sidebar-module">Studienfach</Label>
            <Select
              id="notes-sidebar-module"
              value={moduleFilter}
              onChange={(event) => setModuleFilter(event.target.value)}
              className="h-8 text-xs"
            >
              <option value="">Alle Fächer</option>
              {modules.map((mod) => (
                <option key={mod.id} value={mod.id}>
                  {mod.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="mt-4 border-t border-border px-1 pt-3">
            <p className="mb-2 flex items-center gap-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-muted/80">
              <Tags className="h-3 w-3" aria-hidden="true" /> Tags
            </p>
            {allTags.length === 0 ? (
              <p className="text-xs leading-relaxed text-muted">Tags erscheinen hier, sobald du Notizen verschlagwortest.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {allTags.map(([tag, count]) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setTagFilter((prev) => (prev === tag ? '' : tag))}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.6875rem] transition-colors',
                      tagFilter === tag
                        ? 'border-primary/40 bg-primary/15 text-primary'
                        : 'border-border bg-card2 text-muted hover:border-primary/30 hover:text-foreground',
                    )}
                  >
                    {tag}
                    <span className="text-[0.6rem] opacity-70">{count}</span>
                  </button>
                ))}
              </div>
            )}
            {tagFilter ? (
              <button
                type="button"
                onClick={() => setTagFilter('')}
                className="mt-2 inline-flex items-center gap-1 text-[0.6875rem] text-primary hover:underline"
              >
                <X className="h-3 w-3" /> Tag-Filter entfernen
              </button>
            ) : null}
          </div>
        </div>
        <div className="border-t border-border p-3">
          <Button className="w-full" size="sm" onClick={() => void handleCreateNote()}>
            <Plus className="h-3.5 w-3.5" /> Neue Notiz
          </Button>
        </div>
      </aside>

      {/* Notizliste */}
      <section
        className={cn(
          'flex h-full min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-border bg-card xl:w-[300px] xl:shrink-0',
          mobileShowList ? 'flex' : 'hidden md:flex',
        )}
      >
        <div className="space-y-2 border-b border-border p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Notizen durchsuchen …"
              aria-label="Notizen durchsuchen"
              className="h-8 pl-8 pr-8 text-xs"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-muted hover:text-foreground"
                aria-label="Suche leeren"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
          {/* Kompakte Filter für schmale Fenster */}
          <div className="flex items-center gap-1.5 xl:hidden">
            <Select
              value={folderFilter}
              onChange={(event) => setFolderFilter(event.target.value)}
              className="h-8 text-xs"
              aria-label="Ordner filtern"
            >
              <option value="all">Alle Notizen</option>
              <option value="favorite">Favoriten</option>
              <option value="none">Ohne Ordner</option>
              {folderOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </Select>
            <Select
              value={moduleFilter}
              onChange={(event) => setModuleFilter(event.target.value)}
              className="h-8 w-[130px] shrink-0 text-xs"
              aria-label="Studienfach filtern"
            >
              <option value="">Alle Fächer</option>
              {modules.map((mod) => (
                <option key={mod.id} value={mod.id}>
                  {mod.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs text-muted">
              {loadingNotes ? 'Lädt …' : `${notes.length} ${notes.length === 1 ? 'Notiz' : 'Notizen'}`}
              {tagFilter ? ` · Tag: ${tagFilter}` : ''}
              {debouncedSearch ? ` · „${debouncedSearch}“` : ''}
            </p>
            <Button size="xs" variant="secondary" onClick={() => void handleCreateNote()} className="xl:hidden">
              <Plus className="h-3.5 w-3.5" /> Neu
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {loadingNotes && notes.length === 0 ? (
            <LoadingState label="Notizen werden geladen …" className="py-10" />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadNotes()} className="m-1" />
          ) : notes.length === 0 ? (
            <EmptyState
              compact
              icon={NotebookPen}
              title={debouncedSearch || tagFilter || folderFilter !== 'all' || moduleFilter ? 'Keine passenden Notizen' : 'Noch keine Notizen'}
              description={
                debouncedSearch || tagFilter || folderFilter !== 'all' || moduleFilter
                  ? 'Passe Suche oder Filter an oder lege eine neue Notiz an.'
                  : 'Schreibe deine erste Notiz in Markdown – mit Formeln, Codeblöcken, Tabellen und Checklisten.'
              }
              action={
                <Button size="sm" onClick={() => void handleCreateNote()}>
                  <Plus className="h-3.5 w-3.5" /> Neue Notiz
                </Button>
              }
              className="border-0 bg-transparent px-3 py-6"
            />
          ) : (
            <ul className="space-y-1">
              {notes.map((note) => {
                const active = draft?.id === note.id;
                return (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectNote(note)}
                      className={cn(
                        'w-full rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                        active
                          ? 'border-primary/35 bg-primary/8'
                          : 'border-transparent bg-transparent hover:border-border hover:bg-hover/50',
                      )}
                    >
                      <span className="flex items-start gap-2">
                        <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium leading-snug text-foreground">
                          {note.title || 'Unbenannte Notiz'}
                        </span>
                        {note.favorite ? <Star className="mt-0.5 h-3 w-3 shrink-0 fill-warning text-warning" aria-label="Favorit" /> : null}
                      </span>
                      <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-muted">{makeSnippet(note.content)}</span>
                      <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.65rem] text-muted/85">
                        <span>{formatDateShort(note.updatedAt)}</span>
                        {note.moduleName ? (
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: note.moduleColor || 'var(--primary)' }}
                              aria-hidden="true"
                            />
                            {note.moduleName}
                          </span>
                        ) : null}
                        {note.folderName ? <span className="truncate">· {note.folderName}</span> : null}
                        {note.tags.slice(0, 2).map((tag) => (
                          <span key={tag} className="rounded-full bg-hover px-1.5 py-0.5 text-[0.6rem] text-muted">
                            #{tag}
                          </span>
                        ))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Editor */}
      <section
        className={cn(
          'flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card',
          mobileShowList ? 'hidden md:flex' : 'flex',
        )}
      >
        {draft ? (
          <NoteEditorPanel
            draft={draft}
            status={status}
            modules={modules}
            folders={folders}
            onChange={updateDraft}
            onFlush={() => flushSave()}
            onDelete={handleDeleteNote}
            onNew={() => void handleCreateNote()}
            onBack={() => setMobileShowList(true)}
          />
        ) : (
          <div className="flex h-full items-center justify-center p-6">
            <EmptyState
              icon={NotebookPen}
              title="Wähle eine Notiz aus"
              description="Öffne eine Notiz aus der Liste oder lege eine neue an. Deine Notizen werden automatisch lokal gespeichert."
              action={
                <Button onClick={() => void handleCreateNote()}>
                  <FilePlus2 className="h-4 w-4" /> Neue Notiz schreiben
                </Button>
              }
              className="w-full max-w-lg border-0 bg-transparent"
            />
          </div>
        )}
      </section>

      {/* Ordner-Dialog */}
      <Dialog
        open={folderDialog.open}
        onOpenChange={(open) => setFolderDialog((prev) => ({ ...prev, open }))}
      >
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{folderDialog.folder ? 'Ordner bearbeiten' : 'Neuer Ordner'}</DialogTitle>
            <DialogDescription>
              {folderDialog.folder
                ? 'Benenne den Ordner um oder verschiebe ihn in einen übergeordneten Ordner.'
                : 'Strukturiere deine Notizen nach Themen, Modulen oder Semestern.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="folder-name-input">Name</Label>
              <Input
                id="folder-name-input"
                value={folderName}
                onChange={(event) => setFolderName(event.target.value)}
                placeholder="z. B. Algorithmen & Datenstrukturen"
                maxLength={80}
                autoFocus
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void saveFolder();
                }}
              />
            </div>
            <div>
              <Label htmlFor="folder-parent-select">Übergeordneter Ordner</Label>
              <Select
                id="folder-parent-select"
                value={folderParent}
                onChange={(event) => setFolderParent(event.target.value)}
              >
                <option value="">Kein übergeordneter Ordner</option>
                {folderOptions
                  .filter((opt) => opt.id !== folderDialog.folder?.id)
                  .map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setFolderDialog({ open: false, folder: null, parentId: null })}>
              Abbrechen
            </Button>
            <Button onClick={() => void saveFolder()} loading={folderSaving}>
              {folderDialog.folder ? 'Speichern' : 'Ordner anlegen'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteFolder)}
        onOpenChange={(open) => {
          if (!open && !deletingFolder) setDeleteFolder(null);
        }}
        title="Ordner löschen?"
        description={
          deleteFolder
            ? `Der Ordner „${deleteFolder.name}“ wird gelöscht. Die enthaltenen Notizen bleiben erhalten und sind danach keinem Ordner zugeordnet.`
            : undefined
        }
        confirmLabel="Ordner löschen"
        danger
        loading={deletingFolder}
        onConfirm={confirmDeleteFolder}
      />
      {/* Kleiner Hinweis, falls die Ordnerleiste auf schmalen Fenstern ausgeblendet ist */}
      <span className="sr-only" aria-live="polite">
        {loadingFolders ? 'Ordner werden geladen' : `${folders.length} Ordner verfügbar`}
      </span>
    </div>
  );
}
