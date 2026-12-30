import React, { useEffect, useRef } from 'react';

import { BotTrap } from '@/components/contact/BotTrap';
import { LockableField } from '@/components/contact/LockableField';
import PaperSection from '@/components/home/PaperSection';
import { Button } from '@/components/ui/button';
import { growingButton } from '@/components/ui/button-variants';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

import {
  NAME_LIMIT,
  NOTE_LIMIT,
  type SentRegistration,
  type SignupKind,
  useRegistration,
} from './useRegistration';

const KINDS: { value: SignupKind; title: string; line: string }[] = [
  { value: 'team', title: 'I have a partner', line: 'Sign up as a team of two.' },
  {
    value: 'solo',
    title: 'I need a partner',
    line: 'The league looks for a partner for you. You can play solo until then.',
  },
];

const KindPicker: React.FC<{ value: SignupKind; onChange: (kind: SignupKind) => void }> = ({
  value,
  onChange,
}) => (
  <fieldset className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-3 pt-1">
    <legend className="sr-only">How are you joining?</legend>
    {KINDS.map((kind) => (
      <label
        key={kind.value}
        className="flex cursor-pointer flex-col gap-2 border border-paper-ink p-3 has-checked:bg-paper-navy has-checked:text-paper-cream has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring sm:p-4 dark:border-paper-cream"
      >
        <input
          type="radio"
          name="signup-kind"
          value={kind.value}
          checked={value === kind.value}
          onChange={() => onChange(kind.value)}
          className="size-5 accent-paper-orange outline-hidden"
        />
        <span className="paper-display text-2xl sm:text-3xl">{kind.title}</span>
        <span className="text-sm">{kind.line}</span>
      </label>
    ))}
  </fieldset>
);

const NoteField: React.FC<{ value: string; onChange: (note: string) => void }> = ({
  value,
  onChange,
}) => (
  <div className="lg:col-span-2">
    <Label htmlFor="signup-note" className="paper-caps">
      Note (optional)
    </Label>
    <Textarea
      id="signup-note"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={3}
      maxLength={NOTE_LIMIT}
      placeholder="A question, or a time you can’t play"
      className="mt-1"
    />
  </div>
);

/** The sign-up form: team or solo, then only what that choice needs. */
const RegistrationForm: React.FC<{ onSent: (sent: SentRegistration) => void }> = ({ onSent }) => {
  const { values, set, errors, isSending, isSignedIn, send } = useRegistration(onSent);
  const formRef = useRef<HTMLFormElement>(null);

  // A refused send takes the player to the first field to fix. On a phone it
  // can be above the screen.
  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    // skipcq: JS-0098 -- `void` marks the promise as deliberately not awaited.
    void send();
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="flex flex-col gap-8">
      <BotTrap value={values.website} onChange={set.website} />

      <PaperSection title="How are you joining?" bleed={false} className="[&_h2]:pl-0">
        <KindPicker value={values.kind} onChange={set.kind} />
      </PaperSection>

      <PaperSection title="Your details" bleed={false} className="[&_h2]:pl-0">
        <div className="grid gap-4 pt-1 lg:grid-cols-2">
          {values.kind === 'team' && (
            <LockableField
              id="signup-team"
              label="Team name"
              value={values.team}
              onChange={set.team}
              maxLength={120}
              placeholder="Bag Boys"
              hint="Playing again? Use the same name."
              error={errors.team}
              className="lg:col-span-2"
            />
          )}
          {/* Never locked: a member's profile can hold only a username, and the
              league needs the player's real name here. */}
          <LockableField
            id="signup-name"
            label="Your name"
            value={values.name}
            onChange={set.name}
            maxLength={NAME_LIMIT}
            placeholder="Jane Doe"
            autoComplete="name"
            error={errors.name}
            className={values.kind === 'solo' ? 'lg:col-span-2' : undefined}
          />
          {values.kind === 'team' && (
            <LockableField
              id="signup-partner"
              label="Partner’s name (optional)"
              value={values.partner}
              onChange={set.partner}
              maxLength={NAME_LIMIT}
              placeholder="Sam Smith"
            />
          )}
          <LockableField
            id="signup-contact"
            label="Email or phone"
            value={values.contact}
            onChange={set.contact}
            maxLength={255}
            placeholder="you@example.com"
            autoComplete="email"
            hint="The league replies here."
            error={errors.contact}
            className="lg:col-span-2"
          />
          <NoteField value={values.note} onChange={set.note} />
        </div>
      </PaperSection>

      <div>
        <Button
          type="submit"
          size="lg"
          disabled={isSending}
          className={cn(growingButton, 'paper-cta min-h-14 w-full py-2 sm:w-auto sm:px-8')}
        >
          {isSending ? 'Sending…' : 'Send registration request'}
        </Button>
        <p className="mt-3 text-sm text-muted-foreground">
          You don’t pay on this page.
          {isSignedIn && ' You are signed in, so your request is marked verified.'}
        </p>
      </div>
    </form>
  );
};

export default RegistrationForm;
