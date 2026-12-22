import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useToastStore, type ToastKind } from '@/stores/toast';
import { cn } from '@/lib/utils';

const styles: Record<ToastKind, { icon: typeof Info; color: string; border: string }> = {
  success: { icon: CheckCircle2, color: 'text-success', border: 'border-success/30' },
  error: { icon: XCircle, color: 'text-danger', border: 'border-danger/30' },
  warning: { icon: AlertTriangle, color: 'text-warning', border: 'border-warning/30' },
  info: { icon: Info, color: 'text-primary', border: 'border-primary/30' },
};

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[200] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((item) => {
        const config = styles[item.kind];
        const Icon = config.icon;
        return (
          <div
            key={item.id}
            role={item.kind === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-card p-3.5 text-sm shadow-2xl animate-fade-in',
              config.border,
            )}
          >
            <Icon className={cn('mt-0.5 h-4.5 w-4.5 shrink-0', config.color)} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-medium leading-snug text-foreground">{item.title}</p>
              {item.description ? <p className="mt-0.5 text-xs leading-relaxed text-muted">{item.description}</p> : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-hover hover:text-foreground"
              aria-label="Meldung schließen"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
