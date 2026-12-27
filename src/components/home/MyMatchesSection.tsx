import { format, parseISO } from 'date-fns';
import React from 'react';
import { Link } from 'react-router';

import { LiveCheckNotice } from '@/components/live-scoring/LiveCheckNotice';
import { SpokenDate } from '@/components/ui/spoken-date';
import { useCanScoreMatch } from '@/hooks/live-scoring/useCanScoreMatch';
import { useLiveProgressCheck } from '@/hooks/live-scoring/useLiveProgress';
import { useLiveScoredMatchIds } from '@/hooks/live-scoring/useLiveScoredMatchIds';
import { getMatchDateKey } from '@/hooks/useMyNextMatch';
import type { PendingMatch } from '@/hooks/usePendingScoresMatches';
import { useReportsInReview } from '@/hooks/useReportsInReview';
import { cn } from '@/lib/utils';
import { formatSpokenDay } from '@/utils/dateline';
import { hasNightCome, leagueNightKey } from '@/utils/leagueNight';
import {
  AWAITING_CONFIRMATION,
  formatGameWins,
  type LiveProgress,
} from '@/utils/liveScoring/liveProgress';
import { formatNightRecord, readNightRecord } from '@/utils/matchResult';
import { isMatchCompleted, isMatchOpenForScoring } from '@/utils/matchStatus';
import { toTeamSlug } from '@/utils/teamSlug';
import { pickTicketFocus } from '@/utils/ticketFocus';

import { matchDateParts, SHORT_DAY_PATTERN } from './matchRowStyles';
import { MatchWithOpponent, TeamInfo } from './myMatchesTypes';
import { MatchRow } from './MyMatchRow';
import PaperSection from './PaperSection';
import { ReportScoreButton } from './ReportScoreButton';
import { useSeriesLines } from './useSeriesLines';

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

/** The match as the score report form reads it. */
const toReportMatch = ({ match, opponent }: MatchWithOpponent, myTeam: TeamInfo): PendingMatch => {
  const [team1, team2] = match.team1Id === myTeam.id ? [myTeam, opponent] : [opponent, myTeam];
  return {
    id: match.id,
    team1_id: team1.id,
    team2_id: team2.id,
    team1_name: team1.name,
    team2_name: team2.name,
    team1_logo: team1.logoUrl,
    team2_logo: team2.logoUrl,
    date: match.date ?? '',
    location: match.location,
  };
};

// One past match still waiting for a score: the report form for a final score,
// and a link to live scoring. A match that live scoring already decided is not
// owed: it waits for an admin, so it offers its games and no report. Shown only
// to someone who may score it.
const ScoreOwedLine = ({
  matchInfo,
  myTeam,
  liveProgress,
  unchecked,
}: {
  matchInfo: MatchWithOpponent;
  myTeam: TeamInfo;
  liveProgress?: LiveProgress;
  /** Live scoring gave no answer, so the match may be decided: ask for no report. */
  unchecked: boolean;
}) => {
  const { match, opponent } = matchInfo;
  const { canScore } = useCanScoreMatch({
    team1_id: match.team1Id ?? null,
    team2_id: match.team2Id ?? null,
    iscompleted: match.iscompleted,
    status: match.status,
  });
  const sent = useReportsInReview().has(match.id);
  if (!canScore) return null;

  const { shortDate, formattedDate, spokenDate } = matchDateParts(match.date);
  const matchName = `${myTeam.name} vs ${opponent.name}, ${spokenDate ?? formattedDate}`;
  // A report this reader sent keeps its own words and its correction button.
  const isDecided = !sent && Boolean(liveProgress?.isDecided);
  const unsentText = unchecked ? 'Not checked' : 'Score owed';
  const owedText = sent ? 'Sent for review' : unsentText;
  const liveText = liveProgress ? 'Resume live' : 'Live scoring';
  const linkText = liveProgress?.isDecided ? 'View games' : liveText;
  return (
    // A sentence with a team name: readable mixed case, not mono caps. On a
    // phone the two actions go under it, as one row.
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-l-4 border-t-paper-ink border-l-paper-orange px-3 py-2 text-[13px] text-paper-ink dark:border-t-paper-cream/60 dark:text-paper-cream">
      <span className="min-w-0 break-words">
        {isDecided && liveProgress
          ? `${formatGameWins(liveProgress, myTeam.id, opponent.id)} · ${AWAITING_CONFIRMATION}`
          : owedText}{' '}
        · <SpokenDate printed={shortDate} spoken={spokenDate} /> vs {opponent.name}
      </span>
      <div className="flex items-center gap-2">
        <ReportScoreButton
          match={toReportMatch(matchInfo, myTeam)}
          sent={sent}
          hidden={isDecided || (unchecked && !sent)}
          label="Report final"
          matchName={matchName}
          className="text-xs"
        />
        <Link
          to={`/matches/${match.id}/live`}
          className={cn(
            'paper-mono flex min-h-11 items-center whitespace-nowrap px-3 text-xs no-underline',
            'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
            'focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
          )}
          aria-label={`${linkText}, ${matchName}`}
        >
          {linkText}
        </Link>
      </div>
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
      'paper-mono -mx-3 flex min-h-11 items-center justify-between gap-3 border-t-2 border-paper-ink px-3 py-2 text-xs text-paper-ink no-underline sm:-mx-7 md:mx-0 dark:border-paper-cream dark:text-paper-cream',
      'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
      'focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
    )}
  >
    <span className="min-w-0 break-words">Career record</span>
    <span aria-hidden="true">→</span>
  </Link>
);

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
  const openMatches = [...matches, ...overdueMatches].filter(({ match }) =>
    isMatchOpenForScoring(match)
  );
  const { liveProgress, failedCheck, isKnown } = useLiveProgressCheck(
    openMatches.map(({ match }) => match.id)
  );
  const focus = pickTicketFocus({
    matches: matches.map(({ match }) => match),
    liveProgress,
    isLiveKnown: isKnown,
  });
  const inPlayNames = matches
    .filter(({ match }) => focus.conflictIds.includes(match.id))
    .map(({ opponent }) => opponent.name);
  // A final match scored here has its games on record: its result opens them.
  const { liveScoredIds } = useLiveScoredMatchIds(
    matches.filter(({ match }) => isMatchCompleted(match)).map(({ match }) => match.id)
  );
  // A match on a night still to come cannot be over.
  const mayBeOver = openMatches.some(({ match }) => hasNightCome(match.date));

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
      {inPlayNames.length > 0 && (
        <p className="border-t border-paper-ink px-3 py-2 text-sm dark:border-paper-cream/60">
          {inPlayNames.length} matches are being scored: {inPlayNames.join(' and ')}. Which one do
          you want to resume?
        </p>
      )}
      {matches.length > 0 && (
        <div className={cn('grid grid-cols-1', matches.length > 1 && 'md:grid-cols-2')}>
          {matches.map((matchInfo) => (
            <MatchRow
              key={matchInfo.match.id}
              matchInfo={matchInfo}
              myTeam={myTeam}
              seriesLine={seriesLines.get(matchInfo.match.id) ?? null}
              liveProgress={liveProgress.get(matchInfo.match.id)}
              focus={focus}
              hasGames={liveScoredIds.has(matchInfo.match.id)}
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

      {failedCheck && mayBeOver && (
        <LiveCheckNotice
          check={failedCheck}
          className="border-t border-paper-ink px-3 py-2 dark:border-paper-cream/60"
        >
          A match here may already have its score.
        </LiveCheckNotice>
      )}

      {overdueMatches.map((matchInfo) => (
        <ScoreOwedLine
          key={matchInfo.match.id}
          matchInfo={matchInfo}
          myTeam={myTeam}
          liveProgress={liveProgress.get(matchInfo.match.id)}
          unchecked={failedCheck !== null}
        />
      ))}
    </PaperSection>
  );
};

export default React.memo(MyMatchesSection);
