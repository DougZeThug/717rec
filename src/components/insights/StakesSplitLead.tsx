import React from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/utils';
import { compareMatchesHref } from '@/utils/compareLinks';
import { formatLeagueDate } from '@/utils/dateline';
import type { StakesSplit } from '@/utils/history/stakesSplit';
import { leagueNightKey, leagueTodayKey } from '@/utils/leagueNight';

type Side = StakesSplit['regularLeader'];

const countTies = (ties: number): string => `${ties} ${ties === 1 ? 'tie' : 'ties'}`;

/** One part of the series: who won how many, as a bar cut in two. A tie is no one's bar. */
const PartBar: React.FC<{
  label: string;
  first: [Side, number];
  second: [Side, number];
  ties: number;
}> = ({ label, first: [first, firstWins], second: [second, secondWins], ties }) => (
  <div>
    <p className="sr-only">
      {label}: {first.team.teamName} {firstWins}, {second.team.teamName} {secondWins}
      {ties > 0 && `, ${countTies(ties)}`}.
    </p>
    <div aria-hidden="true">
      <p className="paper-mono text-xs">
        {label}
        {ties > 0 && ` · ${countTies(ties)}`}
      </p>
      <div
        className="paper-display mt-1 grid gap-0.5 text-[20px] tabular-nums"
        // minmax: the number always fits, also for a single win.
        style={{
          gridTemplateColumns: `minmax(1.5em, ${firstWins}fr) minmax(1.5em, ${secondWins}fr)`,
        }}
      >
        {/* No wins, no bar: a filled end would read as one win. */}
        <span className={cn('px-2 py-1', firstWins > 0 && 'bg-paper-cream text-paper-ink')}>
          {firstWins}
        </span>
        <span
          className={cn(
            'px-2 py-1 text-right',
            secondWins > 0 && 'paper-ink bg-paper-orange text-paper-ink'
          )}
        >
          {secondWins}
        </span>
      </div>
    </div>
  </div>
);

/** Where the story comes from. An older one says so, with its date. */
const kickerOf = (meeting: StakesSplit['meeting']): string => {
  if (meeting.kind === 'week') return `Week ${meeting.week} · Head to head, all seasons`;
  if (meeting.kind === 'playoffs') return 'These playoffs · Head to head, all seasons';
  const { playoffSeason, date } = meeting.lastMet ?? {};
  // Already over tonight: newer than the newest finished week, so no archive.
  if (leagueNightKey(date) === leagueTodayKey()) return 'Tonight · Head to head, all seasons';
  // A playoff match has no stored day: name its season.
  const lastMet = playoffSeason ? `${playoffSeason} playoffs` : date && formatLeagueDate(date);
  return ['From the archive', lastMet && `Last met ${lastMet}`].filter(Boolean).join(' · ');
};

/**
 * The lead of Insights while a season runs: one series that the regular season
 * and the playoffs tell differently, and one link to its matches.
 */
const StakesSplitLead: React.FC<{ split: StakesSplit }> = ({ split }) => {
  const { regularLeader: first, playoffLeader: second, meetings, ties, headline, meeting } = split;
  return (
    <section
      aria-labelledby="insights-lead"
      className="paper-ink bg-paper-navy p-[min(1rem,5vw)] text-paper-cream md:p-8 lg:grid lg:grid-cols-2 lg:gap-x-12"
    >
      <p className="paper-mono text-xs lg:col-span-2">{kickerOf(meeting)}</p>
      <h2
        id="insights-lead"
        className="paper-display mt-3 text-balance text-[min(9vw,36px)] [overflow-wrap:anywhere] md:text-[52px]"
      >
        {headline}
      </h2>
      <div className="mt-6 space-y-3 lg:mt-3">
        <p
          aria-hidden="true"
          className="flex justify-between gap-4 text-sm font-semibold leading-tight [overflow-wrap:anywhere]"
        >
          <span className="min-w-0">{first.team.teamName}</span>
          <span className="min-w-0 text-right">{second.team.teamName}</span>
        </p>
        <PartBar
          label="Regular season"
          first={[first, first.regular]}
          second={[second, second.regular]}
          ties={ties.regular}
        />
        <PartBar
          label="Playoffs"
          first={[first, first.playoffs]}
          second={[second, second.playoffs]}
          ties={ties.playoffs}
        />
      </div>
      <Link
        // Straight to the matches it counts, in one tap.
        to={compareMatchesHref(first.team.teamId, second.team.teamId)}
        className={cn(
          'paper-mono mt-4 inline-flex min-h-11 items-center gap-2 text-xs underline underline-offset-4',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper-cream lg:col-span-2 lg:justify-self-start'
        )}
      >
        See the {meetings} matches
        <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
};

export default StakesSplitLead;
