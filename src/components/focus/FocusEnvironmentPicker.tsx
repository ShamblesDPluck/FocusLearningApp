import { Link } from 'react-router-dom';
import { Check, Image as ImageIcon, Palette, Sparkles } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { extractErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useSettings, useUpdateSettings } from '@/stores/settings';
import { toast } from '@/stores/toast';
import {
  EnvironmentThumbnail,
  FOCUS_ENVIRONMENTS,
  isFocusEnvironmentId,
  type FocusEnvironmentId,
} from './FocusEnvironments';

export function FocusEnvironmentPicker() {
  const settings = useSettings();
  const updateSettings = useUpdateSettings();
  const selected: FocusEnvironmentId = isFocusEnvironmentId(settings.timer.environment)
    ? settings.timer.environment
    : 'minimal-dark';
  const animationsEnabled = settings.timer.environmentAnimations !== false;
  const reducedMotion = settings.appearance.reducedMotion;

  const selectEnvironment = async (id: FocusEnvironmentId) => {
    if (id === selected) return;
    try {
      await updateSettings({ timer: { environment: id } });
    } catch (error) {
      toast.error('Umgebung konnte nicht gespeichert werden', extractErrorMessage(error));
    }
  };

  const toggleAnimations = async (checked: boolean) => {
    try {
      await updateSettings({ timer: { environmentAnimations: checked } });
    } catch (error) {
      toast.error('Einstellung konnte nicht gespeichert werden', extractErrorMessage(error));
    }
  };

  return (
    <Card className="flex flex-col p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card2 text-primary">
              <Palette className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="text-[0.95rem] font-semibold">Fokus-Umgebung</h3>
          </div>
          <p className="mt-1 text-xs text-muted">Lokale Szenen für deine Fokus-Bühne. Die Auswahl wird sofort übernommen.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {FOCUS_ENVIRONMENTS.map((env) => {
          const active = env.id === selected;
          return (
            <button
              key={env.id}
              type="button"
              onClick={() => void selectEnvironment(env.id)}
              aria-pressed={active}
              title={env.tagline}
              className={cn(
                'group relative rounded-2xl border p-1.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                active
                  ? 'border-primary/60 bg-primary/[0.07] shadow-[0_0_0_1px_var(--primary)]'
                  : 'border-border bg-card2/40 hover:border-border hover:bg-hover/50',
              )}
            >
              <EnvironmentThumbnail
                environment={env}
                customImage={settings.appearance.backgroundImage}
                className={cn('transition-transform duration-200', !active && 'group-hover:scale-[1.015]')}
              />
              <div className="flex items-start justify-between gap-1.5 px-1 pb-0.5 pt-2">
                <div className="min-w-0">
                  <p className={cn('truncate text-xs font-medium leading-tight', active ? 'text-foreground' : 'text-foreground/85')}>
                    {env.name}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[0.625rem] leading-snug text-muted">{env.tagline}</p>
                </div>
                {active ? (
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary text-[var(--primary-foreground)]">
                    <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {selected === 'custom' && !settings.appearance.backgroundImage ? (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-dashed border-border bg-card2/50 p-3 text-xs text-muted">
          <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            Es ist noch kein eigenes Hintergrundbild hinterlegt.{' '}
            <Link to="/einstellungen?tab=erscheinungsbild" className="font-medium text-primary underline underline-offset-2">
              In den Erscheinungs-Einstellungen festlegen
            </Link>
            . Bis dahin wird eine ruhige dunkle Fläche angezeigt.
          </span>
        </div>
      ) : null}

      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-card2/50 px-3.5 py-3">
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="text-[0.8125rem] font-medium">Dezente Szenen-Animationen</p>
            <p className="text-[0.6875rem] text-muted">
              {reducedMotion
                ? 'Durch „Reduzierte Animationen“ im Erscheinungsbild global deaktiviert.'
                : 'Regen, Blüten und Lichtschein – ressourcenschonend per CSS.'}
            </p>
          </div>
        </div>
        <Switch
          checked={animationsEnabled && !reducedMotion}
          disabled={reducedMotion}
          onCheckedChange={(checked) => void toggleAnimations(checked)}
          aria-label="Szenen-Animationen aktivieren"
        />
      </div>
    </Card>
  );
}
