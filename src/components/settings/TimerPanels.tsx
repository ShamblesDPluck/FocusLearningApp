import { useEffect, useState } from 'react';
import { AlarmClock, BellRing, Clock3, Target, Timer } from 'lucide-react';
import type { AppSettings } from '@/lib/settings';
import { ALARM_SOUNDS } from '@/lib/sounds';
import { FOCUS_ENVIRONMENTS } from '@/components/focus/FocusEnvironments';
import { Field, Input, Select } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  NumberSetting,
  SaveButton,
  SectionHint,
  SettingsRow,
  SettingsSection,
  ToggleSetting,
  useSaveAction,
  clampNumber,
  type SettingsUpdate,
} from './SettingsPrimitives';

const MODES: { id: AppSettings['timer']['defaultMode']; label: string }[] = [
  { id: 'pomodoro', label: 'Pomodoro' },
  { id: 'countdown', label: 'Countdown' },
  { id: 'stopwatch', label: 'Stoppuhr' },
  { id: 'flowtime', label: 'Flowtime' },
  { id: 'deep_work', label: 'Deep Work' },
];

export function TimerPanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [draft, setDraft] = useState(settings.timer);
  const [alarmVolume, setAlarmVolume] = useState(settings.timer.alarmVolume);
  const { saving, run } = useSaveAction();
  useEffect(() => setDraft(settings.timer), [settings.timer]);
  useEffect(() => setAlarmVolume(settings.timer.alarmVolume), [settings.timer.alarmVolume]);

  const set = <K extends keyof AppSettings['timer']>(key: K, value: AppSettings['timer'][K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <div className="space-y-5">
      <SettingsSection
        title="Timer"
        description="Standardverhalten für neue Fokussitzungen."
        icon={Timer}
        footer={<SaveButton saving={saving} onClick={() => void run(() => update({ timer: { ...draft, alarmVolume } }), 'Timer-Einstellungen gespeichert.')} />}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Standardmodus" hint="Wird beim Öffnen der Fokus-Seite vorausgewählt.">
            <Select value={draft.defaultMode} onChange={(event) => set('defaultMode', event.target.value as AppSettings['timer']['defaultMode'])}>
              {MODES.map((mode) => (
                <option key={mode.id} value={mode.id}>
                  {mode.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Standard-Fokusumgebung" hint="Atmosphäre hinter dem Timer.">
            <Select value={draft.environment} onChange={(event) => set('environment', event.target.value)}>
              {FOCUS_ENVIRONMENTS.map((environment) => (
                <option key={environment.id} value={environment.id}>
                  {environment.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <ToggleSetting
          id="timer-environment-animations"
          label="Umgebungsanimationen"
          description="Dezente Bewegungen in der Fokusumgebung. Wird bei reduzierten Animationen automatisch ausgesetzt."
          checked={draft.environmentAnimations !== false}
          onCheckedChange={(checked) => set('environmentAnimations', checked)}
        />

        <div className="grid gap-5 border-t border-border/70 pt-5 sm:grid-cols-2">
          <Field label="Alarmton" hint="Wird am Ende einer Fokusphase abgespielt.">
            <Select value={draft.alarmSound} onChange={(event) => set('alarmSound', event.target.value)}>
              {ALARM_SOUNDS.map((sound) => (
                <option key={sound.id} value={sound.id}>
                  {sound.name} – {sound.description}
                </option>
              ))}
            </Select>
          </Field>
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-[0.8125rem] font-medium">Alarmlautstärke</span>
              <span className="text-xs tabular-nums text-muted">{alarmVolume} %</span>
            </div>
            <Slider value={[alarmVolume]} min={0} max={100} step={5} onValueChange={([value]) => setAlarmVolume(value)} aria-label="Alarmlautstärke" />
            <p className="mt-1 text-xs text-muted">Unabhängig von der Lautstärke der Hintergrundgeräusche.</p>
          </div>
        </div>

        <ToggleSetting
          id="timer-ticking"
          label="Tickendes Uhrgeräusch"
          description="Optionaler leiser Tickton während des Countdowns."
          checked={draft.ticking}
          onCheckedChange={(checked) => set('ticking', checked)}
        />

        <div className="border-t border-border/70 pt-5">
          <NumberSetting
            id="timer-gap-threshold"
            label="Abwesenheit ab"
            description="Nach dieser Zeit ohne Lebenszeichen fragt FocusFlow, ob die vergangene Zeit als Lernzeit zählen soll. Pausen zählen nie."
            value={draft.gapThresholdSeconds}
            min={60}
            max={600}
            step={30}
            suffix="Sek."
            onChange={(value) => set('gapThresholdSeconds', clampNumber(Math.round(value), 60, 600))}
          />
        </div>
        <SectionHint>
          Der Timer rechnet immer mit gespeicherten Server-Zeitstempeln. Tabwechsel, minimierter Browser, Ruhezustand und ein Neustart führen daher nicht zu falschen Lernzeiten.
        </SectionHint>
      </SettingsSection>

      <PomodoroPanel settings={settings} update={update} />
    </div>
  );
}

export function PomodoroPanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [draft, setDraft] = useState(settings.timer.pomodoro);
  const { saving, run } = useSaveAction();
  useEffect(() => setDraft(settings.timer.pomodoro), [settings.timer.pomodoro]);

  return (
    <SettingsSection
      title="Pomodoro"
      description="Standardwerte für Fokusrunden und Pausen. Auf der Fokus-Seite lassen sich pro Sitzung eigene Werte wählen."
      icon={AlarmClock}
      footer={<SaveButton saving={saving} onClick={() => void run(() => update({ timer: { ...settings.timer, pomodoro: draft } }), 'Pomodoro-Einstellungen gespeichert.')} />}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <NumberSetting
          label="Fokusdauer"
          value={draft.focusMinutes}
          min={1}
          max={240}
          suffix="Min."
          onChange={(value) => setDraft({ ...draft, focusMinutes: clampNumber(Math.round(value), 1, 240) })}
        />
        <NumberSetting
          label="Kurze Pause"
          value={draft.shortBreakMinutes}
          min={1}
          max={120}
          suffix="Min."
          onChange={(value) => setDraft({ ...draft, shortBreakMinutes: clampNumber(Math.round(value), 1, 120) })}
        />
        <NumberSetting
          label="Lange Pause"
          value={draft.longBreakMinutes}
          min={1}
          max={240}
          suffix="Min."
          onChange={(value) => setDraft({ ...draft, longBreakMinutes: clampNumber(Math.round(value), 1, 240) })}
        />
        <NumberSetting
          label="Durchgänge"
          description="Nach dieser Anzahl folgt die lange Pause."
          value={draft.rounds}
          min={1}
          max={20}
          suffix="Runden"
          onChange={(value) => setDraft({ ...draft, rounds: clampNumber(Math.round(value), 1, 20) })}
        />
      </div>
      <ToggleSetting
        id="pomodoro-auto-start"
        label="Automatischer Phasenwechsel"
        description="Startet Pausen und die nächste Fokusrunde automatisch. Wenn deaktiviert, wartet FocusFlow auf deine Bestätigung."
        checked={draft.autoStart}
        onCheckedChange={(checked) => setDraft({ ...draft, autoStart: checked })}
      />
      <SectionHint>
        Nach der letzten Fokusrunde läuft die lange Pause. Danach wird die Sitzung automatisch abgeschlossen. Du kannst die Sitzung jederzeit vorher beenden; die tatsächliche Fokuszeit wird gespeichert.
      </SectionHint>
    </SettingsSection>
  );
}

const WEEKDAYS = [
  { id: 1, label: 'Mo' },
  { id: 2, label: 'Di' },
  { id: 3, label: 'Mi' },
  { id: 4, label: 'Do' },
  { id: 5, label: 'Fr' },
  { id: 6, label: 'Sa' },
  { id: 7, label: 'So' },
];

export function GoalsPanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [draft, setDraft] = useState(settings.goals);
  const { saving, run } = useSaveAction();
  useEffect(() => setDraft(settings.goals), [settings.goals]);

  const toggleDay = (day: number) => {
    const has = draft.activeDays.includes(day);
    setDraft({ ...draft, activeDays: has ? draft.activeDays.filter((d) => d !== day) : [...draft.activeDays, day].sort() });
  };

  return (
    <SettingsSection
      title="Lernziele"
      description="Tages-, Wochen- und Monatsziel für deine Lernzeit."
      icon={Target}
      footer={<SaveButton saving={saving} onClick={() => void run(() => update({ goals: draft }), 'Lernziele gespeichert.')} />}
    >
      <div className="grid gap-5 sm:grid-cols-3">
        <NumberSetting label="Tagesziel" value={draft.dailyMinutes} min={0} max={1440} step={15} suffix="Min." onChange={(value) => setDraft({ ...draft, dailyMinutes: clampNumber(Math.round(value), 0, 1440) })} />
        <NumberSetting label="Wochenziel" value={draft.weeklyMinutes} min={0} max={10080} step={30} suffix="Min." onChange={(value) => setDraft({ ...draft, weeklyMinutes: clampNumber(Math.round(value), 0, 10080) })} />
        <NumberSetting label="Monatsziel" value={draft.monthlyMinutes} min={0} max={44640} step={60} suffix="Min." onChange={(value) => setDraft({ ...draft, monthlyMinutes: clampNumber(Math.round(value), 0, 44640) })} />
      </div>
      <div>
        <p className="mb-2 text-xs font-medium text-muted">Aktive Lerntage</p>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((day) => {
            const active = draft.activeDays.includes(day.id);
            return (
              <Button
                key={day.id}
                type="button"
                variant={active ? 'subtle' : 'outline'}
                size="sm"
                className={cn('w-12', active && 'border-primary/30')}
                onClick={() => toggleDay(day.id)}
                aria-pressed={active}
              >
                {day.label}
              </Button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted">
          An inaktiven Tagen wird dein Tagesziel nicht als verpasst gewertet. Die Ziele gelten zusätzlich zu den Modulzielen.
        </p>
      </div>
      <SectionHint>
        {Math.round(draft.dailyMinutes / 60 * 10) / 10} Stunden pro Tag, {Math.round(draft.weeklyMinutes / 60 * 10) / 10} Stunden pro Woche. Ziele sind Motivation, keine Strafe: verpasste Ziele löschen keine Daten.
      </SectionHint>
    </SettingsSection>
  );
}
