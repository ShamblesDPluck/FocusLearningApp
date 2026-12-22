import {
  Archive,
  ArchiveRestore,
  CalendarDays,
  CalendarRange,
  FolderKanban,
  GraduationCap,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { formatDate, formatMinutes, formatNumber, parseDateKey } from '@/lib/format';
import type { Semester } from './types';

export interface SemesterSummaryData {
  title: string;
  subtitle: string;
  semester: Semester | null;
  moduleCount: number;
  archivedCount: number;
  ects: number;
  investedMinutes: number;
  targetMinutes: number;
  knowledgeAvg: number | null;
}

interface SemesterSummaryProps {
  summary: SemesterSummaryData;
  busy?: boolean;
  onEdit?: () => void;
  onArchiveToggle?: () => void;
  onDelete?: () => void;
}

function semesterTimeInfo(semester: Semester): { percent: number; label: string } {
  const start = parseDateKey(semester.start_date).getTime();
  const end = parseDateKey(semester.end_date).getTime() + 86400000 - 1;
  const now = Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return { percent: 0, label: 'Zeitraum nicht verfügbar' };
  if (now < start) return { percent: 0, label: 'Noch nicht begonnen' };
  if (now > end) return { percent: 100, label: 'Abgeschlossen' };
  const percent = Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
  const daysLeft = Math.max(0, Math.ceil((end - now) / 86400000));
  return { percent, label: `noch ${daysLeft} ${daysLeft === 1 ? 'Tag' : 'Tage'}` };
}

function formatDateRange(start: string, end: string): string {
  return `${formatDate(start, { day: '2-digit', month: '2-digit', year: 'numeric' })} – ${formatDate(end, { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
}

export function SemesterSummary({ summary, busy = false, onEdit, onArchiveToggle, onDelete }: SemesterSummaryProps) {
  const semester = summary.semester;
  const archived = Boolean(semester?.archived);
  const timeInfo = semester ? semesterTimeInfo(semester) : null;
  const timePercent =
    summary.targetMinutes > 0 ? Math.min(100, (summary.investedMinutes / summary.targetMinutes) * 100) : 0;
  const knowledge = summary.knowledgeAvg;

  return (
    <Card className="mb-6 overflow-hidden">
      <div className="flex flex-col gap-4 p-5 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary"
            aria-hidden="true"
          >
            {semester ? <CalendarRange className="h-5 w-5" /> : <FolderKanban className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">{summary.title}</h2>
              {archived ? <Badge variant="neutral">Archiviert</Badge> : null}
              {semester && !archived ? <Badge variant="success">Aktiv</Badge> : null}
            </div>
            <p className="mt-1 text-xs text-muted">{summary.subtitle}</p>
            {semester ? (
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatDateRange(semester.start_date, semester.end_date)}
                </span>
                {semester.exam_start || semester.exam_end ? (
                  <span className="inline-flex items-center gap-1.5">
                    <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                    Prüfungszeitraum:{' '}
                    {semester.exam_start && semester.exam_end
                      ? formatDateRange(semester.exam_start, semester.exam_end)
                      : formatDate(semester.exam_start || semester.exam_end, { day: '2-digit', month: '2-digit', year: 'numeric' })}
                  </span>
                ) : (
                  <span className="text-muted/70">Kein Prüfungszeitraum festgelegt</span>
                )}
              </div>
            ) : null}
          </div>
        </div>

        {semester ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onEdit} disabled={busy}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Bearbeiten
            </Button>
            <Button variant={archived ? 'default' : 'secondary'} size="sm" onClick={onArchiveToggle} disabled={busy}>
              {archived ? <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" /> : <Archive className="h-3.5 w-3.5" aria-hidden="true" />}
              {archived ? 'Reaktivieren' : 'Archivieren'}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onDelete}
              disabled={busy}
              className="text-muted hover:text-danger"
              aria-label="Semester löschen"
              title="Semester löschen"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </div>

      <div className="grid gap-px border-t border-border/70 bg-border/60 sm:grid-cols-2 xl:grid-cols-4">
        <div className="bg-card px-5 py-3.5">
          <p className="text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted">Aktive Module</p>
          <p className="mt-1 text-xl font-semibold tabular-nums leading-none text-foreground">
            {summary.moduleCount}
            {summary.archivedCount > 0 ? (
              <span className="ml-2 text-xs font-normal text-muted">{summary.archivedCount} archiviert</span>
            ) : null}
          </p>
        </div>
        <div className="bg-card px-5 py-3.5">
          <p className="text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted">ECTS gesamt</p>
          <p className="mt-1 text-xl font-semibold tabular-nums leading-none text-foreground">
            {formatNumber(summary.ects, summary.ects % 1 !== 0 ? 1 : 0)}
          </p>
        </div>
        <div className="bg-card px-5 py-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted">Lernzeit</p>
            <p className="text-[0.6875rem] tabular-nums text-muted">
              {summary.targetMinutes > 0 ? `${Math.round(timePercent)} %` : 'kein Ziel'}
            </p>
          </div>
          <p className="mt-1 truncate text-xl font-semibold tabular-nums leading-none text-foreground">
            {formatMinutes(summary.investedMinutes)}
          </p>
          <Progress value={timePercent} className="mt-2 h-1.5" aria-label={`Lernzeitfortschritt ${Math.round(timePercent)} Prozent`} />
          {summary.targetMinutes > 0 ? (
            <p className="mt-1 text-[0.6875rem] text-muted">Ziel: {formatMinutes(summary.targetMinutes)}</p>
          ) : (
            <p className="mt-1 text-[0.6875rem] text-muted">Kein Lernzeitziel festgelegt</p>
          )}
        </div>
        <div className="bg-card px-5 py-3.5">
          <p className="text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted">Ø Wissensstand</p>
          <p className="mt-1 text-xl font-semibold tabular-nums leading-none text-foreground">
            {knowledge === null ? '–' : `${Math.round(knowledge)} %`}
          </p>
          <Progress
            value={knowledge ?? 0}
            className="mt-2 h-1.5"
            indicatorStyle={{ backgroundColor: 'var(--success)' }}
            aria-label={`Durchschnittlicher Wissensstand ${knowledge === null ? 0 : Math.round(knowledge)} Prozent`}
          />
        </div>
      </div>

      {semester && timeInfo ? (
        <div className="flex flex-col gap-2 border-t border-border/70 bg-card2/30 px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="shrink-0 text-xs font-medium text-muted">Zeitfortschritt</span>
            <Progress
              value={timeInfo.percent}
              className="h-1.5 max-w-md flex-1"
              indicatorStyle={{ backgroundColor: archived ? 'var(--muted)' : 'var(--primary)' }}
              aria-label={`Zeitfortschritt des Semesters ${Math.round(timeInfo.percent)} Prozent`}
            />
          </div>
          <span className="shrink-0 text-xs tabular-nums text-muted">
            {Math.round(timeInfo.percent)} % · {timeInfo.label}
          </span>
        </div>
      ) : null}
    </Card>
  );
}
