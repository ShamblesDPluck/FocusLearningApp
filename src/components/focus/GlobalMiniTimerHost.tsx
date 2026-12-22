import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MiniTimer } from './MiniTimer';
import { toast } from '@/stores/toast';
import { useTimerStore } from '@/stores/timer';

/**
 * Globaler Host für den Mini-Timer. Er wird beim Initialisieren des Timers
 * einmalig in den Body eingehängt und bleibt auch beim Seitenwechsel aktiv,
 * damit der Mini-Timer über die Topbar in jeder Ansicht funktioniert.
 */
function GlobalMiniTimerHost() {
  const [open, setOpen] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;

  const toggle = useCallback(() => {
    if (openRef.current) {
      setOpen(false);
      return;
    }
    const current = useTimerStore.getState().session;
    if (!current) {
      toast.info('Keine aktive Sitzung', 'Starte zuerst einen Fokus-Timer.');
      return;
    }
    if (!current.owned) {
      toast.info('Sitzung läuft in einem anderen Tab', 'Übernimm die Sitzung zuerst.');
      return;
    }
    setOpen(true);
  }, []);

  useEffect(() => {
    window.addEventListener('focusflow:open-mini-timer', toggle);
    return () => window.removeEventListener('focusflow:open-mini-timer', toggle);
  }, [toggle]);

  return <MiniTimer open={open} onClose={() => setOpen(false)} />;
}

export function mountGlobalMiniTimer(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById('focusflow-mini-timer-host')) return;
  const container = document.createElement('div');
  container.id = 'focusflow-mini-timer-host';
  document.body.appendChild(container);
  createRoot(container).render(<GlobalMiniTimerHost />);
}
