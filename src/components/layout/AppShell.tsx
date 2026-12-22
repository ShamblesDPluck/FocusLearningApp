import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { CommandPalette } from './CommandPalette';
import { ShortcutsDialog } from './ShortcutsDialog';
import { useSettingsStore } from '@/stores/settings';
import { resolveBackgroundUrl } from '@/lib/theme';

const SIDEBAR_STORAGE_KEY = 'focusflow.sidebar.collapsed';

function matchesSimpleBinding(binding: string | undefined, event: KeyboardEvent, fallback: string): boolean {
  const raw = (binding || fallback).trim();
  if (!raw) return false;
  if (/^space$/i.test(raw) || raw === ' ') return event.code === 'Space' || event.key === ' ';
  if (/^esc(ape)?$/i.test(raw)) return event.key === 'Escape';
  if (raw.includes('+')) return false;
  return event.key.toLowerCase() === raw.toLowerCase();
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return false;
  return Boolean(el.closest('input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"]'));
}

function isButtonLike(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return false;
  return Boolean(el.closest('button, a, [role="button"], [role="tab"], [role="option"], [role="menuitem"]'));
}

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const settings = useSettingsStore((state) => state.settings);
  const loaded = useSettingsStore((state) => state.loaded);
  const error = useSettingsStore((state) => state.error);
  const load = useSettingsStore((state) => state.load);

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const startApplied = useRef(false);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // localStorage nicht verfügbar
      }
      return next;
    });
  };

  // Startseite aus den Einstellungen einmalig anwenden.
  useEffect(() => {
    if (!loaded || startApplied.current) return;
    startApplied.current = true;
    const startPage = settings.general.startPage;
    if (!startPage || startPage === '/' || location.pathname !== '/') return;
    try {
      if (sessionStorage.getItem('focusflow.startPageApplied')) return;
      sessionStorage.setItem('focusflow.startPageApplied', '1');
    } catch {
      // ignorieren
    }
    navigate(startPage, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  // Globale Tastenkürzel innerhalb der aktiven Web-App.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;

      // Globale Suche ist immer verfügbar.
      if (mod && !event.altKey && key === 'k') {
        event.preventDefault();
        setCommandOpen((open) => !open);
        return;
      }
      if (event.key === 'Escape') {
        setCommandOpen(false);
        return;
      }
      const shortcuts = useSettingsStore.getState().settings.shortcuts;
      if (!shortcuts.enabled) return;
      if (isTypingTarget(event.target)) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.repeat) return;
      if (event.shiftKey) return;

      if (matchesSimpleBinding(shortcuts.toggleTimer, event, 'Space')) {
        if (isButtonLike(event.target) && (event.code === 'Space' || event.key === ' ')) return;
        if (location.pathname.startsWith('/fokus')) {
          event.preventDefault();
          window.dispatchEvent(new CustomEvent('focusflow:toggle-timer'));
        }
        return;
      }
      if (matchesSimpleBinding(shortcuts.fullscreen, event, 'F')) {
        if (location.pathname.startsWith('/fokus')) {
          event.preventDefault();
          window.dispatchEvent(new CustomEvent('focusflow:fullscreen'));
        }
        return;
      }
      if (matchesSimpleBinding(shortcuts.miniTimer, event, 'M')) {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent('focusflow:open-mini-timer'));
        return;
      }
      if (matchesSimpleBinding(shortcuts.quickNote, event, 'N')) {
        event.preventDefault();
        navigate('/fokus?quicknote=1');
        window.setTimeout(() => window.dispatchEvent(new CustomEvent('focusflow:quick-note')), 90);
        return;
      }
      if (matchesSimpleBinding(shortcuts.newTask, event, 'T')) {
        event.preventDefault();
        navigate('/aufgaben?new=1');
        window.setTimeout(() => window.dispatchEvent(new CustomEvent('focusflow:new-task')), 90);
        return;
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [location.pathname, navigate]);

  const sidebarWidth = collapsed ? '76px' : '248px';
  const backgroundUrl = resolveBackgroundUrl(settings.appearance.backgroundImage);
  const dim = Math.min(95, Math.max(0, Number(settings.appearance.backgroundDim) || 0));
  const wrapperStyle = {
    '--sidebar-w': sidebarWidth,
    backgroundColor: backgroundUrl ? 'transparent' : 'var(--bg)',
  } as CSSProperties;

  return (
    <div className="relative min-h-screen text-foreground" style={wrapperStyle}>
      {backgroundUrl ? (
        <>
          <div
            className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center bg-no-repeat"
            style={{ backgroundImage: `url("${backgroundUrl}")`, opacity: Math.max(0.1, 1 - dim / 100) }}
            aria-hidden="true"
          />
          <div className="pointer-events-none fixed inset-0 z-0" style={{ backgroundColor: 'color-mix(in srgb, var(--bg) 35%, transparent)' }} aria-hidden="true" />
        </>
      ) : null}

      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggleCollapse={toggleCollapsed}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="relative z-10 min-h-screen transition-[padding] duration-200 ease-out md:pl-[var(--sidebar-w)]">
        <Topbar
          onOpenMobile={() => setMobileOpen(true)}
          onOpenSearch={() => setCommandOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />

        {error ? (
          <div className="border-b border-warning/25 bg-warning/8 px-4 py-2 text-xs text-foreground sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-[1720px] items-center justify-between gap-3">
              <span>Die Einstellungen konnten nicht geladen werden: {error}</span>
              <button
                type="button"
                onClick={() => void load()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 font-medium hover:bg-hover"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Erneut versuchen
              </button>
            </div>
          </div>
        ) : null}

        <main
          key={location.pathname}
          className="page-enter mx-auto w-full max-w-[1720px] overflow-x-clip px-4 py-5 sm:px-6 lg:px-8 lg:py-7"
          style={{
            minHeight: 'calc(100vh - 60px)',
            backgroundColor: backgroundUrl ? `color-mix(in srgb, var(--bg) ${Math.max(55, 92 - dim / 4)}%, transparent)` : undefined,
            backdropFilter: backgroundUrl ? 'blur(1px)' : undefined,
          }}
        >
          <Outlet />
        </main>
      </div>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </div>
  );
}
