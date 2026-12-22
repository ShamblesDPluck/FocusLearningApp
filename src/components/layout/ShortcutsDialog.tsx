import { Keyboard } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useSettings } from '@/stores/settings';

interface ShortcutRow {
  keys: string[];
  label: string;
  hint?: string;
}

function keyLabel(binding: string): string[] {
  const normalized = binding.trim();
  if (!normalized) return ['–'];
  if (/^space$/i.test(normalized) || normalized === ' ') return ['Leertaste'];
  return normalized.split('+').map((part) => {
    const p = part.trim();
    if (/^ctrl$/i.test(p)) return 'Strg';
    if (/^esc(ape)?$/i.test(p)) return 'Esc';
    return p.length === 1 ? p.toUpperCase() : p;
  });
}

export function KeyCombo({ binding }: { binding: string }) {
  const keys = keyLabel(binding);
  return (
    <span className="inline-flex items-center gap-1">
      {keys.map((key, i) => (
        <span key={`${key}-${i}`} className="inline-flex items-center gap-1">
          {i > 0 ? <span className="text-[0.65rem] text-muted">+</span> : null}
          <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-border bg-card2 px-1.5 text-[0.7rem] font-medium text-foreground shadow-[0_1px_0_var(--border)]">
            {key}
          </kbd>
        </span>
      ))}
    </span>
  );
}

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const shortcuts = useSettings().shortcuts;
  const rows: ShortcutRow[] = [
    { keys: keyLabel(shortcuts.toggleTimer || 'Space'), label: 'Timer starten oder pausieren', hint: 'Auf der Fokus-Seite' },
    { keys: keyLabel(shortcuts.fullscreen || 'F'), label: 'Vollbild der Fokus-Ansicht', hint: 'Auf der Fokus-Seite' },
    { keys: keyLabel(shortcuts.miniTimer || 'M'), label: 'Mini-Timer öffnen oder schließen' },
    { keys: keyLabel(shortcuts.quickNote || 'N'), label: 'Schnellnotiz während der Sitzung' },
    { keys: keyLabel(shortcuts.newTask || 'T'), label: 'Neue Aufgabe anlegen' },
    { keys: keyLabel(shortcuts.search || 'Ctrl+K'), label: 'Globale Suche öffnen' },
    { keys: keyLabel(shortcuts.close || 'Escape'), label: 'Dialog, Suche oder Vollbild schließen' },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card2 text-primary">
              <Keyboard className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <DialogTitle>Tastenkürzel</DialogTitle>
          </div>
          <DialogDescription>
            Diese Kürzel gelten nur, solange FocusFlow das aktive Fenster ist und kein Eingabefeld den Fokus hat. Kürzel des Browsers und des Betriebssystems bleiben unberührt.
          </DialogDescription>
        </DialogHeader>
        <ul className="divide-y divide-border rounded-xl border border-border bg-card2/50">
          {rows.map((row) => (
            <li key={row.label} className="flex items-center justify-between gap-4 px-4 py-2.5">
              <span className="min-w-0">
                <span className="block text-[0.8125rem] font-medium text-foreground">{row.label}</span>
                {row.hint ? <span className="block text-xs text-muted">{row.hint}</span> : null}
              </span>
              <KeyCombo binding={row.keys.join('+')} />
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">
          Tastenkürzel kannst du in den Einstellungen unter „Tastenkürzel“ anpassen oder vollständig deaktivieren. Bei deaktivierten Kürzeln bleibt nur Strg + K für die Suche verfügbar.
        </p>
      </DialogContent>
    </Dialog>
  );
}
