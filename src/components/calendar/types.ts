import type { LucideIcon } from 'lucide-react';

export type CalendarEventType = 'study' | 'break' | 'lecture' | 'private' | 'deadline' | 'free';
export type CalendarRecurrence = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
export type CalendarView = 'day' | 'week' | 'month' | 'semester';
export type DisplayType = 'study' | 'missed' | 'break' | 'lecture' | 'private' | 'deadline' | 'exam' | 'free' | 'session';
export type FilterKey = 'study' | 'session' | 'break' | 'exam' | 'deadline' | 'lecture' | 'private' | 'free';

export interface ModuleOption {
  id: string;
  name: string;
  color: string;
}

export interface CalendarOccurrence {
  id: string;
  occurrenceId: string;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  originalStartAt: string;
  originalEndAt: string;
  allDay: boolean;
  type: CalendarEventType;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  topicId: string | null;
  taskId: string | null;
  examId: string | null;
  sessionId: string | null;
  recurrence: CalendarRecurrence;
  recurrenceUntil: string | null;
  recurrenceConfig: { days?: number[] };
  fixed: boolean;
  completed: boolean;
  source: string;
  color: string;
  planHistoryId: string | null;
  isOccurrence: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VirtualExam {
  id: string;
  title: string;
  name: string;
  startAt: string;
  endAt: string;
  date: string;
  time: string;
  room: string;
  type: 'exam';
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  description: string;
}

export interface VirtualDeadline {
  id: string;
  title: string;
  dueAt: string;
  type: 'deadline';
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  priority: string;
  completed: boolean;
  status: string;
}

export interface VirtualSession {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  focusSeconds: number;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  taskId: string | null;
  taskTitle: string | null;
  mode: string;
}

export interface CalendarData {
  range: { from: string; to: string };
  events: CalendarOccurrence[];
  exams: VirtualExam[];
  deadlines: VirtualDeadline[];
  sessions: VirtualSession[];
  modules: ModuleOption[];
}

export interface SemesterInfo {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  examStart: string | null;
  examEnd: string | null;
  archived: boolean;
  examCount: number;
}

export interface DisplayItem {
  key: string;
  kind: 'event' | 'exam' | 'deadline' | 'session';
  refId: string;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  startMs: number;
  endMs: number;
  allDay: boolean;
  type: DisplayType;
  baseType: CalendarEventType;
  status: 'planned' | 'missed' | 'fulfilled' | 'completed';
  color: string;
  moduleId: string | null;
  moduleName: string | null;
  editable: boolean;
  occurrence?: CalendarOccurrence;
  rawExam?: VirtualExam;
  rawDeadline?: VirtualDeadline;
  rawSession?: VirtualSession;
  source: string;
  fixed: boolean;
  recurrence: CalendarRecurrence;
  completed: boolean;
}

export interface DisplayTypeMeta {
  label: string;
  color: string;
  icon: LucideIcon;
}
