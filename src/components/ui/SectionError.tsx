import { AlertCircle, RefreshCw } from 'lucide-react';
import React from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { getUIErrorMessage } from '@/utils/errorHandler';

interface SectionErrorProps {
  /** What did not load, as a noun: "Team of the Week", "Weekly recap". */
  title: string;
  /** The thrown value. Reduced to a safe sentence before it is shown. */
  error?: unknown;
  onRetry: () => void;
  /** Adds a Close button, for a card that floats over the page. */
  onDismiss?: () => void;
  /** Replaces "{title} could not load" when the section has its own words. */
  headline?: string;
  /** Replaces the sentence drawn from `error`. `null` leaves the second line out. */
  message?: string | null;
  /**
   * A retry is under way. The button stays focusable (aria-disabled, not
   * disabled) and its icon spins, so a keyboard user is not dropped on the page.
   */
  retrying?: boolean;
  className?: string;
}

const RetryButton: React.FC<{ onRetry: () => void; retrying?: boolean }> = ({
  onRetry,
  retrying = false,
}) => (
  <Button
    variant="outline"
    size="sm"
    onClick={retrying ? undefined : onRetry}
    aria-disabled={retrying || undefined}
    className="shrink-0 gap-2"
  >
    <RefreshCw className={cn('size-4', retrying && 'animate-spin')} aria-hidden="true" />
    Try again
  </Button>
);

/**
 * A compact "this part did not load, try again" card for one section of a page.
 *
 * Home is built from independent sections that each fetch for themselves. When
 * one failed, it simply vanished: the page looked complete, and the visitor had
 * no way to tell a quiet week from a dropped connection. This puts a small,
 * honest card where the section would have been, with a retry that affects only
 * that section. Use `ErrorDisplay` when the whole page failed.
 */
export const SectionError: React.FC<SectionErrorProps> = ({
  title,
  error,
  onRetry,
  onDismiss,
  headline,
  message,
  retrying = false,
  className,
}) => (
  <div
    role="alert"
    className={cn(
      'flex flex-col gap-3 rounded-card border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between',
      className
    )}
  >
    <div className="flex items-start gap-3">
      <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive-text" aria-hidden="true" />
      <div>
        <p className="font-medium">{headline ?? `${title} could not load`}</p>
        {message !== null && (
          <p className="text-sm text-muted-foreground">{message ?? getUIErrorMessage(error)}</p>
        )}
      </div>
    </div>
    {onDismiss ? (
      <div className="flex shrink-0 gap-2">
        <RetryButton onRetry={onRetry} retrying={retrying} />
        <Button variant="ghost" size="sm" onClick={onDismiss} className="shrink-0">
          Close
        </Button>
      </div>
    ) : (
      <RetryButton onRetry={onRetry} retrying={retrying} />
    )}
  </div>
);
