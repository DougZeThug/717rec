import { Check, Loader2, UserPlus } from 'lucide-react';
import React, { useState } from 'react';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useBlindDrawSettings } from '@/hooks/useBlindDrawSettings';
import { useAddBlindDrawSignup } from '@/hooks/useBlindDrawSignups';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { useToast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';

const signupSchema = z.object({
  firstName: z.string().trim().min(1, 'Name required').max(30, 'Too long'),
  lastInitial: z
    .string()
    .trim()
    .length(1, 'Single letter')
    .regex(/^[A-Za-z]$/, 'Letter only'),
});

interface BlindDrawSignupFormProps {
  eventDate: string; // YYYY-MM-DD format
}

interface SignupNameFieldsProps {
  /** Quiet paper look (square cream fields with ink text). Off in the winter theme. */
  paper: boolean;
  firstName: string;
  lastInitial: string;
  errors: { firstName?: string; lastInitial?: string };
  onFirstNameChange: (value: string) => void;
  onLastInitialChange: (value: string) => void;
}

// Winter keeps the old translucent fields.
const WINTER_INPUT = 'bg-white/10 border-white/30 text-white placeholder:text-white/50';
const PAPER_INPUT =
  'rounded-none border-paper-ink bg-paper-cream text-paper-ink placeholder:text-paper-ink/60';

const SignupNameFields: React.FC<SignupNameFieldsProps> = ({
  paper,
  firstName,
  lastInitial,
  errors,
  onFirstNameChange,
  onLastInitialChange,
}) => (
  <div className="flex gap-2">
    <div className="flex-1">
      <Input
        type="text"
        placeholder="First Name"
        aria-label="First name"
        aria-invalid={errors.firstName ? true : undefined}
        aria-describedby={errors.firstName ? 'blind-draw-first-name-error' : undefined}
        value={firstName}
        onChange={(e) => onFirstNameChange(e.target.value)}
        autoComplete="given-name"
        className={cn(paper ? PAPER_INPUT : WINTER_INPUT, 'h-11 text-base')}
        maxLength={30}
      />
      {errors.firstName && (
        <span
          id="blind-draw-first-name-error"
          className={cn('text-xs mt-0.5 block', paper ? 'text-paper-cream' : 'text-red-300')}
        >
          {errors.firstName}
        </span>
      )}
    </div>

    <div className="w-14">
      <Input
        type="text"
        placeholder="L.I."
        aria-label="Last initial"
        aria-invalid={errors.lastInitial ? true : undefined}
        aria-describedby={errors.lastInitial ? 'blind-draw-last-initial-error' : undefined}
        value={lastInitial}
        onChange={(e) => onLastInitialChange(e.target.value.slice(0, 1).toUpperCase())}
        className={cn(paper ? PAPER_INPUT : WINTER_INPUT, 'h-11 text-base text-center')}
        maxLength={1}
      />
      {errors.lastInitial && (
        <span
          id="blind-draw-last-initial-error"
          className={cn('text-xs mt-0.5 block', paper ? 'text-paper-cream' : 'text-red-300')}
        >
          {errors.lastInitial}
        </span>
      )}
    </div>
  </div>
);

/**
 * Quiet paper confirmation: a raffle-ticket stub. The number is the sign-up
 * order for the night; with no number, the stub shows the message alone.
 */
const PaperTicket: React.FC<{ message: string; ticketNumber: number | null }> = ({
  message,
  ticketNumber,
}) => (
  <div className="border-t border-paper-cream/40 py-4">
    <div className="paper-ticket flex items-stretch bg-paper-cream text-paper-ink">
      {ticketNumber !== null && (
        <div className="paper-mono flex shrink-0 flex-col justify-center border-r border-dashed border-paper-ink px-3 py-2 text-center">
          <span className="text-xs leading-none">Ticket No.</span>
          <span className="paper-num text-3xl leading-none tabular-nums">
            {String(ticketNumber).padStart(3, '0')}
          </span>
        </div>
      )}
      <div className="flex min-w-0 items-center gap-2 px-3 py-3">
        <Check className="size-5 shrink-0" aria-hidden />
        <span className="font-semibold">{message}</span>
      </div>
    </div>
  </div>
);

const BlindDrawSignupForm: React.FC<BlindDrawSignupFormProps> = ({ eventDate }) => {
  const [firstName, setFirstName] = useState('');
  const [lastInitial, setLastInitial] = useState('');
  const [errors, setErrors] = useState<{ firstName?: string; lastInitial?: string }>({});
  const [isSignedUp, setIsSignedUp] = useState(false);
  const [ticketNumber, setTicketNumber] = useState<number | null>(null);

  const addSignup = useAddBlindDrawSignup();
  const { data: settings } = useBlindDrawSettings();
  const { toast } = useToast();
  const paper = !useSeasonalThemeBase().isWinterTheme;

  const confirmationMessage =
    settings?.signup_confirmation_message || "You're in. See you Thursday.";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const result = signupSchema.safeParse({ firstName, lastInitial });
    if (!result.success) {
      const fieldErrors: { firstName?: string; lastInitial?: string } = {};
      result.error.issues.forEach((err) => {
        if (err.path[0] === 'firstName') fieldErrors.firstName = err.message;
        if (err.path[0] === 'lastInitial') fieldErrors.lastInitial = err.message;
      });
      setErrors(fieldErrors);
      return;
    }

    try {
      const ticket = await addSignup.mutateAsync({
        eventDate,
        firstName: result.data.firstName,
        lastInitial: result.data.lastInitial,
      });
      setTicketNumber(typeof ticket === 'number' ? ticket : null);
      setIsSignedUp(true);
      setFirstName('');
      setLastInitial('');
      toast({
        title: "You're signed up",
        variant: 'success',
        description: confirmationMessage,
      });
    } catch (_error) {
      // Error handled by mutation
    }
  };

  if (isSignedUp && paper) {
    return <PaperTicket message={confirmationMessage} ticketNumber={ticketNumber} />;
  }

  // Winter keeps the old confirmation.
  if (isSignedUp) {
    return (
      <div className="p-4 bg-white/10 backdrop-blur-xs rounded-xl">
        <div className="flex items-center justify-center gap-2 text-white">
          <div className="bg-green-500/30 rounded-full p-1">
            <Check className="size-5 text-green-300" />
          </div>
          <span className="font-semibold">{confirmationMessage}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        paper
          ? 'border-t border-paper-cream/40 py-3'
          : 'p-3 bg-white/10 backdrop-blur-xs rounded-xl'
      )}
    >
      <div className="flex items-center gap-2 mb-2">
        <UserPlus className="size-4 text-white" aria-hidden />
        <span className={cn('text-white text-sm', paper ? 'paper-mono' : 'font-semibold')}>
          Sign Up
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2">
        <SignupNameFields
          paper={paper}
          firstName={firstName}
          lastInitial={lastInitial}
          errors={errors}
          onFirstNameChange={setFirstName}
          onLastInitialChange={setLastInitial}
        />

        <Button
          type="submit"
          disabled={addSignup.isPending}
          className={cn(
            'w-full bg-none h-11 text-base',
            paper
              ? // Quiet paper: a square ink bar with cream mono text.
                'paper-mono rounded-none border border-paper-ink bg-paper-ink text-paper-cream hover:bg-paper-ink/90'
              : 'bg-white/10 hover:bg-white/15 text-white border border-white/30'
          )}
        >
          {addSignup.isPending ? <Loader2 className="size-4 animate-spin" /> : 'Sign Up'}
        </Button>
      </form>
    </div>
  );
};

export default BlindDrawSignupForm;
