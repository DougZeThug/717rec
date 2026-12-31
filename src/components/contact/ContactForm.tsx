import { Send } from 'lucide-react';
import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { Button } from '@/components/ui/button';
import { growingButton } from '@/components/ui/button-variants';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  CONTACT_TOPIC_OPTIONS,
  type ContactTopic,
  DEFAULT_CONTACT_TOPIC,
  findContactTopic,
  messageLimitFor,
  nameLimitFor,
} from '@/services/contact/contactTopics';

import { BotTrap } from './BotTrap';
import { ContactTopicField } from './ContactTopicField';
import { LockableField } from './LockableField';
import { useContactSubmit } from './useContactSubmit';
import { useVerifiedIdentity } from './useVerifiedIdentity';

interface ContactFormProps {
  onSent: () => void;
}

export const ContactForm: React.FC<ContactFormProps> = ({ onSent }) => {
  const [searchParams] = useSearchParams();

  const [initialTopic] = useState<ContactTopic>(
    () => findContactTopic(searchParams.get('type'))?.value ?? DEFAULT_CONTACT_TOPIC
  );

  const [topicValue, setTopicValue] = useState<ContactTopic>(initialTopic);
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');

  const topic = findContactTopic(topicValue) ?? CONTACT_TOPIC_OPTIONS[0];
  const { isSignedIn, name, team, contact, setName, setTeam, setContact, nameLocked, teamLocked } =
    useVerifiedIdentity();
  const { errors, isSending, submit } = useContactSubmit(onSent);

  const isAnsweredByEmail = topic.channel === 'support';
  const isJoining = topic.value === 'join_league';
  const showTeam = Boolean(team) || !isAnsweredByEmail;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await submit({ topic, name, contact, team, players: '', message, website });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      <BotTrap value={website} onChange={setWebsite} />

      <div className="grid gap-4 md:grid-cols-2">
        <ContactTopicField topic={topic} onChange={setTopicValue} />

        {/* Sign-up has a page of its own, with the season's details. The topic stays
            in the list, because people look for it here. */}
        {isJoining ? (
          <div className="flex flex-col items-start gap-4 md:col-span-2">
            <p>Sign-up has its own page: season details, team or solo, and what happens next.</p>
            <Button asChild>
              <Link to="/join?source=contact_page">Go to sign-up</Link>
            </Button>
          </div>
        ) : (
          <>
            <LockableField
              id="contact-name"
              label="Name"
              value={name}
              onChange={setName}
              locked={nameLocked}
              maxLength={nameLimitFor(topic)}
              placeholder="Jane Doe"
              error={errors.name}
            />

            <LockableField
              id="contact-contact"
              label={isAnsweredByEmail ? 'Email' : 'Contact (email or phone)'}
              value={contact}
              onChange={setContact}
              maxLength={255}
              placeholder={
                isAnsweredByEmail ? 'you@example.com' : 'you@example.com or 717-555-1234'
              }
              error={errors.contact}
            />

            {showTeam && (
              <LockableField
                id="contact-team"
                label="Team name"
                value={team}
                onChange={setTeam}
                locked={teamLocked}
                maxLength={120}
                placeholder="Your team (optional)"
                error={errors.team}
              />
            )}

            <div className="md:col-span-2">
              <Label htmlFor="contact-message" className="paper-caps">
                Message
              </Label>
              <Textarea
                id="contact-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={5}
                maxLength={messageLimitFor(topic)}
                placeholder="What can we help with?"
                aria-invalid={errors.message ? true : undefined}
                aria-describedby={errors.message ? 'contact-message-error' : undefined}
                className="mt-1"
              />
              {errors.message && (
                <p id="contact-message-error" className="mt-1 text-sm text-destructive-text">
                  {errors.message}
                </p>
              )}
            </div>
          </>
        )}
      </div>

      {!isJoining && (
        // On the left: a failed send opens its message at the bottom right of a
        // desktop screen, where it covered this button and blocked the next try.
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={isSending} className={cn(growingButton, 'gap-2')}>
            <Send className="size-4" />
            {isSending ? 'Sending…' : 'Send message'}
          </Button>
          {isSignedIn && (
            <span className="text-xs text-muted-foreground">
              Signed in — your message is marked verified.
            </span>
          )}
        </div>
      )}
    </form>
  );
};
