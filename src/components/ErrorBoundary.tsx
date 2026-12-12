/**
 * Global Error Boundary for catching and reporting uncaught errors
 */
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import React, { Component, ErrorInfo, ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { isChunkLoadError } from '@/utils/chunkLoadError';
import { captureError } from '@/utils/sentry';

import { ChunkLoadRecovery } from './ChunkLoadRecovery';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

const ErrorIcon: React.FC = () => (
  <div className="flex justify-center">
    <div className="p-4 bg-destructive/10 rounded-full">
      <AlertTriangle className="size-12 text-destructive-text" />
    </div>
  </div>
);

const ErrorActions: React.FC<{ onReload: () => void; onGoHome: () => void }> = ({
  onReload,
  onGoHome,
}) => (
  <div className="flex gap-3 justify-center">
    <Button onClick={onReload} variant="default">
      <RefreshCw className="mr-2 h-4 w-4" />
      Refresh Page
    </Button>
    <Button onClick={onGoHome} variant="outline">
      <Home className="mr-2 h-4 w-4" />
      Go Home
    </Button>
  </div>
);

const reloadPage = () => {
  window.location.reload();
};

const goHome = () => {
  window.location.href = '/';
};

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  // skipcq: JS-0105 -- React calls this lifecycle hook on the instance, so it cannot be static.
  override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // A page whose code could not be downloaded is a lost connection or a
    // fresh deploy, not a defect. ChunkLoadRecovery handles it below.
    if (isChunkLoadError(error)) return;
    // Log to Sentry in production
    captureError(error, {
      componentStack: errorInfo.componentStack,
    });
  }

  override render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      // A failed page download reaches here when it escapes a route boundary —
      // for instance on a route that has none. It recovers, so it must not be
      // shown as a crash.
      if (isChunkLoadError(this.state.error)) {
        return <ChunkLoadRecovery />;
      }

      return (
        <div className="min-h-screen supports-[height:100dvh]:min-h-dvh flex items-center justify-center bg-background p-4">
          <div className="max-w-md w-full text-center space-y-6">
            <ErrorIcon />

            <div className="space-y-2">
              <h1 className="text-2xl font-bold text-foreground">Something went wrong</h1>
              <p className="text-muted-foreground">
                We&apos;ve been notified and are working on a fix. Please try refreshing the page.
              </p>
            </div>

            {import.meta.env.DEV && this.state.error && (
              <div className="p-4 bg-muted rounded-lg text-left">
                <p className="text-sm font-mono text-destructive-text break-all">
                  {this.state.error.message}
                </p>
              </div>
            )}

            <ErrorActions onReload={reloadPage} onGoHome={goHome} />
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
