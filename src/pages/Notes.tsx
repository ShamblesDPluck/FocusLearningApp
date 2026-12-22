import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Columns2, FileText, NotebookPen, RefreshCw } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ErrorState, LoadingState } from '@/components/ui/empty-state';
import { api, extractErrorMessage } from '@/lib/api';
import { toast } from '@/stores/toast';
import { NotesTab } from '@/components/notes/NotesTab';
import { PdfTab } from '@/components/notes/PdfTab';
import { WorkspaceTab } from '@/components/notes/WorkspaceTab';
import type { NotesMeta, PdfMeta } from '@/components/notes/types';

type NotesTabId = 'notes' | 'pdf' | 'workspace';
const VALID_TABS: NotesTabId[] = ['notes', 'pdf', 'workspace'];

function readTab(params: URLSearchParams): NotesTabId {
  const raw = params.get('tab');
  if (raw && (VALID_TABS as string[]).includes(raw)) return raw as NotesTabId;
  if (params.get('note')) return 'notes';
  if (params.get('pdf')) return 'pdf';
  return 'notes';
}

export default function Notes() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = readTab(searchParams);
  const initialPdfId = searchParams.get('pdf') ?? '';
  const initialNoteId = searchParams.get('note') ?? '';
  const rawPage = Number(searchParams.get('page'));
  const initialPage = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : undefined;

  const [meta, setMeta] = useState<NotesMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshMeta = useCallback(async (): Promise<NotesMeta> => {
    const res = await api.get<NotesMeta>('/notes/meta');
    const normalized: NotesMeta = {
      modules: res.modules ?? [],
      pdfs: res.pdfs ?? [],
    };
    setMeta(normalized);
    return normalized;
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    refreshMeta()
      .then(() => {
        if (!cancelled) setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(extractErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshMeta]);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(patch)) {
            if (value === null || value === '') next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleTabChange = (next: string) => {
    if (!VALID_TABS.includes(next as NotesTabId)) return;
    updateParams({ tab: next, page: next === 'workspace' ? searchParams.get('page') : null });
  };

  const handleNoteSelected = (noteId: string | null) => {
    updateParams({ note: noteId ?? null });
  };

  const handlePdfSelected = (pdfId: string | null) => {
    updateParams({ pdf: pdfId ?? null, page: null });
  };

  const handleCreateNoteFromPdf = async (pdf: PdfMeta, page: number, selectedText: string) => {
    try {
      const quote = selectedText.trim()
        ? `> ${selectedText.trim().split('\n').join('\n> ')}\n\n`
        : `Bezug: ${pdf.name}, Seite ${page}\n\n`;
      const res = await api.post<{ note: { id: string; title: string } }>('/notes', {
        title: `${pdf.name} – Seite ${page}`,
        content: quote,
        moduleId: pdf.moduleId ?? null,
        tags: ['PDF'],
      });
      updateParams({ tab: 'workspace', pdf: pdf.id, note: res.note.id, page: String(page) });
      toast.success('Notiz zur PDF-Seite erstellt', `„${res.note.title}“ wurde mit Seite ${page} verknüpft und im Lernarbeitsplatz geöffnet.`);
    } catch (err) {
      toast.error('Notiz konnte nicht erstellt werden', extractErrorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Notizen"
        description="Markdown-Notizen mit Formeln und Code, lokaler PDF-Reader mit Anmerkungen und ein flexibler Split-Screen-Lernarbeitsplatz pro Studienfach."
        actions={
          <Button variant="secondary" size="sm" onClick={() => void refreshMeta().catch((err) => toast.error('Aktualisieren fehlgeschlagen', extractErrorMessage(err)))}>
            <RefreshCw className="h-3.5 w-3.5" /> Aktualisieren
          </Button>
        }
      />

      {loading && !meta ? (
        <LoadingState label="Notizen und PDF-Bibliothek werden geladen …" className="py-24" />
      ) : error && !meta ? (
        <div className="mx-auto max-w-xl py-10">
          <ErrorState
            message={error}
            onRetry={() => {
              setLoading(true);
              refreshMeta()
                .then(() => setError(null))
                .catch((err) => setError(extractErrorMessage(err)))
                .finally(() => setLoading(false));
            }}
          />
        </div>
      ) : meta ? (
        <Tabs value={tab} onValueChange={handleTabChange}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList className="flex-wrap">
              <TabsTrigger value="notes">
                <NotebookPen className="h-3.5 w-3.5" /> Notizen
              </TabsTrigger>
              <TabsTrigger value="pdf">
                <FileText className="h-3.5 w-3.5" /> PDF-Reader
              </TabsTrigger>
              <TabsTrigger value="workspace">
                <Columns2 className="h-3.5 w-3.5" /> Lernarbeitsplatz
              </TabsTrigger>
            </TabsList>
            <p className="text-xs text-muted">
              {meta.modules.length} {meta.modules.length === 1 ? 'Studienfach' : 'Studienfächer'} · {meta.pdfs.length}{' '}
              {meta.pdfs.length === 1 ? 'PDF' : 'PDFs'} · alle Daten lokal
            </p>
          </div>

          <TabsContent value="notes" className="mt-4">
            <NotesTab
              modules={meta.modules}
              initialNoteId={initialNoteId || undefined}
              onNoteSelected={handleNoteSelected}
            />
          </TabsContent>

          <TabsContent value="pdf" className="mt-4">
            <PdfTab
              pdfs={meta.pdfs}
              modules={meta.modules}
              initialPdfId={initialPdfId || undefined}
              initialPage={initialPage}
              onPdfSelected={handlePdfSelected}
              onRefreshMeta={refreshMeta}
              onCreateNoteFromPage={(pdf, page, text) => void handleCreateNoteFromPdf(pdf, page, text)}
            />
          </TabsContent>

          <TabsContent value="workspace" className="mt-4">
            <WorkspaceTab
              modules={meta.modules}
              pdfs={meta.pdfs}
              initialPdfId={initialPdfId || undefined}
              initialNoteId={initialNoteId || undefined}
              initialPage={initialPage}
              onOpenPdfTab={() => updateParams({ tab: 'pdf' })}
              onSelectionChange={({ pdfId, noteId }) =>
                updateParams({ pdf: pdfId || null, note: noteId || null, page: null })
              }
            />
          </TabsContent>
        </Tabs>
      ) : null}
    </div>
  );
}
