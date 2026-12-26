import React, { useState } from 'react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { LoadingState } from '@/components/ui/loading-state';
import { SectionError } from '@/components/ui/SectionError';
import { ToggleButtonGroup } from '@/components/ui/ToggleButtonGroup';
import { useOpponentHistory } from '@/hooks/useHeadToHead';
import { cn } from '@/lib/utils';
import type { OpponentHistory, PlayoffMatchInfo } from '@/types/headToHead';
import { formatDatelineDay } from '@/utils/dateline';
import { formatTeamMatchResult, readNightRecord, readTeamMatchResult } from '@/utils/matchResult';

interface OpponentHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  teamId: string;
  teamName: string;
  opponentId: string;
  opponentName: string;
  /** The button that opened the dialog. Default: what has focus when the dialog mounts. */
  opener?: HTMLElement | null;
}

type HistoryMatch = OpponentHistory['matches'][number];
type MatchFilter = 'all' | 'regular' | 'playoffs';

/** The database function returns at most this many matches. */
const MATCH_LIMIT = 20;

const OUTCOME_COLOR = {
  W: 'text-success',
  L: 'text-destructive-text',
  T: 'text-muted-foreground',
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const roundLabel = ({ matchType, round }: PlayoffMatchInfo) => {
  if (matchType === 'finals') return 'Grand final';
  if (matchType.startsWith('play-in')) return 'Play-in';
  return `${matchType === 'losers' ? 'Losers' : 'Winners'} round ${round}`;
};

/** When and where: never a date for a playoff match, its stored day is the day its row was made. */
const describeMatch = ({ playoff, date, location }: HistoryMatch) => {
  if (playoff) {
    return { when: playoff.seasonName, what: `Playoffs · ${roundLabel(playoff)}` };
  }
  // The playoff read failed: this could be a playoff match, so claim nothing.
  if (playoff === undefined) return { when: null, what: location };
  return {
    when: formatDatelineDay(date),
    what: ['Regular season', location].filter(Boolean).join(' · '),
  };
};

const asResult = (match: HistoryMatch) => ({
  iscompleted: true,
  team1Id: match.team1_id,
  team2Id: match.team2_id,
  winnerId: match.winner_id,
  team1_game_wins: match.team1_game_wins,
  team2_game_wins: match.team2_game_wins,
});

const MatchRow: React.FC<{ match: HistoryMatch; teamId: string }> = ({ match, teamId }) => {
  const result = readTeamMatchResult(asResult(match), teamId);
  if (!result) return null;
  const { score, spoken } = formatTeamMatchResult(result);
  const { when, what } = describeMatch(match);

  return (
    <li className="flex items-center gap-3 border-b border-border py-2">
      <span
        aria-hidden="true"
        className={cn('w-5 shrink-0 text-center text-lg font-bold', OUTCOME_COLOR[result.outcome])}
      >
        {result.outcome}
      </span>
      <div className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
        {when && <p className="font-medium">{when}</p>}
        {what && <p className="text-muted-foreground">{what}</p>}
      </div>
      <span aria-hidden="true" className="shrink-0 font-mono font-semibold">
        {score}
      </span>
      <span className="sr-only">{spoken}</span>
    </li>
  );
};

/** The viewing team's totals over the matches shown. */
const tally = (matches: HistoryMatch[], teamId: string) => {
  let gamesWon = 0;
  let gamesLost = 0;
  for (const match of matches) {
    const isTeam1 = match.team1_id === teamId;
    gamesWon += isTeam1 ? match.team1_game_wins : match.team2_game_wins;
    gamesLost += isTeam1 ? match.team2_game_wins : match.team1_game_wins;
  }
  const record = readNightRecord(matches.map(asResult), teamId);
  return { ...record, played: matches.length, gamesWon, gamesLost };
};

const OpponentHistoryBody: React.FC<{
  history: OpponentHistory;
  teamId: string;
  teamName: string;
  opponentName: string;
}> = ({ history: { summary, matches }, teamId, teamName, opponentName }) => {
  const [filter, setFilter] = useState<MatchFilter>('all');

  // A full list can be cut short, so its own count can be too low.
  const mayBeCut = matches.length >= MATCH_LIMIT;
  const canFilter =
    !mayBeCut && matches.length > 0 && matches.every((match) => match.playoff !== undefined);
  const shown =
    canFilter && filter !== 'all'
      ? matches.filter((match) => Boolean(match.playoff) === (filter === 'playoffs'))
      : matches;
  const { wins, losses, ties, played, gamesWon, gamesLost } = mayBeCut
    ? {
        wins: summary.wins,
        losses: summary.losses,
        ties: 0,
        played: summary.matches_played,
        gamesWon: summary.game_wins,
        gamesLost: summary.game_losses,
      }
    : tally(shown, teamId);

  return (
    <div className="space-y-4">
      <div aria-live="polite" className="space-y-1 text-center">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 font-semibold leading-tight [overflow-wrap:anywhere]">
          <span>{teamName}</span>
          <span aria-hidden="true" className="whitespace-nowrap text-3xl font-bold tabular-nums">
            {[wins, losses, ...(ties > 0 ? [ties] : [])].join('–')}
          </span>
          {/* The printed score reads aloud as numbers with no owner. */}
          <span className="sr-only">
            {count(wins, 'win', 'wins')}, {count(losses, 'loss', 'losses')}
            {ties > 0 && `, ${count(ties, 'tie', 'ties')}`} against
          </span>
          <span>{opponentName}</span>
        </div>
        <p className="text-sm text-muted-foreground">
          {count(played, 'match', 'matches')} · Games {gamesWon}–{gamesLost}
        </p>
      </div>

      {canFilter && (
        <div role="group" aria-label="Matches to show" className="flex justify-center">
          <ToggleButtonGroup
            variant="segmented"
            options={[
              { value: 'all', label: `All ${matches.length}` },
              { value: 'regular', label: 'Regular' },
              { value: 'playoffs', label: 'Playoffs' },
            ]}
            value={filter}
            onChange={setFilter}
          />
        </div>
      )}
      {mayBeCut && <p className="text-center text-sm">The newest {MATCH_LIMIT} matches</p>}

      {shown.length === 0 ? (
        <p className="py-4 text-center text-muted-foreground">No matches found</p>
      ) : (
        <ul>
          {shown.map((match) => (
            <MatchRow key={match.id} match={match} teamId={teamId} />
          ))}
        </ul>
      )}
    </div>
  );
};

/** Every match between two teams, from the viewing team's side. */
export const OpponentHistoryModal: React.FC<OpponentHistoryModalProps> = ({
  isOpen,
  onClose,
  teamId,
  teamName,
  opponentId,
  opponentName,
  opener: givenOpener,
}) => {
  const {
    data: history,
    isLoading,
    isPaused,
    error,
    refetch,
  } = useOpponentHistory(teamId, opponentId);
  // Focus goes back here on close.
  const [opener] = useState(() => givenOpener ?? document.activeElement);

  const body = () => {
    if (history) {
      return (
        <OpponentHistoryBody
          history={history}
          teamId={teamId}
          teamName={teamName}
          opponentName={opponentName}
        />
      );
    }
    // With no signal the read waits: it is not loading, and it did not fail.
    if (isPaused) {
      return (
        <SectionError
          title="Match list"
          message="You’re offline. The matches load when the signal returns."
          onRetry={() => refetch()}
        />
      );
    }
    if (isLoading) return <LoadingState variant="section" message="Loading matches..." />;
    if (error) return <SectionError title="Match list" error={error} onRetry={() => refetch()} />;
    return <p className="py-4 text-center text-muted-foreground">No matches found</p>;
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className="max-h-[80vh] supports-[height:80dvh]:max-h-[80dvh]"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener instanceof HTMLElement) opener.focus();
        }}
      >
        <DialogHeader>
          {/* No bold here: the title keeps the dialog's paper poster weight. */}
          <DialogTitle className="text-xl">Head-to-Head vs {opponentName}</DialogTitle>
          <DialogDescription className="sr-only">
            Every match {teamName} has played against {opponentName}.
          </DialogDescription>
        </DialogHeader>
        {body()}
      </DialogContent>
    </Dialog>
  );
};
