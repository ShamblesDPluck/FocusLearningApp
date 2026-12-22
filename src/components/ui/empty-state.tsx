import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({ icon: Icon, title, description, action, className, compact = false }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-border bg-card2/40',
        compact ? 'p-6' : 'p-10 md:p-14',
        className,
      )}
    >
      {Icon ? (
        <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card text-muted">
          <Icon className="h-5.5 w-5.5" aria-hidden="true" />
        </div>
      ) : null}
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      {description ? <p className="mt-1.5 max-w-md text-sm text-muted leading-relaxed">{description}</p> : null}
      {action ? <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function LoadingState({ label = 'Wird geladen …', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 py-16 text-sm text-muted', className)} role="status">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-hover/70', className)} aria-hidden="true" />;
}

export function ErrorState({
  message,
  onRetry,
  className,
}: {
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div className={cn('rounded-2xl border border-danger/25 bg-danger/8 p-5 text-sm text-foreground', className)} role="alert">
      <p className="font-medium text-danger">Etwas ist schiefgelaufen</p>
      <p className="mt-1 text-muted">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-hover"
        >
          Erneut versuchen
        </button>
      ) : null}
    </div>
  );
}
