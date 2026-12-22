import { useEffect, useRef, useState } from 'react';
import { FileText, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { api, extractErrorMessage } from '@/lib/api';
import { formatDateShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { PdfViewer } from './PdfViewer';
import type { ModuleOption, NotesMeta, PdfMeta } from './types';

interface PdfTabProps {
  pdfs: PdfMeta[];
  modules: ModuleOption[];
  initialPdfId?: string;
  initialPage?: number;
  onPdfSelected?: (id: string | null) => void;
  onRefreshMeta: () => Promise<NotesMeta>;
  onCreateNoteFromPage: (pdf: PdfMeta, page: number, selectedText: string) => void;
}

export function PdfTab({
  pdfs,
  modules,
  initialPdfId,
  initialPage,
  onPdfSelected,
  onRefreshMeta,
  onCreateNoteFromPage,
}: PdfTabProps) {
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialPdfId && pdfs.some((p) => p.id === initialPdfId)) return initialPdfId;
    return pdfs[0]?.id ?? '';
  });
  const [uploadModuleId, setUploadModuleId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PdfMeta | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const handledInitialRef = useRef<string | null>(null);

  const selectedPdf = pdfs.find((pdf) => pdf.id === selectedId) ?? null;

  // Auswahl korrigieren, wenn PDFs geladen/entfernt wurden.
  useEffect(() => {
    if (initialPdfId && initialPdfId !== handledInitialRef.current && pdfs.some((p) => p.id === initialPdfId)) {
      handledInitialRef.current = initialPdfId;
      setSelectedId(initialPdfId);
      return;
    }
    if (pdfs.length === 0) {
      if (selectedId) setSelectedId('');
      return;
    }
    if (!pdfs.some((p) => p.id === selectedId)) {
      setSelectedId(pdfs[0].id);
    }
  }, [pdfs, initialPdfId, selectedId]);

  const selectPdf = (id: string) => {
    setSelectedId(id);
    handledInitialRef.current = id;
    onPdfSelected?.(id);
  };

  const handleUpload = async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast.warning('Bitte wähle eine PDF-Datei aus.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setUploading(true);
    try {
      const query = new URLSearchParams({ kind: 'pdf' });
      if (uploadModuleId) query.set('moduleId', uploadModuleId);
      const res = await api.upload<{ file: { id: string }; pdf: PdfMeta }>(`/files/upload?${query.toString()}`, file);
      await onRefreshMeta();
      if (res.pdf?.id) {
        setSelectedId(res.pdf.id);
        handledInitialRef.current = res.pdf.id;
        onPdfSelected?.(res.pdf.id);
      }
      toast.success('PDF importiert', `„${res.pdf?.name ?? file.name}“ ist jetzt lokal verfügbar.`);
    } catch (error) {
      toast.error('PDF-Upload fehlgeschlagen', extractErrorMessage(error));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/files/${deleteTarget.uploadId}`);
      const deletedId = deleteTarget.id;
      setDeleteTarget(null);
      await onRefreshMeta();
      if (selectedId === deletedId) {
        const next = pdfs.find((p) => p.id !== deletedId);
        setSelectedId(next?.id ?? '');
        onPdfSelected?.(next?.id ?? null);
      }
      toast.success('PDF gelöscht', 'Die Datei und ihre Anmerkungen wurden entfernt.');
    } catch (error) {
      toast.error('PDF konnte nicht gelöscht werden', extractErrorMessage(error));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex min-h-[620px] flex-col gap-3 lg:h-[calc(100vh-225px)] lg:flex-row">
      {/* PDF-Liste */}
      <aside className="flex max-h-[260px] w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-border bg-card lg:max-h-none lg:w-[276px]">
        <div className="space-y-2 border-b border-border p-3">
          <div className="flex items-center justify-between">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-muted/80">PDF-Bibliothek</p>
            <span className="text-[0.65rem] tabular-nums text-muted">{pdfs.length}</span>
          </div>
          <Select
            value={uploadModuleId}
            onChange={(event) => setUploadModuleId(event.target.value)}
            className="h-8 text-xs"
            aria-label="Studienfach für Upload"
          >
            <option value="">Upload ohne Studienfach</option>
            {modules.map((mod) => (
              <option key={mod.id} value={mod.id}>
                {mod.name}
              </option>
            ))}
          </Select>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(event) => void handleUpload(event.target.files?.[0])}
          />
          <Button
            className="w-full"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            loading={uploading}
          >
            {uploading ? 'Wird hochgeladen …' : <><Upload className="h-3.5 w-3.5" /> PDF hochladen</>}
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {pdfs.length === 0 ? (
            <p className="p-3 text-xs leading-relaxed text-muted">
              Noch keine PDFs importiert. Lade Vorlesungsfolien, Skripte oder Übungsblätter hoch – sie bleiben vollständig auf diesem PC.
            </p>
          ) : (
            <ul className="space-y-1">
              {pdfs.map((pdf) => {
                const active = pdf.id === selectedId;
                return (
                  <li key={pdf.id}>
                    <div
                      className={cn(
                        'group flex items-start gap-2 rounded-xl border px-2.5 py-2 transition-colors',
                        active ? 'border-primary/35 bg-primary/8' : 'border-transparent hover:border-border hover:bg-hover/50',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => selectPdf(pdf.id)}
                        className="min-w-0 flex-1 text-left focus-visible:outline-none"
                      >
                        <span className="flex items-start gap-2">
                          <FileText className={cn('mt-0.5 h-4 w-4 shrink-0', active ? 'text-primary' : 'text-muted')} aria-hidden="true" />
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 block text-[0.8125rem] font-medium leading-snug text-foreground">
                              {pdf.name}
                            </span>
                            <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[0.65rem] text-muted">
                              {pdf.moduleName ? (
                                <span className="inline-flex items-center gap-1">
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{ backgroundColor: pdf.moduleColor || 'var(--primary)' }}
                                    aria-hidden="true"
                                  />
                                  {pdf.moduleName}
                                </span>
                              ) : null}
                              {pdf.numPages > 0 ? <span>{pdf.numPages} S.</span> : null}
                              {pdf.createdAt ? <span>· {formatDateShort(pdf.createdAt)}</span> : null}
                            </span>
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(pdf)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted opacity-60 transition-all hover:bg-danger/10 hover:text-danger group-hover:opacity-100"
                        aria-label={`PDF ${pdf.name} löschen`}
                        title="PDF löschen"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Reader */}
      <section className="flex min-h-[520px] min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card lg:min-h-0">
        {selectedPdf ? (
          <PdfViewer
            key={selectedPdf.id}
            pdf={selectedPdf}
            initialPage={initialPdfId === selectedPdf.id ? initialPage : undefined}
            onCreateNoteFromPage={(page, text) => onCreateNoteFromPage(selectedPdf, page, text)}
            className="h-full"
          />
        ) : (
          <div className="flex h-full min-h-[420px] items-center justify-center p-6">
            <EmptyState
              icon={FileText}
              title="Kein PDF ausgewählt"
              description="Importiere ein PDF oder wähle ein Dokument aus der Bibliothek. Du kannst Textstellen markieren, kommentieren, Lesezeichen setzen und Notizen mit Seiten verknüpfen."
              action={
                <Button onClick={() => fileInputRef.current?.click()} loading={uploading}>
                  <Upload className="h-4 w-4" /> PDF hochladen
                </Button>
              }
              className="w-full max-w-xl border-0 bg-transparent"
            />
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
        title="PDF löschen?"
        description={
          deleteTarget
            ? `„${deleteTarget.name}“ und alle zugehörigen Anmerkungen und Lesezeichen werden dauerhaft gelöscht. Verknüpfte Notizen bleiben erhalten.`
            : undefined
        }
        confirmLabel="PDF löschen"
        danger
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
