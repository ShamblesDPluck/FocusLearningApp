import { useEffect, useState, type ReactNode } from 'react';
import { CalendarOff, Info, Plus, RotateCcw, Save, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { toast } from '@/stores/toast';
import { cn } from '@/lib/utils';
import { dateKey, formatDate, parseDateKey } from '@/lib/format';
import { WEEKDAY_OPTIONS, type PlannerConfig } from './types';

interface NumericInputProps {
  id?: string;
  value: number;
  onCommit: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  className?: string;
  'aria-label'?: string;
  disabled?: boolean;
}

/** Zahleneingabe mit tolerantem Tippen: Commits nur bei gültigen Werten, Korrektur beim Verlassen. */
function NumericInput({ id, value, onCommit, min, max, step = 1, suffix, className, disabled, ...rest }: NumericInputProps) {
  const [text, setText] = useState(() => String(value));

  useEffect(() => {
    setText(String(value));
  }, [value]);

  const parse = (raw: string): number | null => {
    const normalized = raw.trim().replace(',', '.');
    if (normalized === '') return null;
    const num = Number(normalized);
    return Number.isFinite(num) ? num : null;
  };

  const handleChange = (raw: string) => {
    setText(raw);
    const num = parse(raw);
    if (num !== null && num >= min && num <= max) onCommit(num);
  };

  const normalize = () => {
    const num = parse(text);
    const safe = num === null ? value : Math.min(max, Math.max(min, num));
    onCommit(safe);
    setText(String(safe));
  };

  return (
    <div className="relative">
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        value={text}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={normalize}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            normalize();
          }
        }}
        className={cn('tabular-nums', suffix && 'pr-11', className)}
        aria-label={rest['aria-label']}
      />
      {suffix ? (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[0.7rem] text-muted">{suffix}</span>
      ) : null}
    </div>
  );
}

function SectionTitle({ icon, title, hint }: { icon?: ReactNode; title: string; hint?: string }) {
  return (
    <div className="mb-2.5">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-foreground">
        {icon}
        {title}
      </h3>
      {hint ? <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-muted">{hint}</p> : null}
    </div>
  );
}

function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function dayKeyLabel(key: string): string {
  return formatDate(parseDateKey(key), { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
}

export interface PlanConfigPanelProps {
  config: PlannerConfig;
  savedConfig: PlannerConfig | null;
  onChange: (next: PlannerConfig) => void;
  onGenerate: () => void;
  onSave: () => void;
  onReset: () => void;
  generating: boolean;
  saving: boolean;
}

export function PlanConfigPanel({
  config,
  savedConfig,
  onChange,
  onGenerate,
  onSave,
  onReset,
  generating,
  saving,
}: PlanConfigPanelProps) {
  const [freeDate, setFreeDate] = useState('');
  const dirty = savedConfig !== null && JSON.stringify(config) !== JSON.stringify(savedConfig);
  const busy = generating || saving;
  const weekdays = WEEKDAY_OPTIONS;
  const weeklyTotal = Object.values(config.weekdayMinutes).reduce((sum, value) => sum + (Number(value) || 0), 0);
  const today = dateKey(new Date());

  const update = (patch: Partial<PlannerConfig>) => onChange({ ...config, ...patch });

  const setWeekdayMinutes = (day: number, hours: number) => {
    const minutes = Math.max(0, Math.min(1440, Math.round(hours * 60)));
    update({ weekdayMinutes: { ...config.weekdayMinutes, [String(day)]: minutes } });
  };

  const setEarliestHour = (hour: number) => {
    const next: Partial<PlannerConfig> = { earliestHour: hour };
    if (config.latestHour <= hour) next.latestHour = Math.min(24, hour + 1);
    update(next);
  };

  const addFreeDay = () => {
    const value = freeDate.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      toast.error('Ungültiges Datum', 'Bitte wähle ein gültiges Datum für den freien Tag.');
      return;
    }
    if (config.freeDays.includes(value)) {
      toast.info('Bereits eingetragen', 'Dieser freie Tag ist schon in der Liste.');
      return;
    }
    update({ freeDays: [...config.freeDays, value].sort() });
    setFreeDate('');
  };

  const removeFreeDay = (value: string) => {
    update({ freeDays: config.freeDays.filter((d) => d !== value) });
  };

  return (
    <Card className="xl:sticky xl:top-[76px] xl:max-h-[calc(100vh-94px)] xl:overflow-y-auto">
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-[1rem]">
              <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
              Verfügbare Lernzeit
            </CardTitle>
            <CardDescription className="mt-1">
              Lege realistisch fest, wann und wie viel du lernen kannst. Tageslimits und Puffer werden strikt eingehalten.
            </CardDescription>
          </div>
          {savedConfig ? (
            <Badge variant={dirty ? 'warning' : 'neutral'} className="mt-0.5 shrink-0">
              {dirty ? 'Ungespeichert' : 'Gespeichert'}
            </Badge>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        <section>
          <SectionTitle title="Wochenkapazität" hint="Maximale Lernzeit pro Tag in Stunden (ohne Pausen). 0 Std. = kein Lernen an diesem Tag." />
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-2">
            {weekdays.map((day) => {
              const minutes = Number(config.weekdayMinutes[String(day.day)] ?? 0);
              return (
                <div key={day.day}>
                  <label
                    htmlFor={`weekday-${day.day}`}
                    className="mb-1 flex items-center justify-between text-[0.7rem] font-medium text-muted"
                  >
                    <span>{day.label}</span>
                    <span className="tabular-nums text-[0.65rem] text-muted/75">{day.short}</span>
                  </label>
                  <NumericInput
                    id={`weekday-${day.day}`}
                    value={Number((minutes / 60).toFixed(2))}
                    min={0}
                    max={16}
                    step={0.5}
                    suffix="Std."
                    disabled={busy}
                    onCommit={(hours) => setWeekdayMinutes(day.day, hours)}
                    aria-label={`${day.label}: maximale Lernzeit in Stunden`}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl border border-border/70 bg-card2/60 px-3 py-2 text-xs">
            <span className="text-muted">Wochensumme (Maximum)</span>
            <span className="font-semibold tabular-nums text-foreground">
              {(weeklyTotal / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Std.
            </span>
          </div>
        </section>

        <section>
          <SectionTitle title="Lernzeitfenster" hint="Innerhalb dieses Zeitraums werden Lernblöcke gelegt." />
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="earliest-hour" className="mb-1 block text-[0.7rem] font-medium text-muted">
                Lernbeginn frühestens
              </label>
              <Select
                id="earliest-hour"
                value={String(config.earliestHour)}
                disabled={busy}
                onChange={(event) => setEarliestHour(Number(event.target.value))}
                aria-label="Frühester Lernbeginn"
              >
                {Array.from({ length: 24 }, (_, hour) => (
                  <option key={hour} value={hour}>
                    {hourLabel(hour)} Uhr
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="latest-hour" className="mb-1 block text-[0.7rem] font-medium text-muted">
                Lernende spätestens
              </label>
              <Select
                id="latest-hour"
                value={String(config.latestHour)}
                disabled={busy}
                onChange={(event) => update({ latestHour: Number(event.target.value) })}
                aria-label="Spätestes Lernende"
              >
                {Array.from({ length: 24 - config.earliestHour }, (_, index) => config.earliestHour + 1 + index).map((hour) => (
                  <option key={hour} value={hour}>
                    {hourLabel(hour)} Uhr
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </section>

        <section>
          <SectionTitle title="Sitzungen & Pausen" hint="Bevorzugte Länge einer Lerneinheit und Pause zwischen zwei Blöcken." />
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="session-minutes" className="mb-1 block text-[0.7rem] font-medium text-muted">
                Sitzungsdauer
              </label>
              <NumericInput
                id="session-minutes"
                value={config.sessionMinutes}
                min={15}
                max={180}
                step={5}
                suffix="Min."
                disabled={busy}
                onCommit={(value) => update({ sessionMinutes: value })}
                aria-label="Bevorzugte Sitzungsdauer in Minuten"
              />
            </div>
            <div>
              <label htmlFor="break-minutes" className="mb-1 block text-[0.7rem] font-medium text-muted">
                Pause dazwischen
              </label>
              <NumericInput
                id="break-minutes"
                value={config.breakMinutes}
                min={0}
                max={60}
                step={5}
                suffix="Min."
                disabled={busy}
                onCommit={(value) => update({ breakMinutes: Math.round(value) })}
                aria-label="Pause zwischen Sitzungen in Minuten"
              />
            </div>
          </div>
        </section>

        <section>
          <SectionTitle title="Puffer & Reserve" hint="Puffertage vor der Prüfung bleiben frei von neuen Lernblöcken. Der Pufferanteil reserviert zusätzlich unverplante Zeit pro Tag." />
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="buffer-days" className="mb-1 block text-[0.7rem] font-medium text-muted">
                Puffertage vor Prüfung
              </label>
              <NumericInput
                id="buffer-days"
                value={config.bufferDays}
                min={0}
                max={30}
                step={1}
                suffix="Tage"
                disabled={busy}
                onCommit={(value) => update({ bufferDays: Math.round(value) })}
                aria-label="Puffertage vor der Prüfung"
              />
            </div>
            <div>
              <label htmlFor="buffer-ratio" className="mb-1 flex items-center justify-between text-[0.7rem] font-medium text-muted">
                <span>Pufferanteil</span>
                <span className="font-semibold tabular-nums text-foreground">{Math.round(config.bufferRatio * 100)} %</span>
              </label>
              <div className="flex h-9 items-center rounded-xl border border-border bg-card2 px-3">
                <Slider
                  id="buffer-ratio"
                  value={[Math.round(config.bufferRatio * 100)]}
                  min={0}
                  max={50}
                  step={1}
                  disabled={busy}
                  onValueChange={([value]) => update({ bufferRatio: value / 100 })}
                  aria-label="Pufferanteil der täglichen Lernzeit"
                />
              </div>
            </div>
          </div>
        </section>

        <section>
          <SectionTitle
            icon={<CalendarOff className="h-3.5 w-3.5 text-muted" aria-hidden="true" />}
            title="Freie Tage"
            hint="An diesen Tagen wird nicht gelernt (z. B. Urlaub, Feiertage oder feste private Termine)."
          />
          <div className="flex gap-2">
            <Input
              type="date"
              value={freeDate}
              min={today}
              onChange={(event) => setFreeDate(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addFreeDay();
                }
              }}
              disabled={busy}
              aria-label="Datum für freien Tag"
              className="min-w-0 flex-1"
            />
            <Button variant="secondary" size="md" onClick={addFreeDay} disabled={busy || !freeDate} className="shrink-0">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Hinzufügen
            </Button>
          </div>
          {config.freeDays.length > 0 ? (
            <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Eingetragene freie Tage">
              {config.freeDays.map((day) => (
                <li key={day}>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card2 py-1 pl-2.5 pr-1 text-xs text-foreground">
                    {dayKeyLabel(day)}
                    <button
                      type="button"
                      onClick={() => removeFreeDay(day)}
                      disabled={busy}
                      className="flex h-5 w-5 items-center justify-center rounded-full text-muted transition-colors hover:bg-hover hover:text-foreground disabled:opacity-50"
                      aria-label={`Freien Tag ${dayKeyLabel(day)} entfernen`}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[0.6875rem] text-muted">Keine freien Tage eingetragen.</p>
          )}
        </section>

        <div className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-card2/50 p-3 text-[0.6875rem] leading-relaxed text-muted">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <p>
            Der Planer erfindet keine Zeit: Er nutzt nur die oben freigegebene Kapazität, respektiert belegte Kalenderzeiten
            und fixierte Planblöcke und weist fehlende Stunden offen aus. Wiederholungen werden an den Wiederholungstagen
            der Prüfungen eingeplant.
          </p>
        </div>
      </CardContent>

      <CardFooter className="flex-col items-stretch gap-2.5 border-t border-border/70 pt-4">
        <Button size="lg" onClick={onGenerate} loading={generating} disabled={saving} className="w-full">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Plan berechnen
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={onSave} loading={saving} disabled={generating} className="flex-1">
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Konfiguration speichern
          </Button>
          {dirty && savedConfig ? (
            <Button variant="ghost" onClick={onReset} disabled={busy} title="Auf zuletzt gespeicherte Konfiguration zurücksetzen">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Zurücksetzen
            </Button>
          ) : null}
        </div>
        <p className="text-center text-[0.6875rem] leading-relaxed text-muted">
          „Plan berechnen“ speichert die Konfiguration und zeigt nur eine Vorschau. In den Kalender geschrieben wird erst
          mit „Plan übernehmen“.
        </p>
      </CardFooter>
    </Card>
  );
}
