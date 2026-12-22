import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, message: error instanceof Error ? error.message : 'Unbekannter Fehler' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[FocusFlow] Unbehandelter Oberflächenfehler:', error, info);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-6 text-foreground">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-danger/12 text-danger">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-semibold">Diese Ansicht konnte nicht angezeigt werden</h1>
          <p className="mt-1.5 text-sm text-muted">
            Deine gespeicherten Daten sind sicher. Es ist ein Fehler in der Oberfläche aufgetreten.
          </p>
          <pre className="mt-3 max-h-32 overflow-auto rounded-lg border border-border bg-card2 p-2.5 text-xs text-muted whitespace-pre-wrap">
            {this.state.message}
          </pre>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 inline-flex h-9 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-[var(--primary-foreground)]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Seite neu laden
          </button>
        </div>
      </div>
    );
  }
}
