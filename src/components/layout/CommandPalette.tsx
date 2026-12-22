import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CornerDownLeft,
  FileText,
  GraduationCap,
  Layers,
  ListTodo,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { NAV_ITEMS, type NavItem } from './navigation';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

interface SearchResults {
  modules: { id: string; name: string; color: string }[];
  tasks: { id: string; title: string; status: string; due_date: string | null }[];
  notes: { id: string; title: string; updated_at: string }[];
  exams: { id: string; name: string; date: string }[];
  cards: { id: string; deck_id: string; front: string }[];
}

interface PaletteItem {
  id: string;
  label: string;
  sub?: string;
  section: string;
  path: string;
  icon: NavItem['icon'];
  accent?: string;
}

const EMPTY_RESULTS: SearchResults = { modules: [], tasks: [], notes: [], exams: [], cards: [] };

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults>(EMPTY_RESULTS);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const requestId = useRef(0);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults(EMPTY_RESULTS);
      setActiveIndex(0);
      setLoading(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults(EMPTY_RESULTS);
      setLoading(false);
      return;
    }
    const id = ++requestId.current;
    setLoading(true);
    const timer = setTimeout(() => {
      api
        .get<SearchResults>('/search', { q })
        .then((data) => {
          if (requestId.current !== id) return;
          setResults(data ?? EMPTY_RESULTS);
        })
        .catch(() => {
          if (requestId.current === id) setResults(EMPTY_RESULTS);
        })
        .finally(() => {
          if (requestId.current === id) setLoading(false);
        });
    }, 170);
    return () => clearTimeout(timer);
  }, [query, open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const pageItems: PaletteItem[] = NAV_ITEMS.filter(
      (item) =>
        !q ||
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.keywords ?? '').toLowerCase().includes(q),
    ).map((item) => ({
      id: `page-${item.path}`,
      label: item.label,
      sub: item.description,
      section: 'Seiten',
      path: item.path,
      icon: item.icon,
    }));

    const remoteItems: PaletteItem[] = [];
    if (q.length >= 2) {
      for (const m of results.modules ?? []) {
        remoteItems.push({ id: `module-${m.id}`, label: m.name, sub: 'Studienmodul', section: 'Module', path: `/module?open=${m.id}`, icon: BookOpen, accent: m.color });
      }
      for (const t of results.tasks ?? []) {
        remoteItems.push({ id: `task-${t.id}`, label: t.title, sub: t.due_date ? `Aufgabe · fällig ${t.due_date}` : 'Aufgabe', section: 'Aufgaben', path: `/aufgaben?open=${t.id}`, icon: ListTodo });
      }
      for (const e of results.exams ?? []) {
        remoteItems.push({ id: `exam-${e.id}`, label: e.name, sub: `Prüfung · ${e.date}`, section: 'Prüfungen', path: `/pruefungen?open=${e.id}`, icon: GraduationCap });
      }
      for (const n of results.notes ?? []) {
        remoteItems.push({ id: `note-${n.id}`, label: n.title || 'Unbenannte Notiz', sub: 'Notiz', section: 'Notizen', path: `/notizen?note=${n.id}`, icon: FileText });
      }
      for (const c of results.cards ?? []) {
        remoteItems.push({ id: `card-${c.id}`, label: c.front.replace(/\s+/g, ' ').slice(0, 90), sub: 'Karteikarte', section: 'Karteikarten', path: `/karteikarten?card=${c.id}`, icon: Layers });
      }
    }
    return [...pageItems.slice(0, q ? 6 : 14), ...remoteItems.slice(0, 12)];
  }, [query, results]);

  useEffect(() => {
    setActiveIndex(0);
  }, [items.length, query]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const selectItem = (item: PaletteItem | undefined) => {
    if (!item) return;
    onOpenChange(false);
    navigate(item.path);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((i) => (items.length === 0 ? 0 : (i + 1) % items.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => (items.length === 0 ? 0 : (i - 1 + items.length) % items.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      selectItem(items[activeIndex]);
    }
  };

  let lastSection = '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" hideClose className="top-[11vh] max-w-xl translate-y-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Globale Suche</DialogTitle>
        <div className="flex items-center gap-2.5 border-b border-border px-4">
          <Search className="h-4.5 w-4.5 shrink-0 text-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Seiten, Module, Aufgaben, Notizen, Karten durchsuchen …"
            className="h-[52px] min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted/65"
            aria-label="Suchbegriff"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-list"
            autoComplete="off"
            spellCheck={false}
          />
          {loading ? <Loader2 className="h-4 w-4 animate-spin text-muted" aria-hidden="true" /> : null}
          <kbd className="hidden rounded-md border border-border bg-card2 px-1.5 py-0.5 text-[0.65rem] text-muted sm:block">Esc</kbd>
        </div>

        <div ref={listRef} id="command-palette-list" role="listbox" className="max-h-[56vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
              <Sparkles className="mb-2 h-5 w-5 text-muted" aria-hidden="true" />
              <p className="text-sm text-foreground">Keine Treffer für „{query}“</p>
              <p className="mt-1 text-xs text-muted">Versuche einen anderen Begriff oder öffne eine Seite über die Navigation.</p>
            </div>
          ) : (
            items.map((item, index) => {
              const Icon = item.icon;
              const showSection = item.section !== lastSection;
              lastSection = item.section;
              return (
                <div key={item.id}>
                  {showSection ? (
                    <p className="px-2.5 pb-1 pt-2.5 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-muted/80 first:pt-1">
                      {item.section}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    data-index={index}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => selectItem(item)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors',
                      index === activeIndex ? 'bg-hover' : 'hover:bg-hover/60',
                    )}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card2"
                      style={item.accent ? { color: item.accent } : undefined}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.8125rem] font-medium text-foreground">{item.label}</span>
                      {item.sub ? <span className="block truncate text-xs text-muted">{item.sub}</span> : null}
                    </span>
                    {index === activeIndex ? <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" /> : null}
                  </button>
                </div>
              );
            })
          )}
        </div>
        <div className="flex items-center justify-between border-t border-border px-4 py-2 text-[0.6875rem] text-muted">
          <span className="flex items-center gap-3">
            <span><kbd className="rounded border border-border px-1">↑</kbd> <kbd className="rounded border border-border px-1">↓</kbd> Auswählen</span>
            <span><kbd className="rounded border border-border px-1">Enter</kbd> Öffnen</span>
          </span>
          <span className="hidden sm:inline">Suche nur innerhalb von FocusFlow</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
