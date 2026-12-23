import React from 'react';

import {
  BarLink,
  BLEED,
  CreditsStrip,
  INNER_RULE,
  RULE,
  Stamp,
} from '@/components/home/paperParts';
import { cn } from '@/lib/utils';
import { formatSpokenDay } from '@/utils/dateline';
import { formatWithPattern } from '@/utils/formatDateSafe';
import type { SeasonPhase } from '@/utils/schedule/nightOutlook';

interface MastheadCopy {
  title: string;
  /** Sized so the title fills one line, from a 320px phone up. */
  fontSize: string;
  line: string;
  action: { to: string; label: string };
}

const JOIN = { to: '/join', label: 'Join the League' };
const INSIGHTS = { title: 'League Insights', fontSize: 'min(14.4vw, 184px)' };

/** What the masthead says in each phase. Only `between` is "The Offseason". */
const mastheadCopy = (phase: SeasonPhase, nextStart: string | null): MastheadCopy => {
  if (phase === 'between') {
    const start = nextStart ? `Next season starts ${formatSpokenDay(nextStart)}. ` : '';
    return {
      title: 'The Offseason',
      fontSize: 'min(15.9vw, 204px)',
      line: `${start}Live numbers come back with the first results.`,
      action: JOIN,
    };
  }
  if (phase === 'playoffs') {
    return {
      ...INSIGHTS,
      line: 'Playoffs are on. Live numbers appear after the first results.',
      action: { to: '/playoffs', label: 'See the brackets' },
    };
  }
  return { ...INSIGHTS, line: 'Live numbers appear after the first results.', action: JOIN };
};

/** The navy print block at the top of the edition, a cousin of the homepage hero. */
const EditionMasthead: React.FC<{
  phase: SeasonPhase;
  nextStart: string | null;
  seasonName: string;
}> = ({ phase, nextStart, seasonName }) => {
  const { title, fontSize, line, action } = mastheadCopy(phase, nextStart);
  const stamp = phase === 'between' && nextStart ? formatWithPattern(nextStart, 'MMM d') : null;

  return (
    <header
      className={cn(
        'paper-ink overflow-hidden border-b bg-paper-navy text-paper-cream',
        RULE,
        BLEED
      )}
    >
      <div className="mx-auto max-w-[1280px] lg:border-x lg:border-paper-ink">
        <CreditsStrip
          items={[`After ${seasonName}`, 'Marion Court', 'Lancaster, PA']}
          srText={`After ${seasonName}, at Marion Court, Lancaster, PA.`}
        />
        <h1
          className="paper-display paper-misregister mt-7 ml-2.5 whitespace-nowrap text-paper-cream md:mt-10 md:ml-[18px]"
          style={{ fontSize }}
        >
          {title}
        </h1>
        <div className="flex items-center justify-between gap-5 px-4 pt-5 pb-6 md:px-6 md:pt-7 md:pb-9">
          <p className="max-w-[34ch] text-base italic md:text-2xl">{line}</p>
          {stamp && (
            <Stamp
              lines={['Back', stamp]}
              className="mr-1 shrink-0 border-4 px-3 pt-2 pb-1 text-[28px] md:mr-8 md:border-[5px] md:px-5 md:text-[56px]"
            />
          )}
        </div>
        <div className="grid grid-cols-2 border-t border-paper-ink">
          <BarLink {...action} orange className="h-14 px-4 md:h-16 md:px-6" />
          <BarLink
            to="/history"
            label="All past seasons"
            className={cn('h-14 border-l px-4 md:h-16 md:px-6', INNER_RULE)}
          />
        </div>
      </div>
    </header>
  );
};

export default EditionMasthead;
