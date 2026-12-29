import { zodResolver } from '@hookform/resolvers/zod';
import { Users } from 'lucide-react';
import React from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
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
import { PendingMatch, usePendingScoresMatches } from '@/hooks/usePendingScoresMatches';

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
  open: boolean;
  onClose: () => void;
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

interface ScoreSubmissionFooterProps {
  isSubmitting: boolean;
  onCancel: () => void;
}

const ScoreSubmissionFooter: React.FC<ScoreSubmissionFooterProps> = ({
  isSubmitting,
  onCancel,
}) => (
  <ResponsiveDialogFooter>
    <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
      Cancel
    </Button>
    <Button type="submit" disabled={isSubmitting}>
      {isSubmitting ? 'Submitting...' : 'Submit Report'}
    </Button>
  </ResponsiveDialogFooter>
);

interface ScoreSubmissionFormProps {
  form: UseFormReturn<ScoreSubmissionFormData>;
  onSubmit: (data: ScoreSubmissionFormData) => Promise<void>;
  isSubmitting: boolean;
  onCancel: () => void;
}

const ScoreSubmissionForm: React.FC<ScoreSubmissionFormProps> = ({
  form,
  onSubmit,
  isSubmitting,
  onCancel,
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

      <ScoreSubmissionFooter isSubmitting={isSubmitting} onCancel={onCancel} />
    </form>
  </Form>
);

export const ScoreSubmissionModal: React.FC<ScoreSubmissionModalProps> = ({
  match,
  isCorrection = false,
  open,
  onClose,
}) => {
  const { submitScore, isSubmitting } = usePendingScoresMatches();

  const form = useForm<ScoreSubmissionFormData>({
    resolver: zodResolver(scoreSubmissionSchema),
    defaultValues: {
      submitter_name: '',
      submitter_team: '',
      message: '',
    },
  });

  const handleSubmit = async (data: ScoreSubmissionFormData) => {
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
          onCancel={handleClose}
        />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
