import React from 'react';

import { BoardLine, BoardNote } from '@/components/home/BoardLine';
import type { MatchWithOpponent, TeamInfo } from '@/components/home/myMatchesTypes';
import { MatchRow } from '@/components/home/MyMatchRow';
import { FixtureRowSkeleton } from '@/components/home/MyNextMatchSkeleton';
import PaperSection from '@/components/home/PaperSection';
import { ResumeQuestion } from '@/components/home/ResumeQuestion';
import { ScoreOwedLine } from '@/components/home/ScoreOwedLine';
import { useSeriesLines } from '@/components/home/useSeriesLines';
import { LiveCheckNotice } from '@/components/live-scoring/LiveCheckNotice';
import { useTicketLive } from '@/hooks/live-scoring/useTicketLive';
import { useYourNight, type YourNightInput } from '@/hooks/scheduling/useYourNight';
import { useOverdueClock } from '@/hooks/useOverdueClock';
import { cn } from '@/lib/utils';
import { leagueTodayKey } from '@/utils/leagueNight';
import { isMatchOverdue } from '@/utils/myMatchNight';

// The rows keep one height, so a series line that arrives later moves nothing.
const ROWS = 'grid grid-cols-1 [&>*]:min-h-[4.25rem]';

const Frame: React.FC<{ teamName?: string; children: React.ReactNode }> = ({
  teamName,
  children,
}) => (
  <PaperSection
    title="Your night"
    meta={<div className="text-right">{teamName}</div>}
    bleed={false}
    className="-mx-3 border-t-0! border-b-2 sm:-mx-7 md:mx-0"
  >
    {children}
  </PaperSection>
);

const Rows: React.FC<{ rows: MatchWithOpponent[]; team: TeamInfo }> = ({ rows, team }) => {
  // Moves on when a match crosses the 16-hour line, as Home's card does.
  const now = useOverdueClock(rows.map(({ match }) => match));
  const isOwed = ({ match }: MatchWithOpponent) => isMatchOverdue(match, now);
  const owed = rows.filter(isOwed);
  const tickets = rows.filter((row) => !isOwed(row));
  const seriesLines = useSeriesLines(tickets, team, true);
  // The same reading as Home's card, so both pages say the same about a match.
  const { liveProgress, focus, leadReportId, liveScoredIds, failedCheck, checkedIds } =
    useTicketLive(
      tickets.map(({ match }) => match),
      owed.map(({ match }) => match)
    );
  return (
    <>
      <ResumeQuestion rows={rows} focus={focus} />
      <div className="flex flex-col">
        <div className={cn(ROWS, tickets.length > 1 && 'md:grid-cols-2')}>
          {tickets.map((row) => (
            <MatchRow
              key={row.match.id}
              matchInfo={row}
              myTeam={team}
              seriesLine={seriesLines.get(row.match.id)}
              liveProgress={liveProgress.get(row.match.id)}
              focus={focus}
              hasGames={liveScoredIds.has(row.match.id)}
              linked={false}
            />
          ))}
        </div>
        <BoardLine matches={tickets.map(({ match }) => match)} liveProgress={liveProgress} />
      </div>
      {failedCheck && (
        <LiveCheckNotice
          check={failedCheck}
          className="border-t border-paper-ink px-3 py-2 dark:border-paper-cream/60"
        >
          A match here may already have its score.
        </LiveCheckNotice>
      )}
      {owed.map((row) => (
        <ScoreOwedLine
          key={row.match.id}
          matchInfo={row}
          myTeam={team}
          liveProgress={liveProgress.get(row.match.id)}
          unchecked={failedCheck !== null}
          isChecking={!checkedIds.has(row.match.id)}
          isLead={leadReportId === row.match.id}
        />
      ))}
    </>
  );
};

/**
 * The member's own matches on the night on screen, above the league's list.
 * Draws nothing for a visitor or a member without an approved team.
 */
const YourNight: React.FC<YourNightInput> = (props) => {
  const state = useYourNight(props);
  if (!state) return null;
  if (state === 'loading') {
    return (
      <Frame>
        <div className="flex flex-col">
          <div className={cn(ROWS, 'md:grid-cols-2')}>
            <FixtureRowSkeleton />
            <FixtureRowSkeleton />
          </div>
          {props.nightKey >= leagueTodayKey() && <BoardNote placeholder />}
        </div>
      </Frame>
    );
  }
  return (
    <Frame teamName={state.team.name}>
      {state.message ? (
        <p className="border-t border-paper-ink p-3 text-sm dark:border-paper-cream/60">
          {state.message}
        </p>
      ) : (
        <Rows rows={state.rows} team={state.team} />
      )}
    </Frame>
  );
};

export default YourNight;
