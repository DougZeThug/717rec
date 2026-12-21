import { Loader2 } from 'lucide-react';
import React, { type ComponentType, type ReactNode, Suspense, useState } from 'react';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import ViewportPortal from '@/components/layout/ViewportPortal';
import { SectionError } from '@/components/ui/SectionError';

import type { FormLoader } from './formLoader';

interface DeferredFormProps<P extends object> {
  loader: FormLoader<P>;
  /** What opens, in lower case: "score form". */
  name: string;
  /** False while a dialog form is closed: no notice shows then. Default true. */
  open?: boolean;
  /** The Close button on the error notice. It should close the form. */
  onDismiss: () => void;
  /** Draws the form. */
  children: (Form: ComponentType<P>) => ReactNode;
}

/**
 * Pinned where a toast shows: the top of a phone, the bottom right from `sm`
 * up (clear of the phone tab bar, which shows below 768px). So the notice is
 * seen wherever the button that opened the form was.
 */
const Notice: React.FC<{ children: ReactNode }> = ({ children }) => (
  <ViewportPortal>
    {/* data-install-hold: the floating install button steps aside while this
        shows (src/styles/base.css), so it never covers Try again or Close. */}
    <div
      data-install-hold=""
      className="fixed inset-x-0 top-0 z-100 p-4 pt-[calc(1rem+var(--sat))] sm:inset-x-auto sm:right-0 sm:top-auto sm:bottom-(--bottom-nav-h) sm:w-full sm:pt-4 md:max-w-[420px]"
    >
      {children}
    </div>
  </ViewportPortal>
);

const FormLoading: React.FC<{ name: string }> = ({ name }) => (
  <Notice>
    <div
      role="status"
      className="flex items-center gap-2 rounded-card border border-border bg-card p-4 text-sm shadow-lg"
    >
      <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden="true" />
      Opening the {name}…
    </div>
  </Notice>
);

interface FormLoadErrorProps {
  name: string;
  open: boolean;
  onRetry: () => void;
  onDismiss: () => void;
}

const FormLoadError: React.FC<FormLoadErrorProps> = ({ name, open, onRetry, onDismiss }) =>
  open ? (
    <Notice>
      <SectionError
        title={`The ${name}`}
        // A form that fails here failed to download: say what happened and
        // what to do, not a general "Something went wrong".
        headline={`The ${name} didn’t load.`}
        message="Check your connection and try again."
        onRetry={onRetry}
        onDismiss={onDismiss}
        className="shadow-lg"
      />
    </Notice>
  ) : null;

/**
 * Draw a form whose code downloads the first time it opens (`createFormLoader`).
 *
 * While the code arrives, a notice says the form is opening, so a tap on a
 * slow phone is answered at once. If the download fails, a small card says so
 * and offers Try again and Close. The error stays here: it does not reach the
 * page's error boundary, so the rest of the page stays as it was.
 */
export function DeferredForm<P extends object>({
  loader,
  name,
  open = true,
  onDismiss,
  children,
}: DeferredFormProps<P>) {
  const [Form, setForm] = useState(() => loader.resolve());
  // A new key gives the boundary a clean slate for each attempt.
  const [attempt, setAttempt] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);

  const retry = () => {
    setForm(() => loader.resolve());
    setAttempt((n) => n + 1);
  };

  // Opened again before the code arrived (the last try failed, or is still
  // going): start a fresh try rather than show the old error.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && !loader.isLoaded()) retry();
  }

  return (
    <ErrorBoundary
      key={attempt}
      fallback={
        // Always an element, even while closed: with no fallback, the boundary
        // would show its full-page download recovery, which reloads the page.
        <FormLoadError name={name} open={open} onRetry={retry} onDismiss={onDismiss} />
      }
    >
      <Suspense fallback={open ? <FormLoading name={name} /> : null}>{children(Form)}</Suspense>
    </ErrorBoundary>
  );
}
