import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  FilePlus,
  Highlighter,
  Loader2,
  Maximize,
  MessageSquare,
  MessageSquarePlus,
  PanelRight,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Tooltip } from '@/components/ui/tooltip';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { api, extractErrorMessage } from '@/lib/api';
import { cn, clamp } from '@/lib/utils';
import { toast } from '@/stores/toast';
import type { PdfAnnotation, PdfMeta } from './types';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

interface RawTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

interface TextSpan {
  key: number;
  str: string;
  left: number;
  top: number;
  fontSize: number;
}

interface SearchResult {
  page: number;
  count: number;
  snippet: string;
}

const ANNOTATION_COLORS = ['#FBBF24', '#34D399', '#38BDF8', '#FB7185', '#A78BFA'];

function extractTextItems(items: unknown[]): RawTextItem[] {
  const result: RawTextItem[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<RawTextItem>;
    if (typeof candidate.str !== 'string') continue;
    if (!Array.isArray(candidate.transform)) continue;
    result.push({
      str: candidate.str,
      transform: candidate.transform,
      width: Number(candidate.width) || 0,
      height: Number(candidate.height) || 0,
      hasEOL: Boolean(candidate.hasEOL),
    });
  }
  return result;
}

function itemsToText(items: RawTextItem[]): string {
  let out = '';
  for (const item of items) {
    out += item.str;
    if (item.hasEOL) out += '\n';
    else if (item.str && !/\s$/.test(item.str)) out += ' ';
  }
  return out.replace(/[ \t]+\n/g, '\n').trimEnd();
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  const lowerHay = haystack.toLowerCase();
  const lowerNeedle = needle.toLowerCase();
  let count = 0;
  let index = 0;
  while (index < lowerHay.length) {
    const found = lowerHay.indexOf(lowerNeedle, index);
    if (found === -1) break;
    count += 1;
    index = found + Math.max(1, lowerNeedle.length);
  }
  return count;
}

function buildSnippet(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 45);
  const end = Math.min(text.length, index + length + 60);
  const snippet = text.slice(start, end).replace(/\s+/g, ' ').trim();
  return `${start > 0 ? '… ' : ''}${snippet}${end < text.length ? ' …' : ''}`;
}

export interface PdfViewerProps {
  pdf: PdfMeta;
  initialPage?: number;
  initialZoom?: number;
  compact?: boolean;
  className?: string;
  onCreateNoteFromPage?: (page: number, selectedText: string) => void;
  onStateChange?: (state: { page: number; scale: number }) => void;
  onClose?: () => void;
}

export function PdfViewer({
  pdf,
  initialPage,
  initialZoom,
  compact = false,
  className,
  onCreateNoteFromPage,
  onStateChange,
  onClose,
}: PdfViewerProps) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [loadingPage, setLoadingPage] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const [fitMode, setFitMode] = useState(!initialZoom);
  const [zoom, setZoom] = useState(initialZoom ?? 1.1);
  const [containerWidth, setContainerWidth] = useState(0);
  const [baseSize, setBaseSize] = useState<{ page: number; width: number; height: number } | null>(null);
  const [pageSize, setPageSize] = useState<{ width: number; height: number } | null>(null);
  const [textSpans, setTextSpans] = useState<TextSpan[]>([]);
  const [, setPageText] = useState('');

  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(!compact);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [sideTab, setSideTab] = useState<'annotations' | 'search'>('annotations');
  const [selectedText, setSelectedText] = useState('');
  const [newComment, setNewComment] = useState('');
  const [commentColor, setCommentColor] = useState(ANNOTATION_COLORS[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchNote, setSearchNote] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const pageWrapperRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const commentInputRef = useRef<HTMLTextAreaElement>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const pageRef = useRef(1);
  const lastSavedPageRef = useRef(1);
  const hydratedRef = useRef(false);
  const textCacheRef = useRef<Map<number, string>>(new Map());
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;
  const initialPageRef = useRef(initialPage);
  const initialZoomRef = useRef(initialZoom);

  const fitScale =
    baseSize && baseSize.page === page && containerWidth > 0
      ? clamp((containerWidth - 40) / baseSize.width, 0.4, 3.4)
      : (initialZoomRef.current ?? 1.1);
  const effectiveScale = fitMode ? fitScale : clamp(zoom, 0.35, 4);

  // Breite des Scrollbereichs beobachten (für "Breite anpassen").
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Dokument + gespeicherten Zustand laden.
  useEffect(() => {
    let cancelled = false;
    let task: pdfjsLib.PDFDocumentLoadingTask | null = null;
    hydratedRef.current = false;
    docRef.current = null;
    setDoc(null);
    setLoadingDoc(true);
    setLoadError(null);
    setPageError(null);
    setAnnotations([]);
    setBaseSize(null);
    setPageSize(null);
    setTextSpans([]);
    setPageText('');
    setSelectedText('');
    setSidebarOpen(!compact);
    setOverlayOpen(false);
    setSearchResults(null);
    setSearchNote(null);
    setSideTab('annotations');
    textCacheRef.current = new Map();
    setPage(1);
    pageRef.current = 1;

    (async () => {
      try {
        let statePdf: PdfMeta | null = null;
        let stateAnnotations: PdfAnnotation[] = [];
        try {
          const stateRes = await api.get<{ pdf: PdfMeta; annotations: PdfAnnotation[] }>(`/pdf/${pdf.id}/state`);
          statePdf = stateRes.pdf;
          stateAnnotations = stateRes.annotations ?? [];
        } catch {
          // Zustand ist optional; PDF kann trotzdem geladen werden.
        }
        if (cancelled) return;
        setAnnotations(stateAnnotations);
        lastSavedPageRef.current = statePdf?.lastPage ?? pdf.lastPage ?? 1;

        task = pdfjsLib.getDocument({ url: `/api/files/${pdf.uploadId}/raw` });
        const loaded = await task.promise;
        if (cancelled) {
          // Der Ladevorgang wird im Cleanup über task.destroy() beendet.
          return;
        }
        docRef.current = loaded;
        setDoc(loaded);
        setNumPages(loaded.numPages);

        const desired = initialPageRef.current ?? statePdf?.lastPage ?? pdf.lastPage ?? 1;
        const startPage = clamp(Math.round(desired), 1, Math.max(1, loaded.numPages));
        pageRef.current = startPage;
        setPage(startPage);
        setPageInput(String(startPage));
        lastSavedPageRef.current = startPage;

        if (typeof initialZoomRef.current === 'number' && initialZoomRef.current >= 0.3) {
          setZoom(clamp(initialZoomRef.current, 0.35, 4));
          setFitMode(false);
        } else {
          setFitMode(true);
        }
        hydratedRef.current = true;
        setLoadingDoc(false);

        if ((statePdf?.numPages ?? 0) !== loaded.numPages) {
          void api
            .put(`/pdf/${pdf.id}/state`, { numPages: loaded.numPages, lastPage: startPage })
            .catch(() => {});
        }
      } catch (error) {
        if (cancelled) return;
        setLoadingDoc(false);
        setLoadError(extractErrorMessage(error));
      }
    })();

    return () => {
      cancelled = true;
      hydratedRef.current = false;
      docRef.current = null;
      if (task) void task.destroy().catch(() => {});
    };
  }, [pdf.id, pdf.uploadId, retryTick, compact]);

  const goToPage = useCallback(
    (target: number) => {
      const total = docRef.current?.numPages ?? 0;
      if (total <= 0) return;
      const next = clamp(Math.round(target), 1, total);
      pageRef.current = next;
      setPage(next);
      setPageInput(String(next));
      setSelectedText('');
      setEditingId(null);
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
    },
    [],
  );

  // Externe Seitenvorgabe (z. B. Wiederherstellen des Arbeitsplatzes).
  useEffect(() => {
    if (initialPage !== undefined && hydratedRef.current && docRef.current) {
      goToPage(initialPage);
    }
  }, [initialPage, goToPage]);

  // Seite rendern (Canvas + Textlayer + letzte Seite speichern).
  useEffect(() => {
    if (!doc) return;

    // Zuerst die Seitengröße für "An Breite anpassen" bestimmen, damit jedes Blatt
    // nur einmal und mit der endgültigen Skalierung gerendert wird.
    if (!baseSize || baseSize.page !== page) {
      let cancelledBase = false;
      setLoadingPage(true);
      setPageError(null);
      doc
        .getPage(page)
        .then((proxy) => {
          if (cancelledBase) return;
          const baseViewport = proxy.getViewport({ scale: 1 });
          setBaseSize({ page, width: baseViewport.width, height: baseViewport.height });
        })
        .catch((error) => {
          if (cancelledBase) return;
          const name = (error as { name?: string } | null)?.name;
          if (name === 'RenderingCancelledException' || name === 'AbortException') return;
          setLoadingPage(false);
          setPageError(extractErrorMessage(error));
        });
      return () => {
        cancelledBase = true;
      };
    }

    let cancelled = false;
    let renderTask: RenderTask | null = null;
    setLoadingPage(true);
    setPageError(null);

    (async () => {
      try {
        const pageProxy = await doc.getPage(page);
        if (cancelled) return;
        const viewport = pageProxy.getViewport({ scale: effectiveScale });
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const cssWidth = Math.max(1, Math.floor(viewport.width));
        const cssHeight = Math.max(1, Math.floor(viewport.height));
        setPageSize({ width: cssWidth, height: cssHeight });

        // Für jeden Renderlauf ein frisches Canvas verwenden, damit sich schnelle
        // Seiten-/Zoomwechsel (und React-StrictMode) nie gegenseitig blockieren.
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(cssWidth * dpr));
        canvas.height = Math.max(1, Math.floor(cssHeight * dpr));
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;
        canvas.style.display = 'block';
        canvas.setAttribute('aria-label', `PDF-Seite ${page} von ${doc.numPages}`);

        renderTask = pageProxy.render({
          canvas,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        await renderTask.promise;
        if (cancelled) return;
        const host = canvasHostRef.current;
        if (!host) return;
        host.replaceChildren(canvas);

        const textContent = await pageProxy.getTextContent();
        if (cancelled) return;
        const items = extractTextItems(textContent.items as unknown[]);
        const spans: TextSpan[] = [];
        items.forEach((item, index) => {
          if (!item.str) return;
          const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
          const fontSize = Math.hypot(tx[2], tx[3]) || 12;
          spans.push({
            key: index,
            str: item.str,
            left: tx[4],
            top: tx[5] - fontSize,
            fontSize,
          });
        });
        setTextSpans(spans);
        const text = itemsToText(items);
        textCacheRef.current.set(page, text);
        setPageText(text);

        if (hydratedRef.current) {
          onStateChangeRef.current?.({ page, scale: effectiveScale });
          if (page !== lastSavedPageRef.current) {
            lastSavedPageRef.current = page;
            void api.put(`/pdf/${pdf.id}/state`, { lastPage: page }).catch(() => {});
          }
        }
        setLoadingPage(false);
      } catch (error) {
        if (cancelled) return;
        const name = (error as { name?: string } | null)?.name;
        if (name === 'RenderingCancelledException' || name === 'AbortException') return;
        setLoadingPage(false);
        setPageError(extractErrorMessage(error));
      }
    })();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // Render-Task war bereits beendet.
        }
      }
    };
  }, [doc, page, effectiveScale, baseSize, pdf.id]);

  const pageAnnotations = useMemo(() => annotations.filter((a) => a.page === page), [annotations, page]);
  const currentBookmark = useMemo(
    () => annotations.find((a) => a.page === page && a.type === 'bookmark'),
    [annotations, page],
  );
  const sortedAnnotations = useMemo(
    () => [...annotations].sort((a, b) => a.page - b.page || a.createdAt.localeCompare(b.createdAt)),
    [annotations],
  );

  const addAnnotation = useCallback(
    async (payload: { page: number; type: PdfAnnotation['type']; content: string; color: string; rect?: Record<string, number> }) => {
      try {
        const res = await api.post<{ annotation: PdfAnnotation }>(`/pdf/${pdf.id}/annotations`, payload);
        setAnnotations((prev) => [...prev, res.annotation]);
        return res.annotation;
      } catch (error) {
        toast.error('Anmerkung konnte nicht gespeichert werden', extractErrorMessage(error));
        return null;
      }
    },
    [pdf.id],
  );

  const deleteAnnotation = useCallback(
    async (annotationId: string) => {
      try {
        await api.delete(`/pdf/${pdf.id}/annotations/${annotationId}`);
        setAnnotations((prev) => prev.filter((a) => a.id !== annotationId));
        if (editingId === annotationId) setEditingId(null);
      } catch (error) {
        toast.error('Anmerkung konnte nicht gelöscht werden', extractErrorMessage(error));
      }
    },
    [pdf.id, editingId],
  );

  const saveEditedAnnotation = useCallback(
    async (annotation: PdfAnnotation) => {
      const content = editText.trim();
      if (!content && annotation.type !== 'bookmark') {
        toast.warning('Der Inhalt darf nicht leer sein.');
        return;
      }
      try {
        const res = await api.patch<{ annotation: PdfAnnotation }>(`/pdf/${pdf.id}/annotations/${annotation.id}`, {
          content: content || `Seite ${annotation.page}`,
        });
        setAnnotations((prev) => prev.map((a) => (a.id === annotation.id ? res.annotation : a)));
        setEditingId(null);
        toast.success('Anmerkung aktualisiert');
      } catch (error) {
        toast.error('Anmerkung konnte nicht gespeichert werden', extractErrorMessage(error));
      }
    },
    [editText, pdf.id],
  );

  const openSidebar = useCallback(
    (tab: 'annotations' | 'search') => {
      setSideTab(tab);
      const isWide = typeof window !== 'undefined' && window.innerWidth >= 1024;
      if (compact || !isWide) {
        setOverlayOpen(true);
        if (compact && isWide) setSidebarOpen(true);
      } else {
        setSidebarOpen(true);
      }
    },
    [compact],
  );

  const toggleSidebar = useCallback(() => {
    const isWide = typeof window !== 'undefined' && window.innerWidth >= 1024;
    if (compact || !isWide) {
      setOverlayOpen((open) => !open);
      if (isWide && compact) setSidebarOpen((open) => !open);
    } else {
      setSidebarOpen((open) => !open);
    }
  }, [compact]);

  const handleSelection = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      setSelectedText('');
      return;
    }
    const text = selection.toString().trim();
    if (!text) {
      setSelectedText('');
      return;
    }
    const anchor = selection.anchorNode;
    if (textLayerRef.current && anchor && textLayerRef.current.contains(anchor)) {
      setSelectedText(text.slice(0, 3000));
    }
  }, []);

  const clearSelection = () => {
    window.getSelection()?.removeAllRanges();
    setSelectedText('');
  };

  const handleSaveHighlight = async () => {
    if (!selectedText.trim()) return;
    const added = await addAnnotation({
      page,
      type: 'highlight',
      content: selectedText.trim(),
      color: '#FBBF24',
      rect: {},
    });
    if (added) {
      toast.success('Markierung gespeichert');
      clearSelection();
    }
  };

  const handleSaveComment = async (prefillText?: string) => {
    const text = (prefillText ?? newComment).trim();
    if (!text) {
      toast.warning('Bitte gib einen Kommentar ein.');
      commentInputRef.current?.focus();
      return;
    }
    const added = await addAnnotation({ page, type: 'note', content: text, color: commentColor, rect: {} });
    if (added) {
      setNewComment('');
      clearSelection();
      toast.success(`Kommentar auf Seite ${page} gespeichert`);
    }
  };

  const handleStartComment = (prefill?: string) => {
    openSidebar('annotations');
    setNewComment(prefill ?? '');
    setSideTab('annotations');
    window.setTimeout(() => commentInputRef.current?.focus(), 80);
  };

  const handleToggleBookmark = async () => {
    if (currentBookmark) {
      await deleteAnnotation(currentBookmark.id);
      toast.info('Lesezeichen entfernt');
    } else {
      const added = await addAnnotation({
        page,
        type: 'bookmark',
        content: `Seite ${page}`,
        color: '#38BDF8',
        rect: {},
      });
      if (added) toast.success(`Lesezeichen für Seite ${page} gesetzt`);
    }
  };

  const runSearch = async (rawQuery?: string) => {
    const q = (rawQuery ?? searchQuery).trim();
    setSideTab('search');
    if (compact || window.innerWidth < 1024) setOverlayOpen(true);
    if (q.length < 2) {
      setSearchResults([]);
      setSearchNote('Bitte gib mindestens 2 Zeichen für die Suche ein.');
      return;
    }
    const currentDoc = docRef.current;
    if (!currentDoc) return;
    setSearching(true);
    setSearchNote(null);
    try {
      const results: SearchResult[] = [];
      let anyText = false;
      for (let p = 1; p <= currentDoc.numPages; p += 1) {
        let text = textCacheRef.current.get(p);
        if (text === undefined) {
          const pageProxy = await currentDoc.getPage(p);
          const content = await pageProxy.getTextContent();
          text = itemsToText(extractTextItems(content.items as unknown[]));
          textCacheRef.current.set(p, text);
        }
        if (text.trim().length > 0) anyText = true;
        const count = countOccurrences(text, q);
        if (count > 0) {
          const idx = text.toLowerCase().indexOf(q.toLowerCase());
          results.push({ page: p, count, snippet: buildSnippet(text, Math.max(0, idx), q.length) });
        }
      }
      setSearchResults(results);
      if (!anyText) {
        setSearchNote('Dieses PDF enthält keine durchsuchbare Textebene.');
      } else if (results.length === 0) {
        setSearchNote(`Keine Treffer für „${q}“.`);
      }
    } catch (error) {
      setSearchResults([]);
      setSearchNote(`Die Suche ist fehlgeschlagen: ${extractErrorMessage(error)}`);
    } finally {
      setSearching(false);
    }
  };

  const zoomBy = (delta: number) => {
    setFitMode(false);
    setZoom(clamp(effectiveScale + delta, 0.35, 4));
  };

  const submitPageInput = () => {
    const parsed = Number(pageInput);
    if (!Number.isFinite(parsed)) {
      setPageInput(String(page));
      return;
    }
    goToPage(parsed);
  };

  const overlayVisible = overlayOpen || (compact && sidebarOpen);
  const showSidePanel = !compact && sidebarOpen;

  const sidebarContent = (
    <div className="flex h-full min-h-0 w-full flex-col bg-card">
      <div className="flex items-center gap-1 border-b border-border p-2">
        <button
          type="button"
          onClick={() => setSideTab('annotations')}
          className={cn(
            'flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
            sideTab === 'annotations' ? 'bg-hover text-foreground' : 'text-muted hover:text-foreground',
          )}
        >
          Anmerkungen ({annotations.length})
        </button>
        <button
          type="button"
          onClick={() => setSideTab('search')}
          className={cn(
            'flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
            sideTab === 'search' ? 'bg-hover text-foreground' : 'text-muted hover:text-foreground',
          )}
        >
          Suche
        </button>
        {overlayVisible ? (
          <button
            type="button"
            onClick={() => {
              setOverlayOpen(false);
              if (compact) setSidebarOpen(false);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-hover hover:text-foreground"
            aria-label="Seitenleiste schließen"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {sideTab === 'annotations' ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-border p-3">
            <p className="mb-1.5 text-xs font-medium text-muted">Kommentar auf Seite {page}</p>
            <Textarea
              ref={commentInputRef}
              value={newComment}
              onChange={(event) => setNewComment(event.target.value)}
              rows={2}
              placeholder="Notiz, Frage oder Merksatz zu dieser Stelle …"
              className="min-h-[60px] text-xs"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5" role="group" aria-label="Farbe für Kommentar">
                {ANNOTATION_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setCommentColor(color)}
                    className={cn(
                      'h-5 w-5 rounded-full border-2 transition-transform hover:scale-110',
                      commentColor === color ? 'border-foreground' : 'border-transparent',
                    )}
                    style={{ backgroundColor: color }}
                    aria-label={`Farbe ${color}`}
                    aria-pressed={commentColor === color}
                  />
                ))}
              </div>
              <Button size="sm" onClick={() => void handleSaveComment()} disabled={!newComment.trim()}>
                Speichern
              </Button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {sortedAnnotations.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
                <Highlighter className="h-5 w-5 text-muted" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">Noch keine Anmerkungen</p>
                <p className="text-xs leading-relaxed text-muted">
                  Markiere Text im PDF oder füge einen Kommentar hinzu. Lesezeichen und Markierungen werden hier gesammelt.
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {sortedAnnotations.map((annotation) => {
                  const isEditing = editingId === annotation.id;
                  const Icon = annotation.type === 'highlight' ? Highlighter : annotation.type === 'bookmark' ? Bookmark : MessageSquare;
                  return (
                    <li
                      key={annotation.id}
                      className={cn(
                        'rounded-xl border border-border bg-card2/60 p-2.5 transition-colors',
                        annotation.page === page && 'border-primary/30',
                      )}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-border bg-card"
                          style={{ color: annotation.color }}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => goToPage(annotation.page)}
                              className="text-[0.6875rem] font-semibold uppercase tracking-wide text-primary hover:underline"
                            >
                              Seite {annotation.page}
                            </button>
                            <span className="text-[0.6875rem] text-muted">
                              {annotation.type === 'highlight' ? 'Markierung' : annotation.type === 'bookmark' ? 'Lesezeichen' : 'Kommentar'}
                            </span>
                          </div>
                          {isEditing ? (
                            <div className="mt-1.5 space-y-1.5">
                              <Textarea
                                value={editText}
                                onChange={(event) => setEditText(event.target.value)}
                                rows={2}
                                className="min-h-[54px] text-xs"
                                autoFocus
                              />
                              <div className="flex items-center gap-1.5">
                                <Button size="xs" onClick={() => void saveEditedAnnotation(annotation)}>
                                  <Check className="h-3.5 w-3.5" /> Speichern
                                </Button>
                                <Button size="xs" variant="ghost" onClick={() => setEditingId(null)}>
                                  Abbrechen
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground/90">
                              {annotation.type === 'highlight' ? `„${annotation.content}“` : annotation.content}
                            </p>
                          )}
                        </div>
                        {!isEditing ? (
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(annotation.id);
                                setEditText(annotation.content);
                              }}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-foreground"
                              aria-label="Anmerkung bearbeiten"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteAnnotation(annotation.id)}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-danger/10 hover:text-danger"
                              aria-label="Anmerkung löschen"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col p-3">
          <form
            className="flex items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              void runSearch();
            }}
          >
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Im PDF suchen …"
              aria-label="Volltextsuche im PDF"
              className="h-8 text-xs"
            />
            <Button type="submit" size="icon-sm" disabled={searching || !doc} aria-label="Suche starten">
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </Button>
          </form>
          <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
            {searchNote ? <p className="rounded-xl border border-border bg-card2/60 p-3 text-xs leading-relaxed text-muted">{searchNote}</p> : null}
            {searchResults && searchResults.length > 0 ? (
              <>
                <p className="mb-2 text-xs text-muted">
                  {searchResults.reduce((sum, r) => sum + r.count, 0)} Treffer auf {searchResults.length}{' '}
                  {searchResults.length === 1 ? 'Seite' : 'Seiten'}
                </p>
                <ul className="space-y-1.5">
                  {searchResults.map((result) => (
                    <li key={result.page}>
                      <button
                        type="button"
                        onClick={() => goToPage(result.page)}
                        className={cn(
                          'w-full rounded-xl border border-border bg-card2/60 p-2.5 text-left transition-colors hover:border-primary/35 hover:bg-hover/60',
                          result.page === page && 'border-primary/35',
                        )}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-primary">Seite {result.page}</span>
                          <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[0.65rem] font-medium text-primary">
                            {result.count}×
                          </span>
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-muted">{result.snippet}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {!searching && !searchNote && !searchResults ? (
              <p className="p-2 text-xs leading-relaxed text-muted">
                Durchsucht die Textebene aller Seiten. Klicke auf einen Treffer, um direkt zur Seite zu springen.
              </p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className={cn('flex h-full min-h-0 flex-col bg-card', className)}>
      {/* Werkzeugleiste */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-card px-2.5 py-2">
        {onClose ? (
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="PDF-Reader schließen">
            <X className="h-4 w-4" />
          </Button>
        ) : null}
        <div className="flex items-center gap-0.5">
          <Tooltip content="Vorherige Seite">
            <Button variant="ghost" size="icon-sm" onClick={() => goToPage(page - 1)} disabled={page <= 1 || !doc} aria-label="Vorherige Seite">
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </Tooltip>
          <Input
            value={pageInput}
            onChange={(event) => setPageInput(event.target.value.replace(/[^\d]/g, ''))}
            onBlur={submitPageInput}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitPageInput();
            }}
            className="h-8 w-12 px-1 text-center text-xs tabular-nums"
            aria-label="Seitenzahl"
            inputMode="numeric"
          />
          <span className="px-1 text-xs tabular-nums text-muted">/ {numPages || '–'}</span>
          <Tooltip content="Nächste Seite">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => goToPage(page + 1)}
              disabled={!doc || page >= numPages}
              aria-label="Nächste Seite"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </Tooltip>
        </div>

        <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />

        <div className="flex items-center gap-0.5">
          <Tooltip content="Verkleinern">
            <Button variant="ghost" size="icon-sm" onClick={() => zoomBy(-0.15)} disabled={!doc} aria-label="Verkleinern">
              <ZoomOut className="h-4 w-4" />
            </Button>
          </Tooltip>
          <span className="min-w-[46px] text-center text-xs font-medium tabular-nums text-muted" aria-live="polite">
            {Math.round(effectiveScale * 100)} %
          </span>
          <Tooltip content="Vergrößern">
            <Button variant="ghost" size="icon-sm" onClick={() => zoomBy(0.15)} disabled={!doc} aria-label="Vergrößern">
              <ZoomIn className="h-4 w-4" />
            </Button>
          </Tooltip>
          <Tooltip content="An Breite anpassen">
            <Button
              variant={fitMode ? 'subtle' : 'ghost'}
              size="icon-sm"
              onClick={() => setFitMode(true)}
              disabled={!doc}
              aria-label="An Breite anpassen"
              aria-pressed={fitMode}
            >
              <Maximize className="h-3.5 w-3.5" />
            </Button>
          </Tooltip>
        </div>

        <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />

        <div className="flex items-center gap-0.5">
          <Tooltip content={currentBookmark ? 'Lesezeichen entfernen' : 'Lesezeichen für diese Seite'}>
            <Button
              variant={currentBookmark ? 'subtle' : 'ghost'}
              size="icon-sm"
              onClick={() => void handleToggleBookmark()}
              disabled={!doc}
              aria-label={currentBookmark ? 'Lesezeichen entfernen' : 'Lesezeichen setzen'}
              aria-pressed={Boolean(currentBookmark)}
            >
              <Bookmark className={cn('h-4 w-4', currentBookmark && 'fill-current')} />
            </Button>
          </Tooltip>
          <Tooltip content="Kommentar zu dieser Seite">
            <Button variant="ghost" size="icon-sm" onClick={() => handleStartComment()} disabled={!doc} aria-label="Kommentar hinzufügen">
              <MessageSquarePlus className="h-4 w-4" />
            </Button>
          </Tooltip>
          {onCreateNoteFromPage ? (
            <Tooltip content="Notiz zu dieser Seite erstellen">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => onCreateNoteFromPage(page, selectedText)}
                disabled={!doc}
                aria-label="Notiz zu dieser Seite erstellen"
              >
                <FilePlus className="h-4 w-4" />
              </Button>
            </Tooltip>
          ) : null}
          <Tooltip content="Im PDF suchen">
            <Button variant="ghost" size="icon-sm" onClick={() => openSidebar('search')} disabled={!doc} aria-label="Im PDF suchen">
              <Search className="h-4 w-4" />
            </Button>
          </Tooltip>
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          {pageAnnotations.length > 0 ? (
            <span className="hidden rounded-full border border-border bg-card2 px-2 py-0.5 text-[0.65rem] text-muted sm:inline">
              {pageAnnotations.length} {pageAnnotations.length === 1 ? 'Anmerkung' : 'Anmerkungen'} auf Seite {page}
            </span>
          ) : null}
          <Tooltip content="Anmerkungen & Suche ein-/ausblenden">
            <Button
              variant={showSidePanel || overlayVisible ? 'subtle' : 'ghost'}
              size="icon-sm"
              onClick={toggleSidebar}
              aria-label="Anmerkungen und Suche ein- oder ausblenden"
              aria-pressed={showSidePanel || overlayVisible}
            >
              <PanelRight className="h-4 w-4" />
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* Auswahlleiste für markierten Text */}
      {selectedText ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-primary/25 bg-primary/8 px-3 py-2">
          <span className="min-w-0 flex-1 truncate text-xs text-foreground">
            Ausgewählt: <span className="text-muted">„{selectedText.slice(0, 120)}{selectedText.length > 120 ? '…' : ''}“</span>
          </span>
          <Button size="xs" variant="subtle" onClick={() => void handleSaveHighlight()}>
            <Highlighter className="h-3.5 w-3.5" /> Als Markierung speichern
          </Button>
          <Button size="xs" variant="ghost" onClick={() => handleStartComment(selectedText)}>
            <MessageSquare className="h-3.5 w-3.5" /> Als Kommentar
          </Button>
          <Button size="icon-xs" variant="ghost" onClick={clearSelection} aria-label="Textauswahl aufheben">
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : null}

      {/* Arbeitsbereich */}
      <div className="relative flex min-h-0 flex-1">
        <div ref={scrollRef} className="relative min-w-0 flex-1 overflow-auto bg-[#0c0f15]">
          {loadingDoc ? (
            <LoadingState label="PDF wird geladen …" className="h-full min-h-[280px]" />
          ) : loadError ? (
            <div className="p-5">
              <ErrorState
                message={`Das PDF konnte nicht geladen werden. Die Datei ist möglicherweise beschädigt oder wurde verschoben. (${loadError})`}
                onRetry={() => setRetryTick((tick) => tick + 1)}
              />
            </div>
          ) : !doc ? (
            <div className="flex h-full items-center justify-center">
              <EmptyState icon={FilePlus} title="Kein PDF ausgewählt" compact />
            </div>
          ) : (
            <div className="flex min-h-full w-full justify-center p-4 sm:p-5">
              <div
                ref={pageWrapperRef}
                className="relative my-auto shrink-0 overflow-hidden rounded-md bg-white shadow-[0_18px_50px_-12px_rgba(0,0,0,0.65)] ring-1 ring-black/20"
                style={pageSize ? { width: pageSize.width, height: pageSize.height } : undefined}
                onMouseUp={handleSelection}
              >
                <div ref={canvasHostRef} className="absolute inset-0 z-0" aria-hidden="true" />
                <div
                  ref={textLayerRef}
                  className="absolute inset-0 z-10 select-text overflow-hidden"
                  style={{ width: pageSize?.width, height: pageSize?.height }}
                  aria-label="Textebene des PDFs"
                >
                  {textSpans.map((span) => (
                    <span
                      key={span.key}
                      style={{
                        position: 'absolute',
                        left: `${span.left}px`,
                        top: `${span.top}px`,
                        fontSize: `${span.fontSize}px`,
                        lineHeight: 1,
                        whiteSpace: 'pre',
                        color: 'transparent',
                        cursor: 'text',
                        transformOrigin: '0 0',
                      }}
                    >
                      {span.str}
                    </span>
                  ))}
                </div>
                {loadingPage ? (
                  <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/25">
                    <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-foreground shadow-lg">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Seite wird geladen …
                    </span>
                  </div>
                ) : null}
                {pageError ? (
                  <div className="absolute inset-x-3 bottom-3 z-20 rounded-xl border border-danger/30 bg-card/95 p-3 text-xs text-foreground shadow-lg">
                    <p className="font-medium text-danger">Seite konnte nicht dargestellt werden</p>
                    <p className="mt-0.5 text-muted">{pageError}</p>
                    <Button size="xs" variant="secondary" className="mt-2" onClick={() => setRetryTick((tick) => tick + 1)}>
                      <RefreshCw className="h-3 w-3" /> Erneut versuchen
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>

        {showSidePanel ? <aside className="hidden w-[300px] shrink-0 border-l border-border lg:block">{sidebarContent}</aside> : null}
        {overlayVisible ? (
          <aside className="absolute inset-y-0 right-0 z-30 w-[min(310px,100%)] border-l border-border bg-card shadow-2xl">
            {sidebarContent}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
