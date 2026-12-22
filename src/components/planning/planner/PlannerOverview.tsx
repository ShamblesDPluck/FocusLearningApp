import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
  ShieldCheck,
  Target,
  Undo2,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import {
  formatDate,
  formatDateTime,
  formatDecimalHours,
  formatNumber,
  parseDateKey,
} from '@/lib/format';
import { cn, colorWithAlpha } from '@/lib/utils';
import type { ExamOverview, PlannerOverviewResponse } from './types';

interface PlannerOverviewProps {
  overview: PlannerOverviewResponse;
  onOpenPlan: () => void;
  onUndo: () => void;
  undoing: boolean;
}

const RISK_STYLES = {
  green: {
    badge: 'success' as const,
    icon: CheckCircle2,
    progress: 'bg-success',
    dot: 'bg-success',
    text: 'text-success',
  },
  yellow: {
    badge: 'warning' as const,
    icon: AlertTriangle,
    progress: 'bg-warning',
    dot: 'bg-warning',
    text: 'text-warning',
  },
  red: {
    badge: 'danger' as const,
    icon: XCircle,
    progress: 'bg-danger',
    dot: 'bg-danger',
    text: 'text-danger',
  },
};

function countdownText(exam: ExamOverview): string {
  if (exam.countdownDays < 0) {
    const days = Math.abs(exam.countdownDays);
    return `Vor ${days} ${days === 1 ? 'Tag' : 'Tagen'}`;
  }
  if (exam.countdownDays === 0) return 'Heute';
  if (exam.countdownDays === 1) return 'Morgen';
  return `In ${exam.countdownDays} Tagen`;
}

function examDateLabel(exam: ExamOverview): string {
  const date = parseDateKey(exam.date);
  const formatted = formatDate(date, { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' });
  return `${formatted}${exam.time ? ` · ${exam.time} Uhr` : ''}`;
}

function MetricTile({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-card2/60 p-3">
      <div className="flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-muted">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-1.5 text-[1.05rem] font-semibold leading-tight tracking-[-0.01em] text-foreground tabular-nums">
        {value}
      </p>
      {hint ? <p className="mt-1 text-[0.6875rem] leading-snug text-muted">{hint}</p> : null}
    </div>
  );
}

function RiskBadge({ exam }: { exam: ExamOverview }) {
  const style = RISK_STYLES[exam.riskLevel] ?? RISK_STYLES.yellow;
  const Icon = style.icon;
  if (exam.isPast) {
    return (
      <Badge variant="neutral" className="h-6 px-2.5 text-[0.7rem]">
        Vergangen
      </Badge>
    );
  }
  return (
    <Badge variant={style.badge} className="h-6 gap-1.5 px-2.5 text-[0.7rem]" title="Einschätzung des Lernplans – keine Bestehensprognose">
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {exam.riskLabel}
    </Badge>
  );
}

function ExamCard({ exam, onOpenPlan }: { exam: ExamOverview; onOpenPlan: () => void }) {
  const risk = RISK_STYLES[exam.riskLevel] ?? RISK_STYLES.yellow;
  const color = exam.moduleColor || 'var(--primary)';
  const riskHint =
    exam.remainingHours <= 0.01
      ? 'Lernpensum rechnerisch abgedeckt'
      : exam.learningDaysRemaining === 0
        ? 'Keine Lerntage bis zur Prüfung übrig'
        : `Bedarf ${formatDecimalHours(exam.requiredHoursPerDay)}/Tag · verfügbar ${formatDecimalHours(exam.availableHoursPerDay)}/Tag`;
  const coveredHours = exam.investedHours + exam.plannedFutureHours;

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: color.startsWith('#') ? colorWithAlpha(color, 0.12) : 'color-mix(in srgb, var(--primary) 12%, transparent)',
                borderColor: color.startsWith('#') ? colorWithAlpha(color, 0.28) : 'color-mix(in srgb, var(--primary) 28%, transparent)',
                color,
              }}
              aria-hidden="true"
            >
              <GraduationCap className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-[1.02rem] font-semibold leading-snug tracking-[-0.01em] text-foreground">
                {exam.name}
              </h3>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
                  {exam.moduleName || 'Kein Studienfach zugeordnet'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{examDateLabel(exam)}</span>
                {exam.room ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Raum {exam.room}</span>
                  </>
                ) : null}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral" className="h-6 gap-1.5 px-2.5 text-[0.7rem]">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              {countdownText(exam)}
            </Badge>
            <RiskBadge exam={exam} />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <MetricTile
            icon={Clock}
            label="Investiert"
            value={formatDecimalHours(exam.investedHours)}
            hint={`von geschätzt ${formatDecimalHours(exam.estimatedHours)}`}
          />
          <MetricTile icon={Target} label="Noch benötigt" value={formatDecimalHours(exam.remainingHours)} hint={riskHint} />
          <MetricTile
            icon={AlertTriangle}
            label="Ø Aufwand / Tag"
            value={formatDecimalHours(exam.requiredHoursPerDay)}
            hint={`bei ${exam.learningDaysRemaining} ${exam.learningDaysRemaining === 1 ? 'Lerntag' : 'Lerntagen'}`}
          />
          <MetricTile
            icon={CalendarDays}
            label="Verbleibende Lerntage"
            value={String(exam.learningDaysRemaining)}
            hint={`${formatDecimalHours(exam.availableHoursPerDay)} Ø verfügbar/Tag (inkl. Puffer)`}
          />
        </div>

        <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-foreground">Themenfortschritt</span>
              <span className="tabular-nums text-muted">{exam.topicProgressPercent} %</span>
            </div>
            <Progress value={exam.topicProgressPercent} className="mt-2" />
            <p className="mt-1.5 text-[0.6875rem] leading-snug text-muted">
              {exam.topicsCount > 0
                ? `${exam.topicsDone} von ${exam.topicsCount} Themen erledigt · Wissensstand ${exam.knowledge} %`
                : `Keine Themen hinterlegt · Wissensstand ${exam.knowledge} % als Basis`}
            </p>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-foreground">Planerfüllung</span>
              <span className="tabular-nums text-muted">{exam.planFulfillmentPercent} %</span>
            </div>
            <Progress
              value={exam.planFulfillmentPercent}
              className="mt-2"
              indicatorClassName={cn(exam.isPast ? 'bg-muted' : risk.progress)}
            />
            <p className="mt-1.5 text-[0.6875rem] leading-snug text-muted">
              {exam.estimatedHours > 0
                ? `${formatDecimalHours(coveredHours)} von ${formatDecimalHours(exam.estimatedHours)} abgedeckt${
                    exam.plannedFutureHours > 0 ? ` (davon ${formatDecimalHours(exam.plannedFutureHours)} geplant)` : ''
                  }`
                : exam.investedHours > 0
                  ? 'Kein Lernaufwand geschätzt – bereits Lernzeit investiert'
                  : 'Noch kein Lernaufwand geschätzt'}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.6875rem] text-muted">
            <span>Schwierigkeit {exam.difficulty}/10</span>
            <span>Priorität {exam.priority}/5</span>
            {exam.goalGrade !== null ? <span>Zielnote {formatNumber(exam.goalGrade, 1)}</span> : null}
            {exam.repeatDays.length > 0 ? (
              <span>
                Wiederholung:{' '}
                {exam.repeatDays
                  .slice()
                  .sort((a, b) => b - a)
                  .map((d) => (d === 0 ? 'Prüfungstag' : `${d} ${d === 1 ? 'Tag' : 'Tage'} vorher`))
                  .join(', ')}
              </span>
            ) : (
              <span>Keine Wiederholungstage festgelegt</span>
            )}
          </div>
          {!exam.isPast ? (
            <Button variant="ghost" size="sm" onClick={onOpenPlan} className="shrink-0 text-primary">
              Plan berechnen
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function PlannerOverviewPanel({ overview, onOpenPlan, onUndo, undoing }: PlannerOverviewProps) {
  const navigate = useNavigate();
  const upcoming = overview.exams.filter((exam) => !exam.isPast).sort((a, b) => a.date.localeCompare(b.date));
  const past = overview.exams
    .filter((exam) => exam.isPast)
    .sort((a, b) => b.date.localeCompare(a.date));

  const counts = {
    green: upcoming.filter((e) => e.riskLevel === 'green').length,
    yellow: upcoming.filter((e) => e.riskLevel === 'yellow').length,
    red: upcoming.filter((e) => e.riskLevel === 'red').length,
  };

  return (
    <div className="space-y-5">
      <Alert tone="info" icon={<ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />} title="Die Ampel bewertet ausschließlich deinen Lernplan – keine Bestehensprognose">
        <span className="font-medium text-success">Grün</span> heißt „Im Zeitplan“,{' '}
        <span className="font-medium text-warning">Gelb</span> „Leichter Rückstand“ und{' '}
        <span className="font-medium text-danger">Rot</span> „Erheblicher Rückstand“. Verglichen wird der verbleibende
        Lernbedarf mit der verfügbaren Lernzeit bis zur Prüfung inklusive Puffer.
      </Alert>

      {overview.canUndo && overview.lastHistory ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-primary/25 bg-primary/8 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
              <Undo2 className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Letzte Planübernahme kann rückgängig gemacht werden</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                {overview.lastHistory.description} vom {formatDateTime(overview.lastHistory.createdAt)} ·{' '}
                {overview.lastHistory.count} {overview.lastHistory.count === 1 ? 'Block' : 'Blöcke'}. Beim Rückgängigmachen
                werden die vorherigen Planblöcke wiederhergestellt.
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={onUndo} loading={undoing} className="shrink-0">
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            Übernahme rückgängig machen
          </Button>
        </div>
      ) : null}

      {upcoming.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[0.95rem] font-semibold text-foreground">Anstehende Prüfungen</h2>
            <p className="mt-0.5 text-xs text-muted">
              {upcoming.length} {upcoming.length === 1 ? 'Prüfung' : 'Prüfungen'} · sortiert nach Datum
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {counts.green > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success/10 px-2.5 py-1 text-success">
                <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
                {counts.green} im Zeitplan
              </span>
            ) : null}
            {counts.yellow > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/25 bg-warning/10 px-2.5 py-1 text-warning">
                <span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden="true" />
                {counts.yellow} leichter Rückstand
              </span>
            ) : null}
            {counts.red > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-danger/25 bg-danger/10 px-2.5 py-1 text-danger">
                <span className="h-1.5 w-1.5 rounded-full bg-danger" aria-hidden="true" />
                {counts.red} erheblicher Rückstand
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {upcoming.length === 0 && past.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Noch keine Prüfungen angelegt"
          description="Trage zuerst deine Prüfungen mit Datum, Schwierigkeit, Wissensstand und geschätztem Lernaufwand ein. Danach berechnet der Lernplaner automatisch einen realistischen Plan."
          action={
            <Button onClick={() => navigate('/pruefungen')}>
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
              Prüfung anlegen
            </Button>
          }
        />
      ) : null}

      {upcoming.length === 0 && past.length > 0 ? (
        <Alert tone="info" title="Keine anstehenden Prüfungen">
          Alle eingetragenen Prüfungen liegen in der Vergangenheit. Lege neue Prüfungstermine an, um einen Lernplan zu
          berechnen.
        </Alert>
      ) : null}

      {upcoming.length > 0 ? (
        <div className="grid gap-4 2xl:grid-cols-2">
          {upcoming.map((exam) => (
            <ExamCard key={exam.id} exam={exam} onOpenPlan={onOpenPlan} />
          ))}
        </div>
      ) : null}

      {past.length > 0 ? (
        <section className="pt-1">
          <h2 className="mb-2.5 text-[0.95rem] font-semibold text-foreground">Vergangene Prüfungen</h2>
          <Card>
            <ul className="divide-y divide-border">
              {past.map((exam) => (
                <li key={exam.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="h-8 w-1 shrink-0 rounded-full opacity-60"
                      style={{ backgroundColor: exam.moduleColor || 'var(--muted)' }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{exam.name}</p>
                      <p className="text-xs text-muted">
                        {exam.moduleName || 'Kein Fach'} · {formatDate(parseDateKey(exam.date))} · {countdownText(exam)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                    <span className="tabular-nums">
                      {formatDecimalHours(exam.investedHours)} investiert · {formatDecimalHours(exam.estimatedHours)} geschätzt
                    </span>
                    <Badge variant="neutral">Vergangen</Badge>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
