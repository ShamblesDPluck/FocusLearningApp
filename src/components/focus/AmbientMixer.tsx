import { useEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  AudioLines,
  CircleDot,
  CloudLightning,
  CloudRain,
  Coffee,
  Flame,
  Keyboard,
  Library,
  Loader2,
  Power,
  Radio,
  Save,
  Trash2,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input, Select } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { api, extractErrorMessage } from '@/lib/api';
import { AMBIENT_SOUNDS, ambientEngine, type AmbientSoundId } from '@/lib/sounds';
import { cn } from '@/lib/utils';
import { useSettings, useSettingsStore, useUpdateSettings } from '@/stores/settings';
import { toast } from '@/stores/toast';
import { useTimerStore } from '@/stores/timer';

const SOUND_ICONS: Record<AmbientSoundId, LucideIcon> = {
  rain: CloudRain,
  thunder: CloudLightning,
  ocean: Waves,
  fire: Flame,
  library: Library,
  cafe: Coffee,
  forest: Trees,
  wind: Wind,
  keyboard: Keyboard,
  white: Radio,
  brown: CircleDot,
  pink: AudioLines,
};

function normalizeVolumes(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, number> = {};
  for (const def of AMBIENT_SOUNDS) {
    const value = Number((raw as Record<string, unknown>)[def.id] ?? 0);
    if (Number.isFinite(value) && value > 0) result[def.id] = Math.min(1, Math.max(0, value > 1 ? value / 100 : value));
  }
  return result;
}

export function AmbientMixer({ compact = false }: { compact?: boolean }) {
  const settings = useSettings();
  const loaded = useSettingsStore((state) => state.loaded);
  const updateSettings = useUpdateSettings();
  const mixes = useTimerStore((state) => state.mixes);
  const loadMixes = useTimerStore((state) => state.loadMixes);
  const saveMix = useTimerStore((state) => state.saveMix);
  const deleteMix = useTimerStore((state) => state.deleteMix);

  const [volumes, setVolumes] = useState<Record<string, number>>(() => normalizeVolumes(settings.sounds.activeMix));
  const [master, setMaster] = useState<number>(() => Math.min(100, Math.max(0, Number(settings.sounds.masterVolume) || 60)));
  const [muted, setMuted] = useState<boolean>(Boolean(settings.sounds.muted));
  const [mixName, setMixName] = useState('');
  const [selectedMixId, setSelectedMixId] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const hydratedRef = useRef(false);

  useEffect(() => {
    void loadMixes();
    return () => {
      // Beim Verlassen der Fokus-Seite keine Hintergrundgeräusche weiterlaufen lassen.
      ambientEngine.stopAll();
    };
  }, [loadMixes]);

  // Sound-Mix aus dem Sitzungs-Setup laden (Ereignis aus Focus.tsx).
  useEffect(() => {
    const onLoadMix = (event: Event) => {
      const mixId = (event as CustomEvent<{ mixId?: string }>).detail?.mixId ?? '';
      hydratedRef.current = true;
      if (!mixId) {
        setVolumes({});
        setSelectedMixId('');
        return;
      }
      const mix = useTimerStore.getState().mixes.find((item) => item.id === mixId);
      if (!mix) return;
      void ambientEngine.unlock().catch(() => undefined);
      setVolumes(normalizeVolumes(mix.volumes));
      setSelectedMixId(mix.id);
    };
    window.addEventListener('focusflow:load-sound-mix', onLoadMix);
    return () => window.removeEventListener('focusflow:load-sound-mix', onLoadMix);
  }, []);

  // Gespeicherte Einstellungen einmalig übernehmen, sobald sie vom Server geladen sind.
  useEffect(() => {
    if (!loaded || hydratedRef.current) return;
    hydratedRef.current = true;
    setVolumes(normalizeVolumes(settings.sounds.activeMix));
    setMaster(Math.min(100, Math.max(0, Number(settings.sounds.masterVolume) || 60)));
    setMuted(Boolean(settings.sounds.muted));
  }, [loaded, settings.sounds]);

  useEffect(() => {
    ambientEngine.setMasterVolume(master / 100);
  }, [master]);

  useEffect(() => {
    ambientEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    ambientEngine.applyVolumes(volumes);
  }, [volumes]);

  // Aktive Mischung und Master-Lautstärke verzögert in den Einstellungen sichern.
  useEffect(() => {
    if (!hydratedRef.current) return;
    const timer = window.setTimeout(() => {
      void updateSettings({ sounds: { activeMix: volumes, masterVolume: master, muted } }).catch(() => undefined);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [volumes, master, muted, updateSettings]);

  const ensureAudio = async (): Promise<boolean> => {
    if (!ambientEngine.supported) {
      toast.error('Audio nicht verfügbar', 'Dein Browser unterstützt die Web-Audio-Wiedergabe nicht.');
      return false;
    }
    const ok = await ambientEngine.unlock();
    if (!ok) toast.warning('Audio noch blockiert', 'Klicke erneut auf einen Regler, um den Ton zu starten.');
    return ok;
  };

  const toggleSound = async (id: AmbientSoundId) => {
    const current = volumes[id] ?? 0;
    if (current > 0) {
      setVolumes((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    await ensureAudio();
    setVolumes((prev) => ({ ...prev, [id]: 0.55 }));
  };

  const changeVolume = async (id: AmbientSoundId, percent: number) => {
    if (percent > 0) await ensureAudio();
    setVolumes((prev) => {
      const next = { ...prev };
      if (percent <= 0) delete next[id];
      else next[id] = percent / 100;
      return next;
    });
  };

  const activeCount = Object.values(volumes).filter((v) => v > 0).length;

  const handleLoadMix = async (id: string) => {
    setSelectedMixId(id);
    const mix = mixes.find((m) => m.id === id);
    if (!mix) return;
    await ensureAudio();
    setVolumes(normalizeVolumes(mix.volumes));
    toast.success(`Mix „${mix.name}“ geladen`);
  };

  const handleSaveMix = async () => {
    const name = mixName.trim();
    if (!name) {
      toast.warning('Name fehlt', 'Gib deinem Mix zuerst einen Namen.');
      return;
    }
    if (activeCount === 0) {
      toast.warning('Kein Geräusch aktiv', 'Aktiviere mindestens ein Geräusch, bevor du den Mix speicherst.');
      return;
    }
    setSaving(true);
    try {
      const existing = mixes.find((m) => m.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        const res = await api.put<{ mix: { id: string } }>(`/sounds/mixes/${existing.id}`, { name, volumes });
        await useTimerStore.getState().loadMixes();
        setSelectedMixId(res.mix?.id ?? existing.id);
        toast.success('Mix aktualisiert', `„${name}“ wurde überschrieben.`);
      } else {
        const mix = await saveMix(name, volumes);
        setSelectedMixId(mix.id);
        toast.success('Mix gespeichert', `„${mix.name}“ steht jetzt zur Auswahl.`);
      }
      setMixName('');
    } catch (error) {
      toast.error('Mix konnte nicht gespeichert werden', extractErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMix = async () => {
    if (!selectedMixId) return;
    setDeleting(true);
    try {
      await deleteMix(selectedMixId);
      setSelectedMixId('');
      toast.success('Mix gelöscht');
    } catch (error) {
      toast.error('Mix konnte nicht gelöscht werden', extractErrorMessage(error));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Card className={cn('p-5', compact && 'p-4')}>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card2 text-primary">
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="text-[0.95rem] font-semibold">Ambient-Sound-Mixer</h3>
            {activeCount > 0 ? (
              <Badge variant="success" className="gap-1">
                <span className="flex h-2.5 items-end gap-[2px]" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="w-[2px] rounded-full bg-success"
                      style={{ height: `${[60, 100, 45][i]}%`, animation: `sound-bar 0.9s ease-in-out ${i * 0.15}s infinite` }}
                    />
                  ))}
                </span>
                {activeCount} aktiv
              </Badge>
            ) : (
              <Badge variant="neutral">Aus</Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-muted">
            Alle Geräusche werden lokal im Browser erzeugt – kombiniere beliebig viele Schichten.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors',
              muted ? 'border-danger/30 bg-danger/10 text-danger' : 'border-border bg-card2 text-muted hover:bg-hover hover:text-foreground',
            )}
            aria-label={muted ? 'Ton wieder einschalten' : 'Alle Geräusche stummschalten'}
            aria-pressed={muted}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <div className="w-28 sm:w-36">
            <Slider
              value={[muted ? 0 : master]}
              min={0}
              max={100}
              step={1}
              onValueChange={(value) => {
                setMaster(value[0] ?? 0);
                if (muted && (value[0] ?? 0) > 0) setMuted(false);
              }}
              aria-label="Gesamtlautstärke"
            />
          </div>
          <span className="w-9 text-right text-xs tabular-nums text-muted">{muted ? 'Aus' : `${master} %`}</span>
        </div>
      </div>

      {!ambientEngine.supported ? (
        <Alert tone="warning" className="mb-4" title="Web Audio nicht verfügbar">
          Dein Browser unterstützt keine lokale Klangerzeugung. Alle anderen Funktionen bleiben verfügbar.
        </Alert>
      ) : null}

      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {AMBIENT_SOUNDS.map((sound) => {
          const Icon = SOUND_ICONS[sound.id];
          const volume = volumes[sound.id] ?? 0;
          const active = volume > 0;
          return (
            <div
              key={sound.id}
              className={cn(
                'rounded-xl border p-3 transition-colors',
                active ? 'border-primary/35 bg-primary/[0.06]' : 'border-border bg-card2/60 hover:border-border/90',
              )}
            >
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void toggleSound(sound.id)}
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                    active ? 'border-transparent text-[#0b0d12]' : 'border-border bg-card text-muted hover:text-foreground',
                  )}
                  style={active ? { backgroundColor: sound.accent } : undefined}
                  aria-label={`${sound.name} ${active ? 'ausschalten' : 'einschalten'}`}
                  aria-pressed={active}
                >
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.8125rem] font-medium leading-tight text-foreground">{sound.name}</p>
                  <p className="mt-0.5 truncate text-[0.6875rem] leading-tight text-muted">{sound.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleSound(sound.id)}
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors',
                    active ? 'bg-primary/15 text-primary' : 'text-muted hover:bg-hover hover:text-foreground',
                  )}
                  aria-label={`${sound.name} umschalten`}
                  tabIndex={-1}
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-2.5 flex items-center gap-2.5">
                <Slider
                  value={[Math.round(volume * 100)]}
                  min={0}
                  max={100}
                  step={1}
                  onValueChange={(value) => void changeVolume(sound.id, value[0] ?? 0)}
                  aria-label={`Lautstärke ${sound.name}`}
                  className="flex-1"
                />
                <span className={cn('w-11 text-right text-[0.6875rem] tabular-nums', active ? 'text-foreground' : 'text-muted')}>
                  {active ? `${Math.round(volume * 100)} %` : 'Aus'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-border bg-card2/50 p-3.5 lg:flex-row lg:items-end">
        <div className="min-w-0 flex-1">
          <label htmlFor="sound-mix-select" className="mb-1.5 block text-xs font-medium text-muted">
            Gespeicherten Mix laden
          </label>
          <div className="flex items-center gap-2">
            <Select
              id="sound-mix-select"
              value={selectedMixId}
              onChange={(event) => void handleLoadMix(event.target.value)}
              disabled={mixes.length === 0}
            >
              <option value="">{mixes.length === 0 ? 'Noch keine Mixes gespeichert' : 'Mix auswählen …'}</option>
              {mixes.map((mix) => (
                <option key={mix.id} value={mix.id}>
                  {mix.name} ({Object.keys(mix.volumes).length} Sounds)
                </option>
              ))}
            </Select>
            {selectedMixId ? (
              <Button variant="ghost" size="icon" onClick={() => setDeleteOpen(true)} aria-label="Ausgewählten Mix löschen" title="Mix löschen">
                <Trash2 className="h-4 w-4 text-danger" />
              </Button>
            ) : null}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor="sound-mix-name" className="mb-1.5 block text-xs font-medium text-muted">
            Aktuellen Mix speichern
          </label>
          <div className="flex items-center gap-2">
            <Input
              id="sound-mix-name"
              value={mixName}
              onChange={(event) => setMixName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void handleSaveMix();
              }}
              placeholder="z. B. Regen & Kamin"
              maxLength={60}
            />
            <Button variant="secondary" onClick={() => void handleSaveMix()} disabled={saving || activeCount === 0}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Speichern
            </Button>
          </div>
        </div>
        {activeCount > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setVolumes({});
              toast.info('Alle Geräusche gestoppt');
            }}
            className="lg:mb-0.5"
          >
            Alle stoppen
          </Button>
        ) : null}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Sound-Mix löschen?"
        description={`Der gespeicherte Mix „${mixes.find((m) => m.id === selectedMixId)?.name ?? ''}“ wird dauerhaft entfernt. Die aktuell eingestellten Lautstärken bleiben aktiv.`}
        confirmLabel="Mix löschen"
        danger
        loading={deleting}
        onConfirm={handleDeleteMix}
      />
    </Card>
  );
}
