import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Inbox, Loader2, Pencil, Send, Trash2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { api, extractErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import type { ParkingItem } from './types';

type Filter = 'open' | 'all' | 'done';

export function ParkingBoard({ activeSessionId }: { activeSessionId?: string | null }) {
  const [items, setItems] = useState<ParkingItem[]>([]);
  const [filter, setFilter] = useState<Filter>('open');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ items: ParkingItem[] }>('/parking');
      setItems(res.items ?? []);
    } catch (error) {
      toast.error('Abschweifungsablage konnte nicht geladen werden', extractErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (editingId) {
      window.setTimeout(() => editRef.current?.focus(), 30);
    }
  }, [editingId]);

  const openCount = useMemo(() => items.filter((item) => !item.processed).length, [items]);
  const visible = useMemo(() => {
    const sorted = [...items].sort((a, b) => {
      if (a.processed !== b.processed) return a.processed ? 1 : -1;
      return a.createdAt < b.createdAt ? 1 : -1;
    });
    if (filter === 'open') return sorted.filter((item) => !item.processed);
    if (filter === 'done') return sorted.filter((item) => item.processed);
    return sorted;
  }, [items, filter]);

  const markBusy = (id: string, busy: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const handleAdd = async () => {
    const clean = text.trim();
    if (!clean) return;
    setSaving(true);
    try {
      const res = await api.post<{ item: ParkingItem }>('/parking', { text: clean, sessionId: activeSessionId ?? null });
      setItems((prev) => [res.item, ...prev]);
      setText('');
      if (res.item.processed) setFilter('all');
      toast.success('Gedanke geparkt', 'Er stört deine Sitzung nicht – du findest ihn später hier wieder.');
      inputRef.current?.focus();
    } catch (error) {
      toast.error('Gedanke konnte nicht gespeichert werden', extractErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item: ParkingItem) => {
    markBusy(item.id, true);
    try {
      const res = await api.patch<{ item: ParkingItem }>(`/parking/${item.id}`, { processed: !item.processed });
      setItems((prev) => prev.map((entry) => (entry.id === item.id ? res.item : entry)));
    } catch (error) {
      toast.error('Status konnte nicht geändert werden', extractErrorMessage(error));
    } finally {
      markBusy(item.id, false);
    }
  };

  const startEdit = (item: ParkingItem) => {
    setEditingId(item.id);
    setEditText(item.text);
  };

  const saveEdit = async (item: ParkingItem) => {
    const clean = editText.trim();
    if (!clean) {
      toast.warning('Der Gedanke darf nicht leer sein.');
      return;
    }
    if (clean === item.text) {
      setEditingId(null);
      return;
    }
    markBusy(item.id, true);
    try {
      const res = await api.patch<{ item: ParkingItem }>(`/parking/${item.id}`, { text: clean });
      setItems((prev) => prev.map((entry) => (entry.id === item.id ? res.item : entry)));
      setEditingId(null);
    } catch (error) {
      toast.error('Gedanke konnte nicht geändert werden', extractErrorMessage(error));
    } finally {
      markBusy(item.id, false);
    }
  };

  const handleDelete = async (item: ParkingItem) => {
    markBusy(item.id, true);
    try {
      await api.delete(`/parking/${item.id}`);
      setItems((prev) => prev.filter((entry) => entry.id !== item.id));
      if (editingId === item.id) setEditingId(null);
    } catch (error) {
      toast.error('Gedanke konnte nicht gelöscht werden', extractErrorMessage(error));
    } finally {
      markBusy(item.id, false);
    }
  };

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card2 text-warning">
              <Inbox className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="text-[0.95rem] font-semibold">Abschweifungsablage</h3>
            {openCount > 0 ? <Badge variant="warning">{openCount} offen</Badge> : null}
          </div>
          <p className="mt-1 text-xs text-muted">
            Spontane Gedanken sofort parken, statt ihnen nachzugehen. Nach der Sitzung kannst du sie hier bearbeiten oder abhaken.
          </p>
        </div>
        <Segmented<Filter>
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'open', label: `Offen${openCount > 0 ? ` (${openCount})` : ''}` },
            { value: 'all', label: 'Alle' },
            { value: 'done', label: 'Erledigt' },
          ]}
          ariaLabel="Abschweifungen filtern"
        />
      </div>

      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void handleAdd();
        }}
      >
        <Input
          ref={inputRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Was kommt dir gerade in den Sinn? Z. B. „Später Milch kaufen“ …"
          maxLength={2000}
          aria-label="Neuer Gedanke für die Abschweifungsablage"
          className="flex-1"
        />
        <Button type="submit" variant="secondary" disabled={saving || !text.trim()}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Parken
        </Button>
      </form>

      <div className="mt-4">
        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-border py-8 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Wird geladen …
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            compact
            icon={Inbox}
            title={filter === 'done' ? 'Noch nichts erledigt' : filter === 'open' ? 'Dein Kopf ist frei' : 'Noch keine Gedanken geparkt'}
            description={
              filter === 'open'
                ? 'Während einer Fokussitzung landet jeder ablenkende Gedanke hier – ohne deine Konzentration zu unterbrechen.'
                : 'Sobald du Gedanken parkst oder als erledigt markierst, erscheinen sie in dieser Ansicht.'
            }
          />
        ) : (
          <ul className="space-y-2">
            {visible.map((item) => {
              const busy = busyIds.has(item.id);
              const editing = editingId === item.id;
              return (
                <li
                  key={item.id}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors',
                    item.processed ? 'border-border/60 bg-card2/35' : 'border-border bg-card2/70',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => void handleToggle(item)}
                    disabled={busy || editing}
                    className={cn(
                      'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-50',
                      item.processed
                        ? 'border-success bg-success text-[#052e22]'
                        : 'border-border bg-card text-transparent hover:border-success/60 hover:text-success/70',
                    )}
                    aria-label={item.processed ? 'Als offen markieren' : 'Als erledigt markieren'}
                    aria-pressed={item.processed}
                  >
                    {item.processed ? <Check className="h-3 w-3 stroke-[3]" /> : <Check className="h-3 w-3 stroke-[3]" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    {editing ? (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <Input
                          ref={editRef}
                          value={editText}
                          onChange={(event) => setEditText(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              void saveEdit(item);
                            }
                            if (event.key === 'Escape') {
                              event.stopPropagation();
                              setEditingId(null);
                            }
                          }}
                          maxLength={2000}
                          aria-label="Gedanke bearbeiten"
                          className="flex-1"
                        />
                        <div className="flex items-center gap-1.5">
                          <Button size="sm" variant="secondary" onClick={() => void saveEdit(item)} disabled={busy}>
                            Speichern
                          </Button>
                          <Button size="icon-sm" variant="ghost" onClick={() => setEditingId(null)} aria-label="Bearbeiten abbrechen">
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className={cn('whitespace-pre-wrap break-words text-[0.8125rem] leading-relaxed', item.processed ? 'text-muted line-through' : 'text-foreground')}>
                        {item.text}
                      </p>
                    )}
                    <p className="mt-1 text-[0.6875rem] text-muted">
                      {formatDateTime(item.createdAt)}
                      {item.processed ? ' · erledigt' : ''}
                    </p>
                  </div>
                  {!editing ? (
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        disabled={busy}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-foreground disabled:opacity-40"
                        aria-label="Gedanke bearbeiten"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        disabled={busy}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-40"
                        aria-label="Gedanke löschen"
                      >
                        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}
