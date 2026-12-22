import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
  Pencil,
  Plus,
  Star,
  Target,
  Timer,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { Segmented } from '@/components/ui/segmented';
import { useSettings } from '@/stores/settings';
import { formatDate, formatDateLong } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Exam, PlannerConfigLite } from './types';
import {
  computeExamMetrics,
  countdownLabel,
  formatGrade,
  formatHoursValue,
  riskClasses,
  type ExamMetrics,
} from './utils';

interface ExamsOverviewProps {
  exams: Exam[];
  loading: boolean;
  onNew: () => void;
  onEdit: (exam: Exam) => void;
  onDelete: (exam: Exam) => void;
}

type OverviewFilter = 'upcoming' | 'past' | 'all';

const topicDot: Record<string, string> = {
  offen: 'bg-muted',
  lernen: 'bg-primary',
  wiederholen: 'bg-warning',
  erledigt: 'bg-success',
};

function riskExplanation(metrics: ExamMetrics): string {
  if (metrics.riskLevel === 'past') return 'Diese Prüfung liegt in der Vergangenheit.';
  if (metrics.remainingHours <= 0) {
    return 'Dein geschätzter Lernaufwand ist rechnerisch gedeckt. Nutze die Zeit für Wiederholungen.';
  }
  if (metrics.learningDaysRemaining === 0) {
    return `Es stehen keine verfügbaren Lerntage mehr zur Verfügung, aber es fehlen noch ${formatHoursValue(metrics.remainingHours)} Lernzeit.`;
  }
  const base = `Du bräuchtest Ø ${formatHoursValue(metrics.requiredHoursPerDay)} pro Lerntag, verfügbar sind Ø ${formatHoursValue(metrics.availableHoursPerDay)}.`;
  if (metrics.riskLevel === 'green') return `${base} Du hast komfortabel Zeit.`;
  if (metrics.riskLevel === 'yellow') return `${base} Der Plan wird knapp – plane Puffer ein.`;
  return `${base} Die verfügbare Zeit reicht voraussichtlich nicht aus.`;
}

function ExamCard({
  exam,
  metrics,
  onEdit,
  onDelete,
  onPlan,
}: {
  exam: Exam;
  metrics: ExamMetrics;
  onEdit: (exam: Exam) => void;
  onDelete: (exam: Exam) => void;
  onPlan: () => void;
}) {
  const colors = riskClasses(metrics.riskLevel);
  const moduleColor = exam.moduleColor || 'var(--primary)';
  const topics = exam.topics ?? [];

  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="p-5 pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: moduleColor }} aria-hidden="true" />
                {exam.moduleName || 'Ohne Fachzuordnung'}
              </span>
              {exam.goalGrade !== null && exam.goalGrade !== undefined ? (
                <Badge variant="neutral" className="gap-1">
                  <Star className="h-3 w-3" aria-hidden="true" />
                  Zielnote {formatGrade(exam.goalGrade)}
                </Badge>
              ) : null}
            </div>
            <h3 className="text-[1.05rem] font-semibold leading-snug tracking-[-0.015em] text-foreground">{exam.name}</h3>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                {formatDateLong(exam.date)} · {exam.time} Uhr
              </span>
              {exam.room ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {exam.room}
                </span>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.7rem] font-semibold',
                colors.badge,
              )}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', colors.dot)} aria-hidden="true" />
              {metrics.riskLabel}
            </span>
            <span className="text-xs font-medium tabular-nums text-muted">{countdownLabel(metrics.countdownDays)}</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-card2/50 p-2.5">
            <p className="flex items-center gap-1 text-[0.6875rem] text-muted">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Investiert
            </p>
            <p className="mt-1 text-[0.95rem] font-semibold tabular-nums text-foreground">
              {formatHoursValue(metrics.investedHours)}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card2/50 p-2.5">
            <p className="flex items-center gap-1 text-[0.6875rem] text-muted">
              <Clock className="h-3 w-3" aria-hidden="true" />
              Noch benötigt
            </p>
            <p className="mt-1 text-[0.95rem] font-semibold tabular-nums text-foreground">
              {formatHoursValue(metrics.remainingHours)}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card2/50 p-2.5">
            <p className="flex items-center gap-1 text-[0.6875rem] text-muted">
              <TrendingUp className="h-3 w-3" aria-hidden="true" />
              Ø pro Lerntag
            </p>
            <p className="mt-1 text-[0.95rem] font-semibold tabular-nums text-foreground">
              {formatHoursValue(metrics.requiredHoursPerDay)}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card2/50 p-2.5">
            <p className="flex items-center gap-1 text-[0.6875rem] text-muted">
              <CalendarRange className="h-3 w-3" aria-hidden="true" />
              Lerntage
            </p>
            <p className="mt-1 text-[0.95rem] font-semibold tabular-nums text-foreground">
              {metrics.learningDaysRemaining}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="text-muted">Themenfortschritt</span>
              <span className="font-medium tabular-nums text-foreground">{Math.round(metrics.topicProgressPercent)} %</span>
            </div>
            <Progress value={metrics.topicProgressPercent} indicatorClassName="bg-primary" />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="text-muted">Planerfüllung (investiert + geplant)</span>
              <span className="font-medium tabular-nums text-foreground">{Math.round(metrics.planFulfillmentPercent)} %</span>
            </div>
            <Progress value={metrics.planFulfillmentPercent} indicatorClassName="bg-success" />
          </div>
        </div>

        <div className={cn('mt-4 rounded-xl border p-3 text-xs leading-relaxed', colors.panel)}>
          <p className="font-medium text-foreground">{metrics.riskLabel}</p>
          <p className="mt-0.5 text-muted">{riskExplanation(metrics)}</p>
        </div>

        {topics.length > 0 ? (
          <div className="mt-3.5">
            <div className="mb-1.5 flex items-center justify-between text-[0.6875rem] text-muted">
              <span>Themen</span>
              <span>
                {topics.filter((topic) => topic.status === 'erledigt').length} von {topics.length} erledigt
              </span>
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {topics.slice(0, 4).map((topic) => (
                <li
                  key={topic.id}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-border bg-card2/60 px-2 py-1 text-[0.7rem] text-foreground"
                  title={`${topic.name} · Wissen ${topic.knowledge} %`}
                >
                  <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', topicDot[topic.status] ?? 'bg-muted')} aria-hidden="true" />
                  <span className="truncate max-w-[170px]">{topic.name}</span>
                </li>
              ))}
              {topics.length > 4 ? (
                <li className="inline-flex items-center rounded-lg border border-border bg-card2/60 px-2 py-1 text-[0.7rem] text-muted">
                  +{topics.length - 4} weitere
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-border bg-card2/25 px-4 py-3">
        <Button variant="secondary" size="sm" onClick={() => onEdit(exam)}>
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Bearbeiten
        </Button>
        <Button variant="ghost" size="sm" onClick={onPlan}>
          <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
          Lernplan öffnen
        </Button>
        <span className="flex-1" />
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted hover:text-danger"
          onClick={() => onDelete(exam)}
          aria-label={`Prüfung ${exam.name} löschen`}
          title="Prüfung löschen"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </Card>
  );
}

export function ExamsOverview({ exams, loading, onNew, onEdit, onDelete }: ExamsOverviewProps) {
  const navigate = useNavigate();
  const settings = useSettings();
  const planner = settings.planner as PlannerConfigLite;
  const [filter, setFilter] = useState<OverviewFilter>('upcoming');

  const now = useMemo(() => new Date(), [exams]);
  const decorated = useMemo(
    () =>
      [...exams]
        .map((exam) => ({ exam, metrics: computeExamMetrics(exam, planner, now) }))
        .sort((a, b) => (a.exam.date + a.exam.time < b.exam.date + b.exam.time ? -1 : 1)),
    [exams, planner, now],
  );

  const upcoming = decorated.filter((item) => item.metrics.countdownDays >= 0);
  const past = decorated.filter((item) => item.metrics.countdownDays < 0);
  const visible = filter === 'upcoming' ? upcoming : filter === 'past' ? past : decorated;

  const totalRemaining = upcoming.reduce((sum, item) => sum + item.metrics.remainingHours, 0);
  const atRisk = upcoming.filter((item) => item.metrics.riskLevel === 'red' || item.metrics.riskLevel === 'yellow').length;
  const nextExam = upcoming[0];

  if (loading && exams.length === 0) {
    return <LoadingState label="Prüfungen werden geladen …" />;
  }

  if (exams.length === 0) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="Noch keine Prüfungen geplant"
        description="Lege deine Prüfungen mit Datum, Lernaufwand und Themen an. Anschließend berechnet der Lernplaner deinen realistischen Lernplan und zeigt hier den Fortschritt."
        action={
          <Button onClick={onNew}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Erste Prüfung anlegen
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-3.5 p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card2 text-primary">
            <CalendarDays className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted">Nächste Prüfung</p>
            <p className="truncate text-sm font-semibold text-foreground">
              {nextExam
                ? `${nextExam.exam.name} · ${countdownLabel(nextExam.metrics.countdownDays)}`
                : 'Keine anstehende Prüfung'}
            </p>
          </div>
        </Card>
        <Card className="flex items-center gap-3.5 p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card2 text-warning">
            <Timer className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted">Offener Lernaufwand (anstehend)</p>
            <p className="text-sm font-semibold tabular-nums text-foreground">{formatHoursValue(totalRemaining)}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3.5 p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card2 text-danger">
            <Target className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted">Prüfungen mit Rückstand</p>
            <p className="text-sm font-semibold tabular-nums text-foreground">
              {atRisk} von {upcoming.length}
            </p>
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          ariaLabel="Prüfungen filtern"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'upcoming', label: `Anstehend (${upcoming.length})` },
            { value: 'past', label: `Vergangen (${past.length})` },
            { value: 'all', label: `Alle (${decorated.length})` },
          ]}
        />
        <p className="text-xs text-muted">
          Die Ampel bewertet ausschließlich deinen Lernplan anhand der verfügbaren Zeit – keine Bestehensprognose.
        </p>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          compact
          icon={GraduationCap}
          title={filter === 'upcoming' ? 'Keine anstehenden Prüfungen' : 'Keine vergangenen Prüfungen'}
          description={
            filter === 'upcoming'
              ? 'Alle eingetragenen Prüfungen liegen in der Vergangenheit. Du kannst eine neue Prüfung anlegen oder vergangene Prüfungen ansehen.'
              : 'Sobald ein Prüfungsdatum vorbei ist, erscheint die Prüfung hier.'
          }
          action={
            filter === 'upcoming' ? (
              <Button variant="secondary" onClick={() => setFilter('all')}>
                Alle Prüfungen anzeigen
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {visible.map(({ exam, metrics }) => (
            <ExamCard
              key={exam.id}
              exam={exam}
              metrics={metrics}
              onEdit={onEdit}
              onDelete={onDelete}
              onPlan={() => navigate('/lernplaner')}
            />
          ))}
        </div>
      )}

      {past.length > 0 && filter === 'upcoming' && visible.length > 0 ? (
        <p className="text-center text-xs text-muted">
          {past.length} vergangene {past.length === 1 ? 'Prüfung ist' : 'Prüfungen sind'} ausgeblendet · letzte:{' '}
          {formatDate(past[past.length - 1].exam.date)}
        </p>
      ) : null}
    </div>
  );
}
