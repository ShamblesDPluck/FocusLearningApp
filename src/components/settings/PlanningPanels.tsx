import { useEffect, useState } from 'react';
import { Bell, CalendarRange, Plus, Volume2, X } from 'lucide-react';
import type { AppSettings } from '@/lib/settings';
import { AMBIENT_SOUNDS } from '@/lib/sounds';
import { Field, Input, Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { toast } from '@/stores/toast';
import { cn } from '@/lib/utils';
import {
  NumberSetting,
  SaveButton,
  SectionHint,
  SettingsSection,
  ToggleSetting,
  clampNumber,
  useSaveAction,
  type SettingsUpdate,
} from './SettingsPrimitives';

const WEEKDAYS = [
  { key: '1', label: 'Montag' },
  { key: '2', label: 'Dienstag' },
  { key: '3', label: 'Mittwoch' },
  { key: '4', label: 'Donnerstag' },
  { key: '5', label: 'Freitag' },
  { key: '6', label: 'Samstag' },
  { key: '7', label: 'Sonntag' },
];

export function PlannerPanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [draft, setDraft] = useState(() => structuredClone(settings.planner));
  const [newFreeDay, setNewFreeDay] = useState('');
  const [bufferPercent, setBufferPercent] = useState(Math.round(settings.planner.bufferRatio * 100));
  const { saving, run } = useSaveAction();
  useEffect(() => {
    setDraft(structuredClone(settings.planner));
    setBufferPercent(Math.round(settings.planner.bufferRatio * 100));
  }, [settings.planner]);

  const setWeekday = (key: string, hours: number) => {
    const minutes = clampNumber(Math.round(hours * 60), 0, 24 * 60);
    setDraft((current) => ({ ...current, weekdayMinutes: { ...current.weekdayMinutes, [key]: minutes } }));
  };

  const addFreeDay = () => {
    if (!newFreeDay) return;
    if (!draft.freeDays.includes(newFreeDay)) {
      setDraft({ ...draft, freeDays: [...draft.freeDays, newFreeDay].sort() });
    }
    setNewFreeDay('');
  };

  const totalWeekly = WEEKDAYS.reduce((sum, day) => sum + (Number(draft.weekdayMinutes[day.key]) || 0), 0) / 60;

  const savePlanner = () => {
    if (draft.earliestHour >= draft.latestHour) {
      toast.error('Ungültige Lernzeit', 'Der Lernbeginn muss vor dem Lernende liegen.');
      return;
    }
    void run(() => update({ planner: { ...draft, bufferRatio: bufferPercent / 100 } }), 'Planungseinstellungen gespeichert.');
  };

  return (
    <SettingsSection
      title="Prüfungsplanung"
      description="Diese Werte verwendet der Lernplaner, um realistische Lernblöcke zu berechnen."
      icon={CalendarRange}
      footer={<SaveButton saving={saving} onClick={savePlanner} />}
    >
      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-[0.8125rem] font-medium">Verfügbare Lernzeit pro Wochentag</p>
            <p className="text-xs text-muted">Maximal pro Tag. Der Planer überschreitet diese Grenzen nie.</p>
          </div>
          <span className="rounded-full border border-border bg-card2 px-2.5 py-1 text-xs tabular-nums text-muted">{totalWeekly.toFixed(1)} Std./Woche</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {WEEKDAYS.map((day) => (
            <label key={day.key} className="rounded-xl border border-border bg-card2/50 p-3">
              <span className="mb-1.5 block text-xs font-medium text-muted">{day.label}</span>
              <span className="flex items-center gap-1.5">
                <Input
                  type="number"
                  min={0}
                  max={18}
                  step={0.5}
                  value={Math.round(((Number(draft.weekdayMinutes[day.key]) || 0) / 60) * 10) / 10}
                  onChange={(event) => setWeekday(day.key, Number(event.target.value))}
                  className="h-8 text-right text-[0.8125rem] tabular-nums"
                  aria-label={`Verfügbare Lernzeit ${day.label} in Stunden`}
                />
                <span className="text-xs text-muted">Std.</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Lernbeginn frühestens">
          <Select value={String(draft.earliestHour)} onChange={(event) => setDraft({ ...draft, earliestHour: Number(event.target.value) })}>
            {Array.from({ length: 17 }, (_, i) => i + 6).map((hour) => (
              <option key={hour} value={hour}>{String(hour).padStart(2, '0')}:00 Uhr</option>
            ))}
          </Select>
        </Field>
        <Field label="Lernende spätestens" hint="Muss nach dem Lernbeginn liegen.">
          <Select value={String(draft.latestHour)} onChange={(event) => setDraft({ ...draft, latestHour: Number(event.target.value) })}>
            {Array.from({ length: 17 }, (_, i) => i + 8).map((hour) => (
              <option key={hour} value={hour}>{String(hour).padStart(2, '0')}:00 Uhr</option>
            ))}
          </Select>
        </Field>
        <NumberSetting label="Bevorzugte Sitzungsdauer" value={draft.sessionMinutes} min={15} max={180} step={5} suffix="Min." onChange={(value) => setDraft({ ...draft, sessionMinutes: clampNumber(Math.round(value), 15, 180) })} />
        <NumberSetting label="Pause zwischen Sitzungen" value={draft.breakMinutes} min={0} max={60} step={5} suffix="Min." onChange={(value) => setDraft({ ...draft, breakMinutes: clampNumber(Math.round(value), 0, 60) })} />
        <NumberSetting label="Puffertage vor Prüfungen" description="In diesen Tagen plant der Planer keine neuen Lernblöcke für die Prüfung." value={draft.bufferDays} min={0} max={14} suffix="Tage" onChange={(value) => setDraft({ ...draft, bufferDays: clampNumber(Math.round(value), 0, 14) })} />
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-[0.8125rem] font-medium">Pufferanteil</span>
            <span className="text-xs tabular-nums text-muted">{bufferPercent} %</span>
          </div>
          <Slider value={[bufferPercent]} min={0} max={50} step={5} onValueChange={([value]) => setBufferPercent(value)} aria-label="Pufferanteil der Lernzeit" />
          <p className="mt-1 text-xs text-muted">Reserviert einen Teil jeder Tageskapazität für Unvorhergesehenes.</p>
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-medium text-muted">Persönliche freie Tage</p>
        <div className="flex flex-wrap items-end gap-2">
          <Input type="date" value={newFreeDay} onChange={(event) => setNewFreeDay(event.target.value)} className="w-44" aria-label="Freier Tag" />
          <Button variant="secondary" size="sm" onClick={addFreeDay} disabled={!newFreeDay}>
            <Plus className="h-4 w-4" /> Hinzufügen
          </Button>
        </div>
        {draft.freeDays.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {draft.freeDays.map((day) => (
              <span key={day} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card2 py-1 pl-2.5 pr-1.5 text-xs">
                {new Date(`${day}T00:00:00`).toLocaleDateString('de-DE', { day: '2-digit', month: 'short', year: 'numeric' })}
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, freeDays: draft.freeDays.filter((d) => d !== day) })}
                  className="flex h-5 w-5 items-center justify-center rounded-full text-muted hover:bg-hover hover:text-danger"
                  aria-label={`Freien Tag ${day} entfernen`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs text-muted">Noch keine freien Tage eingetragen.</p>
        )}
      </div>

      <SectionHint>
        Der Planer berücksichtigt zusätzlich Prüfungstermine, vorhandene Kalendertermine, fixierte Lernblöcke, Wiederholungstage und bereits gelernte Zeit. Fehlende Stunden werden transparent angezeigt, statt Zeit zu erfinden.
      </SectionHint>
    </SettingsSection>
  );
}

export function NotificationsPanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [draft, setDraft] = useState(settings.notifications);
  const [permission, setPermission] = useState<string>(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'));
  const { saving, run } = useSaveAction();
  useEffect(() => setDraft(settings.notifications), [settings.notifications]);

  const requestPermission = async () => {
    if (typeof Notification === 'undefined') {
      setPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
    } catch {
      setPermission('denied');
    }
  };

  return (
    <SettingsSection
      title="Benachrichtigungen"
      description="Optionale Erinnerungen. Sie funktionieren nur, solange FocusFlow im Browser geöffnet ist."
      icon={Bell}
      footer={<SaveButton saving={saving} onClick={() => void run(() => update({ notifications: draft }), 'Benachrichtigungseinstellungen gespeichert.')} />}
    >
      <ToggleSetting id="notifications-enabled" label="Benachrichtigungen aktivieren" description="Oberste Ebene für alle Erinnerungen." checked={draft.enabled} onCheckedChange={(checked) => setDraft({ ...draft, enabled: checked })} />
      <div className={cn('space-y-5 pl-0 sm:pl-4', !draft.enabled && 'pointer-events-none opacity-50')}>
        <ToggleSetting id="notifications-timer" label="Ende einer Timerphase melden" description="Zeigt eine Systembenachrichtigung, wenn eine Fokus- oder Pausenphase endet." checked={draft.timerEnd} onCheckedChange={(checked) => setDraft({ ...draft, timerEnd: checked })} />
        <ToggleSetting id="notifications-reminders" label="Tägliche Lern-Erinnerung" description="Erinnert dich zur gewählten Uhrzeit, falls du noch nicht gelernt hast." checked={draft.reminders} onCheckedChange={(checked) => setDraft({ ...draft, reminders: checked })} />
        <Field label="Uhrzeit der täglichen Erinnerung">
          <Input type="time" value={draft.dailyReminderTime} onChange={(event) => setDraft({ ...draft, dailyReminderTime: event.target.value })} className="w-40" />
        </Field>
        <ToggleSetting id="notifications-exams" label="Prüfungserinnerungen" description="Erinnert an nahende Prüfungen und offene Lernpläne." checked={draft.examReminders} onCheckedChange={(checked) => setDraft({ ...draft, examReminders: checked })} />
        <ToggleSetting id="notifications-tasks" label="Fällige Aufgaben melden" description="Weist auf heute fällige und überfällige Aufgaben hin." checked={draft.dueTaskReminders} onCheckedChange={(checked) => setDraft({ ...draft, dueTaskReminders: checked })} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card2/60 px-3.5 py-3">
        <div>
          <p className="text-[0.8125rem] font-medium">Browser-Berechtigung</p>
          <p className="text-xs text-muted">
            Status: {permission === 'granted' ? 'Erlaubt' : permission === 'denied' ? 'Abgelehnt' : permission === 'unsupported' ? 'Nicht unterstützt' : 'Noch nicht angefragt'}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void requestPermission()} disabled={permission === 'granted' || permission === 'unsupported'}>
          Berechtigung anfragen
        </Button>
      </div>
    </SettingsSection>
  );
}

export function SoundsPanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [masterVolume, setMasterVolume] = useState(settings.sounds.masterVolume);
  const [muted, setMuted] = useState(settings.sounds.muted);
  const { saving, run } = useSaveAction();
  useEffect(() => {
    setMasterVolume(settings.sounds.masterVolume);
    setMuted(settings.sounds.muted);
  }, [settings.sounds.masterVolume, settings.sounds.muted]);

  const activeCount = Object.keys(settings.sounds.activeMix || {}).length;

  return (
    <SettingsSection
      title="Sounds"
      description="Globale Lautstärke für Hintergrundgeräusche. Die Auswahl der Klänge erfolgt auf der Fokus-Seite."
      icon={Volume2}
      footer={<SaveButton saving={saving} onClick={() => void run(() => update({ sounds: { ...settings.sounds, masterVolume, muted } }), 'Sound-Einstellungen gespeichert.')} />}
    >
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-[0.8125rem] font-medium">Master-Lautstärke</span>
          <span className="text-xs tabular-nums text-muted">{masterVolume} %</span>
        </div>
        <Slider value={[masterVolume]} min={0} max={100} step={5} onValueChange={([value]) => setMasterVolume(value)} aria-label="Master-Lautstärke" />
      </div>
      <ToggleSetting id="sounds-muted" label="Alle Hintergrundgeräusche stummschalten" description="Timer-Alarme bleiben davon unberührt." checked={muted} onCheckedChange={setMuted} />
      <div className="rounded-xl border border-border bg-card2/60 p-3.5">
        <p className="text-[0.8125rem] font-medium">Aktiver Sound-Mix</p>
        <p className="mt-0.5 text-xs text-muted">
          {activeCount > 0 ? `${activeCount} Klänge aktiv.` : 'Noch kein Mix aktiv.'} Die 12 lokalen Geräuschkulissen und gespeicherten Mixes verwaltest du auf der Fokus-Seite.
        </p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {AMBIENT_SOUNDS.slice(0, 6).map((sound) => (
            <span key={sound.id} className="rounded-full border border-border px-2 py-0.5 text-[0.7rem] text-muted">
              {sound.name}
            </span>
          ))}
          <span className="rounded-full border border-border px-2 py-0.5 text-[0.7rem] text-muted">+6 weitere</span>
        </div>
      </div>
    </SettingsSection>
  );
}
