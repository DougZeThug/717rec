import { type ComponentProps, useEffect, useRef, useState } from 'react';

import { DeferredForm } from '@/components/shared/DeferredForm';
import { createFormLoader } from '@/components/shared/formLoader';
import { Button } from '@/components/ui/button';
import type { PendingMatch } from '@/hooks/usePendingScoresMatches';

// The score form (form library, schema checks, phone drawer) loads when a
// player first opens it, not with the home page. A touch or focus on the
// button starts the download early.
const scoreForm = createFormLoader(() =>
  import('./ScoreSubmissionModal').then((m) => m.ScoreSubmissionModal)
);

interface ReportScoreButtonProps extends Pick<
  ComponentProps<typeof Button>,
  'variant' | 'className'
> {
  match: PendingMatch;
  /** A report of this reader waits for review: the same button now sends a correction. */
  sent: boolean;
  /**
   * Nothing to report now (live scoring decided the match). An open form stays
   * until the reader closes it, so typed text is not lost.
   */
  hidden?: boolean;
  /** The words on the button before a report is sent: "Report". */
  label: string;
  /** Which match, for the button's spoken name: "Team A vs Team B". */
  matchName: string;
  /**
   * Told when the form opens, and when it closes or the button leaves the page.
   * Pass a stable function: a new one counts as closed and opened again.
   */
  onOpenChange?: (open: boolean, matchId: string) => void;
}

/** The button that opens the score report form for one match, and the form. */
export const ReportScoreButton = ({
  match,
  sent,
  hidden = false,
  label,
  matchName,
  variant,
  className,
  onOpenChange,
}: ReportScoreButtonProps) => {
  // What the form was opened for. Kept while it is open: a report that arrives
  // marks the match as sent just before the form closes.
  const [form, setForm] = useState<'report' | 'correction' | null>(null);
  const [hasClosed, setHasClosed] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const noteRef = useRef<HTMLSpanElement>(null);
  const wasOpen = useRef(false);
  const isOpen = form !== null;

  useEffect(() => {
    if (!isOpen || !onOpenChange) return undefined;
    onOpenChange(true, match.id);
    return () => onOpenChange(false, match.id);
  }, [isOpen, onOpenChange, match.id]);

  // The form has no trigger of its own, so closing it left focus on <body>. Put
  // it back on the button, or on the note when the button left with the form,
  // unless the reader has moved to another control.
  useEffect(() => {
    if (wasOpen.current && !form && document.activeElement === document.body) {
      (buttonRef.current ?? noteRef.current)?.focus({ preventScroll: true });
    }
    wasOpen.current = form !== null;
  }, [form]);

  const close = () => {
    setForm(null);
    setHasClosed(true);
  };

  if (hidden && !isOpen) {
    return hasClosed ? (
      <span ref={noteRef} tabIndex={-1} className="sr-only">
        {matchName}: nothing to report
      </span>
    ) : null;
  }

  return (
    <>
      <Button
        ref={buttonRef}
        size="sm"
        variant={sent ? 'outline' : variant}
        className={className}
        onClick={() => setForm(sent ? 'correction' : 'report')}
        // Many buttons on the page read the same; the name says which match.
        aria-label={`${sent ? 'Send correction' : `${label} score`}, ${matchName}`}
        onPointerDown={scoreForm.preload}
        onFocus={scoreForm.preload}
      >
        {sent ? 'Send correction' : label}
      </Button>
      {form && (
        <DeferredForm loader={scoreForm} name="score form" onDismiss={close}>
          {(ScoreSubmissionModal) => (
            <ScoreSubmissionModal
              match={match}
              isCorrection={form === 'correction'}
              open
              onClose={close}
            />
          )}
        </DeferredForm>
      )}
    </>
  );
};
