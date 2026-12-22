import { useEffect, useState } from 'react';
import { CalendarPlus, FileText, Info, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/input';
import { api, extractErrorMessage } from '@/lib/api';
import { toast } from '@/stores/toast';

interface IcsImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}

interface ImportResult {
  imported: number;
  skipped: number;
  errors: string[];
}

export function IcsImportDialog({ open, onOpenChange, onImported }: IcsImportDialogProps) {
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [loading, setLoading] = useState(false);
  const [fileError, setFileError] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);

  useEffect(() => {
    if (open) {
      setText('');
      setFileName('');
      setLoading(false);
      setFileError('');
      setError('');
      setResult(null);
    }
  }, [open]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileError('');
    setError('');
    setResult(null);
    if (file.size > 5 * 1024 * 1024) {
      setFileError('Die Datei ist zu groß (maximal 5 MB).');
      return;
    }
    try {
      const content = await file.text();
      setText(content);
      setFileName(file.name);
    } catch {
      setFileError('Die Datei konnte nicht gelesen werden.');
    }
  };

  const handleImport = async () => {
    if (loading) return;
    setError('');
    if (!text.trim()) {
      setError('Bitte wähle eine ICS-Datei aus oder füge den ICS-Inhalt ein.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post<ImportResult>('/calendar/import-ics', { ics: text });
      setResult(res);
      if (res.imported > 0) {
        toast.success(`${res.imported} ${res.imported === 1 ? 'Termin' : 'Termine'} importiert`, res.skipped > 0 ? `${res.skipped} übersprungen (bereits vorhanden oder ungültig).` : undefined);
        onImported();
      } else {
        toast.info('Keine neuen Termine importiert', res.skipped > 0 ? `${res.skipped} Termine waren bereits vorhanden.` : undefined);
      }
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error('ICS-Import fehlgeschlagen', message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card2 text-primary">
              <CalendarPlus className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <DialogTitle>ICS-Kalender importieren</DialogTitle>
          </div>
          <DialogDescription>
            Importiere Termine aus einer lokalen ICS-Datei (z. B. aus einer anderen Kalender-App). Die Datei wird ausschließlich lokal verarbeitet.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted">ICS-Datei auswählen</p>
            <label
              htmlFor="ics-file"
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-card2/60 px-3.5 py-3 transition-colors hover:border-primary/40 hover:bg-hover/50"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[0.8125rem] font-medium text-foreground">
                    {fileName || 'Datei auswählen (.ics)'}
                  </span>
                  <span className="block text-xs text-muted">Maximal 5 MB · Format iCalendar</span>
                </span>
              </span>
              <span className="shrink-0 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground">
                Durchsuchen
              </span>
              <input
                id="ics-file"
                type="file"
                accept=".ics,.ical,text/calendar"
                className="sr-only"
                onChange={(event) => {
                  void handleFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
            </label>
            {fileError ? <p className="mt-1.5 text-xs text-danger">{fileError}</p> : null}
          </div>

          <div>
            <p className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
              <span>Oder ICS-Inhalt einfügen</span>
              {text ? (
                <button
                  type="button"
                  onClick={() => {
                    setText('');
                    setFileName('');
                    setResult(null);
                    setError('');
                  }}
                  className="text-[0.6875rem] font-normal text-primary hover:underline"
                >
                  Leeren
                </button>
              ) : null}
            </p>
            <Textarea
              rows={7}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setResult(null);
                setError('');
              }}
              placeholder={'BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nSUMMARY:Vorlesung Analysis\nDTSTART:20261221T100000Z\nDTEND:20261221T120000Z\nEND:VEVENT\nEND:VCALENDAR'}
              className="font-mono text-[0.75rem] leading-relaxed"
              spellCheck={false}
            />
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-border bg-card2/50 px-3.5 py-2.5 text-xs text-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Unterstützt werden Einzeltermine sowie einfache Wiederholungen (täglich, wöchentlich, monatlich). Der Termintyp wird aus dem Titel abgeleitet. Bereits importierte Termine werden nicht doppelt angelegt.
            </span>
          </div>

          {result ? (
            <div
              className={`rounded-xl border px-3.5 py-3 text-sm ${
                result.imported > 0 ? 'border-success/30 bg-success/8' : 'border-warning/30 bg-warning/8'
              }`}
            >
              <p className="flex items-center gap-2 font-medium text-foreground">
                <FileText className="h-4 w-4 text-muted" aria-hidden="true" />
                {result.imported} importiert · {result.skipped} übersprungen
              </p>
              {result.errors.length > 0 ? (
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted">
                  {result.errors.slice(0, 8).map((message, index) => (
                    <li key={index}>{message}</li>
                  ))}
                  {result.errors.length > 8 ? <li>… und {result.errors.length - 8} weitere Hinweise</li> : null}
                </ul>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <p className="rounded-xl border border-danger/30 bg-danger/8 px-3.5 py-2.5 text-xs text-danger" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={loading}>
            {result ? 'Schließen' : 'Abbrechen'}
          </Button>
          <Button onClick={() => void handleImport()} loading={loading}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            Importieren
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
