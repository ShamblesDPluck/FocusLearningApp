import {
  Archive,
  ArchiveRestore,
  BookMarked,
  ChevronRight,
  GraduationCap,
  Layers,
  ListChecks,
  MoreVertical,
  NotebookPen,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ModuleIcon } from './ModuleIcon';
import { priorityLabel, type ModuleRow } from './types';

interface ModuleCardProps {
  module: ModuleRow;
  semesterName?: string;
  onOpen: (module: ModuleRow) => void;
  onEdit: (module: ModuleRow) => void;
  onArchiveToggle: (module: ModuleRow) => void;
  onDelete: (module: ModuleRow) => void;
}

function DifficultyDots({ value, color }: { value: number; color: string }) {
  const level = Math.min(10, Math.max(0, Math.round(value || 0)));
  return (
    <span className="inline-flex items-center gap-[3px]" title={`Schwierigkeit ${level}/10`} aria-label={`Schwierigkeit ${level} von 10`}>
      {Array.from({ length: 10 }, (_, index) => (
        <span
          key={index}
          className="h-1.5 w-1.5 rounded-full transition-colors"
          style={{ backgroundColor: index < level ? color : 'var(--hover)' }}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function ModuleCard({ module, semesterName, onOpen, onEdit, onArchiveToggle, onDelete }: ModuleCardProps) {
  const m = module.stats;
  const archived = Boolean(module.archived);
  const accent = archived ? 'var(--muted)' : module.color || '#818CF8';
  const timePercent = m.targetMinutes > 0 ? Math.min(100, (m.investedMinutes / m.targetMinutes) * 100) : 0;
  const knowledge = Math.min(100, Math.max(0, m.knowledge || 0));
  const highPriority = module.priority >= 4;

  return (
    <Card className={cn('group flex h-full flex-col overflow-hidden transition-colors hover:border-primary/30', archived && 'bg-card/70')}>
      <div className="h-[3px] w-full shrink-0" style={{ backgroundColor: accent }} aria-hidden="true" />

      <button
        type="button"
        onClick={() => onOpen(module)}
        className="flex w-full flex-1 flex-col px-5 pb-3 pt-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]"
        aria-label={`${module.name} – Details öffnen`}
      >
        <div className="flex items-start gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
            style={{
              backgroundColor: archived ? 'var(--card-2)' : `color-mix(in srgb, ${module.color || '#818CF8'} 15%, transparent)`,
              borderColor: archived ? 'var(--border)' : `color-mix(in srgb, ${module.color || '#818CF8'} 32%, transparent)`,
              color: accent,
            }}
          >
            <ModuleIcon name={module.icon} className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <h3 className="line-clamp-2 text-[0.975rem] font-semibold leading-snug tracking-[-0.01em] text-foreground">
                {module.name}
              </h3>
              {archived ? (
                <Badge variant="neutral" className="mt-0.5 shrink-0">
                  Archiviert
                </Badge>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-xs text-muted">
              {semesterName || 'Kein Semester zugeordnet'}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Badge variant="neutral">{module.ects > 0 ? `${module.ects} ECTS` : 'Ohne ECTS'}</Badge>
          <Badge variant={highPriority ? 'default' : 'outline'}>Priorität {priorityLabel(module.priority)}</Badge>
          <span className="inline-flex items-center gap-1.5 text-[0.6875rem] text-muted">
            <DifficultyDots value={module.difficulty} color={accent} />
            <span className="tabular-nums">{module.difficulty}/10</span>
          </span>
        </div>

        <p className="mt-2.5 line-clamp-2 min-h-[2.4rem] text-[0.8125rem] leading-relaxed text-muted">
          {module.description?.trim() || 'Keine Beschreibung hinterlegt.'}
        </p>

        <div className="mt-3.5 space-y-3">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
              <span className="text-muted">Lernzeit</span>
              <span className="truncate font-medium text-foreground tabular-nums">
                {formatMinutes(m.investedMinutes)}
                {m.targetMinutes > 0 ? (
                  <span className="font-normal text-muted"> / {formatMinutes(m.targetMinutes)}</span>
                ) : (
                  <span className="font-normal text-muted"> · kein Ziel</span>
                )}
              </span>
            </div>
            <Progress
              value={timePercent}
              indicatorStyle={{ backgroundColor: accent }}
              aria-label={`Lernzeitfortschritt ${Math.round(timePercent)} Prozent`}
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
              <span className="text-muted">Wissensstand</span>
              <span className="font-medium text-foreground tabular-nums">{knowledge} %</span>
            </div>
            <Progress
              value={knowledge}
              className="h-1.5"
              indicatorStyle={{ backgroundColor: archived ? 'var(--muted)' : 'var(--success)' }}
              aria-label={`Wissensstand ${knowledge} Prozent`}
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-5 gap-1 rounded-xl border border-border/70 bg-card2/60 px-1.5 py-2 text-center">
          <div title={`${m.topicsDone} von ${m.topicCount} Themen erledigt`}>
            <BookMarked className="mx-auto mb-0.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <p className="text-xs font-semibold leading-none text-foreground tabular-nums">
              {m.topicsDone}/{m.topicCount}
            </p>
            <p className="mt-1 text-[0.625rem] leading-none text-muted">Themen</p>
          </div>
          <div title={`${m.tasksDone} von ${m.taskCount} Aufgaben erledigt`}>
            <ListChecks className="mx-auto mb-0.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <p className="text-xs font-semibold leading-none text-foreground tabular-nums">
              {m.tasksDone}/{m.taskCount}
            </p>
            <p className="mt-1 text-[0.625rem] leading-none text-muted">Aufgaben</p>
          </div>
          <div title={`${m.examCount} verknüpfte Prüfungen`}>
            <GraduationCap className="mx-auto mb-0.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <p className="text-xs font-semibold leading-none text-foreground tabular-nums">{m.examCount}</p>
            <p className="mt-1 text-[0.625rem] leading-none text-muted">Prüf.</p>
          </div>
          <div title={`${m.noteCount} verknüpfte Notizen`}>
            <NotebookPen className="mx-auto mb-0.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <p className="text-xs font-semibold leading-none text-foreground tabular-nums">{m.noteCount}</p>
            <p className="mt-1 text-[0.625rem] leading-none text-muted">Notizen</p>
          </div>
          <div title={`${m.cardCount} Karteikarten`}>
            <Layers className="mx-auto mb-0.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <p className="text-xs font-semibold leading-none text-foreground tabular-nums">{m.cardCount}</p>
            <p className="mt-1 text-[0.625rem] leading-none text-muted">Karten</p>
          </div>
        </div>
      </button>

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border/70 px-4 py-2.5">
        <Button variant="ghost" size="sm" onClick={() => onOpen(module)} className="text-xs text-muted hover:text-foreground">
          Details ansehen
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
        <div className="flex items-center gap-1">
          {archived ? (
            <Button variant="secondary" size="xs" onClick={() => onArchiveToggle(module)}>
              <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
              Reaktivieren
            </Button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Aktionen für ${module.name}`}>
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onOpen(module)}>
                <BookMarked className="h-3.5 w-3.5" aria-hidden="true" /> Details öffnen
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onEdit(module)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Bearbeiten
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onArchiveToggle(module)}>
                {archived ? (
                  <>
                    <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" /> Reaktivieren
                  </>
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" /> Archivieren
                  </>
                )}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem danger onSelect={() => onDelete(module)}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Löschen
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </Card>
  );
}
