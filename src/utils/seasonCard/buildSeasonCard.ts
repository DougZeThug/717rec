/**
 * A team's season card: one finished season, its full record, and the moments
 * its own results can prove. The team picks what the card says. Pure functions
 * over the stored rows; the reads live in services/seasonCard.
 */
import type { CardEdition, CardMatch, CardSeason, SeasonCardSource } from '@/types/seasonCard';
import { compareMatchesHref } from '@/utils/compareLinks';
import { playoffGroup } from '@/utils/history/recordBook';
import { bracketRoundName } from '@/utils/playoffs/roundName';
import { lastSeasonFinish } from '@/utils/teamDetailsUtils/lastSeason';

import { findMoments } from './moments';

/** A team as its profile shows it today. */
export interface CardTeam {
  id: string;
  name: string;
  logoUrl: string | null;
  /** Hidden teams have no side on Compare, so no link goes there. */
  isListed: boolean;
}

/** A match with the opponent's name, or null when the card may not name it. */
export interface NamedMatch extends CardMatch {
  opponentName: string | null;
  /** The opponent's art as it is today. */
  opponentLogoUrl: string | null;
  /** What the bracket page calls this round, or null when that is not certain. */
  roundName: string | null;
}

export interface SeasonCardOption {
  /** Goes in the shared link, so it never changes with the wording. */
  key: string;
  /** What the picker calls it. */
  label: string;
  headline: string;
  /**
   * What the headline leaves open. It repeats no score that the results under it
   * print: only a strip has none.
   */
  text: string;
  /** One short fact that goes after the headline in the pasted text. */
  share?: string;
  /** The title in one line, for a list of champions that names the team already. */
  line?: string;
  /** How the results are drawn: in order, as scores, or as a title. */
  treatment: 'strip' | 'ledger' | 'title';
  /** The matches the headline is about. */
  matchIds: string[];
  /** What stands beside a match, by match id: "Forced the reset", "No. 2 seed". */
  roles?: Record<string, string>;
  /** The match that decided the story: its score is printed in orange. */
  deciderId?: string;
  /**
   * Which match, opponent or night the words are about, when the key alone does
   * not say: after a correction the "first win" can be another match.
   */
  event?: string;
  /** The page that shows the evidence, when there is one beside the season. */
  link: { label: string; to: string } | null;
}

export interface SeasonCard {
  teamName: string;
  /** The team's name today, when it has changed since that season's recaps. */
  nameToday: string | null;
  seasonId: string;
  seasonName: string;
  divisionName: string | null;
  finish: string | null;
  /** The bracket denies the stored place, so the page must not tell it lower down. */
  isPlaceDenied: boolean;
  /** Said on every version of the card while its finish is in doubt. */
  notice: string | null;
  /** Null when the match rows do not add up to the stored totals. */
  parts: { regular: string; playoffs: string | null } | null;
  total: string;
  /** Regular season by date, then the playoffs. Empty when `parts` is null. */
  matches: NamedMatch[];
  /** Never empty: the plain record is always one of them. */
  options: SeasonCardOption[];
}

export type SeasonCardResult =
  | { kind: 'card'; card: SeasonCard }
  /** The season, or its playoffs, are still open: results can still change. */
  | { kind: 'open'; seasonName: string }
  | { kind: 'none' };

const timeOf = (match: CardMatch): number => (match.date ? Date.parse(match.date) : 0);

/** The order the matches were played in, as far as it is stored. */
const inOrder = (a: CardMatch, b: CardMatch): number => {
  if (!a.playoff || !b.playoff) {
    return Number(a.playoff !== null) - Number(b.playoff !== null) || timeOf(a) - timeOf(b);
  }
  return (
    playoffGroup(a.playoff.group) - playoffGroup(b.playoff.group) ||
    (a.playoff.round ?? 0) - (b.playoff.round ?? 0) ||
    a.playoff.position - b.playoff.position
  );
};

/** The halves of a bracket, by the names the drawing uses for them. */
const HALVES: Record<string, string> = { winners: 'winner-bracket', losers: 'loser-bracket' };

/** The round as the bracket page names it. Null when two of the team's matches share it. */
const roundNameOf = (
  { playoff }: CardMatch,
  mine: readonly CardMatch[],
  brackets: SeasonCardSource['brackets']
): string | null => {
  if (!playoff?.bracketId || playoff.group === null || playoff.round === null) return null;
  const halves = brackets[playoff.bracketId]?.rounds;
  // A bracket with no finals half keeps its last match among the winners' rounds
  // (Winter 1 2026), and every name there would be one round off.
  if (!halves?.finals) return null;
  const rounds = halves[playoff.group] ?? [];
  const index = rounds.indexOf(playoff.round);
  const isShared =
    mine.filter(
      ({ playoff: other }) =>
        other?.bracketId === playoff.bracketId &&
        other.group === playoff.group &&
        other.round === playoff.round
    ).length > 1;
  if (index < 0 || isShared) return null;
  if (playoff.isFinal) return index === 0 ? 'Grand Final' : 'Bracket reset';
  return bracketRoundName({
    groupType: HALVES[playoff.group],
    roundNumber: index + 1,
    roundCount: rounds.length,
  });
};

const recordOf = (matches: readonly CardMatch[]) => ({
  wins: matches.filter((match) => match.result === 'W').length,
  losses: matches.filter((match) => match.result === 'L').length,
});

/** Out of one double-elimination bracket: two losses, each in a match of its own. */
const lostTwice = (mine: readonly CardMatch[]): boolean => {
  const brackets = new Set(
    mine.flatMap(({ playoff }) => (playoff?.isFinal && playoff.bracketId) || [])
  );
  return [...brackets].some((id) => {
    const lost = mine.flatMap(({ playoff, result }) =>
      playoff?.bracketId === id && result === 'L'
        ? `${playoff.group} ${playoff.round} ${playoff.position}`
        : []
    );
    return new Set(lost).size > 1;
  });
};

const DISPUTED =
  'The season record and the playoff results do not agree yet, so this card names no finish.';

/**
 * The stored titles and place, without the ones the bracket denies: a final
 * corrected after the season closed leaves the old champion's flag. When a season
 * record and its bracket disagree, the bracket is right (docs/agents/LEAGUE_CONTEXT.md).
 * The loser of the last final is second. A winner of it that is not stored as
 * champion gets no place: the card claims no title that the record does not hold.
 *
 * The stored totals can be as old as the flag. Then the rows do not add up to
 * them, no row is shown, and the card names no place at all until they agree.
 */
const trustBracket = (source: SeasonCardSource, season: CardSeason, mine: readonly CardMatch[]) => {
  const lastFinal = mine.filter((match) => match.playoff?.isFinal).at(-1);
  const champions = { ...source.champions };
  if (lastFinal?.result === 'W' && lastFinal.opponentId) delete champions[lastFinal.opponentId];
  const { wins, losses } = recordOf(mine);
  const addsUp = wins === season.matchWins && losses === season.matchLosses;
  const isChampion = lastSeasonFinish(season) === 'Champion';
  const lostIt = lastFinal?.result === 'L';
  // As many results as the totals count: one was corrected. With a row missing
  // or stored twice, the last final may be another match, and only a second loss
  // in one bracket proves anything.
  const hasEveryRow = wins + losses === season.matchWins + season.matchLosses;
  const lastFinalDenies = isChampion ? lostIt : lastFinal?.result === 'W';
  const isDenied = hasEveryRow ? lastFinalDenies : isChampion && lostTwice(mine);
  const isSecond = addsUp && lostIt;
  const place = { isChampion: false, isRunnerUp: isSecond, playoffRank: isSecond ? 2 : null };
  return {
    source: { ...source, champions },
    season: isDenied ? { ...season, ...place } : season,
    addsUp,
    isDenied,
    isDisputed: isDenied && !addsUp,
  };
};

const asText = ({ wins, losses }: { wins: number; losses: number }) => `${wins}–${losses}`;

/** The name the newest recap printed, so a later rename does not rewrite the season. */
const printedName = (editions: readonly CardEdition[], teamId: string): string | null =>
  editions.find((edition) => edition.names[teamId])?.names[teamId] ?? null;

const recordText = (
  teamName: string,
  total: string,
  parts: SeasonCard['parts'],
  ties: number
): string => {
  if (!parts) return `${teamName} finished ${total}, playoffs included.`;
  const tied = ties > 0 ? ` Ties, not in the record: ${ties}.` : '';
  return parts.playoffs
    ? `${teamName} finished ${total}: ${parts.regular} in the regular season and ${parts.playoffs} in the playoffs.${tied}`
    : `${teamName} finished ${total} in the regular season.${tied}`;
};

export const buildSeasonCard = (
  source: SeasonCardSource,
  teamId: string,
  teams: readonly CardTeam[]
): SeasonCardResult => {
  const { season, editions } = source;
  if (!season || (season.isOver && season.matchWins + season.matchLosses === 0)) {
    return { kind: 'none' };
  }
  if (!season.isOver) return { kind: 'open', seasonName: season.name };

  const today = new Map(teams.map((team) => [team.id, team]));
  const nameOf = (id: string): string | null =>
    (printedName(editions, id) ?? today.get(id)?.name)?.trim() || null;
  const teamName = nameOf(teamId);
  if (!teamName) return { kind: 'none' };

  const mine = source.matches.filter((match) => match.seasonId === season.id).sort(inOrder);
  // A row that is missing, or stored twice, would print a false pattern.
  const { addsUp, isDenied, isDisputed, ...trusted } = trustBracket(source, season, mine);
  const matches = (addsUp ? mine : []).map((match): NamedMatch => {
    const id = match.opponentId;
    const opponentName = id && !source.droppedOut.includes(id) ? nameOf(id) : null;
    const opponentLogoUrl = opponentName ? (today.get(id ?? '')?.logoUrl ?? null) : null;
    const roundName = roundNameOf(match, mine, source.brackets);
    return { ...match, opponentName, opponentLogoUrl, roundName };
  });
  const playoffs = matches.filter((match) => match.playoff);
  const parts = addsUp
    ? {
        regular: asText(recordOf(matches.filter((match) => !match.playoff))),
        playoffs: playoffs.length > 0 ? asText(recordOf(playoffs)) : null,
      }
    : null;
  const total = asText({ wins: season.matchWins, losses: season.matchLosses });

  const compareLink = (opponentId: string) =>
    today.get(teamId)?.isListed && today.get(opponentId)?.isListed
      ? {
          label: `Every match with ${nameOf(opponentId)}`,
          to: compareMatchesHref(teamId, opponentId),
        }
      : null;
  const { moments, plain } = findMoments({
    ...trusted,
    teamId,
    teamName,
    matches,
    compareLink,
  });

  const record: SeasonCardOption = {
    key: 'record',
    label: 'Plain record',
    headline: `${total} in ${season.name}.`,
    text: recordText(
      teamName,
      total,
      parts,
      matches.filter((match) => match.result === 'T').length
    ),
    share: parts?.playoffs
      ? `${parts.regular} in the regular season, ${parts.playoffs} in the playoffs.`
      : undefined,
    treatment: 'strip',
    matchIds: [],
    link: null,
  };
  // What a recap said about the finish can be the very thing in doubt.
  const notes = (isDisputed ? [] : editions)
    .filter((edition) => edition.line)
    .map((edition): SeasonCardOption => ({
      key: `week-${edition.weekNumber}`,
      label: `The league on week ${edition.weekNumber}`,
      headline: `Week ${edition.weekNumber}, as the league wrote it.`,
      text: edition.line as string,
      share: edition.line as string,
      treatment: 'strip',
      matchIds: matches
        .filter(
          ({ date }) =>
            date !== null &&
            Date.parse(date) >= Date.parse(edition.weekStartIso) &&
            Date.parse(date) < Date.parse(edition.weekEndIso)
        )
        .map((match) => match.id),
      link: {
        label: `Week ${edition.weekNumber} recap`,
        to: `/recap/${edition.seasonSlug}/week-${edition.weekNumber}`,
      },
    }));

  const now = today.get(teamId)?.name.trim() ?? null;
  return {
    kind: 'card',
    card: {
      teamName,
      nameToday: now !== teamName ? now : null,
      seasonId: season.id,
      seasonName: season.name,
      divisionName: season.divisionName,
      finish: lastSeasonFinish(trusted.season),
      isPlaceDenied: isDenied,
      notice: isDisputed ? DISPUTED : null,
      parts,
      total,
      matches,
      options: moments.length > 0 ? [...moments, ...notes, record] : [record, ...plain, ...notes],
    },
  };
};
