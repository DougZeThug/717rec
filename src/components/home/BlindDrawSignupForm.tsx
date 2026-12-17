import { Check, Loader2, UserPlus } from 'lucide-react';
import React, { useState } from 'react';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useBlindDrawSettings } from '@/hooks/useBlindDrawSettings';
import { useAddBlindDrawSignup } from '@/hooks/useBlindDrawSignups';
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
  firstName: string;
  lastInitial: string;
  errors: { firstName?: string; lastInitial?: string };
  onFirstNameChange: (value: string) => void;
  onLastInitialChange: (value: string) => void;
}

// Quiet paper look: square cream fields with ink text.
const PAPER_INPUT =
  'rounded-none border-paper-ink bg-paper-cream text-paper-ink placeholder:text-paper-ink/60';

// A tiny mono caps label above each field, like the hero's credits strip. A
// placeholder alone ("L.I.") vanished as soon as you typed, and did not say
// what it meant.
const FIELD_LABEL =
  'paper-mono mb-1 block whitespace-nowrap text-[10px] leading-tight text-paper-cream';

const SignupNameFields: React.FC<SignupNameFieldsProps> = ({
  firstName,
  lastInitial,
  errors,
  onFirstNameChange,
  onLastInitialChange,
}) => (
  <div className="flex gap-2">
    <div className="min-w-0 flex-1">
      <label htmlFor="blind-draw-first-name" className={FIELD_LABEL}>
        First name
      </label>
      <Input
        id="blind-draw-first-name"
        type="text"
        aria-invalid={errors.firstName ? true : undefined}
        aria-describedby={errors.firstName ? 'blind-draw-first-name-error' : undefined}
        value={firstName}
        onChange={(e) => onFirstNameChange(e.target.value)}
        autoComplete="given-name"
        className={cn(PAPER_INPUT, 'h-11 text-base')}
        maxLength={30}
      />
      {errors.firstName && (
        <span id="blind-draw-first-name-error" className="text-xs mt-0.5 block text-paper-cream">
          {errors.firstName}
        </span>
      )}
    </div>

    {/* w-min: as wide as its label, so "Last initial" stays on one line at
        320px; the field takes the same width (never under the old 56px). */}
    <div className="w-min min-w-14 shrink-0">
      <label htmlFor="blind-draw-last-initial" className={FIELD_LABEL}>
        Last initial
      </label>
      <Input
        id="blind-draw-last-initial"
        type="text"
        aria-invalid={errors.lastInitial ? true : undefined}
        aria-describedby={errors.lastInitial ? 'blind-draw-last-initial-error' : undefined}
        value={lastInitial}
        onChange={(e) => onLastInitialChange(e.target.value.slice(0, 1).toUpperCase())}
        className={cn(PAPER_INPUT, 'h-11 text-base text-center')}
        maxLength={1}
      />
      {errors.lastInitial && (
        <span id="blind-draw-last-initial-error" className="text-xs mt-0.5 block text-paper-cream">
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

  if (isSignedUp) {
    return <PaperTicket message={confirmationMessage} ticketNumber={ticketNumber} />;
  }

  return (
    <div className="border-t border-paper-cream/40 py-3">
      <div className="flex items-center gap-2 mb-2">
        <UserPlus className="size-4 text-white" aria-hidden />
        <span className="text-white text-sm paper-mono">Sign Up</span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2">
        <SignupNameFields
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
            // Quiet paper: a square ink bar with cream mono text.
            'paper-mono rounded-none border border-paper-ink bg-paper-ink text-paper-cream hover:bg-paper-ink/90'
          )}
        >
          {addSignup.isPending ? <Loader2 className="size-4 animate-spin" /> : 'Sign Up'}
        </Button>
      </form>
    </div>
  );
};

export default BlindDrawSignupForm;
