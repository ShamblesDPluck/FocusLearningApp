import { NavLink } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { NAV_GROUPS, NAV_ITEMS, resolveAssetUrl } from './navigation';
import { FocusFlowLogo } from './Logo';
import { Tooltip } from '@/components/ui/tooltip';
import { useSettings } from '@/stores/settings';
import { cn, initials } from '@/lib/utils';
import { Link } from 'react-router-dom';

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

export function Sidebar({ collapsed, mobileOpen, onToggleCollapse, onCloseMobile }: SidebarProps) {
  const settings = useSettings();
  const profile = settings.profile;
  const avatarUrl = resolveAssetUrl(profile.avatar);

  return (
    <>
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      ) : null}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col border-r border-border bg-sidebar transition-[width,transform] duration-200 ease-out md:translate-x-0',
          collapsed && 'md:w-[76px]',
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full',
        )}
        aria-label="Hauptnavigation"
      >
        <div className={cn('flex h-[60px] shrink-0 items-center gap-2.5 border-b border-border/70 px-4', collapsed && 'md:justify-center md:px-0')}>
          <Link to="/" className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]" onClick={onCloseMobile}>
            <FocusFlowLogo size={32} />
            <span className={cn('truncate text-[1.02rem] font-semibold tracking-[-0.02em] text-foreground', collapsed && 'md:hidden')}>
              FocusFlow
            </span>
          </Link>
          <button
            type="button"
            onClick={onCloseMobile}
            className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-hover hover:text-foreground md:hidden"
            aria-label="Navigation schließen"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-3.5">
          {NAV_GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((item) => item.group === group);
            if (items.length === 0) return null;
            return (
              <div key={group} className="mb-3 last:mb-0">
                {collapsed ? (
                  <div className="mx-auto my-2 hidden h-px w-7 bg-border md:block" aria-hidden="true" />
                ) : null}
                <p className={cn('mb-1 px-2.5 text-[0.625rem] font-semibold uppercase tracking-[0.15em] text-muted/75', collapsed && 'md:hidden')}>
                  {group}
                </p>
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const link = (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        end={item.path === '/'}
                        onClick={onCloseMobile}
                        className={({ isActive }) =>
                          cn(
                            'group relative flex h-9 items-center gap-2.5 rounded-xl px-2.5 text-[0.8125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                            collapsed && 'md:justify-center md:px-0',
                            isActive
                              ? 'bg-primary/12 text-foreground'
                              : 'text-muted hover:bg-hover/70 hover:text-foreground',
                          )
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span
                              className={cn(
                                'absolute left-0 top-1/2 hidden h-4.5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary md:block',
                                !isActive && 'opacity-0',
                              )}
                              aria-hidden="true"
                            />
                            <Icon
                              className={cn(
                                'h-[17px] w-[17px] shrink-0 transition-colors',
                                isActive ? 'text-primary' : 'text-muted group-hover:text-foreground',
                              )}
                              aria-hidden="true"
                            />
                            <span className={cn('truncate', collapsed && 'md:hidden')}>{item.label}</span>
                          </>
                        )}
                      </NavLink>
                    );
                    return (
                      <li key={item.path}>
                        {collapsed ? (
                          <Tooltip content={item.label} side="right">
                            {link}
                          </Tooltip>
                        ) : (
                          link
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-border/70 p-3">
          <div className={cn('flex items-center gap-2', collapsed && 'md:flex-col md:gap-2.5')}>
            <Link
              to="/einstellungen?tab=profil"
              onClick={onCloseMobile}
              className={cn(
                'flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1.5 transition-colors hover:bg-hover/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                collapsed && 'md:flex-none md:justify-center',
              )}
              title="Profil & Einstellungen"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="" className="h-8 w-8 shrink-0 rounded-full border border-border object-cover" />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/12 text-xs font-semibold text-primary">
                  {initials(profile.name || 'L') || 'L'}
                </span>
              )}
              <span className={cn('min-w-0 flex-1', collapsed && 'md:hidden')}>
                <span className="block truncate text-[0.8125rem] font-medium leading-tight text-foreground">{profile.name || 'Lernender'}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[0.6875rem] leading-tight text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
                  Lokal &amp; privat
                </span>
              </span>
            </Link>
            <Tooltip content={collapsed ? 'Sidebar ausklappen' : 'Sidebar einklappen'} side="right">
              <button
                type="button"
                onClick={onToggleCollapse}
                className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-foreground md:flex"
                aria-label={collapsed ? 'Sidebar ausklappen' : 'Sidebar einklappen'}
                aria-expanded={!collapsed}
              >
                {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
              </button>
            </Tooltip>
          </div>
        </div>
      </aside>
    </>
  );
}
