import type { LucideIcon } from 'lucide-react';
import {
  Armchair,
  BookOpen,
  CalendarDays,
  CalendarRange,
  GraduationCap,
  Layers,
  LayoutDashboard,
  ListTodo,
  NotebookPen,
  Repeat2,
  Settings,
  BarChart3,
  Timer,
  Trophy,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  group: string;
  description: string;
  keywords?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard, group: 'Übersicht', description: 'Tagesübersicht, Ziele und Schnellstart', keywords: 'start home übersicht' },
  { path: '/fokus', label: 'Fokus', icon: Timer, group: 'Lernen', description: 'Pomodoro, Countdown, Stoppuhr, Flowtime & Deep Work', keywords: 'timer pomodoro stoppuhr countdown flowtime deep work' },
  { path: '/lernplaner', label: 'Lernplaner', icon: CalendarRange, group: 'Lernen', description: 'Automatische Lernpläne für deine Prüfungen', keywords: 'planung lernplan algorithmus' },
  { path: '/kalender', label: 'Kalender', icon: CalendarDays, group: 'Lernen', description: 'Lernblöcke, Prüfungen, Termine und ICS', keywords: 'termine woche monat' },
  { path: '/aufgaben', label: 'Aufgaben', icon: ListTodo, group: 'Lernen', description: 'Aufgaben, Kanban, Eisenhower und Wiederholungen', keywords: 'todos kanban eisenhower' },
  { path: '/module', label: 'Studienmodule', icon: BookOpen, group: 'Lernen', description: 'Semester, Module, Themen und Lernziele', keywords: 'fächer semester module ects' },
  { path: '/pruefungen', label: 'Prüfungen', icon: GraduationCap, group: 'Lernen', description: 'Prüfungsübersicht, Risiko und Probeklausuren', keywords: 'examen klausur probeklausur' },
  { path: '/statistiken', label: 'Statistiken', icon: BarChart3, group: 'Analyse', description: 'Diagramme, Heatmaps, Vergleiche und Berichte', keywords: 'auswertung charts analyse journal' },
  { path: '/karteikarten', label: 'Karteikarten', icon: Layers, group: 'Werkzeuge', description: 'Karteikarten mit FSRS, KaTeX und Cloze', keywords: 'flashcards anki lernen karten' },
  { path: '/notizen', label: 'Notizen', icon: NotebookPen, group: 'Werkzeuge', description: 'Markdown-Notizen, PDF-Reader und Lernarbeitsplatz', keywords: 'notes pdf markdown arbeitsplatz' },
  { path: '/gewohnheiten', label: 'Gewohnheiten', icon: Repeat2, group: 'Motivation', description: 'Gewohnheiten, Ziele, Serien und Urlaubsmodus', keywords: 'habits tracker ziele' },
  { path: '/erfolge', label: 'Erfolge', icon: Trophy, group: 'Motivation', description: 'Profil, Level, Erfahrungspunkte und Achievements', keywords: 'achievements xp level profil' },
  { path: '/lernzimmer', label: 'Lernzimmer', icon: Armchair, group: 'Motivation', description: 'Dein virtuelles Lernzimmer und Shop', keywords: 'raum shop deko inventar' },
  { path: '/einstellungen', label: 'Einstellungen', icon: Settings, group: 'System', description: 'Darstellung, Timer, Backups, Datenschutz und mehr', keywords: 'settings konfiguration backup' },
];

export const NAV_GROUPS = ['Übersicht', 'Lernen', 'Analyse', 'Werkzeuge', 'Motivation', 'System'];

export function findNavItem(pathname: string): NavItem | undefined {
  if (pathname === '/') return NAV_ITEMS[0];
  return NAV_ITEMS.find((item) => pathname === item.path || pathname.startsWith(`${item.path}/`));
}

export function pageTitleFor(pathname: string): string {
  return findNavItem(pathname)?.label ?? 'FocusFlow';
}

export function resolveAssetUrl(value: string): string {
  if (!value) return '';
  if (value.startsWith('data:') || value.startsWith('blob:') || value.startsWith('/api/') || /^https?:\/\//.test(value)) return value;
  return `/api/files/${value}/raw`;
}
