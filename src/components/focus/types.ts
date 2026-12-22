import type { PomodoroConfig } from '@/lib/settings';

export type TimerMode = 'pomodoro' | 'countdown' | 'stopwatch' | 'flowtime' | 'deep_work';
export type TimerStatus = 'running' | 'paused' | 'completed' | 'cancelled';
export type TimerPhase = 'focus' | 'short_break' | 'long_break' | 'break';

export interface PendingGapState {
  status: TimerStatus;
  phase: TimerPhase;
  phaseStartedAt: string | null;
  phaseEndsAt: string | null;
  remainingSeconds: number | null;
  focusSeconds: number;
  breakSeconds: number;
  pauseSeconds: number;
  roundsCompleted: number;
  awaitingPhaseSwitch: number;
}

export interface PendingGap {
  from: string;
  to: string;
  seconds: number;
  preState: PendingGapState;
}

export interface TimerLap {
  label: string;
  atSeconds: number;
  createdAt: string;
}

export interface TimerSession {
  id: string;
  mode: TimerMode;
  status: TimerStatus;
  phase: TimerPhase;
  moduleId: string | null;
  topicId: string | null;
  taskId: string | null;
  method: string;
  goal: string;
  tags: string[];
  plannedSeconds: number;
  phaseStartedAt: string | null;
  phaseEndsAt: string | null;
  remainingSeconds: number | null;
  focusSeconds: number;
  breakSeconds: number;
  pauseSeconds: number;
  roundsPlanned: number;
  roundsCompleted: number;
  pomodoroConfig: Partial<PomodoroConfig>;
  autoAdvance: boolean;
  awaitingPhaseSwitch: boolean;
  startedAt: string;
  endedAt: string | null;
  lastSeenAt: string | null;
  pauseStartedAt: string | null;
  pendingGap: PendingGap | null;
  laps: TimerLap[];
  distractions: number;
  endedEarly: boolean;
  notes: string;
  concentration: number | null;
  success: number | null;
  difficulty: number | null;
  satisfaction: number | null;
  learned: string;
  repeatText: string;
  distractionText: string;
  nextStep: string;
  journaledAt: string | null;
  soundMix: string;
  environment: string;
  createdAt: string;
  updatedAt: string;
  serverNow: string;
  owned: boolean;
  requiresGapResolution: boolean;
}

export interface ModuleOption {
  id: string;
  name: string;
  color: string;
  icon?: string;
}

export interface TaskOption {
  id: string;
  title: string;
  moduleId: string | null;
  topicId: string | null;
  dueDate: string | null;
  status?: string;
  estimatedMinutes?: number;
}

export interface TopicOption {
  id: string;
  moduleId: string | null;
  examId: string | null;
  name: string;
}

export interface TimerContextData {
  modules: ModuleOption[];
  tasks: TaskOption[];
  topics: TopicOption[];
}

export interface TimerDraft {
  mode: TimerMode;
  pomodoro: PomodoroConfig;
  countdownMinutes: number;
  deepWorkMinutes: number;
  moduleId: string;
  topicId: string;
  taskId: string;
  method: string;
  goal: string;
  tags: string[];
}

export interface SoundMix {
  id: string;
  name: string;
  volumes: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

export interface ParkingItem {
  id: string;
  text: string;
  sessionId: string | null;
  processed: boolean;
  createdAt: string;
}

export interface TimerTemplate {
  id: string;
  name: string;
  mode: TimerMode;
  config: TemplateConfig;
  createdAt: string;
}

export interface TemplateConfig {
  pomodoro?: PomodoroConfig;
  countdownMinutes?: number;
  deepWorkMinutes?: number;
  method?: string;
  goal?: string;
}

export interface StartTimerPayload {
  mode: TimerMode;
  moduleId?: string | null;
  topicId?: string | null;
  taskId?: string | null;
  method?: string;
  goal?: string;
  tags?: string[];
  plannedSeconds?: number;
  pomodoro?: Partial<PomodoroConfig>;
  autoAdvance?: boolean;
  soundMix?: string;
  environment?: string;
}
