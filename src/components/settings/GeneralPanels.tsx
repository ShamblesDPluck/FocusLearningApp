import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Monitor, Moon, Palette, Sun, Trash2, UserRound } from 'lucide-react';
import { api, extractErrorMessage } from '@/lib/api';
import { ACCENT_PRESETS, COLOR_SCHEMES, type AppSettings } from '@/lib/settings';
import { NAV_ITEMS, resolveAssetUrl } from '@/components/layout/navigation';
import { resolveBackgroundUrl } from '@/lib/theme';
import { toast } from '@/stores/toast';
import { cn, initials } from '@/lib/utils';
import { Input, Select, Field } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import {
  AutoSaveHint,
  ColorSwatch,
  SaveButton,
  SectionHint,
  SettingsSection,
  ToggleSetting,
  useSaveAction,
  type SettingsUpdate,
} from './SettingsPrimitives';

export function GeneralPanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [draft, setDraft] = useState(settings.general);
  const { saving, run } = useSaveAction();
  useEffect(() => setDraft(settings.general), [settings.general]);

  return (
    <SettingsSection
      title="Allgemein"
      description="Grundlegendes Verhalten und Start der Anwendung."
      icon={Monitor}
      footer={<SaveButton saving={saving} onClick={() => void run(() => update({ general: draft }), 'Allgemeine Einstellungen gespeichert.')} />}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Startseite" hint="Diese Seite öffnet FocusFlow nach dem Start.">
          <Select value={draft.startPage} onChange={(e) => setDraft({ ...draft, startPage: e.target.value })}>
            {NAV_ITEMS.map((item) => (
              <option key={item.path} value={item.path}>
                {item.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Wochenbeginn">
          <Select
            value={String(draft.weekStartsOn)}
            onChange={(e) => setDraft({ ...draft, weekStartsOn: Number(e.target.value) })}
          >
            <option value="1">Montag</option>
            <option value="0">Sonntag</option>
          </Select>
        </Field>
      </div>
      <ToggleSetting
        id="general-confirm-delete"
        label="Vor dem Löschen nachfragen"
        description="Zeigt bei destruktiven Aktionen einen Bestätigungsdialog."
        checked={draft.confirmDelete}
        onCheckedChange={(checked) => setDraft({ ...draft, confirmDelete: checked })}
      />
      <SectionHint>
        FocusFlow speichert alle Daten ausschließlich auf diesem PC. Es gibt keine Registrierung, keine Cloud und keine Telemetrie.
      </SectionHint>
    </SettingsSection>
  );
}

const THEMES: { id: AppSettings['appearance']['theme']; label: string; hint: string; className: string; icon: typeof Moon }[] = [
  { id: 'dark', label: 'Dunkel', hint: 'Ruhiger Standard', className: 'bg-[#0B0D12] border-[#2A3140]', icon: Moon },
  { id: 'light', label: 'Hell', hint: 'Für helle Umgebungen', className: 'bg-[#F3F5FA] border-[#D7DFEB]', icon: Sun },
  { id: 'amoled', label: 'AMOLED', hint: 'Reines Schwarz', className: 'bg-black border-[#20242D]', icon: Monitor },
];

export function AppearancePanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const appearance = settings.appearance;
  const [fontScale, setFontScale] = useState(appearance.fontScale);
  const [backgroundDim, setBackgroundDim] = useState(appearance.backgroundDim);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setFontScale(appearance.fontScale), [appearance.fontScale]);
  useEffect(() => setBackgroundDim(appearance.backgroundDim), [appearance.backgroundDim]);

  const change = async (patch: Partial<AppSettings['appearance']>) => {
    try {
      await update({ appearance: { ...appearance, ...patch } });
    } catch (error) {
      toast.error('Darstellung konnte nicht gespeichert werden', extractErrorMessage(error));
    }
  };

  const uploadBackground = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Ungültige Datei', 'Bitte wähle ein Bild im Format PNG, JPG, WEBP oder GIF.');
      return;
    }
    setUploading(true);
    try {
      const response = await api.upload<{ file: { id: string } }>('/files/upload?kind=background', file);
      await change({ backgroundImage: response.file.id });
      toast.success('Hintergrundbild gespeichert');
    } catch (error) {
      toast.error('Hintergrundbild konnte nicht hochgeladen werden', extractErrorMessage(error));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const backgroundUrl = resolveBackgroundUrl(appearance.backgroundImage);

  return (
    <div className="space-y-5">
      <SettingsSection title="Erscheinungsbild" description="Theme, Akzentfarbe und Lesbarkeit." icon={Palette} footer={<AutoSaveHint />}>
        <div>
          <p className="mb-2 text-xs font-medium text-muted">Farbschema</p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {THEMES.map((theme) => {
              const Icon = theme.icon;
              const active = appearance.theme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => void change({ theme: theme.id })}
                  className={cn(
                    'group relative overflow-hidden rounded-xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                    active ? 'border-primary/60 ring-2 ring-[var(--ring)]' : 'border-border hover:border-primary/35',
                    theme.className,
                  )}
                  aria-pressed={active}
                >
                  <span className="mb-6 flex items-center gap-2 text-[0.8125rem] font-medium" style={{ color: theme.id === 'light' ? '#0f172a' : '#f8fafc' }}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {theme.label}
                  </span>
                  <span className="block text-[0.7rem]" style={{ color: theme.id === 'light' ? '#64748b' : '#94a3b8' }}>
                    {theme.hint}
                  </span>
                  <span className="absolute bottom-2.5 right-2.5 flex gap-1" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--primary)]" />
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: theme.id === 'light' ? '#cbd5e1' : '#334155' }} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-muted">Farbschema für Diagramme</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {COLOR_SCHEMES.map((scheme) => {
              const active = appearance.colorScheme === scheme.id;
              return (
                <button
                  key={scheme.id}
                  type="button"
                  onClick={() => void change({ colorScheme: scheme.id, accent: scheme.accent })}
                  className={cn(
                    'rounded-xl border p-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                    active ? 'border-primary/55 bg-primary/8' : 'border-border bg-card2/50 hover:border-primary/30',
                  )}
                  aria-pressed={active}
                >
                  <span className="mb-2 flex gap-1">
                    {scheme.colors.map((color) => (
                      <span key={color} className="h-2.5 flex-1 rounded-full" style={{ backgroundColor: color }} />
                    ))}
                  </span>
                  <span className="text-[0.75rem] font-medium">{scheme.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-muted">Akzentfarbe</p>
          <div className="flex flex-wrap items-center gap-2.5">
            {ACCENT_PRESETS.map((color) => (
              <ColorSwatch
                key={color}
                color={color}
                label={`Akzentfarbe ${color}`}
                selected={appearance.accent.toLowerCase() === color.toLowerCase()}
                onClick={() => void change({ accent: color })}
              />
            ))}
            <label className="relative flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-border bg-card2 text-muted hover:text-foreground" title="Eigene Akzentfarbe">
              <Palette className="h-4 w-4" aria-hidden="true" />
              <input
                type="color"
                value={appearance.accent}
                onChange={(event) => void change({ accent: event.target.value })}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                aria-label="Eigene Akzentfarbe wählen"
              />
            </label>
            <span className="mono text-xs text-muted">{appearance.accent.toUpperCase()}</span>
          </div>
        </div>

        <div className="grid gap-5 border-t border-border/70 pt-5 sm:grid-cols-2">
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-[0.8125rem] font-medium">Schriftgröße</span>
              <span className="text-xs tabular-nums text-muted">{fontScale} %</span>
            </div>
            <Slider
              value={[fontScale]}
              min={85}
              max={130}
              step={5}
              onValueChange={([value]) => setFontScale(value)}
              onValueCommit={([value]) => void change({ fontScale: value })}
              aria-label="Schriftgröße in Prozent"
            />
            <p className="mt-1 text-xs text-muted">Wirkt auf alle Texte der Anwendung.</p>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-[0.8125rem] font-medium">Hintergrund abdunkeln</span>
              <span className="text-xs tabular-nums text-muted">{backgroundDim} %</span>
            </div>
            <Slider
              value={[backgroundDim]}
              min={0}
              max={95}
              step={5}
              onValueChange={([value]) => setBackgroundDim(value)}
              onValueCommit={([value]) => void change({ backgroundDim: value })}
              aria-label="Hintergrund abdunkeln"
            />
            <p className="mt-1 text-xs text-muted">Nur relevant, wenn ein Hintergrundbild gesetzt ist.</p>
          </div>
        </div>

        <ToggleSetting
          id="reduced-motion"
          label="Reduzierte Animationen"
          description="Deaktiviert dekorative Übergänge und Animationen in der gesamten App."
          checked={appearance.reducedMotion}
          onCheckedChange={(checked) => void change({ reducedMotion: checked })}
        />
      </SettingsSection>

      <SettingsSection title="Hintergrundbild" description="Ein eigenes, lokales Bild für den App-Hintergrund." icon={ImagePlus} footer={<AutoSaveHint />}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative flex h-28 w-full max-w-xs items-center justify-center overflow-hidden rounded-xl border border-border bg-card2">
            {backgroundUrl ? (
              <img src={backgroundUrl} alt="Vorschau des Hintergrundbilds" className="h-full w-full object-cover" />
            ) : (
              <span className="text-xs text-muted">Kein Hintergrundbild</span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void uploadBackground(file);
              }}
            />
            <Button variant="secondary" size="sm" loading={uploading} onClick={() => fileRef.current?.click()}>
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
              Bild auswählen
            </Button>
            {backgroundUrl ? (
              <Button variant="ghost" size="sm" onClick={() => void change({ backgroundImage: '' })}>
                <Trash2 className="h-4 w-4" /> Entfernen
              </Button>
            ) : null}
          </div>
        </div>
        <SectionHint>
          Bilder bleiben lokal im FocusFlow-Datenordner und werden in Backups mitgesichert. Empfohlen sind ruhige Motive mit dunklen Flächen; die Abdunklung sorgt für Lesbarkeit.
        </SectionHint>
      </SettingsSection>
    </div>
  );
}

export function ProfilePanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [draft, setDraft] = useState(settings.profile);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { saving, run } = useSaveAction();
  useEffect(() => setDraft(settings.profile), [settings.profile]);

  const avatarUrl = resolveAssetUrl(draft.avatar);

  const uploadAvatar = async (file: File) => {
    setUploading(true);
    try {
      const response = await api.upload<{ file: { id: string } }>('/files/upload?kind=avatar', file);
      setDraft((current) => ({ ...current, avatar: response.file.id }));
      toast.success('Profilbild hochgeladen', 'Speichere das Profil, um das Bild zu übernehmen.');
    } catch (error) {
      toast.error('Profilbild konnte nicht hochgeladen werden', extractErrorMessage(error));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <SettingsSection
      title="Profil"
      description="Dein Name und dein Profilbild in der Sidebar und im Dashboard."
      icon={UserRound}
      footer={<SaveButton saving={saving} onClick={() => void run(() => update({ profile: draft }), 'Profil gespeichert.')} />}
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        {avatarUrl ? (
          <img src={avatarUrl} alt="Profilbild" className="h-20 w-20 shrink-0 rounded-2xl border border-border object-cover" />
        ) : (
          <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-primary/25 bg-primary/12 text-xl font-semibold text-primary">
            {initials(draft.name || 'L') || 'L'}
          </span>
        )}
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadAvatar(file);
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" loading={uploading} onClick={() => fileRef.current?.click()}>
              Profilbild auswählen
            </Button>
            {draft.avatar ? (
              <Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, avatar: '' })}>
                Entfernen
              </Button>
            ) : null}
          </div>
          <p className="mt-2 text-xs text-muted">PNG, JPG, WEBP oder GIF · bleibt lokal.</p>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name" hint="Wird in der Begrüßung und Sidebar angezeigt.">
          <Input value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </Field>
        <Field label="Titel" hint="Zum Beispiel dein Motivationstitel. Die Profilseite bietet weitere Titel.">
          <Input value={draft.title} maxLength={80} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        </Field>
      </div>
      <SectionHint>
        Dein Profil ist rein lokal. Es gibt kein Konto, keine Anmeldung und keine Übertragung an einen Server im Internet.
      </SectionHint>
    </SettingsSection>
  );
}
