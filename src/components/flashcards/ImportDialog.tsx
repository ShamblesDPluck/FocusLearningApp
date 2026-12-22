import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileUp, Upload, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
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
import { toast } from '@/stores/toast';
import type { DeckWithCounts, ImportResult } from './types';

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  decks: DeckWithCounts[];
  defaultDeckId: string | null;
  onImported: (result: ImportResult) => void;
}

const EXAMPLE = `front,back,type,tags
Was ist die Zeitkomplexität von Binary Search?,O(log n),basic,algorithmen|komplexität
Die Hauptstadt von Frankreich ist {{c1::Paris::Stadt an der Seine}}.,,cloze,geografie
"Was bedeutet ACID? (Datenbanken)","Atomicity, Consistency, Isolation, Durability",basic,datenbanken`;

export function ImportDialog({ open, onOpenChange, decks, defaultDeckId, onImported }: ImportDialogProps) {
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [deckId, setDeckId] = useState('');
  const [deckName, setDeckName] = useState('');
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const target = defaultDeckId ?? decks[0]?.id ?? '';
    setMode(target ? 'existing' : 'new');
    setDeckId(target);
    setDeckName('');
    setCsvText('');
    setFileName('');
    setResult(null);
    setBusy(false);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultDeckId]);

  const readFile = async (file: File) => {
    if (file.size > 20 * 1024 * 1024) {
      toast.error('Datei zu groß', 'CSV-Dateien dürfen maximal 20 MB groß sein.');
      return;
    }
    if (!/\.(csv|tsv|txt)$/i.test(file.name) && file.type !== 'text/csv' && !file.type.startsWith('text/')) {
      toast.error('Ungültiger Dateityp', 'Bitte wähle eine CSV-, TSV- oder Textdatei.');
      return;
    }
    try {
      const text = await file.text();
      setCsvText(text);
      setFileName(file.name);
      setResult(null);
      setError(null);
    } catch {
      toast.error('Datei konnte nicht gelesen werden', 'Bitte prüfe, ob die Datei lesbar ist.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const runImport = async () => {
    if (!csvText.trim()) {
      setError('Bitte eine CSV-Datei auswählen oder den Inhalt einfügen.');
      return;
    }
    if (mode === 'existing' && !deckId) {
      setError('Bitte einen vorhandenen Stapel auswählen oder einen neuen Stapelnamen angeben.');
      return;
    }
    if (mode === 'new' && !deckName.trim()) {
      setError('Bitte einen Namen für den neuen Stapel eingeben.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<ImportResult>('/flashcards/import', {
        deckId: mode === 'existing' ? deckId : undefined,
        deckName: mode === 'new' ? deckName.trim() : undefined,
        csv: csvText,
      });
      setResult(res);
      onImported(res);
      if (res.imported > 0) {
        toast.success(`${res.imported} ${res.imported === 1 ? 'Karte' : 'Karten'} importiert`, res.skipped > 0 ? `${res.skipped} übersprungen.` : undefined);
      } else {
        toast.warning('Keine Karten importiert', res.errors[0] ?? 'Bitte prüfe das CSV-Format.');
      }
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error('Import fehlgeschlagen', message);
    } finally {
      setBusy(false);
    }
  };

  const resetForAnother = () => {
    setResult(null);
    setCsvText('');
    setFileName('');
    setError(null);
  };

  const lines = csvText.split(/\r?\n/).filter((line) => line.trim().length > 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Karteikarten aus CSV importieren</DialogTitle>
          <DialogDescription>
            Importiere Karten mit Vorder- und Rückseite, optional Typ und Tags. Unterstützt werden Komma, Semikolon und Tabulator als Trennzeichen sowie Anführungszeichen für Felder mit Kommas oder Zeilenumbrüchen.
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-success/25 bg-success/8 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-foreground">Import abgeschlossen</p>
                <p className="mt-1 text-sm text-muted">
                  <span className="font-semibold text-foreground">{result.imported}</span> {result.imported === 1 ? 'Karte wurde' : 'Karten wurden'} importiert
                  {result.skipped > 0 ? `, ${result.skipped} übersprungen` : ''}. Die Karten sind sofort fällig.
                </p>
              </div>
            </div>
            {result.errors.length > 0 ? (
              <Alert tone="warning" title="Hinweise zu übersprungenen Zeilen">
                <ul className="mt-1 space-y-0.5">
                  {result.errors.slice(0, 12).map((message, index) => (
                    <li key={index}>• {message}</li>
                  ))}
                  {result.errors.length > 12 ? <li>… und {result.errors.length - 12} weitere</li> : null}
                </ul>
              </Alert>
            ) : null}
            <DialogFooter>
              <Button variant="secondary" onClick={resetForAnother}>Weitere Datei importieren</Button>
              <Button onClick={() => onOpenChange(false)}>Schließen</Button>
            </DialogFooter>
          </div>
        ) : (
          <>
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-card2/50 p-3.5">
                <p className="text-xs font-medium text-foreground">Ziel-Stapel</p>
                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
                  <div className="inline-flex rounded-xl border border-border bg-card p-1">
                    <button
                      type="button"
                      onClick={() => setMode('existing')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${mode === 'existing' ? 'bg-primary/12 text-primary' : 'text-muted hover:text-foreground'}`}
                      aria-pressed={mode === 'existing'}
                    >
                      Vorhandener Stapel
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('new')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${mode === 'new' ? 'bg-primary/12 text-primary' : 'text-muted hover:text-foreground'}`}
                      aria-pressed={mode === 'new'}
                    >
                      Neuer Stapel
                    </button>
                  </div>
                  {mode === 'existing' ? (
                    <Select value={deckId} onChange={(event) => setDeckId(event.target.value)} aria-label="Ziel-Stapel">
                      <option value="">Stapel wählen …</option>
                      {decks.map((deck) => (
                        <option key={deck.id} value={deck.id}>{deck.name} ({deck.counts.total})</option>
                      ))}
                    </Select>
                  ) : (
                    <Input
                      value={deckName}
                      onChange={(event) => setDeckName(event.target.value)}
                      placeholder="Name des neuen Stapels, z. B. Importierter Stapel"
                      maxLength={120}
                      aria-label="Name des neuen Stapels"
                    />
                  )}
                </div>
                {mode === 'existing' && decks.length === 0 ? (
                  <p className="mt-2 text-xs text-warning">Es gibt noch keine Stapel. Wechsle zu „Neuer Stapel“.</p>
                ) : null}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-xs font-medium text-muted">CSV-Datei auswählen</p>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".csv,.tsv,.txt,text/csv,text/plain"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void readFile(file);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card2/40 px-4 py-6 text-center transition-colors hover:border-primary/40 hover:bg-hover/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card text-primary">
                      <Upload className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-medium text-foreground">{fileName || 'CSV-Datei hier auswählen'}</span>
                    <span className="text-[0.6875rem] text-muted">Komma, Semikolon oder Tab · max. 20 MB</span>
                  </button>
                </div>
                <div className="rounded-xl border border-border bg-card2/40 p-3.5">
                  <p className="text-xs font-medium text-foreground">Format-Beispiel</p>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-card p-2.5 text-[0.65rem] leading-relaxed text-muted">{EXAMPLE}</pre>
                  <p className="mt-2 text-[0.6875rem] leading-relaxed text-muted">
                    Spalten: <span className="text-foreground">front, back, type, tags</span> (Reihenfolge frei bei Kopfzeile). Tags mit <code className="rounded bg-card px-1">|</code> trennen. Lückentext: <code className="rounded bg-card px-1">{'{{c1::Antwort}}'}</code>.
                  </p>
                </div>
              </div>

              <Field label="Oder CSV-Inhalt direkt einfügen" htmlFor="import-csv-text">
                <Textarea
                  id="import-csv-text"
                  value={csvText}
                  onChange={(event) => { setCsvText(event.target.value); setResult(null); setError(null); }}
                  rows={5}
                  className="font-mono text-xs"
                  placeholder={EXAMPLE}
                />
              </Field>

              {csvText.trim() ? (
                <div className="rounded-xl border border-border bg-card2/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-muted">Vorschau ({lines.length} Zeilen)</p>
                    <button
                      type="button"
                      onClick={() => { setCsvText(''); setFileName(''); setError(null); }}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.6875rem] text-muted hover:bg-hover hover:text-foreground"
                    >
                      <X className="h-3 w-3" aria-hidden="true" /> Leeren
                    </button>
                  </div>
                  <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap break-words text-[0.7rem] leading-relaxed text-muted">
                    {lines.slice(0, 5).join('\n')}
                    {lines.length > 5 ? `\n… und ${lines.length - 5} weitere Zeilen` : ''}
                  </pre>
                </div>
              ) : null}

              {error ? <p className="rounded-lg border border-danger/25 bg-danger/8 px-3 py-2 text-xs text-danger" role="alert">{error}</p> : null}
            </div>

            <DialogFooter>
              <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Abbrechen</Button>
              <Button onClick={() => void runImport()} loading={busy}>
                <FileUp className="h-4 w-4" aria-hidden="true" /> Karten importieren
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
