import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';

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
import { useEntryState, useIsReturnVisit } from '@/hooks/useEntryState';
import { useOpponentHistory } from '@/hooks/useHeadToHead';
import { cn } from '@/lib/utils';
import type { OpponentHistory, PlayoffMatchInfo } from '@/types/headToHead';
import { formatDatelineDay } from '@/utils/dateline';
import { historySeasonHref } from '@/utils/historyLinks';
import {
  formatNightRecord,
  formatTeamMatchResult,
  type NightRecord,
  readNightRecord,
  readTeamMatchResult,
} from '@/utils/matchResult';
import { type PlayoffStory, readPlayoffStories } from '@/utils/playoffs/playoffStories';

interface OpponentHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  teamId: string;
  teamName: string;
  opponentId: string;
  opponentName: string;
  /**
   * The button that opened the dialog. Default: what has focus when the dialog
   * mounts. Give it an id, and Back from a page opened here returns focus to it.
   */
  opener?: HTMLElement | null;
  /**
   * The open list is in the address. Back from a page opened here finds the list
   * open again, as it was left, so a link does not close it and the filter is kept.
   */
  hasOwnAddress?: boolean;
  /** The one match the link was about (its id): its row is marked and in view. */
  linkedMatch?: string | null;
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

const roundLabel = ({ matchType, round }: PlayoffMatchInfo, story: PlayoffStory | undefined) => {
  if (story === 'reset-title') return 'Bracket reset';
  if (matchType === 'finals') return 'Grand final';
  if (matchType.startsWith('play-in')) return 'Play-in';
  return `${matchType === 'losers' ? 'Losers' : 'Winners'} round ${round}`;
};

/** What the match did, told from the side of the team that won it or lost it. */
const STORY_TEXT: Record<Exclude<PlayoffStory, 'unclear'>, { W: string; L: string }> = {
  'forced-reset': { W: 'Forced a reset', L: 'Had to play a reset' },
  'reset-title': { W: 'Won the title', L: 'Lost the title' },
  title: { W: 'Won the title', L: 'Lost the title' },
  dropped: { W: 'Sent them to the losers’ bracket', L: 'Dropped to the losers’ bracket' },
};

/**
 * What a row says about its match. Never a date for a playoff match: its stored
 * day is the day its row was made. Never the location: the stored "Court N" is
 * the scheduler's count inside one time slot, not the board they played on.
 */
const describeMatch = (
  { playoff, date }: HistoryMatch,
  outcome: 'W' | 'L' | 'T',
  story: PlayoffStory | undefined
): { title: string | null; detail?: string } => {
  if (playoff) {
    const storyText =
      story && story !== 'unclear' && outcome !== 'T' ? STORY_TEXT[story][outcome] : null;
    return {
      title: roundLabel(playoff, story),
      detail: [playoff.seasonName, storyText].filter(Boolean).join(' · '),
    };
  }
  // The playoff read failed: this could be a playoff match, so claim nothing.
  if (playoff === undefined) return { title: null };
  return {
    title: formatDatelineDay(date),
    detail: 'Regular season',
  };
};

/**
 * For a link in a list that is open again on Back: focus returns to the link
 * itself, and not to another link with the same address behind the dialog.
 */
const returnHere = (id: string) => ({ id, 'data-return-to': id });

/** The row of the match a link named. */
const LINKED_ROW = '[data-linked-match]';

const LINK =
  'hit-area-44 rounded-sm underline underline-offset-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring';

const asResult = (match: HistoryMatch) => ({
  iscompleted: true,
  team1Id: match.team1_id,
  team2Id: match.team2_id,
  winnerId: match.winner_id,
  team1_game_wins: match.team1_game_wins,
  team2_game_wins: match.team2_game_wins,
});

const MatchRow: React.FC<{
  match: HistoryMatch;
  teamId: string;
  story: PlayoffStory | undefined;
  hasOwnAddress: boolean;
  isLinked: boolean;
}> = ({ match, teamId, story, hasOwnAddress, isLinked }) => {
  const result = readTeamMatchResult(asResult(match), teamId);
  if (!result) return null;
  const { score, spoken } = formatTeamMatchResult(result);
  const { title, detail } = describeMatch(match, result.outcome, story);
  const seasonId = match.playoff?.seasonId;

  return (
    <li
      className={cn(
        'flex items-center gap-3 border-b border-border py-2 focus:outline-hidden',
        isLinked && 'border-l-4 border-l-primary pl-1'
      )}
      // Focus goes to this row, so the reader starts at the match they pressed.
      {...(isLinked && { tabIndex: -1, 'data-linked-match': true })}
    >
      <span
        aria-hidden="true"
        className={cn('w-5 shrink-0 text-center text-lg font-bold', OUTCOME_COLOR[result.outcome])}
      >
        {result.outcome}
      </span>
      <div className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
        {isLinked && <p className="text-xs font-bold">The match you opened</p>}
        {title && <p className="font-medium">{title}</p>}
        {detail && <p className="text-muted-foreground">{detail}</p>}
        {story === 'unclear' && seasonId && (
          <Link
            to={historySeasonHref(seasonId)}
            className={LINK}
            {...(hasOwnAddress && returnHere(`match-log-${match.id}`))}
          >
            See the season in History
          </Link>
        )}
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

const printRecord = ({ wins, losses, ties }: NightRecord) =>
  [wins, losses, ...(ties > 0 ? [ties] : [])].join('–');

/** The matches in groups. A heading stands over each group when both kinds are in the list. */
const groupMatches = (shown: HistoryMatch[], mayBeCut: boolean) => {
  const isKnown = shown.every((match) => match.playoff !== undefined);
  const regular = shown.filter((match) => !match.playoff);
  const playoffs = shown.filter((match) => match.playoff);
  if (!isKnown || regular.length === 0 || playoffs.length === 0) {
    return [{ heading: null, matches: shown }];
  }
  // A cut list has no true count.
  const heading = (name: string, { length }: HistoryMatch[]) =>
    mayBeCut ? name : `${name} · ${length}`;
  return [
    { heading: heading('Regular season', regular), matches: regular },
    { heading: heading('Playoffs', playoffs), matches: playoffs },
  ];
};

/** What the reader set in the list. The rows keep the height "All" had. */
interface ListView {
  filter: MatchFilter;
  allHeight?: string;
}
const ALL_SHOWN: ListView = { filter: 'all' };

const OpponentHistoryBody: React.FC<{
  history: OpponentHistory;
  teamId: string;
  teamName: string;
  opponentName: string;
  onOpponentClick: (event: React.MouseEvent) => void;
  hasOwnAddress: boolean;
  linkedMatch: string | null;
}> = ({
  history: { summary, matches },
  teamId,
  teamName,
  opponentName,
  onOpponentClick,
  hasOwnAddress,
  linkedMatch,
}) => {
  const kept = useEntryState(`match-log:${teamId}:${summary.opponent_id}`, ALL_SHOWN);
  const fresh = useState(ALL_SHOWN);
  const [{ filter, allHeight }, setView] = hasOwnAddress ? kept : fresh;
  // The dialog is centred, so a shorter list would move the filter under the
  // reader's finger. The rows keep the height that "All" had when they left it.
  const rows = useRef<HTMLDivElement>(null);
  const pickFilter = (next: MatchFilter) => {
    const list = rows.current;
    // Computed style: offsetHeight is a whole number, and that moved the dialog by 1px.
    const height = list && filter === 'all' ? getComputedStyle(list).height : allHeight;
    // A new filter starts at its first row.
    if (list) list.scrollTop = 0;
    setView({ filter: next, allHeight: height });
  };

  // A full list can be cut short, so its own count can be too low.
  const mayBeCut = matches.length >= MATCH_LIMIT;
  const stories = useMemo(
    () => (mayBeCut ? new Map<string, PlayoffStory>() : readPlayoffStories(matches)),
    [matches, mayBeCut]
  );
  const canFilter =
    !mayBeCut && matches.length > 0 && matches.every((match) => match.playoff !== undefined);
  const isLinked = ({ id }: HistoryMatch) => id === linkedMatch;
  const isMissing = linkedMatch !== null && !matches.some(isLinked);
  // Once, when the list is there. On Back, focus belongs to the link they pressed.
  const isReturn = useIsReturnVisit(`match-log-row:${teamId}:${summary.opponent_id}`);
  useEffect(() => {
    const row = rows.current?.querySelector<HTMLElement>(LINKED_ROW);
    if (!rows.current || !row) return;
    rows.current.scrollTop = row.offsetTop - (rows.current.clientHeight - row.offsetHeight) / 2;
    if (!isReturn) row.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a later filter or refresh must not move the reader
  }, []);

  const matchesOf = (which: MatchFilter) =>
    which === 'all'
      ? matches
      : matches.filter((match) => Boolean(match.playoff) === (which === 'playoffs'));
  const shown = canFilter ? matchesOf(filter) : matches;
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

  const option = (value: MatchFilter, label: string) => {
    const record = tally(matchesOf(value), teamId);
    return {
      value,
      label,
      detail: { printed: printRecord(record), spoken: formatNightRecord(record).spoken },
    };
  };

  return (
    <>
      <div aria-live="polite" className="@container shrink-0 space-y-1 text-center">
        {/* With very large text the three parts stack, so a name keeps whole words. */}
        <div className="grid items-center gap-x-3 text-sm font-semibold leading-tight [overflow-wrap:anywhere] @min-[13rem]:grid-cols-[1fr_auto_1fr] @min-[16rem]:text-base">
          <span>{teamName}</span>
          <span aria-hidden="true" className="whitespace-nowrap text-3xl font-bold tabular-nums">
            {printRecord({ wins, losses, ties })}
          </span>
          {/* The printed score reads aloud as numbers with no owner. */}
          <span className="sr-only">
            {count(wins, 'win', 'wins')}, {count(losses, 'loss', 'losses')}
            {ties > 0 && `, ${count(ties, 'tie', 'ties')}`} against
          </span>
          <span>
            <Link
              to={`/teams/${summary.opponent_id}`}
              onClick={onOpponentClick}
              className={LINK}
              {...(hasOwnAddress && returnHere('match-log-opponent'))}
            >
              {opponentName}
            </Link>
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          {count(played, 'match', 'matches')} · Games {gamesWon}–{gamesLost}
        </p>
      </div>

      {canFilter && (
        <div role="group" aria-label="Matches to show" className="flex shrink-0 justify-center">
          <ToggleButtonGroup
            variant="segmented"
            options={[
              option('all', 'All'),
              option('regular', 'Regular'),
              option('playoffs', 'Playoffs'),
            ]}
            value={filter}
            onChange={pickFilter}
          />
        </div>
      )}
      {mayBeCut && <p className="shrink-0 text-center text-sm">The newest {MATCH_LIMIT} matches</p>}
      {isMissing && (
        <p className="shrink-0 text-center text-sm">The match you opened is not in this list.</p>
      )}

      {matches.length === 0 ? (
        <p className="py-4 text-center text-muted-foreground">No matches found</p>
      ) : (
        // Only the rows scroll, so the teams, the filter and Close stay in view. The
        // least height is for very large text: then the whole dialog scrolls too.
        // `relative` keeps the rows' screen-reader text inside this scroll area.
        <div
          ref={rows}
          className={cn(
            'relative flex-auto overflow-y-auto rounded-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
            matches.length > 3 ? 'min-h-40' : 'shrink-0'
          )}
          // The basis, not the height: a screen turned on its side still shrinks it.
          style={filter === 'all' ? undefined : { flexBasis: allHeight }}
          tabIndex={0}
          role="region"
          aria-label="Matches"
        >
          {groupMatches(shown, mayBeCut).map((group) => (
            <section key={group.heading ?? 'all'} className="not-first:mt-6">
              {group.heading && (
                <h3 className="border-b-2 border-foreground pb-1 text-sm font-bold">
                  {group.heading}
                </h3>
              )}
              {group.matches.length === 0 && (
                <p className="py-4 text-center text-muted-foreground">No matches found</p>
              )}
              <ul>
                {group.matches.map((match) => (
                  <MatchRow
                    key={match.id}
                    match={match}
                    teamId={teamId}
                    story={stories.get(match.id)}
                    hasOwnAddress={hasOwnAddress}
                    isLinked={isLinked(match)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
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
  hasOwnAddress = false,
  linkedMatch = null,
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
  const [openedOn] = useState(() => window.location.pathname);
  // Not after the opponent's link: the new page starts at its own top.
  const isLeaving = useRef(false);
  const leaveToOpponent = (event: React.MouseEvent) => {
    // A new tab or window: this page stays, and so does the dialog.
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    isLeaving.current = true;
    // With its own address the open list is a page to come Back to: closing it
    // would take it out of that address.
    if (!hasOwnAddress) onClose();
  };
  const isReturn = useIsReturnVisit(`match-log-open:${teamId}:${opponentId}`);
  const holdsFocus = hasOwnAddress && isReturn;

  const body = () => {
    if (history) {
      return (
        <OpponentHistoryBody
          history={history}
          teamId={teamId}
          teamName={teamName}
          opponentName={opponentName}
          onOpponentClick={leaveToOpponent}
          hasOwnAddress={hasOwnAddress}
          linkedMatch={linkedMatch}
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
        className="flex max-h-[80vh] flex-col supports-[height:80dvh]:max-h-[80dvh]"
        data-return-to={(!hasOwnAddress && opener?.id) || undefined}
        // Back to the open list: hold the focus on the dialog, so that
        // RouteFocusManager can give it to the link the reader pressed.
        data-holds-focus={holdsFocus || undefined}
        onOpenAutoFocus={(event) => {
          const dialog = event.currentTarget;
          if (!(dialog instanceof HTMLElement)) return;
          // The list was read before, so it opens with the match the link named.
          const row = holdsFocus ? null : dialog.querySelector<HTMLElement>(LINKED_ROW);
          if (!holdsFocus && !row) return;
          event.preventDefault();
          (row ?? dialog).focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          // Back also closes the open list, after the page before it is drawn. The
          // opener can be the frame of the app, which is on that page too: focus
          // there would take it from the link that the reader pressed.
          const isGone = isLeaving.current || window.location.pathname !== openedOn;
          if (!isGone && opener instanceof HTMLElement) opener.focus();
        }}
      >
        <DialogHeader className="shrink-0">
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
