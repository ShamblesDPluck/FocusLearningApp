import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface PageHeaderProps {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  icon?: LucideIcon;
  eyebrow?: string;
  className?: string;
}

export function PageHeader({ title, description, actions, icon: Icon, eyebrow, className }: PageHeaderProps) {
  return (
    <header className={cn('mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-primary/85">{eyebrow}</p>
        ) : null}
        <div className="flex items-center gap-2.5">
          {Icon ? (
            <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-primary sm:flex">
              <Icon className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
          ) : null}
          <h1 className="text-[1.6rem] font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-[1.75rem]">
            {title}
          </h1>
        </div>
        {description ? <p className="mt-1.5 max-w-2xl text-sm text-muted leading-relaxed">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
