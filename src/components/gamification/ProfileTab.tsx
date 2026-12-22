import { useMemo } from 'react';
import {
  Award,
  Check,
  Coins,
  Crown,
  Flame,
  Lock,
  Pencil,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress, ProgressRing } from '@/components/ui/progress';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDate, formatNumber } from '@/lib/format';
import { cn, initials } from '@/lib/utils';
import { resolveAssetUrl } from '@/components/layout/navigation';
import { AchievementIcon, rarityStyle } from './achievementIcons';
import { XpHistoryChart } from './XpHistoryChart';
import type { ProfileResponse } from './types';

interface ProfileTabProps {
  profile: ProfileResponse;
  onEdit: () => void;
  onSetTitle: (title: string) => void;
  titleBusy: boolean;
}

export function ProfileTab({ profile, onEdit, onSetTitle, titleBusy }: ProfileTabProps) {
  const avatarUrl = resolveAssetUrl(profile.profile.avatar);
  const level = profile.level;
  const xpLast30 = useMemo(() => profile.xpHistory.reduce((sum, item) => sum + item.xp, 0), [profile.xpHistory]);
  const activeTitle = profile.titles.find((t) => t.active);
  const nextTitle = useMemo(
    () => profile.titles.filter((t) => t.unlocked && t.title === profile.profile.title)[0] ?? null,
    [profile.titles, profile.profile.title],
  );
  void nextTitle;

  return (
    <div className="space-y-4">
      {/* Hero */}
      <Card className="relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-20 -top-28 h-64 w-64 rounded-full bg-primary/10 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-primary/5 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            <div className="relative shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={`Profilbild von ${profile.profile.name}`}
                  className="h-[84px] w-[84px] rounded-2xl border-2 border-border object-cover shadow-lg sm:h-[96px] sm:w-[96px]"
                />
              ) : (
                <span className="flex h-[84px] w-[84px] items-center justify-center rounded-2xl border border-primary/30 bg-primary/12 text-2xl font-semibold text-primary sm:h-[96px] sm:w-[96px] sm:text-3xl">
                  {initials(profile.profile.name || 'L') || 'L'}
                </span>
              )}
              <span className="absolute -bottom-2.5 -right-2.5 flex h-9 min-w-9 items-center justify-center rounded-xl border border-primary/40 bg-card px-2 text-sm font-bold text-primary shadow-md">
                {level.level}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.15em] text-primary/85">Dein Profil</p>
              <h2 className="mt-1 truncate text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-[1.7rem]">
                {profile.profile.name}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge variant="default" className="gap-1.5 px-2.5 py-1 text-xs">
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                  {profile.profile.title}
                </Badge>
                <Badge variant="neutral" className="px-2.5 py-1 text-xs">
                  Level {level.level} von {level.maxLevel}
                </Badge>
              </div>
              <p className="mt-2 text-xs text-muted">
                {activeTitle ? activeTitle.requirement : 'Sammle XP durch echtes Lernen, Aufgaben und Erfolge.'}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-3 lg:max-w-md">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-muted">Fortschritt zu Level {Math.min(level.maxLevel, level.level + 1)}</p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                  {formatNumber(level.xpIntoLevel)}
                  <span className="text-sm font-normal text-muted"> / {formatNumber(level.xpForLevel)} XP</span>
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={onEdit}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Bearbeiten
              </Button>
            </div>
            <Progress value={level.progressPercent} size="lg" aria-label="Level-Fortschritt" />
            <div className="flex items-center justify-between text-[0.6875rem] text-muted">
              <span>Level {level.level}</span>
              <span>{level.progressPercent.toFixed(1).replace('.', ',')} %</span>
              <span>{level.level >= level.maxLevel ? 'Maximallevel' : `Level ${level.level + 1}`}</span>
            </div>
          </div>
        </div>
      </Card>

      {/* KPI Row */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Aktuelles Level</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{level.level}</p>
            <p className="mt-1 truncate text-xs text-muted">{level.title}</p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
            <Crown className="h-5 w-5" aria-hidden="true" />
          </span>
        </Card>
        <Card className="flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Gesammelte XP</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{formatNumber(level.totalXp)}</p>
            <p className="mt-1 text-xs text-muted">+{formatNumber(xpLast30)} XP in 30 Tagen</p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-warning/25 bg-warning/10 text-warning">
            <Zap className="h-5 w-5" aria-hidden="true" />
          </span>
        </Card>
        <Card className="flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Fokusmünzen</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{formatNumber(profile.coins)}</p>
            <p className="mt-1 text-xs text-muted">Für dein Lernzimmer</p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-success/25 bg-success/10 text-success">
            <Coins className="h-5 w-5" aria-hidden="true" />
          </span>
        </Card>
        <Card className="flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Erfolge</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
              {profile.achievements.unlocked}
              <span className="text-base font-normal text-muted"> / {profile.achievements.total}</span>
            </p>
            <p className="mt-1 text-xs text-muted">{profile.achievements.percent.toFixed(1).replace('.', ',')} % freigeschaltet</p>
          </div>
          <ProgressRing value={profile.achievements.percent} size={52} strokeWidth={5} ariaLabel="Erfolgsquote">
            <Trophy className="h-4.5 w-4.5 text-primary" aria-hidden="true" />
          </ProgressRing>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* XP Verlauf */}
        <Card className="p-5 xl:col-span-2">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
                XP-Verlauf
              </h3>
              <p className="mt-0.5 text-xs text-muted">Gesammelte Erfahrungspunkte der letzten 30 Tage</p>
            </div>
            <Badge variant="neutral" className="tabular-nums">
              Σ {formatNumber(xpLast30)} XP
            </Badge>
          </div>
          <XpHistoryChart data={profile.xpHistory} />
        </Card>

        {/* Titel */}
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Award className="h-4 w-4 text-primary" aria-hidden="true" />
                Titel
              </h3>
              <p className="mt-0.5 text-xs text-muted">Wähle einen freigeschalteten Titel für dein Profil.</p>
            </div>
          </div>
          <ul className="space-y-1.5" aria-label="Verfügbare Titel">
            {profile.titles.map((title) => (
              <li key={title.id}>
                <button
                  type="button"
                  disabled={!title.unlocked || title.active || titleBusy}
                  onClick={() => onSetTitle(title.title)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                    title.active
                      ? 'border-primary/35 bg-primary/10'
                      : title.unlocked
                        ? 'border-border bg-card2/60 hover:bg-hover'
                        : 'cursor-not-allowed border-border/60 bg-transparent opacity-55',
                  )}
                  aria-pressed={title.active}
                >
                  <span
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                      title.active
                        ? 'border-primary/30 bg-primary/15 text-primary'
                        : title.unlocked
                          ? 'border-border bg-card text-foreground'
                          : 'border-border bg-card2 text-muted',
                    )}
                  >
                    {title.unlocked ? <Star className="h-4 w-4" aria-hidden="true" /> : <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.8125rem] font-medium text-foreground">{title.title}</span>
                    <span className="block text-[0.6875rem] text-muted">
                      {title.unlocked ? `Ab Level ${title.level}` : `Noch ${Math.max(0, title.level - level.level)} Level bis Level ${title.level}`}
                    </span>
                  </span>
                  {title.active ? <Check className="h-4 w-4 shrink-0 text-primary" aria-label="Aktiver Titel" /> : null}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {/* Seltenste Erfolge */}
        <Card className="min-w-0 p-5">
          <div className="mb-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
              Seltenste Erfolge
            </h3>
            <p className="mt-0.5 text-xs text-muted">Deine wertvollsten freigeschalteten Errungenschaften.</p>
          </div>
          {profile.rarest.length === 0 ? (
            <EmptyState
              compact
              icon={Trophy}
              title="Noch keine Erfolge freigeschaltet"
              description="Starte deine erste Lernsitzung oder erledige eine Aufgabe, um deinen ersten Erfolg zu erhalten."
            />
          ) : (
            <ul className="space-y-2">
              {profile.rarest.map((achievement) => {
                const style = rarityStyle(achievement.rarity);
                return (
                  <li
                    key={achievement.id}
                    className="flex items-center gap-3 rounded-xl border border-border bg-card2/50 px-3 py-2.5"
                  >
                    <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border', style.iconBox)}>
                      <AchievementIcon name={achievement.icon} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.8125rem] font-medium text-foreground">{achievement.name}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted">{achievement.description}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <Badge className={style.badge}>{achievement.rarityLabel}</Badge>
                      {achievement.unlockedAt ? (
                        <span className="text-[0.65rem] text-muted">{formatDate(achievement.unlockedAt)}</span>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Rekorde */}
        <Card className="min-w-0 p-5">
          <div className="mb-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Flame className="h-4 w-4 text-primary" aria-hidden="true" />
              Persönliche Rekorde
            </h3>
            <p className="mt-0.5 text-xs text-muted">Alle Werte stammen aus deinen abgeschlossenen Lernaktivitäten.</p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {profile.records.map((record) => (
              <div key={record.label} className="rounded-xl border border-border bg-card2/50 px-3.5 py-3">
                <p className="text-[0.6875rem] font-medium text-muted">{record.label}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                  {formatNumber(record.value)}
                  <span className="ml-1 text-xs font-normal text-muted">{record.unit}</span>
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Kategorien */}
      <Card className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <Target className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-foreground">Gesamtfortschritt nach Kategorie</h3>
        </div>
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
          {profile.categories.map((category) => {
            const percent = category.total > 0 ? (category.unlocked / category.total) * 100 : 0;
            return (
              <div key={category.category}>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground">{category.category}</span>
                  <span className="tabular-nums text-muted">
                    {category.unlocked} / {category.total}
                  </span>
                </div>
                <Progress value={percent} size="sm" aria-label={`Fortschritt ${category.category}`} />
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
