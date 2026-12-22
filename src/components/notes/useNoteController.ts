import { useCallback, useEffect, useRef, useState } from 'react';
import { api, extractErrorMessage } from '@/lib/api';
import { toast } from '@/stores/toast';
import type { Note } from './types';

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error';

export function cloneNote(note: Note): Note {
  return { ...note, tags: [...note.tags] };
}

function serializeNote(note: Note): string {
  return JSON.stringify({
    title: note.title,
    content: note.content,
    folderId: note.folderId,
    moduleId: note.moduleId,
    tags: note.tags,
    favorite: note.favorite,
  });
}

function notePayload(note: Note) {
  return {
    title: note.title,
    content: note.content,
    folderId: note.folderId,
    moduleId: note.moduleId,
    tags: note.tags,
    favorite: note.favorite,
  };
}

interface PersistOptions {
  force?: boolean;
  silent?: boolean;
}

/**
 * Verwaltet den bearbeiteten Notizentwurf inklusive verzögertem Autospeichern,
 * sofortigem Speichern vor einem Notizwechsel und Rettung beim Unmount.
 */
export function useNoteController(
  setNotes: React.Dispatch<React.SetStateAction<Note[]>>,
  autosaveDelay = 700,
) {
  const [draft, setDraft] = useState<Note | null>(null);
  const [status, setStatus] = useState<SaveStatus>('saved');
  const draftRef = useRef<Note | null>(null);
  const savedRef = useRef<Map<string, string>>(new Map());
  const timerRef = useRef<number | null>(null);
  const savingRef = useRef<Set<string>>(new Set());
  const persistRef = useRef<(note: Note, opts?: PersistOptions) => Promise<void>>(async () => {});

  const setDraftBoth = useCallback((note: Note | null) => {
    draftRef.current = note;
    setDraft(note);
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const persist = useCallback(
    async (note: Note, opts: PersistOptions = {}) => {
      const payload = cloneNote(note);
      const json = serializeNote(payload);
      if (!opts.force && savedRef.current.get(payload.id) === json) return;
      if (savingRef.current.has(payload.id)) {
        // Es läuft bereits eine Speicherung für diese Notiz: danach erneut versuchen.
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          const current = draftRef.current?.id === payload.id ? draftRef.current : payload;
          void persistRef.current(current, opts);
        }, 140);
        return;
      }
      savingRef.current.add(payload.id);
      if (!opts.silent && draftRef.current?.id === payload.id) setStatus('saving');
      try {
        const res = await api.patch<{ note: Note }>(`/notes/${payload.id}`, notePayload(payload));
        savedRef.current.set(payload.id, json);
        setNotes((prev) => prev.map((n) => (n.id === payload.id ? res.note : n)));
        if (draftRef.current?.id === payload.id) {
          const currentJson = serializeNote(draftRef.current);
          if (currentJson === json) {
            setStatus('saved');
            clearTimer();
          } else {
            setStatus('pending');
          }
        }
      } catch (error) {
        if (!opts.silent) {
          if (draftRef.current?.id === payload.id) setStatus('error');
          toast.error('Notiz konnte nicht gespeichert werden', extractErrorMessage(error));
        }
      } finally {
        savingRef.current.delete(payload.id);
      }
    },
    [clearTimer, setNotes],
  );

  persistRef.current = persist;

  const scheduleSave = useCallback(
    (note: Note) => {
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        const current = draftRef.current?.id === note.id ? draftRef.current : note;
        void persistRef.current(current);
      }, autosaveDelay);
    },
    [autosaveDelay, clearTimer],
  );

  const updateDraft = useCallback(
    (patch: Partial<Note>) => {
      const current = draftRef.current;
      if (!current) return;
      const next = cloneNote({ ...current, ...patch, updatedAt: new Date().toISOString() });
      setDraftBoth(next);
      setStatus('pending');
      scheduleSave(next);
    },
    [scheduleSave, setDraftBoth],
  );

  const selectNote = useCallback(
    (note: Note | null) => {
      const prev = draftRef.current;
      if (prev && serializeNote(prev) !== savedRef.current.get(prev.id)) {
        clearTimer();
        void persistRef.current(prev, { force: true, silent: true });
      }
      if (!note) {
        clearTimer();
        setDraftBoth(null);
        setStatus('saved');
        return;
      }
      const current = draftRef.current;
      if (current && current.id === note.id) {
        // Gleiche Notiz: schwebende Änderungen nicht überschreiben.
        if (serializeNote(current) === savedRef.current.get(note.id)) {
          const fresh = cloneNote(note);
          savedRef.current.set(note.id, serializeNote(fresh));
          setDraftBoth(fresh);
        }
        return;
      }
      clearTimer();
      const fresh = cloneNote(note);
      savedRef.current.set(note.id, serializeNote(fresh));
      setDraftBoth(fresh);
      setStatus('saved');
    },
    [clearTimer, setDraftBoth],
  );

  const flushSave = useCallback(async (silent = false) => {
    clearTimer();
    const current = draftRef.current;
    if (!current) return;
    if (savedRef.current.get(current.id) === serializeNote(current)) return;
    await persistRef.current(current, { force: true, silent });
  }, [clearTimer]);

  const forget = useCallback(
    (id: string) => {
      savedRef.current.delete(id);
      if (draftRef.current?.id === id) {
        clearTimer();
        setDraftBoth(null);
        setStatus('saved');
      }
    },
    [clearTimer, setDraftBoth],
  );

  // Beim Verlassen der Ansicht (z. B. Tabwechsel) ungespeicherte Änderungen sichern.
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      const current = draftRef.current;
      if (current && savedRef.current.get(current.id) !== serializeNote(current)) {
        void api.patch(`/notes/${current.id}`, notePayload(current)).catch(() => {});
      }
    };
  }, []);

  return { draft, status, selectNote, updateDraft, flushSave, forget };
}
