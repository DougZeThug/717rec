import { ExternalLink, RefreshCw, WifiOff } from 'lucide-react';
import React, { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';

const FRAME_LOAD_TIMEOUT_MS = 15000;

interface ScoreholioFrameProps {
  src: string;
  title: string;
  /** Stream widgets are 1920x1080; dashboards fill a tall box. */
  variant?: 'dashboard' | 'widget';
}

type FrameState = 'loading' | 'ready' | 'failed';

const FrameAttempt: React.FC<ScoreholioFrameProps & { onRetry: () => void }> = ({
  src,
  title,
  variant = 'dashboard',
  onRetry,
}) => {
  const [state, setState] = useState<FrameState>('loading');
  const [offline, setOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setState((s) => (s === 'loading' ? 'failed' : s));
    }, FRAME_LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => {
      setOffline(false);
      onRetry();
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, [onRetry]);

  const showError = offline || state === 'failed';
  const box =
    variant === 'widget' ? 'aspect-video w-full' : 'h-[calc(100dvh-14rem)] min-h-[28rem] w-full';

  return (
    <div className="paper-frame relative overflow-hidden rounded-lg border border-border bg-card">
      {state === 'loading' && !offline && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          Loading live scores…
        </div>
      )}
      {showError && (
        <div
          role="alert"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-card p-6 text-center"
        >
          <WifiOff className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-semibold">
            {offline ? 'You are offline.' : 'Live scores did not load.'}
          </p>
          <p className="max-w-sm text-sm text-muted-foreground">
            {offline
              ? 'Scores come back when your connection returns.'
              : 'Scoreholio may be slow right now. Try again, or open it directly.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RefreshCw className="mr-1 size-4" /> Retry
            </Button>
            <Button asChild size="sm">
              <a href={src} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-1 size-4" /> Open in Scoreholio
              </a>
            </Button>
          </div>
        </div>
      )}
      {/* Scoreholio is another site, so allow-same-origin gives it only its own
          origin and cannot lift the sandbox. DeepSource reports JS-D010 on the
          <iframe> line itself, so the skip sits on the line above it. */}
      {/* skipcq: JS-D010 */}
      <iframe
        src={src}
        title={title}
        className={box}
        referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        onLoad={() => setState('ready')}
      />
    </div>
  );
};

export const ScoreholioFrame: React.FC<ScoreholioFrameProps> = (props) => {
  const [attempt, setAttempt] = useState(0);
  // A new key remounts the frame, which resets its loading state.
  return (
    <FrameAttempt
      key={`${props.src}#${attempt}`}
      {...props}
      onRetry={() => setAttempt((a) => a + 1)}
    />
  );
};
