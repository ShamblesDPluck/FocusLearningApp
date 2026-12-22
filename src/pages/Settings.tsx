import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import {
  AlarmClock,
  ArrowDownToLine,
  Bell,
  CalendarRange,
  Database,
  HardDrive,
  Keyboard,
  LockKeyhole,
  Palette,
  RotateCcw,
  Settings as SettingsIcon,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Timer,
  Trophy,
  UserRound,
  Volume2,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { LoadingState } from '@/components/ui/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useSettingsStore } from '@/stores/settings';
import { DEFAULT_UI_SETTINGS } from '@/lib/settings';
import { extractErrorMessage } from '@/lib/api';
import { toast } from '@/stores/toast';
import { cn } from '@/lib/utils';
import { GeneralPanel, AppearancePanel, ProfilePanel } from '@/components/settings/GeneralPanels';
import { TimerPanel, PomodoroPanel, GoalsPanel } from '@/components/settings/TimerPanels';
import { PlannerPanel, NotificationsPanel, SoundsPanel } from '@/components/settings/PlanningPanels';
import { ShortcutsPanel, FocusRulesPanel, GamificationPanel, PrivacyPanel } from '@/components/settings/BehaviorPanels';
import { DatabasePanel, BackupPanel, ImportExportPanel } from '@/components/settings/DataPanels';

interface Category {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  settingsKey: string | null;
}

const CATEGORIES: Category[] = [
  { id: 'general', label: 'Allgemein', description: 'Startseite und Grundverhalten', icon: SlidersHorizontal, settingsKey: 'general' },
  { id: 'appearance', label: 'Erscheinungsbild', description: 'Theme, Farben und Hintergrund', icon: Palette, settingsKey: 'appearance' },
  { id: 'profile', label: 'Profil', description: 'Name, Titel und Profilbild', icon: UserRound, settingsKey: 'profile' },
  { id: 'timer', label: 'Timer', description: 'Standardmodus, Alarm und Umgebung', icon: Timer, settingsKey: 'timer' },
  { id: 'pomodoro', label: 'Pomodoro', description: 'Fokusrunden und Pausen', icon: AlarmClock, settingsKey: null },
  { id: 'goals', label: 'Lernziele', description: 'Tages-, Wochen- und Monatsziele', icon: Target, settingsKey: 'goals' },
  { id: 'planner', label: 'Prüfungsplanung', description: 'Verfügbare Zeiten und Puffer', icon: CalendarRange, settingsKey: 'planner' },
  { id: 'notifications', label: 'Benachrichtigungen', description: 'Erinnerungen und Timerhinweise', icon: Bell, settingsKey: 'notifications' },
  { id: 'sounds', label: 'Sounds', description: 'Globale Lautstärke', icon: Volume2, settingsKey: 'sounds' },
  { id: 'shortcuts', label: 'Tastenkürzel', description: 'Tastenbelegungen der App', icon: Keyboard, settingsKey: 'shortcuts' },
  { id: 'focus', label: 'Fokusregeln', description: 'Regeln und Browser-Schutz', icon: ShieldCheck, settingsKey: 'focusRules' },
  { id: 'gamification', label: 'Gamification', description: 'XP, Level und Fokusmünzen', icon: Trophy, settingsKey: 'gamification' },
  { id: 'privacy', label: 'Datenschutz', description: 'Lokale Daten und optionales Ollama', icon: LockKeyhole, settingsKey: 'privacy' },
  { id: 'database', label: 'Datenbank', description: 'Integrität und Speicherort', icon: Database, settingsKey: null },
  { id: 'backups', label: 'Backups', description: 'Sicherung und Wiederherstellung', icon: HardDrive, settingsKey: 'backups' },
  { id: 'importexport', label: 'Import und Export', description: 'Daten lokal exportieren', icon: ArrowDownToLine, settingsKey: null },
];

const ALIASES: Record<string, string> = {
  profil: 'profile',
  erscheinungsbild: 'appearance',
  lernziele: 'goals',
  pruefungsplanung: 'planner',
  prüfungsplanung: 'planner',
  benachrichtigungen: 'notifications',
  tastenkürzel: 'shortcuts',
  fokusregeln: 'focus',
  datenschutz: 'privacy',
  datenbank: 'database',
  'import-und-export': 'importexport',
};

function resolveCategory(raw: string | null): Category {
  if (!raw) return CATEGORIES[0];
  const normalized = raw.toLowerCase();
  const alias = ALIASES[normalized] ?? normalized;
  return CATEGORIES.find((category) => category.id === alias) ?? CATEGORIES[0];
}

export default function Settings() {
  const settings = useSettingsStore((state) => state.settings);
  const loaded = useSettingsStore((state) => state.loaded);
  const loading = useSettingsStore((state) => state.loading);
  const error = useSettingsStore((state) => state.error);
  const load = useSettingsStore((state) => state.load);
  const update = useSettingsStore((state) => state.update);
  const reset = useSettingsStore((state) => state.reset);
  const [searchParams, setSearchParams] = useSearchParams();
  const active = resolveCategory(searchParams.get('tab'));
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (!loaded && !loading) void load();
  }, [loaded, loading, load]);

  const setCategory = (id: string) => {
    setSearchParams({ tab: id }, { replace: true });
  };

  const resetAvailable = active.id !== 'database' && active.id !== 'importexport';
  const panel = useMemo(() => {
    switch (active.id) {
      case 'appearance':
        return <AppearancePanel settings={settings} update={update} />;
      case 'profile':
        return <ProfilePanel settings={settings} update={update} />;
      case 'timer':
        return <TimerPanel settings={settings} update={update} />;
      case 'pomodoro':
        return <PomodoroPanel settings={settings} update={update} />;
      case 'goals':
        return <GoalsPanel settings={settings} update={update} />;
      case 'planner':
        return <PlannerPanel settings={settings} update={update} />;
      case 'notifications':
        return <NotificationsPanel settings={settings} update={update} />;
      case 'sounds':
        return <SoundsPanel settings={settings} update={update} />;
      case 'shortcuts':
        return <ShortcutsPanel settings={settings} update={update} />;
      case 'focus':
        return <FocusRulesPanel settings={settings} update={update} />;
      case 'gamification':
        return <GamificationPanel settings={settings} update={update} />;
      case 'privacy':
        return <PrivacyPanel settings={settings} update={update} />;
      case 'database':
        return <DatabasePanel />;
      case 'backups':
        return <BackupPanel settings={settings} update={update} />;
      case 'importexport':
        return <ImportExportPanel />;
      default:
        return <GeneralPanel settings={settings} update={update} />;
    }
  }, [active.id, settings, update]);

  const handleReset = async () => {
    setResetting(true);
    try {
      if (active.id === 'pomodoro') {
        await update({ timer: { ...settings.timer, pomodoro: DEFAULT_UI_SETTINGS.timer.pomodoro } });
      } else if (active.settingsKey) {
        await reset(active.settingsKey);
      }
      toast.success('Kategorie zurückgesetzt', `„${active.label}“ wurde auf die Standardwerte gesetzt.`);
      setResetOpen(false);
    } catch (resetError) {
      toast.error('Zurücksetzen fehlgeschlagen', extractErrorMessage(resetError));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Einstellungen"
        description="Passe FocusFlow an deinen Alltag an. Alle Änderungen bleiben lokal auf deinem PC."
        icon={SettingsIcon}
        actions={
          resetAvailable ? (
            <Button variant="outline" size="sm" onClick={() => setResetOpen(true)}>
              <RotateCcw className="h-4 w-4" /> Kategorie zurücksetzen
            </Button>
          ) : null
        }
      />

      <div className="mb-4 lg:hidden">
        <label htmlFor="settings-category-mobile" className="mb-1.5 block text-xs font-medium text-muted">
          Kategorie
        </label>
        <Select id="settings-category-mobile" value={active.id} onChange={(event) => setCategory(event.target.value)}>
          {CATEGORIES.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </Select>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="sticky top-[84px] hidden max-h-[calc(100vh-104px)] overflow-y-auto rounded-2xl border border-border bg-card/70 p-2 lg:block">
          <nav aria-label="Einstellungskategorien" className="space-y-0.5">
            {CATEGORIES.map((category) => {
              const Icon = category.icon;
              const isActive = category.id === active.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setCategory(category.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                    isActive ? 'bg-primary/12 text-foreground' : 'text-muted hover:bg-hover/60 hover:text-foreground',
                  )}
                >
                  <Icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-primary' : 'text-muted')} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block truncate text-[0.8125rem] font-medium">{category.label}</span>
                    <span className="block truncate text-[0.68rem] text-muted">{category.description}</span>
                  </span>
                </button>
              );
            })}
          </nav>
          <div className="mt-2 border-t border-border/70 px-2.5 pb-1 pt-3">
            <p className="flex items-center gap-1.5 text-[0.68rem] leading-relaxed text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
              Nur lokal gespeichert. Keine Cloud.
            </p>
          </div>
        </aside>

        <div className="min-w-0">
          <div className="mb-3 flex items-end justify-between gap-3 lg:hidden">
            <div>
              <p className="text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-primary">{active.label}</p>
              <p className="text-xs text-muted">{active.description}</p>
            </div>
          </div>
          {error ? (
            <Alert tone="warning" title="Einstellungen konnten nicht geladen werden" className="mb-4">
              {error}
            </Alert>
          ) : null}
          {!loaded && !error ? <LoadingState label="Einstellungen werden geladen …" /> : <div key={active.id}>{panel}</div>}
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title={`„${active.label}“ zurücksetzen?`}
        description="Alle Einstellungen in dieser Kategorie werden auf die Standardwerte zurückgesetzt. Deine Lern-, Aufgaben- und Prüfungsdaten bleiben unverändert."
        confirmLabel="Zurücksetzen"
        danger
        loading={resetting}
        onConfirm={handleReset}
      />
    </div>
  );
}
