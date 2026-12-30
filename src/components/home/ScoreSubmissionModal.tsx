import { zodResolver } from '@hookform/resolvers/zod';
import { Users } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';

import { scoringDialogButton } from '@/components/live-scoring/scoringDialog';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/ui/responsive-dialog';
import { Textarea } from '@/components/ui/textarea';
import { type ReportPhase, useReportGate } from '@/hooks/live-scoring/useReportGate';
import { PendingMatch, usePendingScoresMatches } from '@/hooks/usePendingScoresMatches';
import { cn } from '@/lib/utils';
import { leagueNightKey } from '@/utils/leagueNight';
import type { ReportBlock } from '@/utils/liveScoring/reportGate';

import { formatDate, formatTime } from './utils';

const scoreSubmissionSchema = z.object({
  submitter_name: z.string().min(1, 'Your name is required'),
  submitter_team: z.string().optional(),
  message: z.string().min(1, 'Score report is required'),
});

type ScoreSubmissionFormData = z.infer<typeof scoreSubmissionSchema>;

interface ScoreSubmissionModalProps {
  match: PendingMatch;
  /** The reader already sent a report for this match. */
  isCorrection?: boolean;
  /** Opened from the member's own card, not from Pending Scores. */
  asMember?: boolean;
  open: boolean;
  onClose: () => void;
  /** The reader wants to send the text as a correction of their first report. */
  onMakeCorrection?: () => void;
}

interface ScoreTeamProps {
  name: string;
  logo: string | null | undefined;
  className?: string;
}

/** A name breaks between words. Only a word wider than the sheet breaks inside. */
const ScoreTeam: React.FC<ScoreTeamProps> = ({ name, logo, className }) => (
  <div className={cn('flex max-w-full items-center gap-2 @[14rem]:flex-1', className)}>
    {logo && <img src={logo} alt={`${name} logo`} className="size-6 shrink-0 object-contain" />}
    <span className="min-w-0 break-words font-medium text-sm">{name}</span>
  </div>
);

// Teams and date of the match being reported. The names stand under each other
// when the sheet is narrow for its text (14rem grows with the text).
const ScoreMatchInfo: React.FC<{ match: PendingMatch }> = ({ match }) => (
  <div className="@container border rounded-lg p-3 bg-muted/50">
    <div className="mb-2 flex flex-col items-center gap-x-3 gap-y-1 @[14rem]:flex-row @[14rem]:flex-wrap">
      <ScoreTeam name={match.team1_name} logo={match.team1_logo} />
      <Users className="size-4 shrink-0 text-muted-foreground" />
      <ScoreTeam
        name={match.team2_name}
        logo={match.team2_logo}
        className="@[14rem]:flex-row-reverse @[14rem]:text-right"
      />
    </div>
    <div className="text-xs text-muted-foreground text-center">
      {/* No location: the stored "Court N" is the scheduler's count, not a board. */}
      {formatDate(match.date)} at {formatTime(match.date)}
    </div>
  </div>
);

const BLOCK_WORDS: Record<ReportBlock, string> = {
  awaiting:
    'Live scoring already has a result for this match. It waits for the league to confirm it.',
  official: 'This match has an official result now.',
  changed: 'This match changed on the schedule. Check it before you report a score.',
  postponed: 'This match is postponed now.',
  canceled: 'This match is canceled now.',
  noAccess:
    'You can’t report for this team any more. Anyone can still send a score from Pending Scores on Home.',
  sent: 'You already sent a report for this match.',
};

interface ReportBlockNoticeProps {
  /** Null: the match could not be checked, and the next press tries again. */
  block: ReportBlock | null;
  match: PendingMatch;
  canOpenGames: boolean;
  /** An earlier press sent it and no answer came back, so it may have arrived. */
  isUnconfirmed: boolean;
  onMakeCorrection: (() => void) | undefined;
}

/** Why the typed report was not sent, and where to go. The text stays above it. */
const ReportBlockNotice: React.FC<ReportBlockNoticeProps> = ({
  block,
  match,
  canOpenGames,
  isUnconfirmed,
  onMakeCorrection,
}) => {
  const outcome = isUnconfirmed
    ? 'We couldn’t confirm that your report arrived.'
    : 'Your report was not sent.';
  const night = leagueNightKey(match.date);
  const schedule = { to: '/schedule', label: 'See the schedule' };
  const link = {
    // Only to someone who may score it: an unconfirmed result is not public.
    awaiting: canOpenGames && { to: `/matches/${match.id}/live`, label: 'View games' },
    official: night && {
      to: `/schedule?date=${night}#match-${match.id}`,
      label: 'See the result',
    },
    changed: schedule,
    postponed: schedule,
    canceled: schedule,
    noAccess: false as const,
    sent: false as const,
  };
  const action = block && link[block];
  return (
    <div role="alert" className="space-y-2 border-l-4 border-paper-orange pl-3 text-sm">
      <p>
        {block
          ? `${BLOCK_WORDS[block]} ${outcome}`
          : `We couldn’t check this match for a result. ${outcome} Check your connection and press Submit Report again.`}
      </p>
      {action && (
        <Button variant="outline" size="sm" className={scoringDialogButton} asChild>
          <Link to={action.to}>{action.label}</Link>
        </Button>
      )}
      {block === 'sent' && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={scoringDialogButton}
          onClick={onMakeCorrection}
        >
          Send it as a correction
        </Button>
      )}
    </div>
  );
};

/** What the form does with the report now. It is the phase of the last press. */
type SendState = ReportPhase | 'sending';

const isWaiting = (state: SendState) => state === 'offline' || state === 'checking';

const STATE_WORDS: Partial<Record<SendState, string>> = {
  offline: 'Offline. Report not sent. It goes once when your signal is back.',
  checking: 'Checking this match. Report not sent yet.',
  sending: 'Sending your report.',
  stopped: 'Stopped. Report not sent. Your text is still here.',
  edited: 'You changed the report, so it was not sent. Press Submit Report to send it.',
};

/**
 * Where the report is. It takes the place of the hint, at the same height, so the
 * buttons below stay where they are under a second tap. The live region always
 * stands, so a new state is spoken.
 */
const SendStatus: React.FC<{ state: SendState }> = ({ state }) => (
  <div className="min-h-11">
    <p
      role="status"
      className={cn(STATE_WORDS[state] && 'border-l-4 border-paper-orange pl-3 text-sm')}
    >
      {STATE_WORDS[state]}
    </p>
    {!STATE_WORDS[state] && (
      <p className="text-xs text-muted-foreground">
        Include the final score and any relevant details about the match.
      </p>
    )}
  </div>
);

const SUBMIT_WORDS: Partial<Record<SendState, string>> = {
  offline: 'Waiting for signal',
  checking: 'Checking',
  sending: 'Sending...',
};

interface ScoreSubmissionFooterProps {
  state: SendState;
  /** The report may not go out: only the way out is left. */
  isBlocked: boolean;
  onStop: () => void;
  onCancel: () => void;
}

/** A second tap this soon after Stop waiting is the same tap. */
const DOUBLE_TAP_MS = 600;

const ScoreSubmissionFooter: React.FC<ScoreSubmissionFooterProps> = ({
  state,
  isBlocked,
  onStop,
  onCancel,
}) => {
  const submitRef = useRef<HTMLButtonElement>(null);
  const stoppedAt = useRef(-DOUBLE_TAP_MS);
  const canStop = isWaiting(state);
  // Stop waiting and Cancel share one place, so that nothing moves.
  const leave = (event: React.MouseEvent) => {
    if (state === 'sending') return;
    if (canStop) {
      stoppedAt.current = event.timeStamp;
      onStop();
      submitRef.current?.focus({ preventScroll: true });
    } else if (event.timeStamp - stoppedAt.current > DOUBLE_TAP_MS) {
      onCancel();
    }
  };
  const leaveWord = isBlocked ? 'Close' : 'Cancel';
  return (
    <ResponsiveDialogFooter className="px-[min(1rem,5vw)]">
      <Button
        type="button"
        variant="outline"
        className={cn(scoringDialogButton, 'aria-disabled:opacity-50')}
        onClick={leave}
        // aria-disabled, not disabled, on both: the focus stays while the report goes out.
        aria-disabled={state === 'sending'}
      >
        {canStop ? 'Stop waiting' : leaveWord}
      </Button>
      {!isBlocked && (
        <Button
          ref={submitRef}
          type="submit"
          className={cn(scoringDialogButton, 'aria-disabled:opacity-50')}
          aria-disabled={canStop || state === 'sending'}
        >
          {SUBMIT_WORDS[state] ?? 'Submit Report'}
        </Button>
      )}
    </ResponsiveDialogFooter>
  );
};

interface ScoreSubmissionFormProps {
  form: UseFormReturn<ScoreSubmissionFormData>;
  onSubmit: (event: React.FormEvent) => void;
  /** Any field changed by hand. */
  onEdit: () => void;
  state: SendState;
  isBlocked: boolean;
  notice: React.ReactNode;
  onStop: () => void;
  onCancel: () => void;
}

const ScoreSubmissionForm: React.FC<ScoreSubmissionFormProps> = ({
  form,
  onSubmit,
  onEdit,
  notice,
  ...footer
}) => {
  // On its way, the report can't change any more.
  const isSending = footer.state === 'sending';
  return (
    <Form {...form}>
      <form onSubmit={onSubmit} onChange={onEdit} className="space-y-4">
        <FormField
          control={form.control}
          name="submitter_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Your Name <span className="text-destructive-text">*</span>
              </FormLabel>
              <FormControl>
                <Input placeholder="Enter your name" readOnly={isSending} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="submitter_team"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Your Team (optional)</FormLabel>
              <FormControl>
                <Input placeholder="e.g., Team Alpha" readOnly={isSending} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="message"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Score Report <span className="text-destructive-text">*</span>
              </FormLabel>
              <FormControl>
                <Textarea
                  placeholder="e.g., Team Alpha beat Team Beta 2-1. Great match!"
                  rows={3}
                  readOnly={isSending}
                  {...field}
                />
              </FormControl>
              <FormMessage />
              <SendStatus state={footer.isBlocked ? 'idle' : footer.state} />
            </FormItem>
          )}
        />

        {notice}
        <ScoreSubmissionFooter {...footer} />
      </form>
    </Form>
  );
};

export const ScoreSubmissionModal: React.FC<ScoreSubmissionModalProps> = ({
  match,
  isCorrection = false,
  asMember = false,
  open,
  onClose,
  onMakeCorrection,
}) => {
  const { submitScore, isUnconfirmed } = usePendingScoresMatches();
  const gate = useReportGate({ match, isCorrection, asMember });

  const form = useForm<ScoreSubmissionFormData>({
    resolver: zodResolver(scoreSubmissionSchema),
    defaultValues: {
      submitter_name: '',
      submitter_team: '',
      message: '',
    },
  });

  /** From the first tap, before React draws again: a second tap in that gap sent a second report. */
  const isPressed = useRef(false);
  /** The gate let the report go: from here it can reach the league. */
  const [isSending, setIsSending] = useState(false);

  const send = async (data: ScoreSubmissionFormData) => {
    const isUnchanged = () => {
      const now = form.getValues();
      return (
        now.submitter_name === data.submitter_name &&
        now.submitter_team === data.submitter_team &&
        now.message === data.message
      );
    };
    // A result can arrive while the reader types: ask once more, then send.
    if (!(await gate.confirm(isUnchanged))) return;
    setIsSending(true);
    const success = await submitScore(match.id, {
      submitter_name: data.submitter_name,
      submitter_team: data.submitter_team || '',
      message: data.message,
    });
    setIsSending(false);
    // Refused: the match may have changed since the check. The form says so.
    if (!success) void gate.recheck();
    // A draft that is newer than the sent report stays.
    else if (isUnchanged()) {
      form.reset();
      onClose();
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isPressed.current) return;
    isPressed.current = true;
    void form
      .handleSubmit(send)(event)
      .finally(() => {
        isPressed.current = false;
      });
  };

  const state: SendState = isSending ? 'sending' : gate.phase;

  // While it sends, its own report counts as sent just before the form closes.
  const block = isSending || form.formState.isSubmitting ? null : gate.block;

  const handleClose = () => {
    // Esc, an overlay click or a swipe must not close the modal mid-send: the
    // form would reset and a failed report would be lost. A report that still
    // waits has not left the phone, so it is dropped.
    if (isSending) return;
    gate.stop('stopped');
    form.reset();
    onClose();
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={handleClose} dismissible={!isSending}>
      <ResponsiveDialogContent className="sm:max-w-md">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {isCorrection ? 'Send a correction' : 'Report Match Score'}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {isCorrection
              ? 'You already sent a report for this match. This goes in as a new report. It does not replace the first one.'
              : 'Submit a score report for admin review'}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>

        <ScoreMatchInfo match={match} />

        <ScoreSubmissionForm
          form={form}
          onSubmit={handleSubmit}
          onEdit={() => gate.stop('edited')}
          state={state}
          isBlocked={block !== null}
          onStop={() => gate.stop('stopped')}
          notice={
            (block || state === 'unchecked') && (
              <ReportBlockNotice
                block={block}
                match={match}
                canOpenGames={gate.canOpenGames}
                isUnconfirmed={isUnconfirmed}
                onMakeCorrection={onMakeCorrection}
              />
            )
          }
          onCancel={handleClose}
        />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
