import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Database, Download, FileArchive, FileText, HardDrive, Import, RefreshCw, ShieldCheck, Trash2, Upload, XCircle } from 'lucide-react';
import type { AppSettings } from '@/lib/settings';
import { api, downloadFromApi, extractErrorMessage, triggerDownload } from '@/lib/api';
import { toast } from '@/stores/toast';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { formatDateTime, formatNumber } from '@/lib/format';
import {
  NumberSetting,
  SaveButton,
  SectionHint,
  SettingsSection,
  ToggleSetting,
  clampNumber,
  useSaveAction,
  type SettingsUpdate,
} from './SettingsPrimitives';

interface IntegrityReport {
  ok: boolean;
  integrity: string[];
  foreignKeys: { table: string; rowid: number; parent: string; fkid: number }[];
  counts: Record<string, number>;
  dbSize: number;
  uploadsSize: number;
  checkedAt: string;
}

interface BackupInfo {
  id: string;
  filename: string;
  type: string;
  createdAt: string;
  size: number;
  kind: 'folder' | 'db';
  counts?: Record<string, number>;
  includesUploads?: boolean;
}

interface BackupResponse {
  backups: BackupInfo[];
  directory: string;
  config: AppSettings['backups'];
}

function formatBytes(bytes: number): string {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const COUNT_LABELS: Record<string, string> = {
  semesters: 'Semester',
  modules: 'Studienmodule',
  exams: 'Prüfungen',
  tasks: 'Aufgaben',
  sessions: 'Lernsitzungen',
  flashcards: 'Karteikarten',
  notes: 'Notizen',
  calendar_events: 'Kalendereinträge',
  habits: 'Gewohnheiten',
};

export function DatabasePanel() {
  const [report, setReport] = useState<IntegrityReport | null>(null);
  const [directory, setDirectory] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [integrity, backups] = await Promise.all([
        api.get<IntegrityReport>('/backups/integrity'),
        api.get<BackupResponse>('/backups'),
      ]);
      setReport(integrity);
      setDirectory(backups.directory);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <SettingsSection
      title="Datenbank"
      description="Zustand der lokalen SQLite-Datenbank und der Upload-Dateien."
      icon={Database}
      footer={
        <Button variant="secondary" size="sm" loading={loading} onClick={() => void load()}>
          <RefreshCw className="h-4 w-4" /> Integrität prüfen
        </Button>
      }
    >
      {error ? <Alert tone="danger" title="Prüfung fehlgeschlagen">{error}</Alert> : null}
      {report ? (
        <>
          <div className={cn('flex flex-wrap items-center gap-3 rounded-xl border p-4', report.ok ? 'border-success/25 bg-success/8' : 'border-danger/25 bg-danger/8')}>
            {report.ok ? <CheckCircle2 className="h-5 w-5 text-success" aria-hidden="true" /> : <XCircle className="h-5 w-5 text-danger" aria-hidden="true" />}
            <div className="min-w-0 flex-1">
              <p className={cn('text-sm font-semibold', report.ok ? 'text-success' : 'text-danger')}>
                {report.ok ? 'Datenbank ist konsistent' : 'Datenbankprüfung hat Probleme gefunden'}
              </p>
              <p className="text-xs text-muted">
                {report.ok
                  ? `Geprüft am ${formatDateTime(report.checkedAt)}. Keine Fremdschlüsselprobleme.`
                  : report.integrity.join('; ') || (report.foreignKeys.length > 0 ? `${report.foreignKeys.length} Fremdschlüsselprobleme.` : 'Unbekannter Befund.')}
              </p>
            </div>
            <Badge variant={report.ok ? 'success' : 'danger'}>{report.ok ? 'OK' : 'Prüfen'}</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-card2/55 p-3.5">
              <p className="text-xs text-muted">Datenbankgröße</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{formatBytes(report.dbSize)}</p>
            </div>
            <div className="rounded-xl border border-border bg-card2/55 p-3.5">
              <p className="text-xs text-muted">Uploads (PDFs, Bilder)</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{formatBytes(report.uploadsSize)}</p>
            </div>
            <div className="rounded-xl border border-border bg-card2/55 p-3.5">
              <p className="text-xs text-muted">Fremdschlüsselprobleme</p>
              <p className={cn('mt-1 text-lg font-semibold tabular-nums', report.foreignKeys.length > 0 && 'text-danger')}>{report.foreignKeys.length}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-5 gap-y-1.5 rounded-xl border border-border p-4 sm:grid-cols-3">
            {Object.entries(report.counts).map(([key, value]) => (
              <div key={key} className="flex items-center justify-between gap-2 border-b border-border/50 py-1 text-xs last:border-0">
                <span className="text-muted">{COUNT_LABELS[key] ?? key}</span>
                <span className="tabular-nums font-medium">{formatNumber(value)}</span>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-border bg-card2/55 p-3.5">
            <p className="text-xs font-medium text-muted">Datenverzeichnis</p>
            <p className="mt-1 break-all font-mono text-xs text-foreground">{directory || 'Wird geladen …'}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">Diesen Ordner sicherst du für ein manuelles Backup. Nutze bevorzugt die Funktion unter „Backups“; sie enthält auch PDFs und Bilder.</p>
          </div>
        </>
      ) : !error ? (
        <p className="py-8 text-center text-sm text-muted">Datenbank wird geprüft …</p>
      ) : null}
    </SettingsSection>
  );
}

const TYPE_LABELS: Record<string, string> = {
  manual: 'Manuell',
  auto: 'Automatisch',
  'pre-migration': 'Vor Migration',
  'pre-restore': 'Vor Wiederherstellung',
  import: 'Importiert',
  db: 'Datenbankdatei',
};

export function BackupPanel({ settings, update }: { settings: AppSettings; update: SettingsUpdate }) {
  const [data, setData] = useState<BackupResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [autoDaily, setAutoDaily] = useState(settings.backups.autoDaily);
  const [keepCount, setKeepCount] = useState(settings.backups.keepCount);
  const [actionTarget, setActionTarget] = useState<{ kind: 'restore' | 'delete'; backup: BackupInfo } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { saving, run } = useSaveAction();
  const lastBackupAt = data?.backups?.[0]?.createdAt ?? settings.backups.lastBackupAt;

  useEffect(() => {
    setAutoDaily(settings.backups.autoDaily);
    setKeepCount(settings.backups.keepCount);
  }, [settings.backups.autoDaily, settings.backups.keepCount]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get<BackupResponse>('/backups');
      setData(response);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const create = async () => {
    setCreating(true);
    try {
      await api.post('/backups');
      toast.success('Backup erstellt');
      await load();
    } catch (err) {
      toast.error('Backup konnte nicht erstellt werden', extractErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const download = async (backup: BackupInfo) => {
    try {
      await downloadFromApi(`/backups/download?name=${encodeURIComponent(backup.id)}`, `${backup.id}.zip`);
    } catch (err) {
      toast.error('Export fehlgeschlagen', extractErrorMessage(err));
    }
  };

  const importBackup = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.zip')) {
      toast.error('Ungültige Datei', 'Bitte wähle ein FocusFlow-Backup im ZIP-Format.');
      return;
    }
    setImporting(true);
    try {
      await api.upload('/backups/import', file);
      toast.success('Backup importiert', 'Du kannst es jetzt in der Liste wiederherstellen.');
      await load();
    } catch (err) {
      toast.error('Import fehlgeschlagen', extractErrorMessage(err));
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const executeAction = async () => {
    if (!actionTarget) return;
    setActionBusy(true);
    try {
      if (actionTarget.kind === 'restore') {
        await api.post(`/backups/${encodeURIComponent(actionTarget.backup.id)}/restore`);
        toast.success('Backup wiederhergestellt', 'FocusFlow wird neu geladen.');
        setTimeout(() => window.location.reload(), 1300);
      } else {
        await api.delete(`/backups/${encodeURIComponent(actionTarget.backup.id)}`);
        toast.success('Backup gelöscht');
        await load();
      }
      setActionTarget(null);
    } catch (err) {
      toast.error(actionTarget.kind === 'restore' ? 'Wiederherstellung fehlgeschlagen' : 'Löschen fehlgeschlagen', extractErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SettingsSection
        title="Backups"
        description="Sichere Datenbank und Uploads. Vor Wiederherstellungen wird automatisch ein Sicherheitsbackup erstellt."
        icon={HardDrive}
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void importBackup(file);
                }}
              />
              <Button variant="secondary" size="sm" loading={importing} onClick={() => fileRef.current?.click()}>
                <Upload className="h-4 w-4" /> Importieren
              </Button>
              <Button variant="secondary" size="sm" loading={loading} onClick={() => void load()}>
                <RefreshCw className="h-4 w-4" /> Aktualisieren
              </Button>
            </div>
            <Button size="sm" loading={creating} onClick={() => void create()}>
              <FileArchive className="h-4 w-4" /> Backup jetzt erstellen
            </Button>
          </div>
        }
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <ToggleSetting
            id="backup-auto"
            label="Automatisches Backup"
            description="Einmal täglich beim Laufen der App, solange FocusFlow geöffnet ist."
            checked={autoDaily}
            onCheckedChange={setAutoDaily}
          />
          <NumberSetting label="Aufbewahrung automatischer Backups" value={keepCount} min={1} max={100} suffix="Stück" onChange={(value) => setKeepCount(clampNumber(Math.round(value), 1, 100))} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted">
            Speicherort: <span className="break-all font-mono text-foreground">{data?.directory || '–'}</span>
            {lastBackupAt ? ` · Zuletzt: ${formatDateTime(lastBackupAt)}` : ''}
          </p>
          <SaveButton saving={saving} label="Backup-Einstellungen speichern" onClick={() => void run(() => update({ backups: { ...settings.backups, autoDaily, keepCount } }), 'Backup-Einstellungen gespeichert.')} />
        </div>
        {error ? <Alert tone="danger" title="Backups konnten nicht geladen werden">{error}</Alert> : null}
        <div className="overflow-hidden rounded-xl border border-border">
          {data && data.backups.length > 0 ? (
            <div className="divide-y divide-border">
              {data.backups.map((backup) => (
                <div key={backup.id} className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[0.8125rem] font-medium">{formatDateTime(backup.createdAt)}</p>
                      <Badge variant={backup.type === 'auto' ? 'neutral' : backup.type === 'pre-restore' ? 'warning' : 'default'}>
                        {TYPE_LABELS[backup.type] ?? backup.type}
                      </Badge>
                      {backup.includesUploads ? <Badge variant="success">mit Uploads</Badge> : null}
                      {backup.kind === 'db' ? <Badge variant="neutral">nur DB</Badge> : null}
                    </div>
                    <p className="mt-0.5 break-all text-xs text-muted">
                      {backup.id} · {formatBytes(backup.size)}
                      {backup.counts ? ` · ${formatNumber(backup.counts.sessions ?? 0)} Sitzungen, ${formatNumber(backup.counts.flashcards ?? 0)} Karten` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1">
                    <Button variant="ghost" size="xs" onClick={() => void download(backup)} title="Backup als ZIP exportieren">
                      <Download className="h-3.5 w-3.5" /> Export
                    </Button>
                    <Button variant="ghost" size="xs" onClick={() => setActionTarget({ kind: 'restore', backup })}>
                      Wiederherstellen
                    </Button>
                    <Button variant="ghost" size="xs" className="text-danger hover:text-danger" onClick={() => setActionTarget({ kind: 'delete', backup })}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-muted">
              {data ? 'Noch keine Backups vorhanden. Erstelle jetzt dein erstes Backup.' : 'Backups werden geladen …'}
            </div>
          )}
        </div>
        <SectionHint>
          Backups enthalten die Datenbank sowie alle hochgeladenen PDFs und Bilder. Bewahre eine Kopie außerhalb des Projektordners auf. Bei einer Wiederherstellung werden aktuelle Daten durch den Backup-Stand ersetzt.
        </SectionHint>
      </SettingsSection>

      <ConfirmDialog
        open={actionTarget !== null}
        onOpenChange={(open) => {
          if (!open) setActionTarget(null);
        }}
        title={actionTarget?.kind === 'restore' ? 'Backup wiederherstellen?' : 'Backup löschen?'}
        description={
          actionTarget?.kind === 'restore'
            ? `Der aktuelle Datenstand wird durch das Backup vom ${formatDateTime(actionTarget.backup.createdAt)} ersetzt. Vorher wird automatisch ein Sicherheitsbackup erstellt. FocusFlow lädt danach neu.`
            : `Das Backup „${actionTarget?.backup.id ?? ''}“ wird endgültig gelöscht. Die darin enthaltenen Daten lassen sich danach nicht mehr wiederherstellen.`
        }
        confirmLabel={actionTarget?.kind === 'restore' ? 'Wiederherstellen' : 'Endgültig löschen'}
        danger
        loading={actionBusy}
        onConfirm={executeAction}
      />
    </div>
  );
}

export function ImportExportPanel() {
  const [busy, setBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const run = async (key: string, action: () => Promise<void>) => {
    setBusy(key);
    try {
      await action();
    } catch (error) {
      toast.error('Export fehlgeschlagen', extractErrorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const importBackup = async (file: File) => {
    setBusy('import');
    try {
      await api.upload('/backups/import', file);
      toast.success('Backup importiert', 'Öffne den Bereich Backups, um es wiederherzustellen.');
    } catch (error) {
      toast.error('Import fehlgeschlagen', extractErrorMessage(error));
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const now = new Date();
  const from = new Date(now.getFullYear(), 0, 1).toISOString();
  const to = new Date(now.getFullYear() + 1, 0, 1).toISOString();

  return (
    <SettingsSection title="Import und Export" description="Alle Daten lokal sichern und in anderen Programmen weiterverwenden." icon={Import} footer={<BoxNote />}>
      <div className="grid gap-3 md:grid-cols-2">
        <ExportCard
          icon={FileArchive}
          title="Vollständiges Backup"
          description="Datenbank, Einstellungen, PDFs und Bilder als ZIP-Datei."
          actions={
            <>
              <Button size="sm" loading={busy === 'backup'} onClick={() => void run('backup', () => downloadFromApi('/backups/download', 'focusflow-backup.zip'))}>
                <Download className="h-4 w-4" /> Exportieren
              </Button>
              <input ref={fileRef} type="file" accept=".zip" className="hidden" onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importBackup(file);
              }} />
              <Button size="sm" variant="secondary" loading={busy === 'import'} onClick={() => fileRef.current?.click()}>
                <Upload className="h-4 w-4" /> Importieren
              </Button>
            </>
          }
        />
        <ExportCard
          icon={FileText}
          title="Kalender als ICS"
          description="Alle Termine, Prüfungen und Abgabefristen des aktuellen Jahres."
          actions={
            <Button size="sm" loading={busy === 'ics'} onClick={() => void run('ics', () => downloadFromApi(`/calendar/ics?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, 'focusflow-kalender.ics'))}>
              <Download className="h-4 w-4" /> Kalender exportieren
            </Button>
          }
        />
        <ExportCard
          icon={FileText}
          title="Karteikarten als CSV"
          description="Alle Stapel und Karten für Tabellenkalkulation oder Anki-Import."
          actions={
            <Button size="sm" loading={busy === 'cards'} onClick={() => void run('cards', () => downloadFromApi('/flashcards/export', 'focusflow-karteikarten.csv'))}>
              <Download className="h-4 w-4" /> CSV exportieren
            </Button>
          }
        />
        <ExportCard
          icon={ShieldCheck}
          title="Statistiken"
          description="CSV-, JSON- und PDF-Berichte mit Filtern findest du auf der Statistik-Seite."
          actions={
            <Button size="sm" variant="secondary" onClick={() => { window.location.href = '/statistiken'; }}>
              Zu den Statistiken
            </Button>
          }
        />
      </div>
      <Alert tone="info" title="Import von Backups">
        Importiere nur ZIP-Dateien, die FocusFlow selbst erstellt hat. Nach dem Import erscheint das Backup unter „Backups“ und kann dort geprüft und wiederhergestellt werden. Beim Wiederherstellen wird vorher automatisch ein Sicherheitsbackup erstellt.
      </Alert>
    </SettingsSection>
  );
}

function BoxNote() {
  return (
    <p className="flex w-full items-center gap-2 text-xs text-muted">
      <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
      Alle Exporte werden lokal im Browser erzeugt und gespeichert.
    </p>
  );
}

function ExportCard({
  icon: Icon,
  title,
  description,
  actions,
}: {
  icon: typeof FileText;
  title: string;
  description: string;
  actions: ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-xl border border-border bg-card2/45 p-4">
      <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-primary">
        <Icon className="h-4.5 w-4.5" aria-hidden="true" />
      </div>
      <p className="text-[0.8125rem] font-semibold">{title}</p>
      <p className="mt-1 flex-1 text-xs leading-relaxed text-muted">{description}</p>
      <div className="mt-3 flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}
