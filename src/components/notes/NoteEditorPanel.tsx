import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bold,
  CheckCircle2,
  Clock,
  Code,
  Columns2,
  Eye,
  Heading2,
  Image as ImageIcon,
  Italic,
  List,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Save,
  Sigma,
  Star,
  Table,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label, Select, Textarea } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Segmented } from '@/components/ui/segmented';
import { Tooltip } from '@/components/ui/tooltip';
import { api, extractErrorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { toast } from '@/stores/toast';
import { MarkdownView } from './MarkdownView';
import type { SaveStatus } from './useNoteController';
import type { ModuleOption, Note, NoteFolder } from './types';

type EditorMode = 'edit' | 'preview' | 'split';

export interface NoteEditorPanelProps {
  draft: Note;
  status: SaveStatus;
  modules: ModuleOption[];
  folders: NoteFolder[];
  onChange: (patch: Partial<Note>) => void;
  onFlush?: () => void | Promise<void>;
  onDelete: (note: Note) => void | Promise<void>;
  onNew?: () => void;
  onBack?: () => void;
  compact?: boolean;
  className?: string;
}

const STATUS_INFO: Record<SaveStatus, { label: string; className: string }> = {
  saved: { label: 'Gespeichert', className: 'text-success' },
  pending: { label: 'Wird gespeichert …', className: 'text-muted' },
  saving: { label: 'Speichert …', className: 'text-primary' },
  error: { label: 'Speicherfehler', className: 'text-danger' },
};

export function NoteEditorPanel({
  draft,
  status,
  modules,
  folders,
  onChange,
  onFlush,
  onDelete,
  onNew,
  onBack,
  compact = false,
  className,
}: NoteEditorPanelProps) {
  const [mode, setMode] = useState<EditorMode>('split');
  const [tagInput, setTagInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const content = draft.content;

  const wrapSelection = (before: string, after: string, placeholder: string) => {
    if (mode === 'preview') setMode('edit');
    const ta = textareaRef.current;
    const start = ta?.selectionStart ?? content.length;
    const end = ta?.selectionEnd ?? start;
    const hasSelection = end > start;
    const selected = hasSelection ? content.slice(start, end) : placeholder;
    const next = `${content.slice(0, start)}${before}${selected}${after}${content.slice(end)}`;
    onChange({ content: next });
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const selStart = start + before.length;
      if (hasSelection || placeholder) {
        el.setSelectionRange(selStart, selStart + selected.length);
      } else {
        const cursor = start + before.length + after.length;
        el.setSelectionRange(cursor, cursor);
      }
    });
  };

  const insertBlock = (text: string) => {
    if (mode === 'preview') setMode('edit');
    const ta = textareaRef.current;
    const start = ta?.selectionStart ?? content.length;
    const end = ta?.selectionEnd ?? start;
    const needsLeadingBreak = start > 0 && content[start - 1] !== '\n';
    const prefix = needsLeadingBreak ? '\n' : '';
    const insertion = `${prefix}${text}`;
    const next = `${content.slice(0, start)}${insertion}${content.slice(end)}`;
    onChange({ content: next });
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const pos = start + insertion.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const prefixLine = (prefix: string) => {
    if (mode === 'preview') setMode('edit');
    const ta = textareaRef.current;
    const start = ta?.selectionStart ?? content.length;
    const end = ta?.selectionEnd ?? start;
    const lineStart = content.lastIndexOf('\n', start - 1) + 1;
    const next = `${content.slice(0, lineStart)}${prefix}${content.slice(lineStart)}`;
    onChange({ content: next });
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const pos = start + prefix.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const addTag = (raw?: string) => {
    const value = (raw ?? tagInput).trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!value) return;
    if (!draft.tags.some((t) => t.toLowerCase() === value.toLowerCase())) {
      onChange({ tags: [...draft.tags, value] });
    }
    setTagInput('');
  };

  const removeTag = (tag: string) => onChange({ tags: draft.tags.filter((t) => t !== tag) });

  const handleImageUpload = async (file: File | null | undefined) => {
    if (!file) return;
    setUploadingImage(true);
    try {
      const res = await api.upload<{ file: { id: string; url: string; originalName: string } }>(
        '/files/upload?kind=image',
        file,
      );
      const alt = file.name.replace(/\.[^.]+$/, '').replace(/[\])[\\]/g, '') || 'Bild';
      const url = res.file.url || `/api/files/${res.file.id}/raw`;
      wrapSelection(`![${alt}](`, `${url})`, '');
      toast.success('Bild eingefügt');
    } catch (error) {
      toast.error('Bild-Upload fehlgeschlagen', extractErrorMessage(error));
    } finally {
      setUploadingImage(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void onFlush?.();
    }
  };

  const statusInfo = STATUS_INFO[status];

  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)} onKeyDown={handleKeyDown}>
      {/* Kopf: Titel & Aktionen */}
      <div className="flex items-start gap-2 border-b border-border px-4 pb-3 pt-3.5 sm:px-5">
        {onBack ? (
          <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Zurück zur Notizliste" className="mt-0.5 shrink-0 lg:hidden">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        ) : null}
        <input
          value={draft.title}
          onChange={(event) => onChange({ title: event.target.value })}
          onBlur={() => {
            if (!draft.title.trim()) onChange({ title: 'Unbenannte Notiz' });
            void onFlush?.();
          }}
          placeholder="Unbenannte Notiz"
          aria-label="Notiztitel"
          className="min-w-0 flex-1 bg-transparent pt-0.5 text-[1.18rem] font-semibold tracking-[-0.015em] text-foreground outline-none placeholder:text-muted/55"
        />
        <div className="flex shrink-0 items-center gap-1">
          <Tooltip content={draft.favorite ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen'}>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onChange({ favorite: !draft.favorite })}
              aria-label={draft.favorite ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen'}
              aria-pressed={draft.favorite}
            >
              <Star className={cn('h-4 w-4', draft.favorite ? 'fill-warning text-warning' : 'text-muted')} />
            </Button>
          </Tooltip>
          {onNew ? (
            <Tooltip content="Neue Notiz">
              <Button variant="ghost" size="icon-sm" onClick={onNew} aria-label="Neue Notiz">
                <Plus className="h-4 w-4" />
              </Button>
            </Tooltip>
          ) : null}
          <Tooltip content="Notiz löschen">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setConfirmDelete(true)}
              aria-label="Notiz löschen"
              className="text-muted hover:bg-danger/10 hover:text-danger"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* Metadaten */}
      <div className="flex flex-wrap items-end gap-x-3 gap-y-2 border-b border-border px-4 py-2.5 sm:px-5">
        {!compact ? (
          <div className="w-[150px]">
            <Label htmlFor="note-folder-select">Ordner</Label>
            <Select
              id="note-folder-select"
              value={draft.folderId ?? ''}
              onChange={(event) => onChange({ folderId: event.target.value || null })}
              className="h-8 text-xs"
            >
              <option value="">Kein Ordner</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        <div className="w-[170px]">
          <Label htmlFor="note-module-select">Studienfach</Label>
          <Select
            id="note-module-select"
            value={draft.moduleId ?? ''}
            onChange={(event) => onChange({ moduleId: event.target.value || null })}
            className="h-8 text-xs"
          >
            <option value="">Kein Fach</option>
            {modules.map((mod) => (
              <option key={mod.id} value={mod.id}>
                {mod.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-[180px] flex-1">
          <Label htmlFor="note-tags-input">Tags</Label>
          <div className="flex min-h-8 flex-wrap items-center gap-1 rounded-xl border border-border bg-card2 px-2 py-1 focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-[var(--ring)]">
            {draft.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[0.6875rem] font-medium text-primary"
              >
                {tag}
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  className="rounded-full text-primary/75 hover:text-foreground"
                  aria-label={`Tag ${tag} entfernen`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <input
              id="note-tags-input"
              value={tagInput}
              onChange={(event) => setTagInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ',') {
                  event.preventDefault();
                  addTag();
                } else if (event.key === 'Backspace' && !tagInput && draft.tags.length > 0) {
                  removeTag(draft.tags[draft.tags.length - 1]);
                }
              }}
              onBlur={() => addTag()}
              placeholder={draft.tags.length === 0 ? 'Tag hinzufügen …' : ''}
              className="h-5 min-w-[80px] flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted/60"
            />
          </div>
        </div>
        <div className="ml-auto flex flex-col items-end gap-1 pb-0.5 text-[0.6875rem]">
          <span className={cn('inline-flex items-center gap-1.5 font-medium', statusInfo.className)} aria-live="polite">
            {status === 'saving' ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
            {status === 'saved' ? <CheckCircle2 className="h-3 w-3" /> : null}
            {status === 'pending' ? <Clock className="h-3 w-3" /> : null}
            {status === 'error' ? <AlertCircle className="h-3 w-3" /> : null}
            {statusInfo.label}
          </span>
          <span className="text-muted">Geändert {formatDateTime(draft.updatedAt)}</span>
        </div>
      </div>

      {/* Ansicht & Formatierungsleiste */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-0.5">
          {mode !== 'preview' ? (
            <>
              <ToolbarButton title="Überschrift (H2)" onClick={() => prefixLine('## ')}>
                <Heading2 className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton title="Fett (Strg+B)" onClick={() => wrapSelection('**', '**', 'Fett')}>
                <Bold className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton title="Kursiv" onClick={() => wrapSelection('*', '*', 'Kursiv')}>
                <Italic className="h-4 w-4" />
              </ToolbarButton>
              <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
              <ToolbarButton title="Aufzählung" onClick={() => prefixLine('- ')}>
                <List className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton title="Checkliste" onClick={() => prefixLine('- [ ] ')}>
                <ListChecks className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton title="Tabelle einfügen" onClick={() => insertBlock('\n| Spalte A | Spalte B |\n| --- | --- |\n| Wert 1 | Wert 2 |\n')}>
                <Table className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton title="Codeblock" onClick={() => insertBlock('\n```ts\n// Code hier\n```\n')}>
                <Code className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton title="Formel (KaTeX)" onClick={() => wrapSelection('$', '$', 'x^2 + y^2 = z^2')}>
                <Sigma className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                title={uploadingImage ? 'Bild wird hochgeladen …' : 'Bild einfügen'}
                onClick={() => imageInputRef.current?.click()}
                disabled={uploadingImage}
              >
                {uploadingImage ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
              </ToolbarButton>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(event) => void handleImageUpload(event.target.files?.[0])}
              />
            </>
          ) : null}
          {onFlush ? (
            <ToolbarButton title="Jetzt speichern (Strg+S)" onClick={() => void onFlush()} className="ml-1">
              <Save className="h-4 w-4" />
            </ToolbarButton>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Segmented<EditorMode>
            size="sm"
            ariaLabel="Editoransicht"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'edit', label: 'Bearbeiten', icon: Pencil },
              { value: 'preview', label: 'Vorschau', icon: Eye },
              { value: 'split', label: 'Geteilt', icon: Columns2 },
            ]}
          />
        </div>
      </div>

      {/* Editor / Vorschau */}
      <div className="min-h-0 flex-1">
        {mode === 'edit' ? (
          <Textarea
            ref={textareaRef}
            value={content}
            onChange={(event) => onChange({ content: event.target.value })}
            placeholder="Schreibe hier in Markdown … Überschriften, Listen, Checklisten, Tabellen, Codeblöcke und Formeln mit $…$ werden unterstützt."
            aria-label="Notizinhalt (Markdown)"
            spellCheck
            className="h-full min-h-[320px] w-full resize-none rounded-none border-0 bg-transparent px-5 py-4 font-mono text-[0.84rem] leading-relaxed focus:border-0 focus:ring-0"
          />
        ) : mode === 'preview' ? (
          <div className="h-full overflow-y-auto px-5 py-4 sm:px-6">
            <MarkdownView content={content} emptyText="Diese Notiz hat noch keinen Inhalt. Wechsle zu „Bearbeiten“, um zu schreiben." />
          </div>
        ) : (
          <div className="grid h-full min-h-0 grid-rows-2 md:grid-cols-2 md:grid-rows-1">
            <div className="min-h-0 overflow-hidden border-b border-border md:border-b-0 md:border-r">
              <Textarea
                ref={textareaRef}
                value={content}
                onChange={(event) => onChange({ content: event.target.value })}
                placeholder="Markdown schreiben …"
                aria-label="Notizinhalt (Markdown)"
                spellCheck
                className="h-full min-h-[160px] w-full resize-none rounded-none border-0 bg-transparent px-5 py-4 font-mono text-[0.82rem] leading-relaxed focus:border-0 focus:ring-0"
              />
            </div>
            <div className="min-h-0 overflow-y-auto px-5 py-4">
              <MarkdownView content={content} emptyText="Die Vorschau erscheint hier, sobald du schreibst." />
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Notiz löschen?"
        description={`„${draft.title || 'Unbenannte Notiz'}“ wird dauerhaft gelöscht. Dies kann nicht rückgängig gemacht werden.`}
        confirmLabel="Endgültig löschen"
        danger
        onConfirm={() => onDelete(draft)}
      />
    </div>
  );
}

function ToolbarButton({
  title,
  onClick,
  disabled,
  className,
  children,
}: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip content={title}>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cn(
          'flex h-7.5 w-7.5 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-45',
          className,
        )}
        aria-label={title}
      >
        {children}
      </button>
    </Tooltip>
  );
}

