import { useEffect, useState, type ReactNode } from 'react';
import {
  Bookmark,
  Brain,
  ChevronDown,
  Hourglass,
  Info,
  RotateCcw,
  Save,
  ShieldCheck,
  Timer,
  Trash2,
  Waves,
  X,
} from 'lucide-react';
import { formatMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useSettings } from '@/stores/settings';
import {
  COUNTDOWN_PRESETS,
  modeLabel,
  POMODORO_PRESETS,
  STUDY_METHODS,
  TIMER_MODES,
} from './timerMath';
import type { TimerContextData, TimerDraft, TimerTemplate } from './types';
import type { SoundMix } from './types';

interface TimerSetupFormProps {
  draft: TimerDraft;
  onChange: (patch: Partial<TimerDraft>) => void;
  context: TimerContextData;
  templates: TimerTemplate[];
  onApplyTemplate: (id: string) => void;
  onDeleteTemplate: (id: string) => void;
  onSaveTemplate: () => void;
  onSelectTask: (taskId: string) => void;
  mixes: SoundMix[];
  soundMixId: string;
  onSoundMixChange: (id: string) => void;
}

function StageSelect({
  id,
  label,
  value,
  onChange,
  disabled,
  children,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-white/60">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          className="focus-field"
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" aria-hidden="true" />
      </div>
      {hint ? <p className="mt-1 text-[0.6875rem] leading-snug text-white/40">{hint}</p> : null}
    </div>
  );
}

function NumberField({
  id,
  label,
  value,
  onChange,
  min,
  max,
  suffix = 'Min.',
  hint,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  suffix?: string;
  hint?: string;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-white/60">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={Number.isFinite(value) && value !== 0 ? value : ''}
          onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))}
          onBlur={(event) => {
            const raw = event.target.value === '' ? NaN : Number(event.target.value);
            if (!Number.isFinite(raw)) onChange(min);
            else if (raw < min) onChange(min);
            else if (raw > max) onChange(max);
          }}
          className="focus-field pr-11 tabular-nums"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[0.6875rem] text-white/40">{suffix}</span>
      </div>
      {hint ? <p className="mt-1 text-[0.6875rem] leading-snug text-white/40">{hint}</p> : null}
    </div>
  );
}

function InfoBox({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs leading-relaxed text-white/65">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/45" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const chipActive =
  'border-transparent bg-white text-slate-950 shadow-sm';
const chipIdle =
  'border-white/12 bg-white/[0.05] text-white/70 hover:bg-white/10 hover:text-white';

export function TimerSetupForm({
  draft,
  onChange,
  context,
  templates,
  onApplyTemplate,
  onDeleteTemplate,
  onSaveTemplate,
  onSelectTask,
  mixes,
  soundMixId,
  onSoundMixChange,
}: TimerSetupFormProps) {
  const settings = useSettings();
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [tagInput, setTagInput] = useState('');

  useEffect(() => {
    if (selectedTemplateId && !templates.some((template) => template.id === selectedTemplateId)) {
      setSelectedTemplateId('');
    }
  }, [templates, selectedTemplateId]);

  const topics = context.topics.filter((topic) => topic.moduleId === draft.moduleId);
  const tasks = draft.moduleId
    ? context.tasks.filter((task) => !task.moduleId || task.moduleId === draft.moduleId)
    : context.tasks;
  const selectedModule = context.modules.find((module) => module.id === draft.moduleId);
  const selectedTask = context.tasks.find((task) => task.id === draft.taskId);

  const commitTags = (raw?: string) => {
    const source = raw ?? tagInput;
    const parts = source
      .split(/[,;]/)
      .map((part) => part.trim().slice(0, 30))
      .filter(Boolean);
    if (parts.length === 0) {
      setTagInput('');
      return;
    }
    const next = Array.from(new Set([...draft.tags, ...parts])).slice(0, 12);
    onChange({ tags: next });
    setTagInput('');
  };

  const mode = draft.mode;
  const pomodoro = draft.pomodoro;
  const deepWorkRules = settings.timer.deepWorkRules.rules ?? [];
  const focusTotal = pomodoro.focusMinutes * pomodoro.rounds;

  return (
    <div className="flex h-full flex-col">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-white/40">Fokus-Timer</p>
          <h3 className="mt-0.5 text-[1.02rem] font-semibold text-white">Sitzung vorbereiten</h3>
          <p className="mt-0.5 text-xs text-white/50">{TIMER_MODES.find((item) => item.id === mode)?.description}</p>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Bookmark className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" aria-hidden="true" />
          <select
            aria-label="Timer-Vorlage laden"
            value={selectedTemplateId}
            onChange={(event) => {
              const id = event.target.value;
              setSelectedTemplateId(id);
              if (id) onApplyTemplate(id);
            }}
            className="focus-field h-8 pl-8 text-xs"
          >
            <option value="">{templates.length === 0 ? 'Noch keine Vorlagen' : 'Vorlage laden …'}</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name} · {modeLabel(template.mode)}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={onSaveTemplate}
          title="Aktuelle Einstellungen als Vorlage speichern"
          aria-label="Aktuelle Einstellungen als Vorlage speichern"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-white/65 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <Save className="h-3.5 w-3.5" />
        </button>
        {selectedTemplateId ? (
          <button
            type="button"
            onClick={() => {
              onDeleteTemplate(selectedTemplateId);
              setSelectedTemplateId('');
            }}
            title="Ausgewählte Vorlage löschen"
            aria-label="Ausgewählte Vorlage löschen"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-white/65 transition-colors hover:bg-danger/20 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      <div className="flex-1 space-y-5">
        {/* ---------- Modusspezifische Einstellungen ---------- */}
        <section>
          <p className="mb-2 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-white/40">Timer</p>

          {mode === 'pomodoro' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {POMODORO_PRESETS.map((preset) => {
                  const active =
                    pomodoro.focusMinutes === preset.focusMinutes &&
                    pomodoro.shortBreakMinutes === preset.shortBreakMinutes &&
                    pomodoro.longBreakMinutes === preset.longBreakMinutes;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        onChange({
                          pomodoro: {
                            ...pomodoro,
                            focusMinutes: preset.focusMinutes,
                            shortBreakMinutes: preset.shortBreakMinutes,
                            longBreakMinutes: preset.longBreakMinutes,
                          },
                        })
                      }
                      className={cn(
                        'h-8 rounded-lg border px-2.5 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40',
                        active ? chipActive : chipIdle,
                      )}
                      aria-pressed={active}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <NumberField id="pomo-focus" label="Fokus" value={pomodoro.focusMinutes} onChange={(value) => onChange({ pomodoro: { ...pomodoro, focusMinutes: value } })} min={1} max={240} />
                <NumberField id="pomo-rounds" label="Durchgänge" value={pomodoro.rounds} onChange={(value) => onChange({ pomodoro: { ...pomodoro, rounds: value } })} min={1} max={20} suffix="×" />
                <NumberField id="pomo-short" label="Kurze Pause" value={pomodoro.shortBreakMinutes} onChange={(value) => onChange({ pomodoro: { ...pomodoro, shortBreakMinutes: value } })} min={1} max={120} />
                <NumberField id="pomo-long" label="Lange Pause" value={pomodoro.longBreakMinutes} onChange={(value) => onChange({ pomodoro: { ...pomodoro, longBreakMinutes: value } })} min={1} max={240} />
              </div>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <input
                  type="checkbox"
                  checked={pomodoro.autoStart}
                  onChange={(event) => onChange({ pomodoro: { ...pomodoro, autoStart: event.target.checked } })}
                  className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]"
                />
                <span>
                  <span className="block text-xs font-medium text-white/85">Automatischer Phasenwechsel</span>
                  <span className="mt-0.5 block text-[0.6875rem] leading-snug text-white/45">
                    {pomodoro.autoStart
                      ? 'Nach jeder Fokusphase startet die Pause automatisch, danach der nächste Durchgang.'
                      : 'Nach jeder Phase wartet der Timer auf deinen Klick – du bestimmst das Tempo.'}
                  </span>
                </span>
              </label>
              <p className="text-[0.6875rem] leading-relaxed text-white/45">
                {pomodoro.rounds} {pomodoro.rounds === 1 ? 'Durchgang' : 'Durchgänge'} · {formatMinutes(focusTotal)} geplante Fokuszeit · Pausen {pomodoro.shortBreakMinutes} Min. (kurz) / {pomodoro.longBreakMinutes} Min. (lang)
              </p>
            </div>
          ) : null}

          {mode === 'countdown' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {COUNTDOWN_PRESETS.map((minutes) => {
                  const active = draft.countdownMinutes === minutes;
                  return (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => onChange({ countdownMinutes: minutes })}
                      className={cn(
                        'h-8 rounded-lg border px-2.5 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40',
                        active ? chipActive : chipIdle,
                      )}
                      aria-pressed={active}
                    >
                      {minutes} Min.
                    </button>
                  );
                })}
              </div>
              <NumberField
                id="countdown-minutes"
                label="Eigene Dauer"
                value={draft.countdownMinutes}
                onChange={(value) => onChange({ countdownMinutes: value })}
                min={1}
                max={1440}
                hint={draft.countdownMinutes > 0 ? `Entspricht ${formatMinutes(draft.countdownMinutes)}. Während der Sitzung kannst du jederzeit verlängern.` : '1 bis 1440 Minuten.'}
              />
            </div>
          ) : null}

          {mode === 'stopwatch' ? (
            <InfoBox>
              <strong className="text-white/85">Unbegrenzte Zeiterfassung.</strong> Die Stoppuhr läuft, bis du sie beendest. Pausiere jederzeit und halte mit „Runde“ Zwischenzeiten fest – ideal für Übungsblöcke oder offene Lernphasen.
            </InfoBox>
          ) : null}

          {mode === 'flowtime' ? (
            <InfoBox>
              <strong className="text-white/85">Lernen im eigenen Rhythmus.</strong> Kein Zeitlimit, keine erzwungenen Pausen. Wenn du eine Pause brauchst, startest du sie direkt im Timer; FocusFlow schlägt dir ab 25 Minuten Fokus eine passende Pausenlänge vor. Pausen zählen nie als Lernzeit.
            </InfoBox>
          ) : null}

          {mode === 'deep_work' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChange({ deepWorkMinutes: 0 })}
                  className={cn(
                    'h-9 rounded-xl border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40',
                    draft.deepWorkMinutes === 0 ? chipActive : chipIdle,
                  )}
                  aria-pressed={draft.deepWorkMinutes === 0}
                >
                  Ohne Zeitlimit
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ deepWorkMinutes: draft.deepWorkMinutes > 0 ? draft.deepWorkMinutes : 50 })}
                  className={cn(
                    'h-9 rounded-xl border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40',
                    draft.deepWorkMinutes > 0 ? chipActive : chipIdle,
                  )}
                  aria-pressed={draft.deepWorkMinutes > 0}
                >
                  Mit Zeitlimit
                </button>
              </div>
              {draft.deepWorkMinutes > 0 ? (
                <NumberField
                  id="deepwork-minutes"
                  label="Deep-Work-Dauer"
                  value={draft.deepWorkMinutes}
                  onChange={(value) => onChange({ deepWorkMinutes: value })}
                  min={1}
                  max={1440}
                  hint={`Nach ${formatMinutes(draft.deepWorkMinutes)} endet die Sitzung automatisch mit Alarm.`}
                />
              ) : null}
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-white/80">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" /> Deine Fokusregeln
                </p>
                {deepWorkRules.length > 0 ? (
                  <ul className="space-y-1 text-[0.6875rem] leading-relaxed text-white/55">
                    {deepWorkRules.map((rule) => (
                      <li key={rule} className="flex items-start gap-1.5">
                        <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-white/35" aria-hidden="true" />
                        {rule}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[0.6875rem] text-white/45">Keine Fokusregeln festgelegt – du kannst sie in den Einstellungen ergänzen.</p>
                )}
              </div>
              <p className="text-[0.6875rem] leading-relaxed text-white/45">
                Beim Start öffnet sich automatisch die minimale Vollbildansicht. Mit <kbd className="rounded border border-white/15 px-1 text-[0.625rem]">Esc</kbd> oder <kbd className="rounded border border-white/15 px-1 text-[0.625rem]">F</kbd> kannst du sie verlassen, ohne die Sitzung zu beenden.
              </p>
            </div>
          ) : null}
        </section>

        {/* ---------- Lernkontext ---------- */}
        <section className="space-y-3">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-white/40">Lernkontext</p>
          <StageSelect
            id="setup-module"
            label="Studienfach"
            value={draft.moduleId}
            onChange={(value) => onChange({ moduleId: value, topicId: '' })}
          >
            <option value="">Kein Fach</option>
            {context.modules.map((module) => (
              <option key={module.id} value={module.id}>
                {module.name}
              </option>
            ))}
          </StageSelect>

          <StageSelect
            id="setup-topic"
            label="Unterthema"
            value={draft.topicId}
            onChange={(value) => onChange({ topicId: value })}
            disabled={!draft.moduleId || topics.length === 0}
            hint={!draft.moduleId ? 'Wähle zuerst ein Studienfach.' : topics.length === 0 ? 'Für dieses Fach sind noch keine Unterthemen angelegt.' : undefined}
          >
            <option value="">{!draft.moduleId ? 'Erst Fach wählen' : topics.length === 0 ? 'Keine Unterthemen vorhanden' : 'Kein Unterthema'}</option>
            {topics.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.name}
              </option>
            ))}
          </StageSelect>

          <StageSelect
            id="setup-task"
            label="Aufgabe"
            value={draft.taskId}
            onChange={onSelectTask}
            hint={selectedTask?.dueDate ? `Fällig: ${new Date(selectedTask.dueDate).toLocaleDateString('de-DE')}` : undefined}
          >
            <option value="">Keine Aufgabe</option>
            {tasks.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title.length > 56 ? `${task.title.slice(0, 56)}…` : task.title}
              </option>
            ))}
          </StageSelect>

          <StageSelect
            id="setup-method"
            label="Lernmethode"
            value={draft.method}
            onChange={(value) => onChange({ method: value })}
          >
            <option value="">Keine Methode gewählt</option>
            {STUDY_METHODS.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </StageSelect>

          <div>
            <label htmlFor="setup-goal" className="mb-1.5 block text-xs font-medium text-white/60">
              Lernziel für diese Sitzung
            </label>
            <input
              id="setup-goal"
              type="text"
              value={draft.goal}
              onChange={(event) => onChange({ goal: event.target.value })}
              placeholder="z. B. Kapitel 4 verstehen und 5 Aufgaben rechnen"
              maxLength={500}
              className="focus-field"
            />
          </div>

          <div>
            <label htmlFor="setup-tags" className="mb-1.5 block text-xs font-medium text-white/60">
              Tags
            </label>
            <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-xl border border-white/11 bg-[rgba(7,10,17,0.55)] px-2 py-1.5 transition-colors focus-within:border-indigo-300/70 focus-within:ring-2 focus-within:ring-indigo-400/20">
              {draft.tags.map((tag) => (
                <span key={tag} className="focus-chip border-white/15 bg-white/10 pr-1 text-white/85">
                  {tag}
                  <button
                    type="button"
                    onClick={() => onChange({ tags: draft.tags.filter((item) => item !== tag) })}
                    className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full text-white/55 hover:bg-white/15 hover:text-white"
                    aria-label={`Tag ${tag} entfernen`}
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
              <input
                id="setup-tags"
                type="text"
                value={tagInput}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value.includes(',')) commitTags(value);
                  else setTagInput(value);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    commitTags();
                  } else if (event.key === 'Backspace' && !tagInput && draft.tags.length > 0) {
                    onChange({ tags: draft.tags.slice(0, -1) });
                  }
                }}
                onBlur={() => {
                  if (tagInput.trim()) commitTags();
                }}
                placeholder={draft.tags.length === 0 ? 'Tag eingeben und Enter drücken …' : 'Weiterer Tag …'}
                maxLength={30}
                className="h-6 min-w-[110px] flex-1 bg-transparent text-[0.8125rem] text-white outline-none placeholder:text-white/35"
              />
            </div>
          </div>

          <StageSelect
            id="setup-sound"
            label="Hintergrundgeräusche (Sound-Mix)"
            value={soundMixId}
            onChange={onSoundMixChange}
            hint={mixes.length === 0 ? 'Noch keine Mixes gespeichert – erstelle deinen ersten Mix unten im Sound-Mixer.' : 'Der gewählte Mix wird beim Start geladen und läuft während der Sitzung.'}
          >
            <option value="">Kein Mix</option>
            {mixes.map((mix) => (
              <option key={mix.id} value={mix.id}>
                {mix.name}
              </option>
            ))}
          </StageSelect>

          {selectedModule ? (
            <p className="flex items-center gap-1.5 text-[0.6875rem] text-white/45">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: selectedModule.color || '#818CF8' }} aria-hidden="true" />
              Fach ausgewählt: {selectedModule.name}
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
