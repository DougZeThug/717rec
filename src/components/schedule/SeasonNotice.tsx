import React from 'react';
import { Link } from 'react-router';

import { formatSpokenDay } from '@/utils/dateline';
import type { SeasonPhase } from '@/utils/schedule/nightOutlook';

interface SeasonNoticeProps {
  phase: SeasonPhase;
  /** The first day of the next season, 'yyyy-MM-dd'. Null: nobody has set it. */
  nextStart: string | null;
  /** No matches, and no known night after today. */
  nothingAhead: boolean;
  /** Its level in the page's headings. Default h3. */
  as?: 'h2' | 'h3';
}

interface Notice {
  title: string;
  text?: string;
  link: { to: string; label: string };
}

const noticeFor = ({ phase, nextStart, nothingAhead }: SeasonNoticeProps): Notice | null => {
  if (phase === 'playoffs') {
    return {
      title: 'Playoffs are on',
      text: 'The regular season is over. Playoff match-ups and results are on the Playoffs page.',
      link: { to: '/playoffs', label: 'Go to Playoffs' },
    };
  }
  if (phase !== 'between' || !nothingAhead) return null;
  return {
    title: 'Between seasons',
    text: nextStart ? `The next season starts ${formatSpokenDay(nextStart)}.` : undefined,
    link: { to: '/history', label: 'See past seasons' },
  };
};

/**
 * Says why the Schedule (or the Standings) holds no matches: they are in the playoffs, or no
 * season runs. Draws nothing in a season, or when the page does not know.
 */
const SeasonNotice: React.FC<SeasonNoticeProps> = ({ as: Heading = 'h3', ...props }) => {
  const notice = noticeFor(props);
  if (!notice) return null;
  return (
    <div className="paper-note mb-4 border-b border-border pt-3">
      <Heading className="text-base text-foreground">{notice.title}</Heading>
      {notice.text && <p className="mt-1 text-sm text-foreground">{notice.text}</p>}
      <Link
        to={notice.link.to}
        className="inline-flex min-h-11 items-center text-sm font-semibold text-foreground underline underline-offset-4"
      >
        {notice.link.label}
      </Link>
    </div>
  );
};

export default SeasonNotice;
