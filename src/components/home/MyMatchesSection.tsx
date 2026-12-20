import { format, parseISO } from 'date-fns';
import React, { useMemo } from 'react';
import { Link } from 'react-router';

import { SpokenDate } from '@/components/ui/spoken-date';
import { useCanScoreMatch } from '@/hooks/live-scoring/useCanScoreMatch';
import { useBatchHeadToHead } from '@/hooks/useBatchHeadToHead';
import { getMatchDateKey } from '@/hooks/useMyNextMatch';
import { cn } from '@/lib/utils';
import { formatSpokenDay } from '@/utils/dateline';
import { leagueNightKey } from '@/utils/leagueNight';
import { formatNightRecord, readNightRecord } from '@/utils/matchResult';
import { isMatchCompleted } from '@/utils/matchStatus';
import { formatSeriesLine, type SeriesLine } from '@/utils/teamDetailsUtils/seriesLine';
import { toTeamSlug } from '@/utils/teamSlug';

import { matchDateParts, SHORT_DAY_PATTERN } from './matchRowStyles';
import { MatchWithOpponent, TeamInfo } from './myMatchesTypes';
import { MatchRow } from './MyMatchRow';
import PaperSection from './PaperSection';

interface MyMatchesSectionProps {
  matches: MatchWithOpponent[];
  myTeam: TeamInfo;
  isPreviousMatches: boolean;
  /** `matches` is a finished night held for its results window: print its record. */
  isFinishedNight?: boolean;
  /** The next night to play, while a finished night is held. */
  nextMatches?: MatchWithOpponent[];
  /** Unscored matches 16+ hours old that are not in `matches`. */
  overdueMatches?: MatchWithOpponent[];
}

/** The day of a league night: "Thu 12.17", "Tonight · Thu 12.17" or "Date TBD". */
const NightDay = ({ date }: { date: string | undefined }) => {
  const nightKey = leagueNightKey(date);
  if (!nightKey) return 'Date TBD';
  const isTonight = nightKey === leagueNightKey(new Date().toISOString());
  return (
    <>
      {isTonight && 'Tonight · '}
      <SpokenDate
        printed={format(parseISO(nightKey), SHORT_DAY_PATTERN)}
        spoken={formatSpokenDay(nightKey)}
      />
    </>
  );
};

/**
 * The label-row night: "Tonight · Thu 12.17", "Thu 12.17", or "Last played ·
 * 12.10" for the last-night fallback. A finished night held for its results
 * reads "Thu 12.17 · 1-1": the day, then the night's record (wins-losses, ties
 * last when there are any). The rows of a card are one league night
 * (America/New_York, see pickMyMatchNight), so the night and "tonight" are both
 * read in league time.
 */
const NightLabel = ({
  matches,
  myTeam,
  isPrevious,
  isFinished,
}: {
  matches: MatchWithOpponent[];
  myTeam: TeamInfo;
  isPrevious: boolean;
  isFinished: boolean;
}) => {
  const date = matches[0]?.match.date;
  const nightKey = leagueNightKey(date);
  if (!nightKey) return <>Date TBD</>;

  const night = parseISO(nightKey);
  const spoken = formatSpokenDay(nightKey);
  if (isFinished) {
    const record = formatNightRecord(
      readNightRecord(
        matches.map(({ match }) => match),
        myTeam.id
      )
    );
    return (
      <>
        <SpokenDate printed={format(night, SHORT_DAY_PATTERN)} spoken={spoken} /> ·{' '}
        <span aria-hidden="true">{record.printed}</span>
        <span className="sr-only">night record {record.spoken}</span>
      </>
    );
  }
  if (isPrevious) {
    return (
      <>
        Last played · <SpokenDate printed={format(night, 'MM.dd')} spoken={spoken} />
      </>
    );
  }
  return <NightDay date={date} />;
};

// While a finished night is held, one line points at the next night to play.
const NextNightLine = ({ next }: { next: MatchWithOpponent[] }) => {
  const first = next[0]?.match;
  if (!first) return null;
  const dayKey = getMatchDateKey(first);
  return (
    <Link
      to={dayKey ? `/schedule?date=${dayKey}` : '/schedule'}
      className={cn(
        'paper-mono flex min-h-11 items-center justify-between gap-3 border-t border-paper-ink px-3 text-xs text-paper-ink no-underline dark:border-paper-cream/60 dark:text-paper-cream',
        'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
        'focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
      )}
    >
      <span>
        Next · <NightDay date={first.date} />
      </span>
      <span aria-hidden="true">→</span>
    </Link>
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

/**
 * Off-season (no active season): the Your matches slot is one quiet line to the
 * team's career on its page, instead of an empty block. `#career` opens that
 * section (TeamDetails reads the hash once, at arrival). The text names neither
 * the team nor the off-season: the member masthead above already shows both.
 */
export const OffSeasonCareerLine: React.FC<{ team: TeamInfo }> = ({ team }) => (
  <Link
    to={`/teams/${toTeamSlug(team.name)}#career`}
    className={cn(
      'paper-mono -mx-5 flex min-h-11 items-center justify-between gap-3 border-t-2 border-paper-ink px-3 py-2 text-xs text-paper-ink no-underline sm:-mx-7 md:mx-0 dark:border-paper-cream dark:text-paper-cream',
      'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
      'focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
    )}
  >
    <span className="min-w-0 break-words">Career record</span>
    <span aria-hidden="true">→</span>
  </Link>
);

/**
 * The series line of each match still to play on this card, keyed by match id.
 * One batched head-to-head read for the whole card (cached; it never runs per
 * row), started with the rows and never awaited by them. A past night, a held
 * finished night and a final row get no line. On a failed or slow read the
 * rows simply have none.
 */
const useSeriesLines = (
  matches: MatchWithOpponent[],
  myTeam: TeamInfo,
  showSeries: boolean
): Map<string, SeriesLine | null> => {
  const upcoming = useMemo(
    () => (showSeries ? matches.filter(({ match }) => !isMatchCompleted(match)) : []),
    [matches, showSeries]
  );
  const pairs = useMemo(
    () => upcoming.map(({ opponent }) => ({ team1Id: myTeam.id, team2Id: opponent.id })),
    [upcoming, myTeam.id]
  );
  const { getHeadToHead } = useBatchHeadToHead(pairs, pairs.length > 0);

  return useMemo(() => {
    const lines = new Map<string, SeriesLine | null>();
    for (const { match, opponent } of upcoming) {
      const h2h = getHeadToHead(myTeam.id, opponent.id);
      lines.set(
        match.id,
        formatSeriesLine(h2h && { myWins: h2h.team1Wins, theirWins: h2h.team2Wins })
      );
    }
    return lines;
  }, [upcoming, getHeadToHead, myTeam.id]);
};

const MyMatchesSection: React.FC<MyMatchesSectionProps> = ({
  matches,
  myTeam,
  isPreviousMatches,
  isFinishedNight = false,
  nextMatches = [],
  overdueMatches = [],
}) => {
  // Before the early return: a hook runs on every render.
  const seriesLines = useSeriesLines(matches, myTeam, !isPreviousMatches && !isFinishedNight);

  if (matches.length === 0 && overdueMatches.length === 0) return null;
  const hasSeriesLine = [...seriesLines.values()].some(Boolean);

  // The label row names the night and links to it on the schedule. A card with
  // only Score owed lines has no night of its own.
  const first = matches[0]?.match;
  const dayKey = first ? getMatchDateKey(first) : null;

  return (
    <PaperSection
      title="Your matches"
      meta={
        first ? (
          <NightLabel
            matches={matches}
            myTeam={myTeam}
            isPrevious={isPreviousMatches}
            isFinished={isFinishedNight}
          />
        ) : undefined
      }
      action={{ to: dayKey ? `/schedule?date=${dayKey}` : '/schedule', label: 'Schedule' }}
    >
      {matches.length > 0 && (
        <div className={cn('grid grid-cols-1', matches.length > 1 && 'md:grid-cols-2')}>
          {matches.map((matchInfo) => (
            <MatchRow
              key={matchInfo.match.id}
              matchInfo={matchInfo}
              myTeam={myTeam}
              seriesLine={seriesLines.get(matchInfo.match.id) ?? null}
            />
          ))}
        </div>
      )}

      {/* Said once for the whole list, not on each ticket. */}
      {hasSeriesLine && (
        <p className="px-3 py-2 text-[11px] leading-tight text-muted-foreground">
          Series counts decided matches only; ties are left out.
        </p>
      )}

      {isFinishedNight && <NextNightLine next={nextMatches} />}

      {overdueMatches.map((matchInfo) => (
        <ScoreOwedLine key={matchInfo.match.id} matchInfo={matchInfo} myTeam={myTeam} />
      ))}
    </PaperSection>
  );
};

export default React.memo(MyMatchesSection);
