import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  BarChart3,
  Bot,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Flame,
  GraduationCap,
  History,
  Hourglass,
  Lamp,
  LayoutDashboard,
  ListTodo,
  PieChart,
  Play,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { WidgetId, WidgetLayout, WidgetSize } from './types';

export interface WidgetDefinition {
  id: WidgetId;
  title: string;
  description: string;
  icon: LucideIcon;
  defaultSize: WidgetSize;
}

export const WIDGET_DEFS: WidgetDefinition[] = [
  { id: 'today', title: 'Heutige Lernzeit', description: 'Deine tatsächliche Fokuszeit seit Mitternacht.', icon: Clock3, defaultSize: 'sm' },
  { id: 'yesterday', title: 'Gestrige Lernzeit', description: 'Deine Fokuszeit am vorherigen Tag.', icon: History, defaultSize: 'sm' },
  { id: 'week', title: 'Lernzeit dieser Woche', description: 'Fokuszeit seit Wochenbeginn.', icon: CalendarDays, defaultSize: 'sm' },
  { id: 'month', title: 'Lernzeit dieses Monats', description: 'Fokuszeit seit Monatsbeginn.', icon: TrendingUp, defaultSize: 'sm' },
  { id: 'total', title: 'Gesamte Lernzeit', description: 'Alle abgeschlossenen Fokussitzungen zusammen.', icon: Hourglass, defaultSize: 'sm' },
  { id: 'dailyGoal', title: 'Tagesziel', description: 'Fortschritt zu deinem täglichen Lernziel.', icon: Target, defaultSize: 'md' },
  { id: 'weeklyGoal', title: 'Wochenziel', description: 'Fortschritt zu deinem wöchentlichen Lernziel.', icon: CalendarDays, defaultSize: 'md' },
  { id: 'streak', title: 'Lern-Streak', description: 'Deine aktuelle und längste Lernserie.', icon: Flame, defaultSize: 'sm' },
  { id: 'level', title: 'Aktuelles Level & XP', description: 'Erfahrungspunkte, Level und Fokusmünzen.', icon: Sparkles, defaultSize: 'md' },
  { id: 'nextExam', title: 'Nächste Prüfung', description: 'Termin, Fach und Raum deiner nächsten Prüfung.', icon: GraduationCap, defaultSize: 'md' },
  { id: 'countdown', title: 'Countdown bis zur Prüfung', description: 'Verbleibende Tage bis zum nächsten Prüfungstermin.', icon: Timer, defaultSize: 'sm' },
  { id: 'todayTasks', title: 'Heutige Aufgaben', description: 'Aufgaben, die heute fällig sind.', icon: ListTodo, defaultSize: 'md' },
  { id: 'overdueTasks', title: 'Überfällige Aufgaben', description: 'Aufgaben, die deine Aufmerksamkeit brauchen.', icon: AlertTriangle, defaultSize: 'md' },
  { id: 'recentSessions', title: 'Letzte Lernsitzungen', description: 'Deine zuletzt abgeschlossenen Fokusblöcke.', icon: History, defaultSize: 'md' },
  { id: 'last7Days', title: 'Lernzeit der letzten sieben Tage', description: 'Tagesverlauf mit deinem Tagesziel als Referenz.', icon: BarChart3, defaultSize: 'lg' },
  { id: 'moduleDistribution', title: 'Lernzeit nach Studienfach', description: 'Verteilung deiner Lernzeit der letzten 30 Tage.', icon: PieChart, defaultSize: 'md' },
  { id: 'records', title: 'Persönliche Rekorde', description: 'Deine stärksten Lernmomente aus echten Daten.', icon: Trophy, defaultSize: 'md' },
  { id: 'recommended', title: 'Empfohlene nächste Lernaufgabe', description: 'Der sinnvollste nächste Schritt aus deinen Daten.', icon: Lamp, defaultSize: 'md' },
  { id: 'quickStart', title: 'Schnellstart des Timers', description: 'Starte direkt mit einem bewährten Fokusformat.', icon: Play, defaultSize: 'md' },
  { id: 'assistant', title: 'Lernassistent', description: 'Regelbasierte Hinweise zu Prüfungen, Zielen und Wiederholungen.', icon: Bot, defaultSize: 'lg' },
];

export const WIDGET_IDS = WIDGET_DEFS.map((definition) => definition.id);

export const WIDGET_BY_ID = new Map(WIDGET_DEFS.map((definition) => [definition.id, definition]));

export const DEFAULT_LAYOUT: WidgetLayout[] = WIDGET_DEFS.map((definition) => ({
  id: definition.id,
  visible: true,
  size: definition.defaultSize,
}));

export const WIDGET_SIZE_LABELS: Record<WidgetSize, string> = {
  sm: 'Klein',
  md: 'Mittel',
  lg: 'Groß',
};

export function resolveWidgetLayout(
  saved: Array<{ id: string; visible?: boolean; size?: string }> | undefined | null,
): WidgetLayout[] {
  const known = new Set<WidgetId>(WIDGET_IDS);
  const seen = new Set<WidgetId>();
  const result: WidgetLayout[] = [];
  for (const item of saved ?? []) {
    if (!item) continue;
    const id = item.id as WidgetId;
    if (!known.has(id) || seen.has(id)) continue;
    const definition = WIDGET_BY_ID.get(id);
    const size: WidgetSize = item.size === 'sm' || item.size === 'md' || item.size === 'lg' ? (item.size as WidgetSize) : definition?.defaultSize ?? 'md';
    result.push({ id, visible: item.visible !== false, size });
    seen.add(id);
  }
  for (const definition of WIDGET_DEFS) {
    if (!seen.has(definition.id)) {
      result.push({ id: definition.id, visible: true, size: definition.defaultSize });
    }
  }
  return result;
}

export const WIDGET_GRID_CLASS: Record<WidgetSize, string> = {
  sm: 'lg:col-span-1 xl:col-span-1',
  md: 'lg:col-span-1 xl:col-span-2',
  lg: 'lg:col-span-2 xl:col-span-3',
};

export const ADVICE_ICON_MAP: Record<string, LucideIcon> = {
  GraduationCap,
  Target,
  Flame,
  Sparkles,
  AlertTriangle,
  Layers: PieChart,
  RefreshCw: History,
  CalendarRange: CalendarDays,
  CheckCircle2,
  BookOpen: LayoutDashboard,
  Timer,
  ListTodo,
  Bot,
};
