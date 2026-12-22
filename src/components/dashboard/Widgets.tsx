import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Flame,
  GraduationCap,
  History,
  Hourglass,
  Layers,
  ListTodo,
  Loader2,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  Waves,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress, ProgressRing } from '@/components/ui/progress';
import { formatDate, formatMinutes, formatNumber, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AdviceItem, DashboardData, DashboardTask, QuickStartId, WidgetId } from './types';
import { QUICK_STARTS } from './types';
import { ADVICE_ICON_MAP } from './config';
import { MODE_LABELS, PRIORITY_LABELS, dueMeta, sessionDuration } from './helpers';

export interface WidgetRendererProps {
  id: WidgetId;
  data: DashboardData;
  advice: AdviceItem[];
  quickBusy: string | null;
  busyTaskIds: Set<string>;
  onQuickStart: (id: QuickStartId) => void;
  onOpenWhatNow: () => void;
  onToggleTask: (task: DashboardTask) => void;
}

function MetricBody({
  value,
  hint,
  icon: Icon,
  accent,
}: {
  value: string;
  hint: string;
  icon: typeof Clock3;
  accent: string;
}) {
  return (
    <div className="flex min-h-[82px] items-end justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[1.75rem] font-semibold leading-none tracking-[-0.03em] text-foreground tabular-nums">{value}</p>
        <p className="mt-2 text-[0.7rem] leading-snug text-muted">{hint}</p>
      </div>
      <span
        className="mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card2"
        style={{ color: accent }}
      >
        <Icon className="h-4.5 w-4.5" aria-hidden="true" />
      </span>
    </div>
  );
}

function GoalRing({
  percent,
  minutes,
  goal,
  remaining,
  label,
}: {
  percent: number;
  minutes: number;
  goal: number;
  remaining: number;
  label: string;
}) {
  const reached = goal > 0 && minutes >= goal;
  return (
    <div className="flex min-h-[92px] items-center gap-4">
      <ProgressRing
        value={percent}
        size={86}
        strokeWidth={7}
        ariaLabel={`${label}: ${percent} Prozent`}
        indicatorClassName={reached ? 'stroke-success' : 'stroke-primary'}
      >
        <div className="text-center">
          <span className="block text-lg font-semibold leading-none tabular-nums text-foreground">{Math.round(percent)}%</span>
          <span className="mt-0.5 block text-[0.6rem] uppercase tracking-wider text-muted">Fortschritt</span>
        </div>
      </ProgressRing>
      <div className="min-w-0 flex-1">
        <p className="text-[0.8125rem] font-medium text-foreground">
          {reached ? 'Ziel erreicht' : `${formatMinutes(remaining)} fehlen noch`}
        </p>
        <p className="mt-1 text-[0.7rem] text-muted">
          {formatMinutes(minutes)} von {goal > 0 ? formatMinutes(goal) : '–'}
        </p>
        <div className="mt-2 flex items-center gap-1.5">
          {reached ? <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" /> : <Target className="h-3.5 w-3.5 text-primary" aria-hidden="true" />}
          <span className={cn('text-[0.65rem]', reached ? 'text-success' : 'text-muted')}>
            {reached ? 'Weiter so' : 'Jede Sitzung zählt'}
          </span>
        </div>
      </div>
    </div>
  );
}

function TaskRow({
  task,
  overdue,
  busy,
  onToggle,
}: {
  task: DashboardTask;
  overdue?: boolean;
  busy: boolean;
  onToggle: (task: DashboardTask) => void;
}) {
  const navigate = useNavigate();
  const due = dueMeta(task);
  return (
    <div className="group flex items-start gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-hover/55">
      <Checkbox
        checked={false}
        disabled={busy}
        onCheckedChange={() => onToggle(task)}
        aria-label={`Aufgabe „${task.title}“ als erledigt markieren`}
        className="mt-0.5"
      />
      <button
        type="button"
        onClick={() => navigate(`/fokus?taskId=${encodeURIComponent(task.id)}${task.moduleId ? `&moduleId=${encodeURIComponent(task.moduleId)}` : ''}&start=1`)}
        className="min-w-0 flex-1 text-left"
      >
        <span className="flex items-center gap-1.5">
          {task.moduleColor ? <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: task.moduleColor }} aria-hidden="true" /> : null}
          <span className="truncate text-[0.8125rem] font-medium leading-snug text-foreground group-hover:text-primary">{task.title}</span>
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.65rem] text-muted">
          {task.moduleName ? <span className="truncate">{task.moduleName}</span> : null}
          <span className={overdue || due.overdue ? 'text-danger' : ''}>{due.label}</span>
          {task.estimatedMinutes > 0 ? <span>{formatMinutes(task.estimatedMinutes)}</span> : null}
        </span>
      </button>
      {task.priority === 'urgent' || task.priority === 'high' ? (
        <span className={cn('mt-1 shrink-0 rounded px-1 py-0.5 text-[0.58rem] font-semibold uppercase', task.priority === 'urgent' ? 'bg-danger/12 text-danger' : 'bg-warning/12 text-warning')}>
          {PRIORITY_LABELS[task.priority]}
        </span>
      ) : null}
    </div>
  );
}

function TaskListWidget({
  tasks,
  busyTaskIds,
  onToggleTask,
  overdue = false,
}: {
  tasks: DashboardTask[];
  busyTaskIds: Set<string>;
  onToggleTask: (task: DashboardTask) => void;
  overdue?: boolean;
}) {
  const navigate = useNavigate();
  if (tasks.length === 0) {
    return (
      <EmptyState
        compact
        icon={overdue ? CheckCircle2 : ListTodo}
        title={overdue ? 'Nichts überfällig' : 'Keine Aufgaben für heute'}
        description={overdue ? 'Deine offenen Aufgaben sind im Zeitplan.' : 'Plane deine nächsten Schritte in der Aufgabenverwaltung.'}
        action={
          <Button variant="outline" size="sm" onClick={() => navigate('/aufgaben')}>
            Aufgaben öffnen
          </Button>
        }
      />
    );
  }
  const shown = tasks.slice(0, 5);
  return (
    <div className="space-y-0.5">
      {shown.map((task) => (
        <TaskRow key={task.id} task={task} overdue={overdue} busy={busyTaskIds.has(task.id)} onToggle={onToggleTask} />
      ))}
      {tasks.length > shown.length ? (
        <button
          type="button"
          onClick={() => navigate('/aufgaben')}
          className="mt-1 inline-flex items-center gap-1 px-1.5 text-[0.7rem] font-medium text-primary hover:underline"
        >
          +{tasks.length - shown.length} weitere <ChevronRight className="h-3 w-3" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

function SevenDayChart({ data }: { data: DashboardData }) {
  const goal = data.stats.dailyGoalMinutes;
  return (
    <div className="w-full">
      <div className="h-[208px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data.last7Days} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} dy={4} />
            <YAxis
              width={42}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted)', fontSize: 10 }}
              tickFormatter={(value: number) => (value >= 60 ? `${Math.round(value / 60)}h` : `${value}m`)}
            />
            <RechartsTooltip
              cursor={{ fill: 'var(--hover)', opacity: 0.65 }}
              content={({ active, payload, label }: any) => {
                if (!active || !payload?.length) return null;
                const minutes = Number(payload[0]?.value ?? 0);
                const entry = data.last7Days.find((item) => item.label === label);
                return (
                  <div className="rounded-xl border border-border bg-card p-3 text-xs shadow-xl">
                    <p className="font-medium text-foreground">{entry ? formatDate(entry.date, { weekday: 'long', day: '2-digit', month: 'long' }) : label}</p>
                    <p className="mt-1 text-muted">
                      Lernzeit: <span className="font-semibold text-foreground">{formatMinutes(minutes)}</span>
                    </p>
                    {goal > 0 ? (
                      <p className={cn('mt-0.5', minutes >= goal ? 'text-success' : 'text-muted')}>
                        {minutes >= goal ? 'Tagesziel erreicht' : `Tagesziel: ${formatMinutes(goal)}`}
                      </p>
                    ) : null}
                  </div>
                );
              }}
            />
            <Bar dataKey="minutes" name="Lernzeit" fill="var(--primary)" radius={[6, 6, 0, 0]} maxBarSize={42} />
            {goal > 0 ? <ReferenceLine y={goal} stroke="var(--success)" strokeDasharray="4 4" strokeOpacity={0.75} /> : null}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2 text-[0.65rem] text-muted">
        <span>Letzte 7 Tage</span>
        {goal > 0 ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t border-dashed border-success" aria-hidden="true" />
            Tagesziel {formatMinutes(goal)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function ModuleDistribution({ data }: { data: DashboardData }) {
  const total = data.moduleDistribution.reduce((sum, entry) => sum + entry.minutes, 0);
  if (data.moduleDistribution.length === 0 || total <= 0) {
    return (
      <EmptyState
        compact
        icon={Layers}
        title="Noch keine Verteilung"
        description="Sobald du Fächer zu deinen Sitzungen wählst, siehst du hier die Verteilung der letzten 30 Tage."
      />
    );
  }
  return (
    <div className="flex min-h-[192px] flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-[170px] w-full max-w-[190px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data.moduleDistribution}
              dataKey="minutes"
              nameKey="name"
              innerRadius={56}
              outerRadius={82}
              paddingAngle={2}
              stroke="var(--card)"
              strokeWidth={3}
            >
              {data.moduleDistribution.map((entry) => (
                <Cell key={`${entry.moduleId ?? entry.name}`} fill={entry.color || 'var(--primary)'} />
              ))}
            </Pie>
            <RechartsTooltip
              content={({ active, payload }: any) => {
                if (!active || !payload?.length) return null;
                const entry = payload[0]?.payload as DashboardData['moduleDistribution'][number] | undefined;
                if (!entry) return null;
                return (
                  <div className="rounded-xl border border-border bg-card p-3 text-xs shadow-xl">
                    <p className="flex items-center gap-1.5 font-medium text-foreground">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
                      {entry.name}
                    </p>
                    <p className="mt-1 text-muted">
                      {formatMinutes(entry.minutes)} · {Math.round((entry.minutes / total) * 100)} %
                    </p>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-semibold tabular-nums text-foreground">{Math.round(total / 60)} h</span>
          <span className="text-[0.6rem] uppercase tracking-wider text-muted">30 Tage</span>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1.5">
        {data.moduleDistribution.slice(0, 6).map((entry) => (
          <li key={`${entry.moduleId ?? entry.name}-legend`} className="flex items-center gap-2 text-xs">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: entry.color }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-muted">{entry.name}</span>
            <span className="shrink-0 font-medium tabular-nums text-foreground">{formatMinutes(entry.minutes)}</span>
            <span className="w-8 shrink-0 text-right tabular-nums text-muted">{Math.round((entry.minutes / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AdviceWidget({
  advice,
  onOpenWhatNow,
}: {
  advice: AdviceItem[];
  onOpenWhatNow: () => void;
}) {
  const navigate = useNavigate();
  if (advice.length === 0) {
    return (
      <EmptyState
        compact
        icon={Sparkles}
        title="Keine dringenden Hinweise"
        description="Sobald Prüfungen, Aufgaben oder Wiederholungen anstehen, erscheinen hier deine nächsten Schritte."
        action={
          <Button variant="outline" size="sm" onClick={onOpenWhatNow}>
            Was soll ich jetzt lernen?
          </Button>
        }
      />
    );
  }
  return (
    <div className="space-y-1.5">
      {advice.slice(0, 6).map((item) => {
        const Icon = ADVICE_ICON_MAP[item.icon] ?? Sparkles;
        const tone =
          item.type === 'positive'
            ? 'text-success bg-success/10 border-success/15'
            : item.type === 'warning'
              ? 'text-danger bg-danger/10 border-danger/15'
              : item.type === 'exam'
                ? 'text-warning bg-warning/10 border-warning/15'
                : 'text-primary bg-primary/10 border-primary/15';
        return (
          <button
            key={item.id}
            type="button"
            disabled={!item.actionPath}
            onClick={() => item.actionPath && navigate(item.actionPath)}
            className={cn(
              'flex w-full items-start gap-2.5 rounded-xl border border-transparent px-2 py-2 text-left transition-colors',
              item.actionPath ? 'hover:border-border hover:bg-hover/50' : 'cursor-default',
            )}
          >
            <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border', tone)}>
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[0.78rem] font-medium leading-snug text-foreground">{item.title}</span>
              <span className="mt-0.5 block text-[0.7rem] leading-relaxed text-muted">{item.text}</span>
            </span>
            {item.actionPath ? <ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" /> : null}
          </button>
        );
      })}
    </div>
  );
}

const QUICK_ICONS: Record<QuickStartId, typeof Timer> = {
  pomodoro25: Timer,
  pomodoro50: Timer,
  countdown25: Hourglass,
  stopwatch: Clock3,
  flowtime: Waves,
};

export function WidgetRenderer({ id, data, advice, quickBusy, busyTaskIds, onQuickStart, onOpenWhatNow, onToggleTask }: WidgetRendererProps) {
  const navigate = useNavigate();
  const stats = data.stats;
  const goal = data.gamification;

  switch (id) {
    case 'today':
      return <MetricBody value={formatMinutes(stats.todayMinutes)} hint={`${stats.todaySessions} ${stats.todaySessions === 1 ? 'Sitzung' : 'Sitzungen'} heute · ${formatMinutes(stats.todayPlannedMinutes)} geplant`} icon={Clock3} accent="var(--primary)" />;
    case 'yesterday':
      return <MetricBody value={formatMinutes(stats.yesterdayMinutes)} hint={stats.yesterdayMinutes > 0 ? 'Gestern hast du dranbleiben können.' : 'Gestern war ein freier Tag.'} icon={History} accent="var(--chart-5)" />;
    case 'week':
      return <MetricBody value={formatMinutes(stats.weekMinutes)} hint={`${Math.max(0, Math.round(data.goals.weeklyPercent))} % deines Wochenziels`} icon={CalendarDays} accent="var(--chart-2)" />;
    case 'month':
      return <MetricBody value={formatMinutes(stats.monthMinutes)} hint={`${stats.activeDaysTotal} aktive Lerntage insgesamt`} icon={TrendingUp} accent="var(--chart-3)" />;
    case 'total':
      return <MetricBody value={formatMinutes(stats.totalMinutes)} hint={`${formatNumber(stats.activeDaysTotal)} aktive Tage in deiner Historie`} icon={Hourglass} accent="var(--chart-6)" />;
    case 'dailyGoal':
      return <GoalRing percent={data.goals.dailyPercent} minutes={stats.todayMinutes} goal={stats.dailyGoalMinutes} remaining={data.goals.todayRemainingMinutes} label="Tagesziel" />;
    case 'weeklyGoal':
      return <GoalRing percent={data.goals.weeklyPercent} minutes={stats.weekMinutes} goal={stats.weeklyGoalMinutes} remaining={data.goals.weekRemainingMinutes} label="Wochenziel" />;
    case 'streak':
      return (
        <div className="flex min-h-[82px] items-center justify-between gap-3">
          <div>
            <p className="flex items-baseline gap-1.5 text-[1.75rem] font-semibold leading-none tabular-nums text-foreground">
              {stats.currentStreak}
              <span className="text-sm font-medium text-muted">{stats.currentStreak === 1 ? 'Tag' : 'Tage'}</span>
            </p>
            <p className="mt-2 text-[0.7rem] text-muted">Rekord: {stats.longestStreak} {stats.longestStreak === 1 ? 'Tag' : 'Tage'}</p>
          </div>
          <span className={cn('flex h-12 w-12 items-center justify-center rounded-2xl border', stats.currentStreak > 0 ? 'border-warning/25 bg-warning/10 text-warning' : 'border-border bg-card2 text-muted')}>
            <Flame className="h-5.5 w-5.5" aria-hidden="true" />
          </span>
        </div>
      );
    case 'level':
      return goal.enabled ? (
        <div className="min-h-[96px]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[1.7rem] font-semibold leading-none tabular-nums text-foreground">Level {goal.level}</p>
              <p className="mt-1 text-[0.7rem] text-muted">{goal.title}</p>
            </div>
            <button type="button" onClick={() => navigate('/erfolge')} className="rounded-lg border border-border bg-card2 p-2 text-warning transition-colors hover:bg-hover" aria-label="Erfolge öffnen">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <Progress value={goal.progressPercent} className="mt-3" indicatorClassName="bg-primary" />
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[0.65rem] text-muted">
            <span>{formatNumber(goal.xpIntoLevel)} / {formatNumber(goal.xpForLevel)} XP</span>
            <span className="inline-flex items-center gap-1 text-warning"><span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden="true" />{formatNumber(goal.coins)} Fokusmünzen</span>
          </div>
        </div>
      ) : (
        <EmptyState compact icon={Sparkles} title="Gamification ist deaktiviert" description="Aktiviere XP, Level und Erfolge in den Einstellungen." action={<Button size="sm" variant="outline" onClick={() => navigate('/einstellungen?tab=gamification')}>Einstellungen</Button>} />
      );
    case 'nextExam':
      return data.nextExam ? (
        <button type="button" onClick={() => navigate(`/pruefungen?open=${encodeURIComponent(data.nextExam!.id)}`)} className="flex w-full min-h-[86px] items-start justify-between gap-3 text-left">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: data.nextExam.moduleColor || 'var(--primary)' }} />
              <span className="truncate text-[0.7rem] text-muted">{data.nextExam.moduleName || 'Ohne Fach'}</span>
            </div>
            <p className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-foreground">{data.nextExam.name}</p>
            <p className="mt-1.5 text-[0.7rem] text-muted">
              {formatDate(data.nextExam.date, { weekday: 'short', day: '2-digit', month: 'short' })} · {data.nextExam.time}{data.nextExam.room ? ` · ${data.nextExam.room}` : ''}
            </p>
          </div>
          <Badge variant={data.nextExam.daysLeft <= 3 ? 'danger' : data.nextExam.daysLeft <= 10 ? 'warning' : 'neutral'} className="shrink-0">
            {data.nextExam.daysLabel}
          </Badge>
        </button>
      ) : (
        <EmptyState compact icon={GraduationCap} title="Keine Prüfung geplant" description="Trage deinen nächsten Prüfungstermin ein." action={<Button size="sm" variant="outline" onClick={() => navigate('/pruefungen')}>Prüfung eintragen</Button>} />
      );
    case 'countdown':
      return data.nextExam ? (
        <button type="button" onClick={() => navigate('/pruefungen')} className="flex w-full min-h-[82px] items-center justify-between gap-3 text-left">
          <div>
            <p className="text-[2.5rem] font-semibold leading-none tracking-[-0.04em] tabular-nums text-foreground">
              {Math.max(0, data.nextExam.daysLeft)}
            </p>
            <p className="mt-1 text-[0.7rem] text-muted">{data.nextExam.daysLeft === 0 ? 'Heute' : data.nextExam.daysLeft === 1 ? 'Tag bis zur Prüfung' : 'Tage bis zur Prüfung'}</p>
          </div>
          <div className="max-w-[55%] text-right">
            <p className="line-clamp-2 text-xs font-medium text-foreground">{data.nextExam.name}</p>
            <p className="mt-1 text-[0.65rem] text-muted">{data.nextExam.time} Uhr</p>
          </div>
        </button>
      ) : (
        <EmptyState compact icon={Timer} title="Kein Countdown" description="Sobald eine Prüfung eingetragen ist, läuft hier der Countdown." />
      );
    case 'todayTasks':
      return <TaskListWidget tasks={data.todayTasks} busyTaskIds={busyTaskIds} onToggleTask={onToggleTask} />;
    case 'overdueTasks':
      return <TaskListWidget tasks={data.overdueTasks} busyTaskIds={busyTaskIds} onToggleTask={onToggleTask} overdue />;
    case 'recentSessions':
      return data.recentSessions.length > 0 ? (
        <div className="space-y-1">
          {data.recentSessions.slice(0, 6).map((session) => (
            <div key={session.id} className="flex items-start gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-hover/50">
              <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: session.moduleColor || 'var(--primary)' }} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.78rem] font-medium leading-snug text-foreground">{session.taskTitle || session.moduleName || MODE_LABELS[session.mode] || 'Lernsitzung'}</p>
                <p className="mt-0.5 text-[0.65rem] text-muted">
                  {session.moduleName ? `${session.moduleName} · ` : ''}{MODE_LABELS[session.mode] ?? session.mode}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[0.7rem] font-medium tabular-nums text-foreground">{sessionDuration(session.focusSeconds)}</p>
                <p className="text-[0.6rem] text-muted">{formatTime(session.startedAt)}</p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState compact icon={History} title="Noch keine Lernsitzungen" description="Starte deine erste Fokussitzung. Sie erscheint danach hier." action={<Button size="sm" variant="outline" onClick={() => navigate('/fokus')}>Fokus starten</Button>} />
      );
    case 'last7Days':
      return <SevenDayChart data={data} />;
    case 'moduleDistribution':
      return <ModuleDistribution data={data} />;
    case 'records':
      return (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {data.records.length > 0 ? (
            data.records.map((record) => (
              <div key={record.id} className="rounded-xl border border-border/70 bg-card2/55 p-2.5">
                <p className="text-[0.65rem] leading-snug text-muted">{record.label}</p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
                  {record.value}
                  {record.unit ? <span className="ml-1 text-[0.7rem] font-normal text-muted">{record.unit}</span> : null}
                </p>
              </div>
            ))
          ) : (
            <div className="col-span-full">
              <EmptyState compact icon={Trophy} title="Rekorde entstehen mit der Zeit" description="Deine ersten Lernmomente werden hier festgehalten." />
            </div>
          )}
        </div>
      );
    case 'recommended':
      return data.recommendedTask ? (
        <div className="min-h-[108px]">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{data.recommendedTask.title}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.65rem] text-muted">
                {data.recommendedTask.moduleName ? <span>{data.recommendedTask.moduleName}</span> : null}
                {data.recommendedTask.overdueDays > 0 ? <span className="text-danger">seit {data.recommendedTask.overdueDays} Tagen überfällig</span> : null}
                {data.recommendedTask.estimatedMinutes > 0 ? <span>{formatMinutes(data.recommendedTask.estimatedMinutes)}</span> : null}
              </p>
            </div>
          </div>
          <p className="mt-2 text-[0.7rem] leading-relaxed text-muted">{data.recommendedTask.reason}</p>
          <div className="mt-3 flex items-center gap-2">
            <Button size="sm" onClick={() => navigate(`/fokus?taskId=${encodeURIComponent(data.recommendedTask!.taskId)}${data.recommendedTask!.moduleId ? `&moduleId=${encodeURIComponent(data.recommendedTask!.moduleId)}` : ''}&start=1`)}>
              Jetzt starten
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <Button size="sm" variant="ghost" onClick={onOpenWhatNow}>
              Neu vorschlagen
            </Button>
          </div>
        </div>
      ) : (
        <EmptyState compact icon={BookOpen} title="Keine offene Aufgabe" description="Der Lernassistent kann stattdessen ein Thema oder Karteikarten empfehlen." action={<Button size="sm" variant="outline" onClick={onOpenWhatNow}>Was soll ich jetzt lernen?</Button>} />
      );
    case 'quickStart':
      return (
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {QUICK_STARTS.map((option) => {
            const Icon = QUICK_ICONS[option.id];
            const busy = quickBusy === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onQuickStart(option.id)}
                disabled={Boolean(quickBusy)}
                className="group flex items-center gap-2.5 rounded-xl border border-border bg-card2/60 p-2.5 text-left transition-colors hover:border-primary/30 hover:bg-primary/[0.06] disabled:opacity-50"
                title={option.hint}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Icon className="h-4 w-4" aria-hidden="true" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[0.75rem] font-medium text-foreground">{option.label}</span>
                  <span className="block truncate text-[0.6rem] text-muted">{option.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      );
    case 'assistant':
      return <AdviceWidget advice={advice} onOpenWhatNow={onOpenWhatNow} />;
    default:
      return null;
  }
}
