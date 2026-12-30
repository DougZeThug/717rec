import React, { useState } from 'react';
import { Link } from 'react-router';

import { BLEED, INNER_RULE, RULE, Stamp } from '@/components/home/paperParts';
import PaperSection from '@/components/home/PaperSection';
import PageLayout from '@/components/layout/PageLayout';
import RegistrationForm from '@/components/registration/RegistrationForm';
import RegistrationSent from '@/components/registration/RegistrationSent';
import type { SentRegistration } from '@/components/registration/useRegistration';
import SeoHead from '@/components/seo/SeoHead';
import { cn } from '@/lib/utils';
import { formatSpokenDay } from '@/utils/dateline';
import { formatWithPattern } from '@/utils/formatDateSafe';
import { upcomingSeasonStart } from '@/utils/nextSeason';

const FACTS = [
  { label: 'When', value: 'Thursdays', detail: '6–10 PM, one-hour slots' },
  { label: 'Where', value: 'Marion Court Room', detail: '7 E Marion St, Lancaster PA 17602' },
  { label: 'Price', value: '$50', detail: 'Per team, not per player. Solo: free to start.' },
  { label: 'Team size', value: '2 players', detail: 'No partner? Sign up solo' },
];

/** Each cell draws its top and left line. */
const factCells = FACTS.map(({ label, value, detail }) => (
  <div key={label} className={cn('border-t border-l px-4 py-3', INNER_RULE)}>
    <dt className="paper-mono text-xs">{label}</dt>
    <dd className="paper-display mt-2 text-2xl leading-none">{value}</dd>
    <dd className="mt-1.5 text-sm">{detail}</dd>
  </div>
));

const Headline: React.FC<{ start: string | null }> = ({ start }) => (
  <div>
    <h1
      className="paper-display paper-misregister text-paper-cream"
      style={{ fontSize: 'min(15vw, 104px)' }}
    >
      Join the League
    </h1>
    <p className="mt-4 text-base italic md:text-xl">
      {start
        ? `Next season starts ${formatSpokenDay(start)}.`
        : 'The next start date is not set yet. Send your request now and the league will reply.'}
    </p>
  </div>
);

/** The navy print block: what the season is, before the form asks anything. */
const JoinMasthead: React.FC<{ start: string | null }> = ({ start }) => (
  <header
    className={cn('paper-ink overflow-hidden border-b bg-paper-navy text-paper-cream', RULE, BLEED)}
  >
    <div className="mx-auto max-w-5xl">
      <div className="flex items-center justify-between gap-4 px-4 pt-6 pb-5 md:pt-9 md:pb-8">
        <Headline start={start} />
        {start && (
          <Stamp
            lines={['Starts', formatWithPattern(start, 'MMM d')]}
            className="mr-1 shrink-0 border-4 px-3 pt-2 pb-1 text-[28px] md:text-[48px]"
          />
        )}
      </div>
      {/* -mx-px hides the outer cell lines on a phone. */}
      <dl
        className={cn(
          '-mx-px grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] border-r',
          INNER_RULE
        )}
      >
        {factCells}
      </dl>
    </div>
  </header>
);

const scheduleLink = (
  <Link to="/schedule" className="underline underline-offset-4">
    Schedule
  </Link>
);

/** Stays on the page before and after the send, so the answer is always there. */
const NextSteps: React.FC<{ start: string | null }> = ({ start }) => (
  <PaperSection title="What happens next" bleed={false} className="[&_h2]:pl-0">
    <ol className="flex list-decimal flex-col gap-4 pt-1 pl-5 marker:font-semibold">
      <li>
        <p className="font-semibold">Your request goes to the league.</p>
      </li>
      <li>
        <p className="font-semibold">The league replies.</p>
        <p className="text-sm">Within 24–48 hours, by the email or phone number you give.</p>
      </li>
      <li>
        <p className="font-semibold">Once your spot is confirmed, you play.</p>
        <p className="text-sm">
          {start ? `The first night is ${formatSpokenDay(start)}. ` : ''}Timeslots are posted on the{' '}
          {scheduleLink}.
        </p>
      </li>
    </ol>
    <p className="mt-4 text-sm">
      <strong>No partner?</strong> The league looks for one. You can play solo until then.
    </p>
  </PaperSection>
);

/**
 * League sign-up, start to finish: the season, team or solo, the form and what
 * happens after it. It used to end on the general contact form.
 */
const Join: React.FC = () => {
  const [sent, setSent] = useState<SentRegistration | null>(null);
  const start = upcomingSeasonStart();
  const startText = start ? ` starting ${formatWithPattern(start, 'MMM d, yyyy')}` : '';

  return (
    <>
      <SeoHead
        title="Lancaster PA Cornhole League | Join 717REC"
        description={`Register for the next 717REC cornhole league season${startText} at Marion Court Room.`}
        path="/join"
      />
      <PageLayout className="paper-plain pb-12">
        <JoinMasthead start={start} />
        <div className="mx-auto grid max-w-5xl grid-cols-1 gap-10 px-4 pt-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:pt-10">
          {sent ? (
            <RegistrationSent sent={sent} onSendAnother={() => setSent(null)} />
          ) : (
            <RegistrationForm onSent={setSent} />
          )}
          <NextSteps start={start} />
        </div>
      </PageLayout>
    </>
  );
};

export default Join;
