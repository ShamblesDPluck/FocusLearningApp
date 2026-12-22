import { useMemo } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Clock,
  Info,
  Layers,
  Target,
  TrendingUp,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { StatCard } from '@/components/ui/stat-card';
import {
  dateKey,
  formatDateLong,
  formatDecimalHours,
  formatMinutes,
  formatTime,
  parseDateKey,
  relativeDayLabel,
} from '@/lib/format';
import { cn, colorWithAlpha } from '@/lib/utils';
import type { GeneratePlanResponse, PlanBlock } from './types';

interface PlanPreviewProps {
  preview: GeneratePlanResponse;
  applying: boolean;
  onApply: () => void;
  onDiscard: () => void;
}

interface DayGroup {
  dateKey: string;
  blocks: PlanBlock[];
  totalMinutes: number;
  overloaded: boolean;
}

function dayHeading(key: string): string {
  const date = parseDateKey(key);
  const relative = relativeDayLabel(date);
  const long = formatDateLong(date);
  return relative === 'Heute' || relative === 'Morgen' || relative === 'Gestern' ? `${relative} · ${long}` : long;
}

export function PlanPreview({ preview, applying, onApply, onDiscard }: PlanPreviewProps) {
  const { summary } = preview;

  const { days, colorByExam } = useMemo(() => {
    const colorMap = new Map<string, string>();
    for (const item of preview.perExam) colorMap.set(item.examId, item.moduleColor);
    const overloaded = new Set(preview.overloadedDays.map((day) => day.date));
    const grouped = new Map<string, PlanBlock[]>();
    const sorted = [...preview.blocks].sort((a, b) => a.startAt.localeCompare(b.startAt));
    for (const block of sorted) {
      const key = dateKey(new Date(block.startAt));
      const list = grouped.get(key) ?? [];
      list.push(block);
      grouped.set(key, list);
    }
    const list: DayGroup[] = Array.from(grouped.entries()).map(([key, blocks]) => ({
      dateKey: key,
      blocks,
      totalMinutes: blocks.reduce((sum, block) => sum + block.minutes, 0),
      overloaded: overloaded.has(key),
    }));
    return { days: list, colorByExam: colorMap };
  }, [preview]);

  const filteredWarnings = preview.warnings.filter(
    (warning) => !(warning.includes('Lernzeit') && warning.includes('verfügbare Zeit reicht nicht aus')),
  );
  const hasUnscheduled = preview.unscheduled.length > 0 || summary.totalUnscheduledHours > 0;
  const canApply = preview.blocks.length > 0 && !applying;

  return (
    <div className="min-w-0 space-y-4" aria-live="polite">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-warning/25 bg-warning/10 text-warning">
            <Layers className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[0.95rem] font-semibold text-foreground">Vorschlag für deinen Lernplan</h2>
              <Badge variant="warning">Vorschau – noch nicht gespeichert</Badge>
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Prüfe die Verteilung unten. Erst mit „Plan übernehmen“ werden die Blöcke in deinen Kalender geschrieben.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onDiscard} disabled={applying}>
            Verwerfen
          </Button>
          <Button size="sm" onClick={onApply} loading={applying} disabled={!canApply}>
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Plan übernehmen
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 2xl:grid-cols-4">
        <StatCard
          label="Lernbedarf gesamt"
          value={formatDecimalHours(summary.totalRequiredHours)}
          icon={Target}
          hint={`${summary.examCount} ${summary.examCount === 1 ? 'Prüfung' : 'Prüfungen'} · nach investierter Zeit`}
          accent="#818CF8"
        />
        <StatCard
          label="Geplant (inkl. Wiederholungen)"
          value={formatDecimalHours(summary.totalScheduledHours)}
          icon={CalendarDays}
          hint={`${summary.blockCount} ${summary.blockCount === 1 ? 'Block' : 'Blöcke'}${
            summary.reviewBlocks > 0 ? ` · ${summary.reviewBlocks} Wiederholung${summary.reviewBlocks === 1 ? '' : 'en'}` : ''
          }`}
          accent="#34D399"
        />
        <StatCard
          label="Nicht platzierbar"
          value={formatDecimalHours(summary.totalUnscheduledHours)}
          icon={AlertTriangle}
          hint={hasUnscheduled ? 'fehlende Lernzeit – siehe Hinweis unten' : 'gesamter Lernbedarf ist eingeplant'}
          accent={hasUnscheduled ? '#F87171' : '#34D399'}
        />
        <StatCard
          label="Verfügbare Zeit"
          value={formatDecimalHours(summary.capacityHours)}
          icon={Clock}
          hint={`${formatDecimalHours(summary.usedCapacityHours)} belegt · ${formatDecimalHours(
            Math.max(0, summary.capacityHours - summary.usedCapacityHours),
          )} frei`}
          accent="#38BDF8"
        />
      </div>

      {hasUnscheduled ? (
        <Alert tone="danger" title="Nicht genügend Zeit für das gesamte Lernpensum">
          <p>
            Für folgende Prüfungen fehlt Lernzeit. Der Planer erfindet keine Zeit und überschreitet keine deiner Tageslimits:
          </p>
          <ul className="mt-1.5 space-y-1">
            {preview.unscheduled.map((item) => (
              <li key={item.examId} className="flex items-center justify-between gap-3 rounded-lg bg-danger/8 px-2.5 py-1.5 text-foreground">
                <span className="truncate font-medium">{item.examName}</span>
                <span className="shrink-0 tabular-nums font-semibold text-danger">{formatDecimalHours(item.hours)} fehlen</span>
              </li>
            ))}
          </ul>
          <p className="mt-2">
            Erhöhe deine verfügbare Zeit, reduziere den geschätzten Aufwand oder passe Themen und Prioritäten an – oder
            akzeptiere die Lücke bewusst.
          </p>
        </Alert>
      ) : null}

      {filteredWarnings.length > 0 ? (
        <div className="rounded-2xl border border-warning/25 bg-warning/6 p-4">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-warning">
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
            Hinweise zum Plan
          </p>
          <ul className="mt-2 space-y-1.5">
            {filteredWarnings.map((warning, index) => (
              <li key={`${warning}-${index}`} className="flex items-start gap-2 text-[0.8125rem] leading-relaxed text-foreground">
                <span className="mt-[0.45rem] h-1 w-1 shrink-0 rounded-full bg-warning" aria-hidden="true" />
                <span>{warning}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {preview.perExam.length > 0 ? (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
                Verteilung nach Prüfung
              </CardTitle>
              <span className="text-xs text-muted">Lernbedarf vs. Vorschlag</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {preview.perExam.map((item) => {
              const coveredHours = Math.max(0, item.scheduledHours - item.reviewScheduledHours) + item.fixedHours;
              const percent = item.requiredHours > 0 ? Math.min(100, (coveredHours / item.requiredHours) * 100) : 100;
              const gap = item.unscheduledHours > 0;
              const color = item.moduleColor || '#818CF8';
              return (
                <div key={item.examId}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
                    <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
                      <span className="truncate">{item.examName}</span>
                      <span className="hidden font-normal text-muted sm:inline">
                        · Prüfung {formatDateLong(parseDateKey(item.examDate))} · Lernschluss {formatDateLong(parseDateKey(item.deadline))}
                      </span>
                    </span>
                    <span className="tabular-nums text-muted">
                      {formatDecimalHours(coveredHours)} / {formatDecimalHours(item.requiredHours)} Lernbedarf
                    </span>
                  </div>
                  <Progress
                    value={percent}
                    className="mt-1.5"
                    indicatorClassName={cn(gap ? 'bg-danger' : 'bg-success')}
                  />
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] text-muted">
                    {item.fixedHours > 0 ? <span>{formatDecimalHours(item.fixedHours)} bereits fixiert</span> : null}
                    {item.reviewScheduledHours > 0 ? (
                      <span>+ {formatDecimalHours(item.reviewScheduledHours)} Wiederholungen eingeplant</span>
                    ) : null}
                    {gap ? (
                      <span className="font-medium text-danger">{formatDecimalHours(item.unscheduledHours)} nicht platzierbar</span>
                    ) : (
                      <span className="text-success">Lernbedarf vollständig platzierbar</span>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
                Vorgeschlagene Lernblöcke
              </CardTitle>
              <CardDescription className="mt-1">
                {summary.blockCount > 0 && summary.firstBlockAt && summary.lastBlockAt
                  ? `${summary.blockCount} ${summary.blockCount === 1 ? 'Block' : 'Blöcke'} an ${days.length} ${
                      days.length === 1 ? 'Tag' : 'Tagen'} · ${dayHeading(dateKey(new Date(summary.firstBlockAt)))} bis ${dayHeading(
                      dateKey(new Date(summary.lastBlockAt)),
                    )}`
                  : 'Für die aktuelle Konfiguration wurden keine Blöcke erzeugt.'}
              </CardDescription>
            </div>
            <Badge variant="neutral" className="shrink-0">
              {formatMinutes(preview.blocks.reduce((sum, block) => sum + block.minutes, 0))} Lernzeit
            </Badge>
          </div>
        </CardHeader>

        {days.length === 0 ? (
          <CardContent>
            <EmptyState
              compact
              icon={CalendarDays}
              title="Keine Lernblöcke platzierbar"
              description="Prüfe deine Wochenkapazität, das Lernzeitfenster, freie Tage und anstehende Prüfungen. Bereits belegte Kalenderzeiten und das Tageslimit werden nie überschritten."
            />
          </CardContent>
        ) : (
          <div className="max-h-[620px] divide-y divide-border overflow-y-auto">
            {days.map((day) => (
              <section key={day.dateKey} className="px-5 py-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-[0.8125rem] font-semibold text-foreground">{dayHeading(day.dateKey)}</h4>
                  <div className="flex flex-wrap items-center gap-2 text-[0.6875rem] text-muted">
                    <span className="tabular-nums">{formatMinutes(day.totalMinutes)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {day.blocks.length} {day.blocks.length === 1 ? 'Block' : 'Blöcke'}
                    </span>
                    {day.overloaded ? (
                      <Badge variant="warning" className="gap-1">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        Tageslimit erreicht
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <ul className="space-y-1.5">
                  {day.blocks.map((block) => {
                    const color = colorByExam.get(block.examId) || '#818CF8';
                    return (
                      <li
                        key={block.id}
                        className="flex items-center gap-3 rounded-xl border border-border/70 bg-card2/60 px-3 py-2"
                      >
                        <span className="w-[86px] shrink-0 text-[0.7rem] tabular-nums leading-tight text-muted">
                          {formatTime(block.startAt)}
                          <span className="mx-1 text-muted/60">–</span>
                          {formatTime(block.endAt)}
                        </span>
                        <span
                          className="h-9 w-1 shrink-0 rounded-full"
                          style={{ backgroundColor: colorWithAlpha(color, 0.9) }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.8125rem] font-medium leading-snug text-foreground">{block.title}</p>
                          <p className="mt-0.5 text-[0.6875rem] leading-snug text-muted">
                            {block.kind === 'review' ? 'Wiederholung' : 'Lernen'} · {formatMinutes(block.minutes)}
                          </p>
                        </div>
                        {block.kind === 'review' ? (
                          <Badge variant="warning" className="hidden shrink-0 sm:inline-flex">
                            Wiederholung
                          </Badge>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}

        <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
          <p className="max-w-xl text-[0.6875rem] leading-relaxed text-muted">
            Beim Übernehmen werden nicht-fixierte automatische Planblöcke ersetzt. Fixierte und andere Kalendertermine
            bleiben erhalten. Die Übernahme lässt sich danach rückgängig machen.
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onDiscard} disabled={applying}>
              Vorschau verwerfen
            </Button>
            <Button size="sm" onClick={onApply} loading={applying} disabled={!canApply}>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Plan übernehmen
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
