import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, RefreshCw, Save, Target, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input, Label, Select } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { api, extractErrorMessage } from '@/lib/api';
import { formatMinutes, formatNumber, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useSettings, useUpdateSettings } from '@/stores/settings';
import { toast } from '@/stores/toast';
import type { GoalView, GoalsResponse } from './types';

interface GoalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: GoalView | null;
  modules: { id: string; name: string; color: string; archived: boolean }[];
  onSaved: () => void;
}

function GoalDialog({ open, onOpenChange, goal, modules, onSaved }: GoalDialogProps) {
  const [title, setTitle] = useState('');
  const [scope, setScope] = useState<'module' | 'custom'>('module');
  const [moduleId, setModuleId] = useState('');
  const [targetMinutes, setTargetMinutes] = useState('600');
  const [active, setActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(goal?.title ?? '');
    setScope(goal?.scope === 'custom' ? 'custom' : 'module');
    setModuleId(goal?.moduleId ?? '');
    setTargetMinutes(String(goal?.targetMinutes ?? 600));
    setActive(goal?.active ?? true);
    setError(null);
    setSaving(false);
  }, [open, goal]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Bitte gib einen Titel für das Lernziel ein.');
      return;
    }
    const target = Math.round(Number(targetMinutes));
    if (!Number.isFinite(target) || target <= 0) {
      setError('Die Ziel-Lernzeit muss größer als 0 Minuten sein.');
      return;
    }
    if (scope === 'module' && !moduleId) {
      setError('Bitte wähle ein Studienfach für das Modulziel aus.');
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      title: cleanTitle,
      scope,
      moduleId: scope === 'module' ? moduleId : null,
      targetMinutes: target,
      active,
    };
    try {
      if (goal) await api.patch(`/habits/goals/${goal.id}`, payload);
      else await api.post('/habits/goals', payload);
      toast.success(goal ? 'Lernziel aktualisiert' : 'Lernziel angelegt', cleanTitle);
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{goal ? 'Lernziel bearbeiten' : 'Neues Lernziel'}</DialogTitle>
          <DialogDescription>
            Lege ein Lernzeitziel für ein Studienfach oder ein eigenes Ziel fest. Der Fortschritt wird aus deinen tatsächlich abgeschlossenen Lernsitzungen berechnet.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <Label htmlFor="goal-title">Titel *</Label>
            <Input
              id="goal-title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError(null);
              }}
              placeholder="z. B. Mathematik: 40 Stunden bis zur Klausur"
              maxLength={140}
              autoFocus
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="goal-scope">Zieltyp</Label>
              <Select
                id="goal-scope"
                value={scope}
                onChange={(e) => {
                  const next = e.target.value === 'custom' ? 'custom' : 'module';
                  setScope(next);
                  if (next === 'custom') setModuleId('');
                  setError(null);
                }}
              >
                <option value="module">Modulziel (Studienfach)</option>
                <option value="custom">Eigenes Ziel (gesamte Lernzeit)</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="goal-target">Ziel-Lernzeit (Minuten) *</Label>
              <Input
                id="goal-target"
                type="number"
                min={1}
                step={15}
                value={targetMinutes}
                onChange={(e) => {
                  setTargetMinutes(e.target.value);
                  setError(null);
                }}
              />
            </div>
          </div>
          {scope === 'module' ? (
            <div>
              <Label htmlFor="goal-module">Studienfach *</Label>
              <Select
                id="goal-module"
                value={moduleId}
                onChange={(e) => {
                  setModuleId(e.target.value);
                  setError(null);
                }}
              >
                <option value="">Bitte wählen …</option>
                {modules.map((mod) => (
                  <option key={mod.id} value={mod.id}>
                    {mod.name}
                    {mod.archived ? ' (archiviert)' : ''}
                  </option>
                ))}
              </Select>
              {modules.length === 0 ? (
                <p className="mt-1.5 text-xs text-muted">Es sind noch keine Studienmodule angelegt. Lege zuerst ein Modul an oder wähle ein eigenes Ziel.</p>
              ) : null}
            </div>
          ) : null}
          {goal ? (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-card2/50 px-3.5 py-2.5 text-sm">
              <span>
                <span className="block font-medium">Ziel aktiv</span>
                <span className="block text-xs text-muted">Inaktive Ziele bleiben gespeichert, werden aber nicht hervorgehoben.</span>
              </span>
              <Switch checked={active} onCheckedChange={setActive} />
            </label>
          ) : null}
          {error ? (
            <p className="rounded-xl border border-danger/25 bg-danger/8 px-3.5 py-2.5 text-xs text-danger" role="alert">{error}</p>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>Abbrechen</Button>
            <Button type="submit" loading={saving}>{goal ? 'Änderungen speichern' : 'Ziel anlegen'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function GoalsPanel({ modules }: { modules: { id: string; name: string; color: string; archived: boolean }[] }) {
  const settings = useSettings();
  const updateSettings = useUpdateSettings();
  const [daily, setDaily] = useState(String(settings.goals.dailyMinutes));
  const [weekly, setWeekly] = useState(String(settings.goals.weeklyMinutes));
  const [monthly, setMonthly] = useState(String(settings.goals.monthlyMinutes));
  const [standardError, setStandardError] = useState<string | null>(null);
  const [standardSaving, setStandardSaving] = useState(false);

  const [data, setData] = useState<GoalsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalView | null>(null);
  const [goalToDelete, setGoalToDelete] = useState<GoalView | null>(null);

  useEffect(() => {
    setDaily(String(settings.goals.dailyMinutes));
    setWeekly(String(settings.goals.weeklyMinutes));
    setMonthly(String(settings.goals.monthlyMinutes));
  }, [settings.goals.dailyMinutes, settings.goals.weeklyMinutes, settings.goals.monthlyMinutes]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .get<GoalsResponse>('/habits/goals')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const saveStandardGoals = async () => {
    const d = Math.round(Number(daily));
    const w = Math.round(Number(weekly));
    const mo = Math.round(Number(monthly));
    if (!Number.isFinite(d) || !Number.isFinite(w) || !Number.isFinite(mo) || d <= 0 || w <= 0 || mo <= 0) {
      setStandardError('Alle Zielwerte müssen ganze Zahlen größer als 0 sein.');
      return;
    }
    if (d > 1440 || w > 10080 || mo > 44640) {
      setStandardError('Die Zielwerte sind unrealistisch hoch. Bitte prüfe deine Eingaben.');
      return;
    }
    setStandardSaving(true);
    setStandardError(null);
    try {
      await updateSettings({
        goals: {
          dailyMinutes: d,
          weeklyMinutes: w,
          monthlyMinutes: mo,
        },
      });
      toast.success('Lernziele gespeichert', `Täglich ${d} Min. · Wöchentlich ${w} Min. · Monatlich ${mo} Min.`);
    } catch (err) {
      setStandardError(extractErrorMessage(err));
    } finally {
      setStandardSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!goalToDelete) return;
    try {
      await api.delete(`/habits/goals/${goalToDelete.id}`);
      toast.success('Lernziel gelöscht', goalToDelete.title);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast.error('Löschen fehlgeschlagen', extractErrorMessage(err));
    }
  };

  const progress = data?.standardProgress ?? { todayMinutes: 0, weekMinutes: 0, monthMinutes: 0 };
  const goalItems = [
    { key: 'daily', label: 'Tagesziel', value: progress.todayMinutes, target: settings.goals.dailyMinutes, unitInput: 'Minuten pro Tag', hint: 'Heute gelernt' },
    { key: 'weekly', label: 'Wochenziel', value: progress.weekMinutes, target: settings.goals.weeklyMinutes, unitInput: 'Minuten pro Woche', hint: 'Diese Woche (Mo–So)' },
    { key: 'monthly', label: 'Monatsziel', value: progress.monthMinutes, target: settings.goals.monthlyMinutes, unitInput: 'Minuten pro Monat', hint: 'Dieser Kalendermonat' },
  ];

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Standard-Lernziele</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Diese Ziele gelten für deine gesamte Lernzeit und werden in Dashboard, Statistiken und Gewohnheiten verwendet.
            </p>
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-3">
          {goalItems.map((item) => {
            const pct = item.target > 0 ? (item.value / item.target) * 100 : 0;
            const inputValue = item.key === 'daily' ? daily : item.key === 'weekly' ? weekly : monthly;
            const setInput = item.key === 'daily' ? setDaily : item.key === 'weekly' ? setWeekly : setMonthly;
            return (
              <div key={item.key} className="rounded-xl border border-border bg-card2/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={`standard-goal-${item.key}`} className="text-sm font-medium text-foreground">{item.label}</label>
                  <div className="relative w-[132px]">
                    <Input
                      id={`standard-goal-${item.key}`}
                      type="number"
                      min={1}
                      step={item.key === 'daily' ? 15 : 30}
                      value={inputValue}
                      onChange={(e) => {
                        setInput(e.target.value);
                        setStandardError(null);
                      }}
                      className="h-8 pr-11 text-right text-xs"
                      aria-describedby={`standard-goal-${item.key}-hint`}
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[0.65rem] text-muted">Min.</span>
                  </div>
                </div>
                <p id={`standard-goal-${item.key}-hint`} className="mt-1 text-[0.65rem] text-muted">{item.unitInput} · {item.hint}</p>
                <div className="mt-3">
                  <Progress
                    value={Math.min(100, pct)}
                    indicatorClassName={pct >= 100 ? 'bg-success' : undefined}
                    aria-label={`${item.label}: ${formatPercent(Math.min(100, pct))}`}
                  />
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="tabular-nums text-muted">{formatMinutes(item.value)} von {formatMinutes(item.target)}</span>
                    <span className={cn('font-medium tabular-nums', pct >= 100 ? 'text-success' : 'text-foreground/85')}>{Math.round(pct)} %</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            {standardError ? <p className="text-xs text-danger" role="alert">{standardError}</p> : null}
            {!data && loading ? <p className="text-xs text-muted">Fortschritt wird geladen …</p> : null}
          </div>
          <Button size="sm" onClick={() => void saveStandardGoals()} loading={standardSaving}>
            <Save className="h-3.5 w-3.5" aria-hidden="true" /> Lernziele speichern
          </Button>
        </div>
      </Card>

      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Fach- und eigene Lernziele</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Zusätzliche Lernzeitzziele pro Studienfach oder für ein eigenes Vorhaben. Der Fortschritt entspricht deiner gesamten Fokuszeit im jeweiligen Bereich.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="icon-sm" onClick={() => setReloadKey((k) => k + 1)} aria-label="Ziele neu laden" disabled={loading}>
              <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingGoal(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Ziel hinzufügen
            </Button>
          </div>
        </div>

        {loading && !data ? (
          <LoadingState label="Lernziele werden geladen …" className="py-8" />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />
        ) : data && data.goals.length === 0 ? (
          <EmptyState
            compact
            icon={Target}
            title="Noch keine zusätzlichen Lernziele"
            description="Lege zum Beispiel ein Fachziel an: „Datenbanksysteme: 30 Stunden vor der Prüfung“. Der Fortschritt wird automatisch aus deinen Lernsitzungen berechnet."
            action={
              <Button
                size="sm"
                onClick={() => {
                  setEditingGoal(null);
                  setDialogOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Erstes Ziel anlegen
              </Button>
            }
          />
        ) : data ? (
          <div className="grid gap-3 md:grid-cols-2">
            {data.goals.map((goal) => {
              const color = goal.moduleColor && /^#[0-9a-fA-F]{6}$/.test(goal.moduleColor) ? goal.moduleColor : 'var(--primary)';
              const pct = goal.progressPercent;
              return (
                <div key={goal.id} className={cn('rounded-xl border border-border bg-card2/40 p-4', !goal.active && 'opacity-70')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="truncate text-sm font-semibold text-foreground">{goal.title}</h4>
                        {!goal.active ? <Badge variant="neutral">Inaktiv</Badge> : null}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge variant={goal.scope === 'module' ? 'default' : 'outline'}>
                          {goal.scope === 'module' ? (
                            <>
                              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
                              {goal.moduleName ?? 'Studienfach'}
                            </>
                          ) : 'Eigenes Ziel'}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`${goal.title} bearbeiten`}
                        onClick={() => {
                          setEditingGoal(goal);
                          setDialogOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`${goal.title} löschen`}
                        onClick={() => setGoalToDelete(goal)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="mt-3.5">
                    <Progress
                      value={Math.min(100, pct)}
                      indicatorStyle={{ backgroundColor: color }}
                      aria-label={`${goal.title}: ${formatNumber(pct, 1)} % erreicht`}
                    />
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="tabular-nums text-muted">
                        {formatMinutes(goal.investedMinutes)} von {formatMinutes(goal.targetMinutes)}
                      </span>
                      <span className={cn('font-medium tabular-nums', pct >= 100 ? 'text-success' : 'text-foreground/85')}>
                        {formatNumber(pct, 1)} %
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </Card>

      <GoalDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        goal={editingGoal}
        modules={modules}
        onSaved={() => setReloadKey((k) => k + 1)}
      />

      <ConfirmDialog
        open={Boolean(goalToDelete)}
        onOpenChange={(open) => {
          if (!open) setGoalToDelete(null);
        }}
        title="Lernziel löschen?"
        description={
          goalToDelete
            ? `Das Lernziel „${goalToDelete.title}“ wird dauerhaft entfernt. Deine Lernsitzungen und Zeiten bleiben erhalten.`
            : undefined
        }
        confirmLabel="Ziel löschen"
        danger
        onConfirm={handleDelete}
      />
    </div>
  );
}

