import { format, parseISO } from 'date-fns';
import React from 'react';
import { Link } from 'react-router';

import { SpokenDate } from '@/components/ui/spoken-date';
import { useCanScoreMatch } from '@/hooks/live-scoring/useCanScoreMatch';
import { getMatchDateKey } from '@/hooks/useMyNextMatch';
import { cn } from '@/lib/utils';
import { formatSpokenDay } from '@/utils/dateline';
import { leagueNightKey } from '@/utils/leagueNight';

import { matchDateParts, SHORT_DAY_PATTERN } from './matchRowStyles';
import { MatchWithOpponent, TeamInfo } from './myMatchesTypes';
import { MatchRow } from './MyMatchRow';
import PaperSection from './PaperSection';

interface MyMatchesSectionProps {
  matches: MatchWithOpponent[];
  myTeam: TeamInfo;
  isPreviousMatches: boolean;
  /** Unscored matches 16+ hours old that are not in `matches`. */
  overdueMatches?: MatchWithOpponent[];
}

/**
 * The label-row night: "Tonight · Thu 12.17", "Thu 12.17", or "Last played ·
 * 12.10" for the last-night fallback. The rows of a card are one league night
 * (America/New_York, see pickMyMatchNight), so the night and "tonight" are both
 * read in league time.
 */
const NightLabel = ({ date, isPrevious }: { date: string | undefined; isPrevious: boolean }) => {
  const nightKey = leagueNightKey(date);
  if (!nightKey) return <>Date TBD</>;

  const night = parseISO(nightKey);
  const spoken = formatSpokenDay(nightKey);
  if (isPrevious) {
    return (
      <>
        Last played · <SpokenDate printed={format(night, 'MM.dd')} spoken={spoken} />
      </>
    );
  }
  const isTonight = nightKey === leagueNightKey(new Date().toISOString());
  return (
    <>
      {isTonight && 'Tonight · '}
      <SpokenDate printed={format(night, SHORT_DAY_PATTERN)} spoken={spoken} />
    </>
  );
};

// One past match still waiting for a score, with a link to score it live.
// Shown only to someone who may score it.
const ScoreOwedLine = ({
  matchInfo,
  myTeam,
}: {
  matchInfo: MatchWithOpponent;
  myTeam: TeamInfo;
}) => {
  const { match, opponent } = matchInfo;
  const { canScore } = useCanScoreMatch({
    team1_id: match.team1Id ?? null,
    team2_id: match.team2Id ?? null,
    iscompleted: match.iscompleted,
    status: match.status,
  });
  if (!canScore) return null;

  const { shortDate, formattedDate, spokenDate } = matchDateParts(match.date);
  return (
    // A sentence with a team name: readable mixed case, not mono caps. The
    // Score link keeps the mono caps of the other controls.
    <div className="flex min-h-12 items-center justify-between gap-3 border-t border-l-4 border-t-paper-ink border-l-paper-orange pl-3 text-[13px] text-paper-ink dark:border-t-paper-cream/60 dark:text-paper-cream">
      <span>
        Score owed · <SpokenDate printed={shortDate} spoken={spokenDate} /> vs {opponent.name}
      </span>
      <Link
        to={`/matches/${match.id}/live`}
        className={cn(
          'paper-mono flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap px-3 text-xs no-underline',
          'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
          'focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
        )}
        aria-label={`Score ${myTeam.name} vs ${opponent.name}, ${spokenDate ?? formattedDate}`}
      >
        Score
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
};

const MyMatchesSection: React.FC<MyMatchesSectionProps> = ({
  matches,
  myTeam,
  isPreviousMatches,
  overdueMatches = [],
}) => {
  if (matches.length === 0 && overdueMatches.length === 0) return null;

  // The label row names the night and links to it on the schedule. A card with
  // only Score owed lines has no night of its own.
  const first = matches[0]?.match;
  const dayKey = first ? getMatchDateKey(first) : null;

  return (
    <PaperSection
      title="Your matches"
      meta={first ? <NightLabel date={first.date} isPrevious={isPreviousMatches} /> : undefined}
      action={{ to: dayKey ? `/schedule?date=${dayKey}` : '/schedule', label: 'Schedule' }}
    >
      {matches.length > 0 && (
        <div className={cn('grid grid-cols-1', matches.length > 1 && 'md:grid-cols-2')}>
          {matches.map((matchInfo) => (
            <MatchRow key={matchInfo.match.id} matchInfo={matchInfo} myTeam={myTeam} />
          ))}
        </div>
      )}

      {overdueMatches.map((matchInfo) => (
        <ScoreOwedLine key={matchInfo.match.id} matchInfo={matchInfo} myTeam={myTeam} />
      ))}
    </PaperSection>
  );
};

export default React.memo(MyMatchesSection);
