import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { api, extractErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import type { Deck, DeckWithCounts, ModuleOption } from './types';

const COLORS = ['#818CF8', '#34D399', '#FBBF24', '#F472B6', '#38BDF8', '#A78BFA', '#FB7185', '#2DD4BF', '#F97316', '#94A3B8'];

interface DeckDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deck: Deck | null;
  parentId?: string | null;
  decks: DeckWithCounts[];
  modules: ModuleOption[];
  onSaved: (deck: Deck, created: boolean) => void;
}

export function DeckDialog({ open, onOpenChange, deck, parentId = null, decks, modules, onSaved }: DeckDialogProps) {
  const [name, setName] = useState('');
  const [parent, setParent] = useState('');
  const [moduleId, setModuleId] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const editing = Boolean(deck);

  useEffect(() => {
    if (!open) return;
    setName(deck?.name ?? '');
    setParent(deck?.parentId ?? parentId ?? '');
    setModuleId(deck?.moduleId ?? '');
    setColor(deck?.color ?? COLORS[Math.floor(Math.random() * COLORS.length)]);
    setDescription(deck?.description ?? '');
    setError(null);
    setSaving(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, deck?.id, parentId]);

  // Unterstapel und der Stapel selbst sind als Überstapel nicht erlaubt (Zyklusschutz).
  const forbiddenParents = useMemo(() => {
    if (!deck) return new Set<string>();
    const result = new Set<string>([deck.id]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const item of decks) {
        if (item.parentId && result.has(item.parentId) && !result.has(item.id)) {
          result.add(item.id);
          changed = true;
        }
      }
    }
    return result;
  }, [deck, decks]);

  const parentOptions = decks.filter((item) => !forbiddenParents.has(item.id));

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Bitte einen Namen für den Stapel eingeben.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: trimmed,
        parentId: parent || null,
        moduleId: moduleId || null,
        color,
        description: description.trim(),
      };
      const res = editing && deck
        ? await api.patch<{ deck: Deck }>(`/flashcards/decks/${deck.id}`, payload)
        : await api.post<{ deck: Deck }>('/flashcards/decks', payload);
      toast.success(editing ? 'Stapel gespeichert' : 'Stapel erstellt', res.deck.name);
      onSaved(res.deck, !editing);
      onOpenChange(false);
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error('Stapel konnte nicht gespeichert werden', message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Stapel bearbeiten' : parent ? 'Unterstapel anlegen' : 'Neuen Stapel anlegen'}</DialogTitle>
          <DialogDescription>
            Stapel lassen sich verschachteln und einem Studienfach zuordnen. Karten in Unterstapeln werden beim Lernen des Überstapels automatisch mit einbezogen.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field label="Name *" htmlFor="deck-name">
            <Input
              id="deck-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="z. B. Datenbanksysteme – Normalformen"
              maxLength={120}
              autoFocus
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Überstapel (optional)" htmlFor="deck-parent">
              <Select id="deck-parent" value={parent} onChange={(event) => setParent(event.target.value)}>
                <option value="">Kein Überstapel</option>
                {parentOptions.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Studienfach (optional)" htmlFor="deck-module">
              <Select id="deck-module" value={moduleId} onChange={(event) => setModuleId(event.target.value)}>
                <option value="">Kein Fach</option>
                {modules.map((module) => (
                  <option key={module.id} value={module.id}>{module.name}</option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Beschreibung (optional)" htmlFor="deck-description">
            <Textarea
              id="deck-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Worum geht es in diesem Stapel?"
              rows={2}
              maxLength={1000}
            />
          </Field>

          <Field label="Farbe">
            <div className="flex flex-wrap items-center gap-1.5">
              {COLORS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setColor(item)}
                  className={cn(
                    'h-7 w-7 rounded-full border-2 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                    color.toLowerCase() === item.toLowerCase() ? 'border-foreground scale-110' : 'border-transparent',
                  )}
                  style={{ backgroundColor: item }}
                  aria-label={`Farbe ${item}`}
                  aria-pressed={color.toLowerCase() === item.toLowerCase()}
                />
              ))}
              <label className="ml-1 inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card2 px-2 text-[0.6875rem] text-muted hover:bg-hover">
                <span className="h-3.5 w-3.5 rounded-full border border-border" style={{ backgroundColor: color }} aria-hidden="true" />
                Eigene
                <input
                  type="color"
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  className="sr-only"
                  aria-label="Eigene Farbe wählen"
                />
              </label>
            </div>
          </Field>

          {error ? <p className="rounded-lg border border-danger/25 bg-danger/8 px-3 py-2 text-xs text-danger">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>Abbrechen</Button>
          <Button onClick={() => void save()} loading={saving}>{editing ? 'Speichern' : 'Stapel anlegen'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
