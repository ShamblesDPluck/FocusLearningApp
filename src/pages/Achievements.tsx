import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, RefreshCw, TrendingUp, Trophy, UserRound } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button, buttonVariants } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Tooltip } from '@/components/ui/tooltip';
import { ProfileEditDialog } from '@/components/gamification/ProfileEditDialog';
import { ProfileTab } from '@/components/gamification/ProfileTab';
import { AchievementsTab } from '@/components/gamification/AchievementsTab';
import { LevelTab } from '@/components/gamification/LevelTab';
import type { AchievementsResponse, ProfileResponse } from '@/components/gamification/types';
import { api, extractErrorMessage } from '@/lib/api';
import { useSettingsStore } from '@/stores/settings';
import { toast } from '@/stores/toast';
import { cn } from '@/lib/utils';

const TABS = ['profil', 'erfolge', 'level'] as const;
type TabId = (typeof TABS)[number];

function parseTab(value: string | null): TabId {
  return value && (TABS as readonly string[]).includes(value) ? (value as TabId) : 'profil';
}

export default function Achievements() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseTab(searchParams.get('tab'));
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [achievementData, setAchievementData] = useState<AchievementsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [titleBusy, setTitleBusy] = useState(false);
  const announcedRef = useRef('');

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [profileRes, achievementsRes] = await Promise.all([
        api.get<ProfileResponse>('/gamification/profile'),
        api.get<AchievementsResponse>('/gamification/achievements'),
      ]);
      setProfile(profileRes);
      setAchievementData(achievementsRes);
      if (profileRes.newUnlocked.length > 0) {
        const announcementKey = [...profileRes.newUnlocked].sort().join(',');
        if (announcedRef.current !== announcementKey) {
          announcedRef.current = announcementKey;
          const count = profileRes.newUnlocked.length;
          toast.success(
            count === 1 ? 'Neuer Erfolg freigeschaltet!' : `${count} neue Erfolge freigeschaltet!`,
            'Deine Belohnung wurde automatisch gutgeschrieben.',
          );
          void api
            .post('/gamification/seen', { ids: profileRes.newUnlocked })
            .then(() => {
              setProfile((prev) => (prev ? { ...prev, newUnlocked: [] } : prev));
            })
            .catch(() => {
              // Erneute Anzeige beim nächsten Laden ist unkritisch.
            });
        }
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setTab = (value: string) => {
    const nextTab = parseTab(value);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextTab === 'profil') next.delete('tab');
        else next.set('tab', nextTab);
        return next;
      },
      { replace: true },
    );
  };

  const handleProfileSaved = (updated: ProfileResponse) => {
    setProfile(updated);
    void useSettingsStore.getState().load();
    void load(true);
  };

  const handleSetTitle = async (title: string) => {
    if (titleBusy) return;
    setTitleBusy(true);
    try {
      const res = await api.put<{ ok: boolean; profile: ProfileResponse }>('/gamification/profile', { title });
      setProfile(res.profile);
      void useSettingsStore.getState().load();
      toast.success('Titel aktualisiert', `Dein Profil zeigt jetzt „${title}“.`);
    } catch (err) {
      toast.error('Titel konnte nicht geändert werden', extractErrorMessage(err));
    } finally {
      setTitleBusy(false);
    }
  };

  const headerActions = (
    <Tooltip content="Daten neu laden">
      <Button variant="secondary" size="icon" onClick={() => void load()} disabled={loading} aria-label="Daten neu laden">
        <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} aria-hidden="true" />
      </Button>
    </Tooltip>
  );

  return (
    <div>
      <PageHeader
        icon={Trophy}
        eyebrow="Motivation"
        title="Erfolge & Profil"
        description="Dein persönlicher Fortschritt, deine Titel und alle Meilensteine – basierend auf deinen echten Lernaktivitäten."
        actions={headerActions}
      />

      {loading && !profile ? (
        <LoadingState label="Profil und Erfolge werden geladen …" />
      ) : error && !profile ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : profile ? (
        !profile.enabled ? (
          <EmptyState
            icon={Trophy}
            title="Gamification ist deaktiviert"
            description="XP, Level, Erfolge und der Lernzimmer-Shop sind momentan ausgeschaltet. Du kannst sie jederzeit in den Einstellungen aktivieren. Deine Lernstatistiken bleiben unabhängig davon erhalten."
            action={
              <Link to="/einstellungen?tab=gamification" className={buttonVariants({ variant: 'default', size: 'md' })}>
                Gamification aktivieren
              </Link>
            }
          />
        ) : (
          <Tabs value={tab} onValueChange={setTab}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <TabsList aria-label="Bereiche von Erfolge und Profil">
                <TabsTrigger value="profil">
                  <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                  Profil
                </TabsTrigger>
                <TabsTrigger value="erfolge">
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  Erfolge
                  <span className="ml-0.5 rounded-md bg-card2 px-1.5 py-0.5 text-[0.65rem] tabular-nums text-muted">
                    {profile.achievements.unlocked}/{profile.achievements.total}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="level">
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Level
                </TabsTrigger>
              </TabsList>
              <p className="flex items-center gap-1.5 text-xs text-muted">
                <Award className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Level {profile.level.level} · {profile.level.title}
              </p>
            </div>

            {error ? <ErrorState className="mb-4" message={error} onRetry={() => void load(true)} /> : null}

            <TabsContent value="profil" className="mt-0">
              <ProfileTab
                profile={profile}
                onEdit={() => setEditOpen(true)}
                onSetTitle={(title) => void handleSetTitle(title)}
                titleBusy={titleBusy}
              />
            </TabsContent>

            <TabsContent value="erfolge" className="mt-0">
              {achievementData ? (
                <AchievementsTab achievements={achievementData.achievements} categories={achievementData.categories} />
              ) : (
                <LoadingState label="Erfolge werden geladen …" />
              )}
            </TabsContent>

            <TabsContent value="level" className="mt-0">
              <LevelTab profile={profile} />
            </TabsContent>
          </Tabs>
        )
      ) : null}

      {profile ? (
        <ProfileEditDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          profile={profile}
          onSaved={handleProfileSaved}
        />
      ) : null}
    </div>
  );
}
