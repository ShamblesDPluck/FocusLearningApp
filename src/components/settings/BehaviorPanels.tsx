import { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Keyboard, LockKeyhole, Plus, RefreshCw, ShieldCheck, Sparkles, Trophy, Zap } from 'lucide-react';
import type { AppSettings } from '@/lib/settings';
import { api, extractErrorMessage } from '@/lib/api';
import { toast } from '@/stores/toast';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Badge } from '@/components/ui/badge';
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

function normalizeCapturedKey(event: KeyboardEvent): string | null {
  if (event.key === 'Escape') return null;
  if (event.code === 'Space' || event.key === ' ') return 'Space';
  if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) return event.key.toUpperCase();
  return null;
}

function KeyCapture({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    if (!capturing) return;
    const handler = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        setCapturing(false);
        return;
      }
      const next = normalizeCapturedKey(event);
      if (next) {
        onChange(next);
        setCapturing(false);
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [capturing, onChange]);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => setCapturing(true)}
      className={cn(
        'inline-flex h-8 min-w-20 items-center justify-center rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-50',
        capturing ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card2 text-foreground hover:bg-hover',
      )}
    >
      {capturing ? 'Taste drücken …' : value === 'Space' ? 'Leertaste' : value || '–'}
    </button>
  );
}

const SHORTCUT_FIELDS: { key: keyof AppSettings['shortcuts']; label: string; description: string }[] = [
  { key: 'toggleTimer', label: 'Timer starten / pausieren', description: 'Auf der Fokus-Seite' },
  { key: 'fullscreen', label: 'Fokus-Vollbild', description: 'Auf der Fokus-Seite' },
  { key: 'miniTimer', label: 'Mini-Timer öffnen', description: 'Während einer Sitzung' },
  { key: 'quickNote', label: 'Schnellnotiz', description: 'Öffnet die Fokus-Seite mit Notizdialog' },
  { key: 'newTask', label: 'Neue Aufgabe', description: 'Öffnet den Aufgabendialog' },
];

export function ShortcutsPanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [draft, setDraft] = useState(settings.shortcuts);
  const [error, setError] = useState('');
  const { saving, run } = useSaveAction();
  useEffect(() => {
    setDraft(settings.shortcuts);
    setError('');
  }, [settings.shortcuts]);

  const changeBinding = (key: keyof AppSettings['shortcuts'], value: string) => {
    const conflict = SHORTCUT_FIELDS.find((field) => field.key !== key && draft[field.key] === value);
    if (conflict) {
      setError(`Diese Taste wird bereits für „${conflict.label}“ verwendet.`);
      return;
    }
    setError('');
    setDraft({ ...draft, [key]: value });
  };

  const resetDefaults = () => {
    setDraft({
      enabled: true,
      toggleTimer: 'Space',
      fullscreen: 'F',
      miniTimer: 'M',
      quickNote: 'N',
      newTask: 'T',
      search: 'Ctrl+K',
      close: 'Escape',
    });
    setError('');
  };

  return (
    <SettingsSection
      title="Tastenkürzel"
      description="Kürzel gelten nur innerhalb der aktiven FocusFlow-Web-App und nicht in Eingabefeldern."
      icon={Keyboard}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={resetDefaults}>Standard</Button>
          <SaveButton
            saving={saving}
            onClick={() => {
              if (error) {
                toast.error('Tastenkürzel nicht gespeichert', error);
                return;
              }
              void run(() => update({ shortcuts: draft }), 'Tastenkürzel gespeichert.');
            }}
          />
        </>
      }
    >
      <ToggleSetting
        id="shortcuts-enabled"
        label="Tastenkürzel aktivieren"
        description="Strg + K für die globale Suche bleibt auch deaktiviert verfügbar."
        checked={draft.enabled}
        onCheckedChange={(checked) => setDraft({ ...draft, enabled: checked })}
      />
      <div className={cn('divide-y divide-border rounded-xl border border-border bg-card2/40', !draft.enabled && 'opacity-55')}>
        {SHORTCUT_FIELDS.map((field) => (
          <div key={field.key} className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="text-[0.8125rem] font-medium">{field.label}</p>
              <p className="text-xs text-muted">{field.description}</p>
            </div>
            <KeyCapture value={String(draft[field.key] ?? '')} onChange={(value) => changeBinding(field.key, value)} disabled={!draft.enabled} />
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <div>
            <p className="text-[0.8125rem] font-medium">Globale Suche</p>
            <p className="text-xs text-muted">Fest belegt, Konflikt mit Browser-Kürzeln vermeiden</p>
          </div>
          <span className="rounded-lg border border-border bg-card2 px-3 py-1.5 text-xs text-muted">Strg + K</span>
        </div>
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <div>
            <p className="text-[0.8125rem] font-medium">Dialog / Vollbild schließen</p>
            <p className="text-xs text-muted">Browser und Dialoge verhalten sich wie gewohnt</p>
          </div>
          <span className="rounded-lg border border-border bg-card2 px-3 py-1.5 text-xs text-muted">Esc</span>
        </div>
      </div>
      {error ? <p className="text-xs text-danger" role="alert">{error}</p> : null}
      <SectionHint>
        Einzelne Buchstaben werden nur ausgelöst, wenn kein Textfeld fokussiert ist. Kürzel wie Strg+T, Strg+W oder Alt+Tab gehören dem Browser bzw. Windows und werden nicht verändert.
      </SectionHint>
    </SettingsSection>
  );
}

interface BlockedStats {
  total: number;
  today: number;
  byDomain: { domain: string; count: number }[];
}

export function FocusRulesPanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [draft, setDraft] = useState(settings.focusRules);
  const [token, setToken] = useState('');
  const [tokenLoading, setTokenLoading] = useState(false);
  const [stats, setStats] = useState<BlockedStats | null>(null);
  const [statsError, setStatsError] = useState('');
  const [rotateOpen, setRotateOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { saving, run } = useSaveAction();
  useEffect(() => setDraft(settings.focusRules), [settings.focusRules]);

  const loadToken = async () => {
    setTokenLoading(true);
    try {
      const response = await api.get<{ token: string }>('/extension/token');
      setToken(response.token);
      return response.token;
    } catch (error) {
      toast.error('Erweiterungs-Token konnte nicht geladen werden', extractErrorMessage(error));
      return '';
    } finally {
      setTokenLoading(false);
    }
  };

  const loadStats = async (value = token) => {
    if (!value) return;
    setStatsError('');
    try {
      const response = await fetch(api.rawUrl('/extension/stats'), {
        headers: { 'x-extension-token': value },
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`Server antwortet mit ${response.status}.`);
      setStats((await response.json()) as BlockedStats);
    } catch (error) {
      setStatsError(extractErrorMessage(error));
    }
  };

  useEffect(() => {
    void loadToken().then((value) => {
      if (value) void loadStats(value);
    });
    // Token nur einmal laden; Rotation lädt neu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rotateToken = async () => {
    try {
      const response = await api.post<{ token: string }>('/extension/token/rotate');
      setToken(response.token);
      await loadStats(response.token);
      toast.success('Neues Erweiterungs-Token erzeugt', 'Trage es in den Optionen der Browser-Erweiterung neu ein.');
    } catch (error) {
      toast.error('Token konnte nicht erneuert werden', extractErrorMessage(error));
    }
  };

  const copyToken = async () => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      toast.success('Token kopiert');
    } catch {
      toast.error('Kopieren fehlgeschlagen', 'Markiere den Token und kopiere ihn manuell.');
    }
  };

  const addRule = () => setDraft({ ...draft, rules: [...draft.rules, ''] });

  return (
    <div className="space-y-5">
      <SettingsSection
        title="Fokusregeln"
        description="Deine persönlichen Regeln für ungestörtes Lernen."
        icon={ShieldCheck}
        footer={<SaveButton saving={saving} onClick={() => void run(() => update({ focusRules: draft, timer: { ...settings.timer, deepWorkRules: { ...settings.timer.deepWorkRules, rules: draft.rules.filter(Boolean) } } }), 'Fokusregeln gespeichert.')} />}
      >
        <ToggleSetting id="focus-shield" label="Ablenkungsschutz anzeigen" description="Zeigt Hinweise zum Ablenkungsschutz und zur Browser-Erweiterung." checked={draft.shield} onCheckedChange={(checked) => setDraft({ ...draft, shield: checked })} />
        <ToggleSetting id="focus-strict" label="Strenger Fokusmodus" description="Blendet während Fokussitzungen zusätzliche Ablenkungen aus und erinnert deutlicher an die Regeln." checked={draft.strictMode} onCheckedChange={(checked) => setDraft({ ...draft, strictMode: checked })} />
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-[0.8125rem] font-medium">Meine Fokusregeln</p>
            <Button variant="secondary" size="xs" onClick={addRule}>
              <Plus className="h-3.5 w-3.5" /> Regel
            </Button>
          </div>
          <div className="space-y-2">
            {draft.rules.map((rule, index) => (
              <div key={index} className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-card2 text-[0.7rem] font-medium text-muted">{index + 1}</span>
                <Input
                  value={rule}
                  onChange={(event) => {
                    const rules = [...draft.rules];
                    rules[index] = event.target.value;
                    setDraft({ ...draft, rules });
                  }}
                  placeholder="Zum Beispiel: Handy in einen anderen Raum legen"
                  maxLength={160}
                />
                <Button variant="ghost" size="icon-sm" onClick={() => setDraft({ ...draft, rules: draft.rules.filter((_, i) => i !== index) })} aria-label="Regel entfernen">
                  ×
                </Button>
              </div>
            ))}
            {draft.rules.length === 0 ? <p className="text-xs text-muted">Noch keine Regeln. Füge deine erste Fokusregel hinzu.</p> : null}
          </div>
        </div>
        <SectionHint>
          Die Regeln erscheinen in der Deep-Work-Ansicht und im Fokus-Setup. Sie werden nie erzwungen – sie erinnern dich an deine eigenen Vorgaben.
        </SectionHint>
      </SettingsSection>

      <SettingsSection
        title="Browser-Erweiterung"
        description="Optionaler Ablenkungsschutz für Chrome und Microsoft Edge."
        icon={LockKeyhole}
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" size="sm" onClick={() => setRotateOpen(true)} disabled={!token}>Token erneuern</Button>
            <Button variant="secondary" size="sm" onClick={() => void loadStats()} disabled={!token}>Statistik aktualisieren</Button>
          </div>
        }
      >
        <div className="rounded-xl border border-border bg-card2/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[0.8125rem] font-medium">Erweiterungs-Token</p>
            <button type="button" onClick={() => void copyToken()} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs hover:bg-hover">
              {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Kopiert' : 'Kopieren'}
            </button>
          </div>
          <code className="mt-2 block break-all rounded-lg border border-border bg-bg px-3 py-2 text-[0.72rem] text-muted">
            {tokenLoading ? 'Wird geladen …' : token || 'Token konnte noch nicht geladen werden.'}
          </code>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Trage diesen Token in den Optionen der Erweiterung ein. Die Erweiterung erhält damit ausschließlich Zugriff auf den lokalen Timer-Status und die Blockierstatistik.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-card2/50 p-3">
            <p className="text-xs text-muted">Blockiert heute</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{stats?.today ?? '–'}</p>
          </div>
          <div className="rounded-xl border border-border bg-card2/50 p-3">
            <p className="text-xs text-muted">Blockiert insgesamt</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{stats?.total ?? '–'}</p>
          </div>
          <div className="rounded-xl border border-border bg-card2/50 p-3">
            <p className="text-xs text-muted">Häufigste Domain</p>
            <p className="mt-1 truncate text-[0.8125rem] font-medium">{stats?.byDomain?.[0]?.domain ?? '–'}</p>
          </div>
        </div>
        {statsError ? <p className="text-xs text-danger">{statsError}</p> : null}
        <div className="rounded-xl border border-dashed border-border p-4">
          <p className="text-[0.8125rem] font-medium">So installierst du die Erweiterung</p>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-muted">
            <li>Chrome/Edge öffnen und <code className="rounded bg-card2 px-1">chrome://extensions</code> bzw. <code className="rounded bg-card2 px-1">edge://extensions</code> aufrufen.</li>
            <li>Entwicklermodus einschalten und <strong className="text-foreground">Entpackte Erweiterung laden</strong> wählen.</li>
            <li>Den Ordner <code className="rounded bg-card2 px-1">extension</code> aus dem FocusFlow-Projektordner auswählen.</li>
            <li>Erweiterungsoptionen öffnen, Token einfügen und speichern.</li>
          </ol>
          <p className="mt-2 text-xs text-muted">Vollständige Anleitung: <code className="rounded bg-card2 px-1">docs/ERWEITERUNG.md</code>.</p>
        </div>
      </SettingsSection>

      <ConfirmDialog
        open={rotateOpen}
        onOpenChange={setRotateOpen}
        title="Erweiterungs-Token erneuern?"
        description="Das alte Token wird sofort ungültig. Die Browser-Erweiterung kann erst wieder blockieren, wenn du das neue Token dort eingetragen hast."
        confirmLabel="Neues Token erzeugen"
        danger
        onConfirm={rotateToken}
      />
    </div>
  );
}

export function GamificationPanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [draft, setDraft] = useState(settings.gamification);
  const { saving, run } = useSaveAction();
  useEffect(() => setDraft(settings.gamification), [settings.gamification]);

  return (
    <SettingsSection
      title="Gamification"
      description="Optionale Motivation durch Erfahrungspunkte, Level und Fokusmünzen. Alles lässt sich abschalten."
      icon={Trophy}
      footer={<SaveButton saving={saving} onClick={() => void run(() => update({ gamification: draft }), 'Gamification-Einstellungen gespeichert.')} />}
    >
      <ToggleSetting id="gamification-enabled" label="Gamification aktivieren" description="XP, Level, Erfolge und Fokusmünzen werden vergeben. Bei deaktivierter Option werden keine neuen Punkte gespeichert." checked={draft.enabled} onCheckedChange={(checked) => setDraft({ ...draft, enabled: checked })} />
      <div className={cn('grid gap-x-6 gap-y-4 sm:grid-cols-2', !draft.enabled && 'pointer-events-none opacity-50')}>
        <NumberSetting label="XP pro Fokusminute" value={draft.xpPerFocusMinute} min={0} max={20} suffix="XP" onChange={(value) => setDraft({ ...draft, xpPerFocusMinute: clampNumber(Math.round(value), 0, 20) })} />
        <NumberSetting label="XP pro erledigter Aufgabe" value={draft.xpPerTask} min={0} max={500} suffix="XP" onChange={(value) => setDraft({ ...draft, xpPerTask: clampNumber(Math.round(value), 0, 500) })} />
        <NumberSetting label="XP pro erreichtem Lernziel" value={draft.xpPerGoal} min={0} max={500} suffix="XP" onChange={(value) => setDraft({ ...draft, xpPerGoal: clampNumber(Math.round(value), 0, 500) })} />
        <NumberSetting label="XP pro Karteikarten-Wiederholung" value={draft.xpPerCardReview} min={0} max={100} suffix="XP" onChange={(value) => setDraft({ ...draft, xpPerCardReview: clampNumber(Math.round(value), 0, 100) })} />
        <NumberSetting label="XP pro Erfolg" value={draft.xpPerAchievement} min={0} max={1000} suffix="XP" onChange={(value) => setDraft({ ...draft, xpPerAchievement: clampNumber(Math.round(value), 0, 1000) })} />
        <NumberSetting label="Fokusmünzen pro Lernminute" value={draft.coinsPerFocusMinute} min={0} max={10} step={0.05} suffix="Münzen" onChange={(value) => setDraft({ ...draft, coinsPerFocusMinute: clampNumber(value, 0, 10) })} />
      </div>
      <ToggleSetting id="gamification-levelup" label="Levelaufstieg anzeigen" description="Zeigt eine dezente Meldung, wenn du ein neues Level erreichst." checked={draft.showLevelUp} onCheckedChange={(checked) => setDraft({ ...draft, showLevelUp: checked })} />
      <SectionHint>
        Es gibt keine echten Geldzahlungen, keine Werbung und keine Bestrafung bei verpassten Zielen. Fokusmünzen entstehen ausschließlich durch Lernen und werden nur im virtuellen Lernzimmer ausgegeben.
      </SectionHint>
    </SettingsSection>
  );
}

interface OllamaStatus {
  enabled?: boolean;
  available?: boolean;
  models?: string[];
  message?: string;
}

export function PrivacyPanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [draft, setDraft] = useState(settings.privacy);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<OllamaStatus | null>(null);
  const { saving, run } = useSaveAction();
  useEffect(() => {
    setDraft(settings.privacy);
    setStatus(null);
  }, [settings.privacy]);

  const testOllama = async () => {
    setTesting(true);
    setStatus(null);
    try {
      const response = await api.get<OllamaStatus>('/assistant/ollama/status');
      setStatus(response);
    } catch (error) {
      setStatus({ enabled: draft.ollamaEnabled, available: false, message: extractErrorMessage(error) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <SettingsSection
      title="Datenschutz"
      description="Was FocusFlow speichert und welche optionalen lokalen Dienste du nutzt."
      icon={LockKeyhole}
      footer={<SaveButton saving={saving} onClick={() => void run(() => update({ privacy: draft }), 'Datenschutzeinstellungen gespeichert.')} />}
    >
      <div className="rounded-xl border border-success/25 bg-success/8 p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
          <p className="text-[0.8125rem] font-semibold text-success">Alles bleibt auf deinem PC</p>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Lernzeiten, Prüfungen, Notizen, PDFs, Karteikarten und Einstellungen liegen in einer lokalen SQLite-Datenbank und lokalen Dateien. Es gibt keine Anmeldung, keine Cloud, keine Telemetrie und keine Werbung. FocusFlow sendet ohne deine ausdrückliche Aktivierung keine Lerndaten an Dritte.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card2/50 p-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
          <p className="text-[0.8125rem] font-semibold">Lokale KI über Ollama (optional)</p>
          <Badge variant="neutral" className="ml-auto">optional</Badge>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Der Lernassistent funktioniert vollständig ohne KI. Wenn du lokal Ollama installiert hast, kannst du eine lokale Modellunterstützung aktivieren. Auch dann werden Daten nur an den von dir angegebenen lokalen Ollama-Dienst auf deinem Rechner übertragen.
        </p>
        <ToggleSetting
          id="ollama-enabled"
          label="Ollama-Unterstützung aktivieren"
          description="Ohne diese Option werden keinerlei Daten an Ollama gesendet."
          checked={draft.ollamaEnabled}
          onCheckedChange={(checked) => setDraft({ ...draft, ollamaEnabled: checked })}
        />
        <div className={cn('mt-4 grid gap-4 sm:grid-cols-2', !draft.ollamaEnabled && 'pointer-events-none opacity-50')}>
          <Field label="Ollama-Adresse">
            <Input value={draft.ollamaUrl} onChange={(event) => setDraft({ ...draft, ollamaUrl: event.target.value })} placeholder="http://localhost:11434" />
          </Field>
          <Field label="Modellname">
            <Input value={draft.ollamaModel} onChange={(event) => setDraft({ ...draft, ollamaModel: event.target.value })} placeholder="llama3.2" />
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" loading={testing} disabled={!draft.ollamaEnabled} onClick={() => void testOllama()}>
            <Zap className="h-4 w-4" /> Verbindung testen
          </Button>
          {status ? (
            <span className={cn('text-xs', status.available ? 'text-success' : 'text-warning')}>
              {status.message || (status.available ? 'Ollama ist erreichbar.' : 'Ollama ist nicht erreichbar.')}
            </span>
          ) : null}
        </div>
      </div>

      <SectionHint>
        Wenn du FocusFlow deinstallierst oder den Datenordner löschst, werden alle lokalen Daten entfernt. Erstelle vorher ein Backup. Die Anleitung zur Datensicherung steht im Projekt unter README/INSTALLATION.
      </SectionHint>
    </SettingsSection>
  );
}
