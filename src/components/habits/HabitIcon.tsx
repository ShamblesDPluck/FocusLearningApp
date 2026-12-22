import {
  BookOpen,
  Brain,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Code,
  Coffee,
  Droplets,
  Dumbbell,
  FileText,
  Flame,
  GraduationCap,
  Heart,
  Layers,
  ListTodo,
  Moon,
  NotebookPen,
  Repeat2,
  Sparkles,
  Sun,
  Target,
  Timer,
  type LucideIcon,
} from 'lucide-react';

export const HABIT_ICONS: Record<string, LucideIcon> = {
  Target,
  Clock,
  CheckSquare,
  Layers,
  CalendarDays,
  NotebookPen,
  ClipboardCheck,
  BookOpen,
  ListTodo,
  GraduationCap,
  Brain,
  Repeat2,
  Dumbbell,
  Droplets,
  Moon,
  Sun,
  Heart,
  Sparkles,
  Timer,
  FileText,
  Code,
  Coffee,
  Flame,
  CheckCircle2,
};

export const HABIT_ICON_NAMES = Object.keys(HABIT_ICONS);

export function HabitIcon({ name, className }: { name: string; className?: string }) {
  const Icon = HABIT_ICONS[name] ?? Target;
  return <Icon className={className} aria-hidden="true" />;
}
