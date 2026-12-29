import { type ComponentProps, useContext, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import type { PendingMatch } from '@/hooks/usePendingScoresMatches';
import { cn } from '@/lib/utils';

import { ReportFormContext, scoreForm } from './reportFormContext';

interface ReportScoreButtonProps extends Pick<
  ComponentProps<typeof Button>,
  'variant' | 'className'
> {
  match: PendingMatch;
  /** A report of this reader waits for review: the same button now sends a correction. */
  sent: boolean;
  /** Nothing to report now (live scoring decided the match). */
  hidden?: boolean;
  /** Not known yet whether there is a result: the button's place is held, empty. */
  isChecking?: boolean;
  /** On the member's own card: the form then also needs their right to score. */
  asMember?: boolean;
  /** The words on the button before a report is sent: "Report". */
  label: string;
  /** Which match, for the button's spoken name: "Team A vs Team B". */
  matchName: string;
}

/**
 * The button that opens the score report form for one match. The form itself is
 * drawn by ScoreReportForms, so it stays when this button leaves the page.
 */
export const ReportScoreButton = ({
  match,
  sent,
  hidden = false,
  isChecking = false,
  asMember = false,
  label,
  matchName,
  variant,
  className,
}: ReportScoreButtonProps) => {
  const { openId, openForm } = useContext(ReportFormContext);
  const isOpen = openId === match.id;
  const [wasOpened, setWasOpened] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const noteRef = useRef<HTMLSpanElement>(null);
  const wasOpen = useRef(false);

  // The form has no trigger of its own, so closing it left focus on <body>. Put
  // it back on the button, or on the note when the button left with the form,
  // unless the reader has moved to another control.
  useEffect(() => {
    if (wasOpen.current && !isOpen && document.activeElement === document.body) {
      (buttonRef.current ?? noteRef.current)?.focus({ preventScroll: true });
    }
    wasOpen.current = isOpen;
  }, [isOpen]);

  if (hidden) {
    return wasOpened ? (
      <span ref={noteRef} tabIndex={-1} className="sr-only">
        {matchName}: nothing to report
      </span>
    ) : null;
  }

  const isHeld = isChecking && !sent;
  return (
    <Button
      ref={buttonRef}
      size="sm"
      variant={sent ? 'outline' : variant}
      // Held, not left out: what stands beside it must not move under a thumb.
      className={cn(className, isHeld && 'invisible')}
      disabled={isHeld}
      onClick={() => {
        setWasOpened(true);
        openForm({ match, isCorrection: sent, asMember, matchName });
      }}
      // Many buttons on the page read the same; the name says which match.
      aria-label={`${sent ? 'Send correction' : `${label} score`}, ${matchName}`}
      onPointerDown={scoreForm.preload}
      onFocus={scoreForm.preload}
    >
      {sent ? 'Send correction' : label}
    </Button>
  );
};
