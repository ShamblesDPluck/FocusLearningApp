import * as React from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';

const tones: Record<AlertTone, { box: string; icon: typeof Info; iconColor: string }> = {
  info: { box: 'border-primary/25 bg-primary/8 text-foreground', icon: Info, iconColor: 'text-primary' },
  success: { box: 'border-success/25 bg-success/8 text-foreground', icon: CheckCircle2, iconColor: 'text-success' },
  warning: { box: 'border-warning/25 bg-warning/8 text-foreground', icon: AlertTriangle, iconColor: 'text-warning' },
  danger: { box: 'border-danger/25 bg-danger/8 text-foreground', icon: XCircle, iconColor: 'text-danger' },
};

export interface AlertProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  tone?: AlertTone;
  title?: React.ReactNode;
  icon?: React.ReactNode;
}

export function Alert({ tone = 'info', title, children, className, icon, ...props }: AlertProps) {
  const config = tones[tone];
  const Icon = config.icon;
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border p-3.5 text-sm', config.box, className)} role="note" {...props}>
      <span className={cn('mt-0.5 shrink-0', config.iconColor)}>{icon ?? <Icon className="h-4.5 w-4.5" aria-hidden="true" />}</span>
      <div className="min-w-0 flex-1 leading-relaxed">
        {title ? <p className="font-medium text-foreground">{title}</p> : null}
        {children ? <div className={cn('text-[0.8125rem] text-muted', title && 'mt-0.5')}>{children}</div> : null}
      </div>
    </div>
  );
}
