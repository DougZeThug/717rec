import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { useContactSubmit } from '@/components/contact/useContactSubmit';
import { useVerifiedIdentity } from '@/components/contact/useVerifiedIdentity';
import {
  CONTACT_TOPIC_OPTIONS,
  type ContactTopicDefinition,
  nameLimitFor,
} from '@/services/contact/contactTopics';
import { formatWithPattern } from '@/utils/formatDateSafe';
import { upcomingSeasonStart } from '@/utils/nextSeason';

export type SignupKind = 'team' | 'solo';

/** What the player sent, for the panel that replaces the form. */
export interface SentRegistration {
  /** "Solo player" for somebody with no team. */
  team: string;
  players: string;
  contact: string;
}

const TOPIC = CONTACT_TOPIC_OPTIONS.find(
  (option) => option.value === 'join_league'
) as ContactTopicDefinition;

export const NAME_LIMIT = nameLimitFor(TOPIC);
/** The league inbox takes 2,000 characters. The rest is for the line written below. */
export const NOTE_LIMIT = 1800;

/**
 * The message the league reads. The inbox needs one, and a player should not
 * have to write "I want to join" on a sign-up form, so the app writes that line
 * and the player's own words follow it.
 */
const requestMessage = (kind: SignupKind, partner: string, note: string): string => {
  const start = upcomingSeasonStart();
  const lines = [
    kind === 'solo'
      ? 'Registration request: solo player, needs a partner.'
      : 'Registration request: team of two.',
  ];
  // After the first night nobody has set the next date, so the line leaves it out.
  if (start) lines.push(`For the season that starts ${formatWithPattern(start, 'MMM d, yyyy')}.`);
  if (kind === 'team' && !partner) lines.push('Partner not named yet.');
  return lines.join(' ') + (note ? `\n\nNote: ${note}` : '');
};

/**
 * A league sign-up: the fields, and sending them.
 *
 * It uses the contact form's own rules, identity and inbox (topic "Join the
 * league"), so the admin sees the same kind of request as before.
 */
export const useRegistration = (onSent: (sent: SentRegistration) => void) => {
  const [searchParams] = useSearchParams();
  const [kind, setKind] = useState<SignupKind>(() =>
    searchParams.get('solo') === 'true' ? 'solo' : 'team'
  );
  const [partner, setPartner] = useState('');
  const [note, setNote] = useState('');
  const [website, setWebsite] = useState('');
  const { isSignedIn, name, team, contact, setName, setTeam, setContact } = useVerifiedIdentity();

  const partnerName = partner.trim();
  const sent: SentRegistration =
    kind === 'solo'
      ? { team: 'Solo player', players: name.trim(), contact: contact.trim() }
      : {
          team: team.trim(),
          players: [name.trim(), partnerName].filter(Boolean).join(' and '),
          contact: contact.trim(),
        };
  const { errors, isSending, submit } = useContactSubmit(() => onSent(sent));

  const send = () =>
    submit({
      topic: TOPIC,
      name,
      contact,
      team: sent.team,
      players: sent.players,
      message: requestMessage(kind, partnerName, note.trim()),
      website,
      signupTracking: {
        source: searchParams.get('source') === 'contact_page' ? 'contact_page' : 'join_page',
        signup_kind: kind,
      },
    });

  return {
    values: { kind, name, contact, team, partner, note, website },
    set: {
      kind: setKind,
      name: setName,
      contact: setContact,
      team: setTeam,
      partner: setPartner,
      note: setNote,
      website: setWebsite,
    },
    errors,
    isSending,
    isSignedIn,
    send,
  };
};
