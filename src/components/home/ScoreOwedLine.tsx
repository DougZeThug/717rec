import React from 'react';
import { Link } from 'react-router';

import { SpokenDate } from '@/components/ui/spoken-date';
import { useCanScoreMatch } from '@/hooks/live-scoring/useCanScoreMatch';
import type { PendingMatch } from '@/hooks/usePendingScoresMatches';
import { useReportsInReview } from '@/hooks/useReportsInReview';
import { cn } from '@/lib/utils';
import {
  AWAITING_CONFIRMATION,
  CHECKING_SCORE,
  formatGameWins,
  type LiveProgress,
} from '@/utils/liveScoring/liveProgress';

import { matchDateParts } from './matchRowStyles';
import type { MatchWithOpponent, TeamInfo } from './myMatchesTypes';
import { ReportScoreButton } from './ReportScoreButton';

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

/** What the line says about the match: a report this reader sent keeps its own words. */
const owedWords = (
  { sent, unchecked, isChecking }: Record<'sent' | 'unchecked' | 'isChecking', boolean>,
  live: LiveProgress | undefined,
  games: string
) => {
  if (sent) return 'Sent for review';
  if (live?.isDecided) return `${games} · ${AWAITING_CONFIRMATION}`;
  if (unchecked) return 'Not checked';
  return isChecking ? CHECKING_SCORE : 'Score owed';
};

/** Where live scoring stands, on the link to it. */
const liveLinkWords = (live: LiveProgress | undefined) => {
  if (!live) return 'Live scoring';
  return live.isDecided ? 'View games' : 'Resume live';
};

interface ScoreOwedLineProps {
  matchInfo: MatchWithOpponent;
  myTeam: TeamInfo;
  liveProgress?: LiveProgress;
  /** Live scoring gave no answer, so the match may be decided: ask for no report. */
  unchecked: boolean;
  /** Live scoring has not answered for this match yet: the button's place is held, empty. */
  isChecking: boolean;
  /** No other action on the card comes first: the report gets the colour. */
  isLead: boolean;
}

/**
 * One past match still waiting for a score: the report form for a final score,
 * and a link to live scoring. No report is offered before live scoring has
 * answered for this very match. A match that it already decided is not
 * owed: it waits for an admin, so it offers its games and no report. Shown only
 * to someone who may score it. Home's "Your matches" and the Schedule's "Your
 * night" both print it, so an old match says the same on both pages.
 */
export const ScoreOwedLine: React.FC<ScoreOwedLineProps> = ({
  matchInfo,
  myTeam,
  liveProgress,
  unchecked,
  isChecking,
  isLead,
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
  const games = liveProgress ? formatGameWins(liveProgress, myTeam.id, opponent.id) : '';
  const linkText = liveLinkWords(liveProgress);
  // The correction button of a sent report always stays.
  const mayBeOver = unchecked || Boolean(liveProgress?.isDecided);
  return (
    // A sentence with a team name: readable mixed case, not mono caps. On a
    // phone the two actions go under it, as one row.
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-l-4 border-t-paper-ink border-l-paper-orange px-3 py-2 text-[13px] text-paper-ink dark:border-t-paper-cream/60 dark:text-paper-cream">
      <span className="min-w-0 break-words">
        {owedWords({ sent, unchecked, isChecking }, liveProgress, games)} ·{' '}
        <SpokenDate printed={shortDate} spoken={spokenDate} /> vs {opponent.name}
      </span>
      <div className="flex items-center gap-2">
        <ReportScoreButton
          match={toReportMatch(matchInfo, myTeam)}
          sent={sent}
          hidden={mayBeOver && !sent}
          label="Report final"
          matchName={matchName}
          variant={isLead ? 'default' : 'outline'}
          isChecking={isChecking}
          asMember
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
