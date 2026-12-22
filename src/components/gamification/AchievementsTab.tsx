import { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Coins, Lock, Search, Trophy, Zap } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/ui/empty-state';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatDateTime, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AchievementIcon, rarityStyle } from './achievementIcons';
import type { AchievementView, CategoryCount } from './types';

interface AchievementsTabProps {
  achievements: AchievementView[];
  categories: CategoryCount[];
}

type StateFilter = 'alle' | 'unlocked' | 'locked';

function progressLabel(achievement: AchievementView): string {
  if (achievement.unlocked) return 'Freigeschaltet';
  if (achievement.lockedHidden) return 'Versteckte Bedingung';
  const { current, target } = achievement.progress;
  if (current === null || target === null) return '';
  const decimals = target % 1 !== 0 ? 1 : 0;
  return `${formatNumber(current, decimals)} / ${formatNumber(target, decimals)}`;
}

export function AchievementsTab({ achievements, categories }: AchievementsTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('Alle');
  const [stateFilter, setStateFilter] = useState<StateFilter>('alle');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<AchievementView | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return achievements.filter((achievement) => {
      if (categoryFilter !== 'Alle' && achievement.category !== categoryFilter) return false;
      if (stateFilter === 'unlocked' && !achievement.unlocked) return false;
      if (stateFilter === 'locked' && achievement.unlocked) return false;
      if (!q) return true;
      if (achievement.lockedHidden) return 'versteckter erfolg'.includes(q);
      return (
        achievement.name.toLowerCase().includes(q) ||
        achievement.description.toLowerCase().includes(q) ||
        achievement.category.toLowerCase().includes(q)
      );
    });
  }, [achievements, categoryFilter, stateFilter, query]);

  const unlockedTotal = achievements.filter((a) => a.unlocked).length;
  const selectedStyle = selected ? rarityStyle(selected.rarity) : null;

  return (
    <div className="space-y-4">
      {/* Filterleiste */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategoryFilter('Alle')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors',
                categoryFilter === 'Alle'
                  ? 'border-primary/30 bg-primary/12 text-primary'
                  : 'border-border bg-card2 text-muted hover:bg-hover hover:text-foreground',
              )}
            >
              Alle
              <span className="tabular-nums opacity-70">
                {unlockedTotal}/{achievements.length}
              </span>
            </button>
            {categories.map((cat) => (
              <button
                key={cat.category}
                type="button"
                onClick={() => setCategoryFilter(cat.category)}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors',
                  categoryFilter === cat.category
                    ? 'border-primary/30 bg-primary/12 text-primary'
                    : 'border-border bg-card2 text-muted hover:bg-hover hover:text-foreground',
                )}
              >
                {cat.category}
                <span className="tabular-nums opacity-70">
                  {cat.unlocked}/{cat.total}
                </span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[190px] flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Erfolge durchsuchen …"
                className="h-8 pl-8 text-xs"
                aria-label="Erfolge durchsuchen"
              />
            </div>
            <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card2 p-1" role="group" aria-label="Status filtern">
              {(
                [
                  { id: 'alle', label: 'Alle' },
                  { id: 'unlocked', label: 'Freigeschaltet' },
                  { id: 'locked', label: 'Offen' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setStateFilter(option.id)}
                  aria-pressed={stateFilter === option.id}
                  className={cn(
                    'h-6 rounded-md px-2.5 text-[0.6875rem] font-medium transition-colors',
                    stateFilter === option.id ? 'bg-card text-foreground shadow-sm ring-1 ring-border' : 'text-muted hover:text-foreground',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? 'Erfolg' : 'Erfolge'} angezeigt · {unlockedTotal} von {achievements.length} freigeschaltet
        </p>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Keine Erfolge gefunden"
          description="Passe Kategorie, Status oder Suchbegriff an, um andere Erfolge zu sehen."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((achievement) => {
            const style = rarityStyle(achievement.rarity);
            const percent = achievement.progress.percent;
            return (
              <button
                key={achievement.id}
                type="button"
                onClick={() => setSelected(achievement)}
                className={cn(
                  'group flex h-full flex-col rounded-2xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                  achievement.unlocked
                    ? cn('border-border bg-card hover:border-primary/35 hover:bg-card2', style.glow)
                    : 'border-border/70 bg-card/55 hover:border-border hover:bg-card/80',
                )}
                aria-label={`${achievement.name} – ${achievement.unlocked ? 'freigeschaltet' : 'offen'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={cn(
                      'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform group-hover:scale-[1.04]',
                      achievement.unlocked ? style.iconBox : 'border-border bg-card2 text-muted',
                    )}
                  >
                    <AchievementIcon name={achievement.icon} className="h-5 w-5" />
                  </span>
                  <div className="flex flex-col items-end gap-1">
                    <Badge className={cn(achievement.unlocked ? style.badge : 'border-border bg-card2 text-muted')}>
                      {achievement.unlocked ? achievement.rarityLabel : achievement.lockedHidden ? 'Versteckt' : achievement.rarityLabel}
                    </Badge>
                    <span className="text-[0.65rem] text-muted">{achievement.category}</span>
                  </div>
                </div>

                <div className="mt-3 min-w-0 flex-1">
                  <h3 className={cn('text-[0.875rem] font-semibold leading-snug', achievement.unlocked ? 'text-foreground' : 'text-foreground/80')}>
                    {achievement.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{achievement.description}</p>
                </div>

                <div className="mt-3.5">
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[0.6875rem]">
                    <span className={cn('font-medium tabular-nums', achievement.unlocked ? 'text-success' : 'text-muted')}>
                      {progressLabel(achievement)}
                    </span>
                    <span className="tabular-nums text-muted">{Math.round(percent)} %</span>
                  </div>
                  <Progress
                    value={achievement.unlocked ? 100 : percent}
                    size="sm"
                    indicatorClassName={achievement.unlocked ? 'bg-success' : undefined}
                    aria-label={`Fortschritt ${achievement.name}`}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-[0.6875rem]">
                  <span className="inline-flex items-center gap-1 text-muted">
                    {achievement.unlocked ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                        {achievement.unlockedAt ? formatDateTime(achievement.unlockedAt) : 'Freigeschaltet'}
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        Noch offen
                      </>
                    )}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 font-medium">
                    <span className="inline-flex items-center gap-0.5 text-primary">
                      <Zap className="h-3 w-3" aria-hidden="true" />+{formatNumber(achievement.rewardXp)} XP
                    </span>
                    {achievement.rewardCoins > 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-warning">
                        <Coins className="h-3 w-3" aria-hidden="true" />+{formatNumber(achievement.rewardCoins)}
                      </span>
                    ) : null}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Detail-Dialog */}
      <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent size="md">
          {selected && selectedStyle ? (
            <>
              <DialogHeader>
                <div className="mb-2 flex items-start gap-4">
                  <span className={cn('flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border', selected.unlocked ? selectedStyle.iconBox : 'border-border bg-card2 text-muted')}>
                    <AchievementIcon name={selected.icon} className="h-7 w-7" />
                  </span>
                  <div className="min-w-0 flex-1 pr-6">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={selected.unlocked ? selectedStyle.badge : 'border-border bg-card2 text-muted'}>
                        {selected.lockedHidden ? 'Versteckt' : selected.rarityLabel}
                      </Badge>
                      <Badge variant="neutral">{selected.category}</Badge>
                      {selected.unlocked ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Freigeschaltet
                        </Badge>
                      ) : null}
                    </div>
                    <DialogTitle className="mt-2 text-xl">{selected.name}</DialogTitle>
                  </div>
                </div>
                <DialogDescription>{selected.description}</DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="rounded-xl border border-border bg-card2/60 p-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-muted">Fortschritt</span>
                    <span className="font-semibold tabular-nums text-foreground">{progressLabel(selected)}</span>
                  </div>
                  <Progress
                    value={selected.unlocked ? 100 : selected.progress.percent}
                    indicatorClassName={selected.unlocked ? 'bg-success' : undefined}
                    aria-label="Erfolgsfortschritt"
                  />
                  {selected.unlocked && selected.unlockedAt ? (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      Freigeschaltet am {formatDateTime(selected.unlockedAt)}
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-border bg-card2/60 p-3.5">
                    <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">Bedingung</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-foreground">{selected.requirement}</p>
                  </div>
                  <div className="rounded-xl border border-border bg-card2/60 p-3.5">
                    <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">Belohnung</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                        <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                        +{formatNumber(selected.rewardXp)} XP
                      </span>
                      {selected.rewardCoins > 0 ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-warning/25 bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning">
                          <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                          +{formatNumber(selected.rewardCoins)} Fokusmünzen
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {selected.unlocked ? (
                  <p className="flex items-center gap-1.5 text-xs text-muted">
                    <Trophy className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Dieser Erfolg ist Teil deiner persönlichen Sammlung.
                  </p>
                ) : (
                  <p className="flex items-center gap-1.5 text-xs text-muted">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Die Belohnung wird automatisch gutgeschrieben, sobald die Bedingung erfüllt ist.
                  </p>
                )}
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
