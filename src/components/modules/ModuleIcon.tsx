import {
  Atom,
  Binary,
  Blocks,
  BookOpen,
  Bot,
  BrainCircuit,
  Calculator,
  ClipboardList,
  Code2,
  Cpu,
  Database,
  FlaskConical,
  Globe,
  GraduationCap,
  Languages,
  Lightbulb,
  Network,
  Palette,
  Rocket,
  Server,
  Shapes,
  Shield,
  Sigma,
  Terminal,
  type LucideIcon,
} from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  Atom,
  Binary,
  Blocks,
  BookOpen,
  Bot,
  BrainCircuit,
  Calculator,
  ClipboardList,
  Code2,
  Cpu,
  Database,
  FlaskConical,
  Globe,
  GraduationCap,
  Languages,
  Lightbulb,
  Network,
  Palette,
  Rocket,
  Server,
  Shapes,
  Shield,
  Sigma,
  Terminal,
};

export function moduleIconFor(name: string): LucideIcon {
  return ICON_MAP[name] ?? BookOpen;
}

export function ModuleIcon({ name, className }: { name: string; className?: string }) {
  const Icon = moduleIconFor(name);
  return <Icon className={className} aria-hidden="true" />;
}
