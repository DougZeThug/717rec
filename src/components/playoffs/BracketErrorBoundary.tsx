import { AlertCircle, RefreshCw } from 'lucide-react';
import React, { Component, ErrorInfo, ReactNode } from 'react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { errorLog } from '@/utils/logger';
import { captureError } from '@/utils/sentry';

interface Props {
  children: ReactNode;
  bracketId?: string | null;
}

interface State {
  hasError: boolean;
  error?: Error;
}

interface BracketErrorDetailsProps {
  message?: string;
  bracketId?: string | null;
}

const BracketErrorDetails: React.FC<BracketErrorDetailsProps> = ({ message, bracketId }) => (
  <div className="space-y-2">
    <p className="font-semibold">Bracket Rendering Error</p>
    <p>The bracket could not be shown. Try again, or reload the page.</p>
    {/* Technical detail for whoever is debugging; a visitor gains
        nothing from an error string or an internal id. */}
    {import.meta.env.DEV && (
      <p className="text-xs opacity-80">
        {message}
        {bracketId ? ` (bracket ${bracketId})` : ''}
      </p>
    )}
  </div>
);

class BracketErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    errorLog('BracketErrorBoundary componentDidCatch:', {
      error,
      errorInfo,
      bracketId: this.props.bracketId,
    });
    // Report to Sentry in production with bracket context, matching the
    // app-level ErrorBoundary/RouteErrorBoundary reporting pattern.
    captureError(error, {
      bracketId: this.props.bracketId,
      componentStack: errorInfo.componentStack,
    });
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: undefined });
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div className="space-y-4">
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertDescription>
              <BracketErrorDetails
                message={this.state.error?.message}
                bracketId={this.props.bracketId}
              />
            </AlertDescription>
          </Alert>

          <div className="flex justify-center">
            <Button
              variant="outline"
              onClick={this.handleRetry}
              className="flex items-center gap-2"
            >
              <RefreshCw className="size-4" />
              Try Again
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default BracketErrorBoundary;
