import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Clavion UI ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--clavion-bg)] text-[var(--clavion-ink)] p-6">
          <div className="max-w-md w-full border border-[var(--clavion-border)] bg-[var(--clavion-surface)] shadow-[var(--clavion-shadow)] rounded-2xl p-6 space-y-4">
            <h1 className="font-display text-lg font-semibold tracking-tight">Something went wrong</h1>
            <p className="text-sm text-[var(--clavion-ink-muted)] leading-relaxed">
              Clavion encountered an unexpected state. Reloading the workspace will restore a clean session.
            </p>
            <pre className="text-xs font-mono-code bg-[var(--clavion-surface-subtle)] border border-[var(--clavion-border)] p-3 rounded-xl overflow-x-auto text-[var(--clavion-ink-muted)]">
              {this.state.message.slice(0, 280)}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 text-sm font-medium rounded-xl bg-[var(--clavion-accent)] hover:bg-[var(--clavion-accent-hover)] text-[var(--clavion-accent-contrast)] transition-colors whitespace-nowrap cursor-pointer"
            >
              Reload workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
