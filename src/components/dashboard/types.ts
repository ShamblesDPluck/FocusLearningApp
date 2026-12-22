export interface DashboardTask {
  id: string;
  title: string;
  priority: string;
  dueDate: string | null;
  estimatedMinutes: number;
  status: string;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  important: boolean;
  urgent: boolean;
}

export interface DashboardSession {
  id: string;
  startedAt: string;
  endedAt: string | null;
  focusSeconds: number;
  breakSeconds: number;
  moduleName: string | null;
  moduleColor: string | null;
  taskTitle: string | null;
  mode: string;
  concentration: number | null;
}

export interface DashboardData {
  generatedAt: string;
  profile: { name: string };
  stats: {
    todayMinutes: number;
    yesterdayMinutes: number;
    weekMinutes: number;
    monthMinutes: number;
    totalMinutes: number;
    todaySessions: number;
    todayPlannedMinutes: number;
    dailyGoalMinutes: number;
    weeklyGoalMinutes: number;
    currentStreak: number;
    longestStreak: number;
    activeDaysTotal: number;
  };
  goals: {
    dailyPercent: number;
    weeklyPercent: number;
    todayRemainingMinutes: number;
    weekRemainingMinutes: number;
  };
  gamification: {
    enabled: boolean;
    totalXp: number;
    level: number;
    currentLevelXp: number;
    nextLevelXp: number;
    xpIntoLevel: number;
    xpForLevel: number;
    progressPercent: number;
    title: string;
    coins: number;
  };
  nextExam: {
    id: string;
    name: string;
    date: string;
    time: string;
    room: string;
    moduleName: string | null;
    moduleColor: string | null;
    daysLeft: number;
    daysLabel: string;
  } | null;
  counts: {
    overdueTasks: number;
    openTasks: number;
    dueCards: number;
    dueTopics: number;
  };
  todayTasks: DashboardTask[];
  overdueTasks: DashboardTask[];
  recentSessions: DashboardSession[];
  last7Days: { date: string; label: string; minutes: number; goalMet: boolean }[];
  moduleDistribution: { moduleId: string | null; name: string; color: string; minutes: number }[];
  records: { id: string; label: string; value: string; unit: string }[];
  recommendedTask: {
    taskId: string;
    title: string;
    reason: string;
    moduleId: string | null;
    moduleName: string | null;
    moduleColor: string | null;
    dueDate: string | null;
    estimatedMinutes: number;
    overdueDays: number;
  } | null;
}

export interface AdviceItem {
  id: string;
  type: 'exam' | 'goal' | 'review' | 'plan' | 'cards' | 'positive' | 'warning';
  icon: string;
  title: string;
  text: string;
  actionPath?: string;
  priority: number;
}

export interface Recommendation {
  id: string;
  type: 'task' | 'topic' | 'review' | 'cards' | 'start';
  title: string;
  moduleId?: string | null;
  moduleName?: string | null;
  moduleColor?: string | null;
  topicId?: string | null;
  taskId?: string | null;
  examId?: string | null;
  estimatedMinutes: number;
  score: number;
  reasons: string[];
  actionPath: string;
}

export interface WhatNowResponse {
  availableMinutes: number;
  recommendation: Recommendation | null;
  alternatives: Recommendation[];
}

export type WidgetId =
  | 'today'
  | 'yesterday'
  | 'week'
  | 'month'
  | 'total'
  | 'dailyGoal'
  | 'weeklyGoal'
  | 'streak'
  | 'level'
  | 'nextExam'
  | 'countdown'
  | 'todayTasks'
  | 'overdueTasks'
  | 'recentSessions'
  | 'last7Days'
  | 'moduleDistribution'
  | 'records'
  | 'recommended'
  | 'quickStart'
  | 'assistant';

export type WidgetSize = 'sm' | 'md' | 'lg';

export interface WidgetLayout {
  id: WidgetId;
  visible: boolean;
  size: WidgetSize;
}

export type QuickStartId = 'pomodoro25' | 'pomodoro50' | 'countdown25' | 'stopwatch' | 'flowtime';

export const QUICK_STARTS: { id: QuickStartId; label: string; hint: string }[] = [
  { id: 'pomodoro25', label: 'Pomodoro 25', hint: '25 Min. Fokus · 5 Min. Pause · 4 Runden' },
  { id: 'pomodoro50', label: 'Pomodoro 50', hint: '50 Min. Fokus · 10 Min. Pause · 2 Runden' },
  { id: 'countdown25', label: 'Countdown 25', hint: 'Feste 25 Minuten ohne Rundenzwang' },
  { id: 'stopwatch', label: 'Stoppuhr', hint: 'Ohne Zeitlimit lernen' },
  { id: 'flowtime', label: 'Flowtime', hint: 'Freies Lernen mit flexiblen Pausen' },
];
