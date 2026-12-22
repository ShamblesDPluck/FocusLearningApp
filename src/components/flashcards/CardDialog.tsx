import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
import { formatDate } from '@/lib/format';
import { resolveAssetUrl } from '@/components/layout/navigation';
import { toast } from '@/stores/toast';
import { hasCloze, MarkdownView } from './MarkdownView';
import type { DeckWithCounts, Flashcard } from './types';

interface CardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card: Flashcard | null;
  defaultDeckId: string | null;
  decks: DeckWithCounts[];
  onSaved: (card: Flashcard) => void;
}

export function CardDialog({ open, onOpenChange, card, defaultDeckId, decks, onSaved }: CardDialogProps) {
  const [deckId, setDeckId] = useState('');
  const [type, setType] = useState<'basic' | 'cloze'>('basic');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);

  const editing = Boolean(card);

  useEffect(() => {
    if (!open) return;
    setDeckId(card?.deckId ?? defaultDeckId ?? decks[0]?.id ?? '');
    const initialType = card?.type === 'cloze' ? 'cloze' : 'basic';
    setType(initialType);
    setFront(card?.front ?? '');
    setBack(card?.back ?? '');
    setTags(card?.tags ?? []);
    setTagInput('');
    setImageUrl(card?.imageUrl ?? '');
    setError(null);
    setSaving(false);
    setUploading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, card?.id, defaultDeckId]);

  const addTag = (raw?: string) => {
    const source = raw ?? tagInput;
    const parts = source.split(',').map((part) => part.trim()).filter(Boolean);
    if (parts.length === 0) return;
    setTags((prev) => {
      const next = [...prev];
      for (const part of parts) {
        const tag = part.slice(0, 40);
        if (!next.some((t) => t.toLowerCase() === tag.toLowerCase()) && next.length < 20) next.push(tag);
      }
      return next;
    });
    setTagInput('');
  };

  const handleTagKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTag();
    } else if (event.key === 'Backspace' && tagInput === '' && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const uploadImage = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Ungültige Datei', 'Bitte wähle eine Bilddatei (PNG, JPG, GIF, WebP oder SVG).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Bild zu groß', 'Bitte wähle ein Bild mit maximal 5 MB.');
      return;
    }
    setUploading(true);
    try {
      const res = await api.upload<{ file?: { id?: string }; id?: string }>('/files/upload?kind=image', file);
      const id = res.file?.id ?? res.id;
      if (!id) throw new Error('Der Server hat keine Datei-ID zurückgegeben.');
      setImageUrl(id);
      toast.success('Bild hochgeladen');
    } catch (err) {
      toast.error('Bild-Upload fehlgeschlagen', `${extractErrorMessage(err)} Du kannst stattdessen eine Bild-URL eingeben.`);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const save = async () => {
    const trimmedFront = front.trim();
    const trimmedBack = back.trim();
    if (!deckId) {
      setError('Bitte einen Stapel auswählen.');
      return;
    }
    if (!trimmedFront) {
      setError('Die Vorderseite darf nicht leer sein.');
      return;
    }
    if (type === 'cloze' && !hasCloze(trimmedFront)) {
      setError('Lückentext-Karten benötigen mindestens eine Lücke, z. B. {{c1::Antwort}} oder {{c1::Antwort::Hinweis}}.');
      return;
    }
    if (type === 'basic' && !trimmedBack) {
      setError('Die Rückseite darf nicht leer sein.');
      return;
    }
    const finalTags = [...tags];
    for (const part of tagInput.split(',').map((item) => item.trim()).filter(Boolean)) {
      const tag = part.slice(0, 40);
      if (!finalTags.some((item) => item.toLowerCase() === tag.toLowerCase()) && finalTags.length < 20) finalTags.push(tag);
    }

    setSaving(true);
    setError(null);
    try {
      const payload = {
        deckId,
        front: trimmedFront,
        back: trimmedBack,
        type,
        tags: finalTags,
        imageUrl: imageUrl.trim(),
      };
      const res = editing && card
        ? await api.patch<{ card: Flashcard }>(`/flashcards/cards/${card.id}`, payload)
        : await api.post<{ card: Flashcard }>('/flashcards/cards', payload);
      setTags(finalTags);
      setTagInput('');
      toast.success(editing ? 'Karte gespeichert' : 'Karte erstellt');
      onSaved(res.card);
      onOpenChange(false);
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error('Karte konnte nicht gespeichert werden', message);
    } finally {
      setSaving(false);
    }
  };

  const resolvedImage = resolveAssetUrl(imageUrl.trim());
  const previewFrontCloze = type === 'cloze' ? 'front' : 'none';
  const previewBack = type === 'cloze' ? (
    <div className="space-y-3">
      <MarkdownView content={front || '_Keine Vorderseite_'} clozeMode="back" />
      {back.trim() ? (
        <div className="border-t border-border/70 pt-3">
          <MarkdownView content={back} />
        </div>
      ) : null}
    </div>
  ) : (
    <MarkdownView content={back || '_Noch keine Rückseite eingegeben._'} />
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" className="p-0">
        <div className="border-b border-border px-5 pb-4 pt-5 sm:px-6">
          <DialogHeader className="mb-0">
            <DialogTitle>{editing ? 'Karteikarte bearbeiten' : 'Neue Karteikarte'}</DialogTitle>
            <DialogDescription>
              Nutze Markdown, Codeblöcke, Formeln mit KaTeX oder Lückentexte. Die Vorschau zeigt das Ergebnis sofort.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div className="min-w-0 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Stapel *" htmlFor="card-deck">
                <Select id="card-deck" value={deckId} onChange={(event) => setDeckId(event.target.value)}>
                  <option value="">Stapel wählen …</option>
                  {decks.map((deck) => (
                    <option key={deck.id} value={deck.id}>{deck.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Kartentyp">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setType('basic')}
                    className={`h-9 rounded-xl border px-2 text-xs font-medium transition-colors ${type === 'basic' ? 'border-primary/50 bg-primary/12 text-primary' : 'border-border bg-card2 text-muted hover:bg-hover'}`}
                    aria-pressed={type === 'basic'}
                  >
                    Karteikarte
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('cloze')}
                    className={`h-9 rounded-xl border px-2 text-xs font-medium transition-colors ${type === 'cloze' ? 'border-primary/50 bg-primary/12 text-primary' : 'border-border bg-card2 text-muted hover:bg-hover'}`}
                    aria-pressed={type === 'cloze'}
                  >
                    Lückentext
                  </button>
                </div>
              </Field>
            </div>

            <Field
              label={type === 'cloze' ? 'Vorderseite mit Lücken *' : 'Vorderseite (Frage) *'}
              htmlFor="card-front"
              hint={type === 'cloze' ? 'Lücken: {{c1::Antwort}} oder {{c1::Antwort::Hinweis}} – mehrere Lücken mit c1, c2 …' : 'Markdown, $Formel$, Codeblöcke und Tabellen werden unterstützt.'}
            >
              <Textarea
                id="card-front"
                value={front}
                onChange={(event) => setFront(event.target.value)}
                rows={6}
                className="font-mono text-[0.8125rem]"
                placeholder={type === 'cloze' ? 'Die Hauptstadt von Frankreich ist {{c1::Paris::Stadt an der Seine}}.' : 'Was ist ein B+-Baum und welche Eigenschaften hat er?'}
                autoFocus
              />
            </Field>

            <Field
              label={type === 'cloze' ? 'Rückseite / Erklärung (optional)' : 'Rückseite (Antwort) *'}
              htmlFor="card-back"
              hint={type === 'cloze' ? 'Zusätzliche Erklärung, die nach dem Aufdecken unter der Karte erscheint.' : undefined}
            >
              <Textarea
                id="card-back"
                value={back}
                onChange={(event) => setBack(event.target.value)}
                rows={5}
                className="font-mono text-[0.8125rem]"
                placeholder={type === 'cloze' ? 'Zusatzwissen oder Eselsbrücke …' : 'Ein B+-Baum ist ein balancierter Suchbaum …'}
              />
            </Field>

            <Field label="Tags" hint="Mit Enter oder Komma hinzufügen. Tags helfen beim Filtern und Suchen.">
              <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card2 px-2 py-1.5 focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-[var(--ring)]">
                {tags.map((tag) => (
                  <span key={tag} className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 py-0.5 pl-2 pr-1 text-xs text-primary">
                    #{tag}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                      className="rounded-full p-0.5 hover:bg-primary/20"
                      aria-label={`Tag ${tag} entfernen`}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
                <input
                  ref={tagInputRef}
                  value={tagInput}
                  onChange={(event) => setTagInput(event.target.value)}
                  onKeyDown={handleTagKeyDown}
                  onBlur={() => { if (tagInput.trim()) addTag(); }}
                  placeholder={tags.length === 0 ? 'Tag eingeben …' : ''}
                  className="min-w-[100px] flex-1 bg-transparent px-1 py-0.5 text-sm text-foreground outline-none placeholder:text-muted/60"
                  aria-label="Tag hinzufügen"
                  maxLength={80}
                />
                {tagInput.trim() ? (
                  <button type="button" onClick={() => addTag()} className="flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-foreground" aria-label="Tag hinzufügen">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </Field>

            <Field label="Bild (optional)" hint="Bild hochladen (max. 5 MB) oder eine Bild-URL bzw. Upload-ID eingeben.">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={imageUrl}
                  onChange={(event) => setImageUrl(event.target.value)}
                  placeholder="https://… oder Upload-ID"
                  aria-label="Bild-URL oder Upload-ID"
                />
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadImage(file);
                  }}
                />
                <Button variant="secondary" size="md" onClick={() => fileRef.current?.click()} loading={uploading}>
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  Hochladen
                </Button>
                {imageUrl ? (
                  <Button variant="ghost" size="icon" onClick={() => setImageUrl('')} aria-label="Bild entfernen" title="Bild entfernen">
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            </Field>

            <div className="rounded-xl border border-border bg-card2/60 p-3.5 text-[0.6875rem] leading-relaxed text-muted">
              <p className="mb-1.5 font-semibold text-foreground">Format-Hilfe</p>
              <ul className="space-y-1">
                <li><code className="rounded bg-card px-1 py-0.5 text-foreground">**fett**</code> · <code className="rounded bg-card px-1 py-0.5 text-foreground">- Liste</code> · <code className="rounded bg-card px-1 py-0.5 text-foreground">`code`</code> · <code className="rounded bg-card px-1 py-0.5 text-foreground">```ts … ```</code></li>
                <li>Formeln: <code className="rounded bg-card px-1 py-0.5 text-foreground">$E = mc^2$</code> oder Block <code className="rounded bg-card px-1 py-0.5 text-foreground">$$ … $$</code></li>
                <li>Lückentext: <code className="rounded bg-card px-1 py-0.5 text-foreground">{'{{c1::Antwort}}'}</code> oder mit Hinweis <code className="rounded bg-card px-1 py-0.5 text-foreground">{'{{c1::Antwort::Hinweis}}'}</code></li>
              </ul>
            </div>

            {error ? <p className="rounded-lg border border-danger/25 bg-danger/8 px-3 py-2 text-xs text-danger" role="alert">{error}</p> : null}
          </div>

          <div className="min-w-0">
            <div className="sticky top-0 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-muted">Live-Vorschau</p>
                <Badge variant="neutral">FSRS</Badge>
              </div>

              <div className="rounded-2xl border border-border bg-card2/35 p-4">
                <p className="mb-2 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-muted">Vorderseite</p>
                <div className="min-h-[80px]">
                  {front.trim() ? (
                    <MarkdownView content={front} clozeMode={previewFrontCloze} />
                  ) : (
                    <p className="text-sm italic text-muted/70">Noch keine Vorderseite eingegeben.</p>
                  )}
                </div>
                {resolvedImage ? (
                  <img src={resolvedImage} alt="Vorschau des Kartenbilds" className="mt-4 max-h-48 max-w-full rounded-xl border border-border bg-card object-contain" />
                ) : null}
                {type === 'cloze' && front.trim() && !hasCloze(front) ? (
                  <p className="mt-3 rounded-lg border border-warning/25 bg-warning/8 px-2.5 py-1.5 text-[0.6875rem] text-warning">
                    Keine Lücke erkannt. Verwende z. B. {'{{c1::Antwort}}'}.
                  </p>
                ) : null}
              </div>

              <div className="rounded-2xl border border-border bg-card2/35 p-4">
                <p className="mb-2 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-success">Rückseite</p>
                <div className="min-h-[80px]">{previewBack}</div>
              </div>

              <p className="px-1 text-[0.6875rem] leading-relaxed text-muted">
                Neue Karten sind sofort fällig. Nach der ersten Bewertung übernimmt FSRS die Terminplanung automatisch.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3.5 sm:px-6">
          <span className="text-[0.6875rem] text-muted">
            {editing && card ? `Zuletzt aktualisiert: ${formatDate(card.updatedAt)} · ${card.reps} Wiederholungen` : 'Neue Karte · Startintervall wird nach der ersten Bewertung berechnet'}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>Abbrechen</Button>
            <Button onClick={() => void save()} loading={saving}>{editing ? 'Änderungen speichern' : 'Karte erstellen'}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
