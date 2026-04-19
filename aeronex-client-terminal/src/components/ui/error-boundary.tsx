"use client";
import React from "react";

type Props = {
  children: React.ReactNode;
  /** Shown in the fallback panel header */
  label?: string;
};

type State = {
  hasError: boolean;
  error: Error | null;
};

/**
 * Generic React error boundary for wrapping workspace panels.
 * Catches render errors and displays a compact recovery UI
 * instead of crashing the entire terminal.
 */
export class PanelErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // In production, this would send to Sentry/error monitoring
    console.error(`[${this.props.label ?? "Panel"}] Render error:`, error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 bg-ink-900 p-4 text-center">
          <div className="rounded border border-bad/30 bg-bad/10 px-3 py-2 text-xs text-bad">
            {this.props.label ? `${this.props.label} encountered an error` : "Something went wrong"}
          </div>
          <p className="max-w-xs text-2xs text-fgdim">
            {this.state.error?.message ?? "An unexpected error occurred."}
          </p>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="rounded border border-line bg-ink-700 px-3 py-1.5 text-xs text-fg hover:bg-ink-600"
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
