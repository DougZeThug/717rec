import { zodResolver } from '@hookform/resolvers/zod';
import { Users } from 'lucide-react';
import React from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';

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
import { useReportGate } from '@/hooks/live-scoring/useReportGate';
import { PendingMatch, usePendingScoresMatches } from '@/hooks/usePendingScoresMatches';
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

// Teams, date and place of the match being reported
const ScoreMatchInfo: React.FC<{ match: PendingMatch }> = ({ match }) => (
  <div className="border rounded-lg p-3 bg-muted/50">
    <div className="flex items-center justify-between gap-3 mb-2">
      <div className="flex items-center gap-2">
        {match.team1_logo && (
          <img
            src={match.team1_logo}
            alt={`${match.team1_name} logo`}
            className="size-6 object-contain"
          />
        )}
        <span className="font-medium text-sm">{match.team1_name}</span>
      </div>
      <Users className="size-4 text-muted-foreground" />
      <div className="flex items-center gap-2">
        <span className="font-medium text-sm">{match.team2_name}</span>
        {match.team2_logo && (
          <img
            src={match.team2_logo}
            alt={`${match.team2_name} logo`}
            className="size-6 object-contain"
          />
        )}
      </div>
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
  noAccess:
    'You can’t report for this team any more. Anyone can still send a score from Pending Scores on Home.',
  sent: 'You already sent a report for this match.',
};

interface ReportBlockNoticeProps {
  /** Null: the match could not be checked, and the next press tries again. */
  block: ReportBlock | null;
  match: PendingMatch;
  canOpenGames: boolean;
  onMakeCorrection: (() => void) | undefined;
}

/** Why the typed report was not sent, and where to go. The text stays above it. */
const ReportBlockNotice: React.FC<ReportBlockNoticeProps> = ({
  block,
  match,
  canOpenGames,
  onMakeCorrection,
}) => {
  const night = leagueNightKey(match.date);
  const link = {
    // Only to someone who may score it: an unconfirmed result is not public.
    awaiting: canOpenGames && { to: `/matches/${match.id}/live`, label: 'View games' },
    official: night && {
      to: `/schedule?date=${night}#match-${match.id}`,
      label: 'See the result',
    },
    changed: { to: '/schedule', label: 'See the schedule' },
    noAccess: false as const,
    sent: false as const,
  };
  const action = block && link[block];
  return (
    <div role="alert" className="space-y-2 border-l-4 border-paper-orange pl-3 text-sm">
      <p>
        {block
          ? `${BLOCK_WORDS[block]} Your report was not sent.`
          : 'We couldn’t check this match for a result, so your report was not sent. Check your connection and press Submit Report again.'}
      </p>
      {action && (
        <Button variant="outline" size="sm" className="min-h-11" asChild>
          <Link to={action.to}>{action.label}</Link>
        </Button>
      )}
      {block === 'sent' && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={onMakeCorrection}
        >
          Send it as a correction
        </Button>
      )}
    </div>
  );
};

interface ScoreSubmissionFooterProps {
  isSubmitting: boolean;
  /** The report may not go out: only the way out is left. */
  isBlocked: boolean;
  onCancel: () => void;
}

const ScoreSubmissionFooter: React.FC<ScoreSubmissionFooterProps> = ({
  isSubmitting,
  isBlocked,
  onCancel,
}) => (
  <ResponsiveDialogFooter>
    <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
      {isBlocked ? 'Close' : 'Cancel'}
    </Button>
    {!isBlocked && (
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Submitting...' : 'Submit Report'}
      </Button>
    )}
  </ResponsiveDialogFooter>
);

interface ScoreSubmissionFormProps {
  form: UseFormReturn<ScoreSubmissionFormData>;
  onSubmit: (data: ScoreSubmissionFormData) => Promise<void>;
  isSubmitting: boolean;
  isBlocked: boolean;
  notice: React.ReactNode;
  onCancel: () => void;
}

const ScoreSubmissionForm: React.FC<ScoreSubmissionFormProps> = ({
  form,
  onSubmit,
  notice,
  ...footer
}) => (
  <Form {...form}>
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
      <FormField
        control={form.control}
        name="submitter_name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Your Name <span className="text-destructive-text">*</span>
            </FormLabel>
            <FormControl>
              <Input placeholder="Enter your name" {...field} />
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
              <Input placeholder="e.g., Team Alpha" {...field} />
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
                {...field}
              />
            </FormControl>
            <FormMessage />
            <p className="text-xs text-muted-foreground">
              Include the final score and any relevant details about the match.
            </p>
          </FormItem>
        )}
      />

      {notice}
      <ScoreSubmissionFooter {...footer} />
    </form>
  </Form>
);

export const ScoreSubmissionModal: React.FC<ScoreSubmissionModalProps> = ({
  match,
  isCorrection = false,
  asMember = false,
  open,
  onClose,
  onMakeCorrection,
}) => {
  const { submitScore, isSubmitting } = usePendingScoresMatches();
  const gate = useReportGate({ match, isCorrection, asMember });

  const form = useForm<ScoreSubmissionFormData>({
    resolver: zodResolver(scoreSubmissionSchema),
    defaultValues: {
      submitter_name: '',
      submitter_team: '',
      message: '',
    },
  });

  const handleSubmit = async (data: ScoreSubmissionFormData) => {
    // A result can arrive while the reader types: ask once more, then send.
    if (!(await gate.confirm())) return;
    const success = await submitScore(match.id, {
      submitter_name: data.submitter_name,
      submitter_team: data.submitter_team || '',
      message: data.message,
    });
    if (success) {
      form.reset();
      onClose();
    }
  };

  // Busy from the first tap, not only once the request starts: the form
  // checks its fields first, and a second tap in that gap sent a second report.
  const busy = isSubmitting || form.formState.isSubmitting;

  // While it sends, its own report counts as sent just before the form closes.
  const block = busy ? null : gate.block;

  const handleClose = () => {
    // Esc, an overlay click or a swipe must not close the modal mid-send: the
    // form would reset and a failed report would be lost.
    if (busy) return;
    form.reset();
    onClose();
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={handleClose} dismissible={!busy}>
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
          isSubmitting={busy}
          isBlocked={block !== null}
          notice={
            (block || (gate.isUnchecked && !busy)) && (
              <ReportBlockNotice
                block={block}
                match={match}
                canOpenGames={gate.canOpenGames}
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
