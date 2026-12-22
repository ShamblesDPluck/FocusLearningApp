export interface ModuleOption {
  id: string;
  name: string;
  color: string;
}

export interface PdfMeta {
  id: string;
  uploadId: string;
  name: string;
  moduleId: string | null;
  numPages: number;
  lastPage: number;
  createdAt?: string;
  updatedAt?: string;
  moduleName?: string | null;
  moduleColor?: string | null;
  uploadUrl?: string;
}

export type AnnotationType = 'note' | 'highlight' | 'bookmark';

export interface PdfAnnotation {
  id: string;
  pdfId: string;
  page: number;
  type: AnnotationType;
  content: string;
  color: string;
  rect: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

export interface NoteFolder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  noteCount: number;
}

export interface Note {
  id: string;
  folderId: string | null;
  title: string;
  content: string;
  tags: string[];
  favorite: boolean;
  moduleId: string | null;
  createdAt: string;
  updatedAt: string;
  folderName?: string | null;
  moduleName?: string | null;
  moduleColor?: string | null;
}

export interface NotesMeta {
  modules: ModuleOption[];
  pdfs: PdfMeta[];
}

export interface WorkspaceState {
  pdfId: string;
  noteId: string;
  page: number;
  zoom: number;
  splitRatio: number;
  showTasks: boolean;
}

export interface TaskLite {
  id: string;
  title: string;
  status: string;
  priority?: string;
  due_date?: string | null;
  module_id?: string | null;
  moduleName?: string | null;
}

export interface TimerSessionLite {
  id: string;
  status: 'running' | 'paused' | 'completed' | 'cancelled';
  phase: 'focus' | 'short_break' | 'long_break' | 'break';
  phaseStartedAt: string | null;
  phaseEndsAt: string | null;
  remainingSeconds: number | null;
  focusSeconds: number;
  awaitingPhaseSwitch?: boolean;
  pendingGap?: unknown | null;
  requiresGapResolution?: boolean;
  owned?: boolean;
  serverNow?: string;
}
