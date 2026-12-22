export type AchievementRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface LevelInfo {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpForLevel: number;
  progressPercent: number;
  title: string;
  maxLevel: number;
}

export interface TitleInfo {
  id: string;
  title: string;
  level: number;
  requirement: string;
  unlocked: boolean;
  active: boolean;
}

export interface AchievementView {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  rarity: AchievementRarity;
  rarityLabel: string;
  hidden: boolean;
  lockedHidden: boolean;
  requirement: string;
  rewardXp: number;
  rewardCoins: number;
  progress: { current: number | null; target: number | null; percent: number };
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface CategoryCount {
  category: string;
  unlocked: number;
  total: number;
}

export interface ProfileResponse {
  enabled: boolean;
  profile: { name: string; avatar: string; title: string };
  level: LevelInfo;
  coins: number;
  achievements: { unlocked: number; total: number; percent: number };
  titles: TitleInfo[];
  rarest: AchievementView[];
  records: { label: string; value: number; unit: string }[];
  xpHistory: { date: string; xp: number }[];
  categories: CategoryCount[];
  newUnlocked: string[];
}

export interface AchievementsResponse {
  achievements: AchievementView[];
  categories: CategoryCount[];
}
