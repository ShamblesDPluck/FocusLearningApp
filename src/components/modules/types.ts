export interface Semester {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  exam_start: string | null;
  exam_end: string | null;
  archived: number;
  created_at: string;
  updated_at: string;
  moduleCount?: number;
  activeModuleCount?: number;
}

export interface ModuleStats {
  investedMinutes: number;
  sessionsCount: number;
  topicCount: number;
  topicsDone: number;
  taskCount: number;
  tasksDone: number;
  examCount: number;
  noteCount: number;
  cardCount: number;
  knowledge: number;
  targetMinutes: number;
}

export interface ModuleRow {
  id: string;
  semester_id: string | null;
  name: string;
  color: string;
  icon: string;
  description: string;
  ects: number;
  difficulty: number;
  priority: number;
  target_minutes: number;
  knowledge: number;
  archived: number;
  created_at: string;
  updated_at: string;
  stats: ModuleStats;
}

export interface Topic {
  id: string;
  module_id: string;
  exam_id: string | null;
  name: string;
  difficulty: number;
  estimated_minutes: number;
  knowledge: number;
  status: 'offen' | 'lernen' | 'wiederholen' | 'erledigt';
  last_reviewed_at: string | null;
  next_review_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RelatedExam {
  id: string;
  name: string;
  date: string;
  time: string;
  priority: number;
  knowledge: number;
}

export interface RelatedTask {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  priority: string;
}

export interface RelatedNote {
  id: string;
  title: string;
  updated_at: string;
  favorite: number;
}

export interface RelatedDeck {
  id: string;
  name: string;
  color: string;
  card_count: number;
}

export interface ModuleDetail {
  module: ModuleRow;
  topics: Topic[];
  exams: RelatedExam[];
  tasks: RelatedTask[];
  notes: RelatedNote[];
  decks: RelatedDeck[];
}

export interface TemplateTopic {
  name: string;
  difficulty: number;
  estimatedMinutes: number;
}

export interface ModuleTemplate {
  id: string;
  name: string;
  color: string;
  icon: string;
  description: string;
  ects: number;
  difficulty: number;
  priority: number;
  targetMinutes: number;
  topics: TemplateTopic[];
}

export interface ModulesResponse {
  modules: ModuleRow[];
  semesters: Semester[];
  activeSemesterId: string | null;
}

export interface ImportTemplatesResponse {
  imported: number;
  skipped: number;
  semesterId: string;
  modules: ModuleRow[];
}

export const MODULE_COLORS = [
  '#818CF8',
  '#A78BFA',
  '#C084FC',
  '#F472B6',
  '#FB7185',
  '#FB923C',
  '#FBBF24',
  '#A3E635',
  '#34D399',
  '#2DD4BF',
  '#38BDF8',
  '#60A5FA',
];

export const MODULE_ICON_KEYS = [
  'BookOpen',
  'Sigma',
  'Calculator',
  'Cpu',
  'Code2',
  'Terminal',
  'Binary',
  'Network',
  'Database',
  'Server',
  'Blocks',
  'Globe',
  'Shapes',
  'ClipboardList',
  'BrainCircuit',
  'Bot',
  'Palette',
  'Atom',
  'FlaskConical',
  'Shield',
  'Lightbulb',
  'Rocket',
  'Languages',
  'GraduationCap',
];

export const PRIORITY_LABELS: Record<number, string> = {
  1: 'Niedrig',
  2: 'Eher niedrig',
  3: 'Mittel',
  4: 'Hoch',
  5: 'Sehr hoch',
};

export const TOPIC_STATUS_LABELS: Record<Topic['status'], string> = {
  offen: 'Offen',
  lernen: 'Lernen',
  wiederholen: 'Wiederholen',
  erledigt: 'Erledigt',
};

export function priorityLabel(value: number): string {
  return PRIORITY_LABELS[Math.min(5, Math.max(1, Math.round(value || 3)))] ?? 'Mittel';
}

export function semesterLabel(semester: Semester | null | undefined): string {
  if (!semester) return '';
  return semester.archived ? `${semester.name} (Archiv)` : semester.name;
}
