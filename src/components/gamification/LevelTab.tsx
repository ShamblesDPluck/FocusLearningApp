import { Award, Check, Crown, Lock, Sparkles, Star, TrendingUp, Zap } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress, ProgressRing } from '@/components/ui/progress';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useSettings } from '@/stores/settings';
import type { ProfileResponse } from './types';

const LEVEL_MILESTONES = [
  { level: 2, xp: 40 },
  { level: 10, xp: 1800 },
  { level: 20, xp: 7600 },
  { level: 30, xp: 17400 },
  { level: 50, xp: 49000 },
  { level: 75, xp: 111000 },
  { level: 100, xp: 198000 },
  { level: 120, xp: 285600 },
];

export function LevelTab({ profile }: { profile: ProfileResponse }) {
  const settings = useSettings();
  const level = profile.level;
  const nextTitle = profile.titles.find((title) => !title.unlocked);
  const levelsToNextTitle = nextTitle ? Math.max(0, nextTitle.level - level.level) : 0;
  const xpToNextTitle = nextTitle
    ? Math.max(0, 20 * (nextTitle.level - 1) * nextTitle.level - level.totalXp)
    : 0;
  const activeTitle = profile.titles.find((title) => title.unlocked && title.title === profile.profile.title);

  const xpSources = [
    { label: 'Pro abgeschlossener Lernminute', value: `${formatNumber(settings.gamification.xpPerFocusMinute)} XP`, icon: TrendingUp },
    { label: 'Pro erledigter Aufgabe', value: `${formatNumber(settings.gamification.xpPerTask)} XP`, icon: Check },
    { label: 'Pro erreichtem Lernziel / Gewohnheit', value: `${formatNumber(settings.gamification.xpPerGoal)} XP`, icon: Award },
    { label: 'Pro Karteikarten-Wiederholung', value: `${formatNumber(settings.gamification.xpPerCardReview)} XP`, icon: Sparkles },
    { label: 'Pro freigeschaltetem Erfolg', value: `mind. ${formatNumber(settings.gamification.xpPerAchievement)} XP`, icon: Star },
    { label: 'Fokusmünzen pro Lernminute', value: `${formatNumber(settings.gamification.coinsPerFocusMinute, 2)} Münzen`, icon: Crown },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        {/* Level-Karte */}
        <Card className="relative overflow-hidden p-6">
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-primary/10 blur-3xl" aria-hidden="true" />
          <div className="relative flex flex-col items-center text-center">
            <ProgressRing value={level.progressPercent} size={164} strokeWidth={11} ariaLabel={`Level ${level.level}, ${level.progressPercent} Prozent`}>
              <div className="flex flex-col items-center">
                <span className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-muted">Level</span>
                <span className="text-[2.9rem] font-bold leading-none tracking-[-0.03em] text-foreground tabular-nums">{level.level}</span>
                <span className="mt-0.5 text-[0.65rem] text-muted">von {level.maxLevel}</span>
              </div>
            </ProgressRing>
            <h3 className="mt-4 flex items-center gap-2 text-lg font-semibold text-foreground">
              <Crown className="h-4.5 w-4.5 text-primary" aria-hidden="true" />
              {level.title}
            </h3>
            <p className="mt-1 text-xs text-muted">{level.totalXp.toLocaleString('de-DE')} XP insgesamt gesammelt</p>
            <div className="mt-4 w-full">
              <div className="mb-1.5 flex items-center justify-between text-[0.6875rem] text-muted">
                <span>Level {level.level}</span>
                <span className="font-medium tabular-nums text-foreground">
                  {formatNumber(level.xpIntoLevel)} / {formatNumber(level.xpForLevel)} XP
                </span>
                <span>{level.level >= level.maxLevel ? 'Maximallevel' : `Level ${level.level + 1}`}</span>
              </div>
              <Progress value={level.progressPercent} size="lg" />
              {level.level < level.maxLevel ? (
                <p className="mt-2 text-center text-xs text-muted">
                  Noch <span className="font-medium text-foreground tabular-nums">{formatNumber(level.nextLevelXp - level.totalXp)} XP</span> bis Level {level.level + 1}
                </p>
              ) : (
                <p className="mt-2 text-center text-xs text-muted">Du hast das Maximallevel erreicht.</p>
              )}
            </div>
            {activeTitle ? (
              <Badge variant="default" className="mt-4 px-3 py-1">
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                Aktiver Titel: {activeTitle.title}
              </Badge>
            ) : null}
          </div>
        </Card>

        <div className="space-y-4">
          {/* Nächstes Titelziel */}
          <Card className="p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-foreground">
                  {nextTitle ? `Nächstes Titelziel: ${nextTitle.title}` : 'Alle Titel freigeschaltet'}
                </h3>
                {nextTitle ? (
                  <>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      Erreiche Level {nextTitle.level}, um den Titel „{nextTitle.title}“ freizuschalten. Es fehlen noch{' '}
                      <span className="font-medium text-foreground">{levelsToNextTitle} Level</span> bzw.{' '}
                      <span className="font-medium text-foreground tabular-nums">{formatNumber(xpToNextTitle)} XP</span>.
                    </p>
                    <div className="mt-3">
                      <Progress
                        value={Math.min(100, (level.totalXp / Math.max(1, 20 * (nextTitle.level - 1) * nextTitle.level)) * 100)}
                        size="md"
                        aria-label="Fortschritt bis zum nächsten Titel"
                      />
                    </div>
                  </>
                ) : (
                  <p className="mt-1 text-xs text-muted">Du hast alle Meilenstein-Titel erreicht. Großartig!</p>
                )}
              </div>
            </div>
          </Card>

          {/* Levelsystem-Erklärung */}
          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Zap className="h-4 w-4 text-primary" aria-hidden="true" />
              So funktioniert dein Level
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Jede abgeschlossene Lernaktivität bringt Erfahrungspunkte. Die insgesamt benötigte XP-Zahl für Level L beträgt{' '}
              <code className="rounded-md border border-border bg-card2 px-1.5 py-0.5 font-mono text-[0.7rem] text-foreground">
                20 × (L − 1) × L
              </code>
              . Es gibt {level.maxLevel} Level; alle 100+ Level sind erreichbar. Gamification lässt sich in den Einstellungen jederzeit deaktivieren.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {LEVEL_MILESTONES.map((milestone) => (
                <div
                  key={milestone.level}
                  className={cn(
                    'rounded-xl border px-3 py-2.5',
                    level.level >= milestone.level ? 'border-primary/25 bg-primary/8' : 'border-border bg-card2/50',
                  )}
                >
                  <p className="text-[0.65rem] font-medium uppercase tracking-wider text-muted">Level {milestone.level}</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">{formatNumber(milestone.xp)} XP</p>
                  {level.level >= milestone.level ? (
                    <p className="mt-0.5 flex items-center gap-1 text-[0.65rem] text-success">
                      <Check className="h-3 w-3" aria-hidden="true" /> erreicht
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[0.65rem] text-muted">offen</p>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {/* XP-Quellen */}
        <Card className="p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Star className="h-4 w-4 text-primary" aria-hidden="true" />
            XP-Quellen
          </h3>
          <p className="mt-0.5 text-xs text-muted">Aktuelle Werte aus deinen Einstellungen. Alle Gutschriften sind idempotent und werden nur einmal vergeben.</p>
          <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-card2/40">
            {xpSources.map((source) => {
              const Icon = source.icon;
              return (
                <li key={source.label} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <span className="flex min-w-0 items-center gap-2.5 text-[0.8125rem] text-foreground">
                    <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    <span className="truncate">{source.label}</span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-primary">{source.value}</span>
                </li>
              );
            })}
          </ul>
        </Card>

        {/* Titel-Meilensteine */}
        <Card className="p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Award className="h-4 w-4 text-primary" aria-hidden="true" />
            Titel &amp; Meilensteine
          </h3>
          <p className="mt-0.5 text-xs text-muted">Mit jedem Meilenstein schaltest du einen neuen Profiltitel frei.</p>
          <ol className="mt-3 space-y-1.5">
            {profile.titles.map((title) => (
              <li
                key={title.id}
                className={cn(
                  'flex items-center gap-3 rounded-xl border px-3.5 py-2.5',
                  title.unlocked ? 'border-border bg-card2/50' : 'border-border/60 bg-transparent',
                )}
              >
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold tabular-nums',
                    title.unlocked ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border bg-card2 text-muted',
                  )}
                >
                  {title.level}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn('truncate text-[0.8125rem] font-medium', title.unlocked ? 'text-foreground' : 'text-muted')}>
                    {title.title}
                  </p>
                  <p className="text-[0.6875rem] text-muted">{title.requirement}</p>
                </div>
                {title.active ? (
                  <Badge variant="default">Aktiv</Badge>
                ) : title.unlocked ? (
                  <Check className="h-4 w-4 shrink-0 text-success" aria-label="Freigeschaltet" />
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                )}
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
