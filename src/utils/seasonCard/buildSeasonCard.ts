/**
 * A team's season card: one finished season, its full record, and the moments
 * its own results can prove. The team picks what the card says. Pure functions
 * over the stored rows; the reads live in services/seasonCard.
 */
import type { CardEdition, CardMatch, SeasonCardSource } from '@/types/seasonCard';
import { compareMatchesHref } from '@/utils/compareLinks';
import { bracketRoundName } from '@/utils/playoffs/roundName';
import { lastSeasonFinish } from '@/utils/teamDetailsUtils/lastSeason';

import { chooseLead, type Evidence } from './chooseLead';
import { findMoments } from './moments';
import { recordOf, seasonMatches, trustBracket } from './trustBracket';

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
  /** This match in the list of the two teams, or null when Compare cannot show both. */
  matchHref: string | null;
}

export interface SeasonCardOption {
  /** Goes in the shared link, so it never changes with the wording. */
  key: string;
  /** What the picker calls it. */
  label: string;
  headline: string;
  /**
   * The headline for a place with no results beside it: the team page and the pasted text.
   * It says which night, which teams or which part of the season. None: `headline` does.
   */
  alone?: string;
  /**
   * What the headline leaves open. It repeats no score that the results under it
   * print: only a strip has none.
   */
  text: string;
  /** One short fact that goes after `alone` in the pasted text, and says nothing twice. */
  share?: string;
  /** The title in one line, for a list of champions that names the team already. */
  line?: string;
  /** What kind of story it is, for the choice of the first one. None: it never leads. */
  evidence?: Evidence;
  /** How the results are drawn: in order, as scores, or as a title. */
  treatment: 'strip' | 'ledger' | 'title';
  /** The matches the headline is about. */
  matchIds: string[];
  /** What a win was worth, by match id: "to force a reset", "for the title". */
  prizes?: Record<string, string>;
  /** The seeds of the opponents, by team id, when the story is about seeds. */
  seeds?: Record<string, number>;
  /** The matches the words turn on: a loss and its rematch. The picture keeps them. */
  keyIds?: string[];
  /** What the one marked match of a strip was: "First win". */
  mark?: string;
  /** The losses that a title answered, by match id. Another team can tell the same match. */
  answeredIds?: string[];
  /** The matches behind a story of many, for the reader who asks to see them. */
  proof?: { label: string; parts: Array<{ title: string | null; matchIds: string[] }> };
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
  /** Said on every version of the card while its finish or its record is in doubt. */
  notice: string | null;
  /** Null when the match rows do not add up to the record. */
  parts: { regular: string; playoffs: string | null } | null;
  /** Null while the results deny the stored record and do not give the right one. */
  total: string | null;
  /** Regular season by date, then the playoffs. Empty when `parts` is null. */
  matches: NamedMatch[];
  /** Never empty: the plain record is always one of them. */
  options: SeasonCardOption[];
  /** The key of the one the card opens with when its address names none. */
  lead: string;
}

export type SeasonCardResult =
  | { kind: 'card'; card: SeasonCard }
  /** The season, or its playoffs, are still open: results can still change. */
  | { kind: 'open'; seasonName: string }
  | { kind: 'none' };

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

/** Why the card leaves out the finish, the record, or both. Null: it has them. */
const noticeOf = (isDisputed: boolean, hasRecord: boolean): string | null => {
  if (!hasRecord) {
    return `The season record and the results do not agree yet, so this card gives no record${isDisputed ? ' and no finish' : ''}.`;
  }
  return isDisputed
    ? 'The season record and the playoff results do not agree yet, so this card names no finish.'
    : null;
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

  const hasCompare = (opponentId: string) =>
    Boolean(today.get(teamId)?.isListed && today.get(opponentId)?.isListed);

  const mine = seasonMatches(source, season.id);
  // A row that is missing, or stored twice, would print a false pattern.
  const { addsUp, hasRecord, isDisputed, ...trusted } = trustBracket(source, season, mine);
  const matches = (addsUp ? mine : []).map((match): NamedMatch => {
    const id = match.opponentId;
    const opponentName = id && !source.droppedOut.includes(id) ? nameOf(id) : null;
    const opponentLogoUrl = opponentName ? (today.get(id ?? '')?.logoUrl ?? null) : null;
    const roundName = roundNameOf(match, mine, source.brackets);
    const matchHref =
      id && opponentName && hasCompare(id) ? compareMatchesHref(teamId, id, match.id) : null;
    return { ...match, opponentName, opponentLogoUrl, roundName, matchHref };
  });
  const playoffs = matches.filter((match) => match.playoff);
  const parts = addsUp
    ? {
        regular: asText(recordOf(matches.filter((match) => !match.playoff))),
        playoffs: playoffs.length > 0 ? asText(recordOf(playoffs)) : null,
      }
    : null;
  const { matchWins: wins, matchLosses: losses } = trusted.season;
  const total = hasRecord ? asText({ wins, losses }) : null;

  const compareLink = (opponentId: string) =>
    hasCompare(opponentId)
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
    headline: total ? `${total} in ${season.name}.` : `${season.name}. Record under review.`,
    text: total
      ? recordText(teamName, total, parts, matches.filter((match) => match.result === 'T').length)
      : `The results of ${teamName} do not give a full record yet.`,
    share: parts?.playoffs
      ? `${parts.regular} in the regular season, ${parts.playoffs} in the playoffs.`
      : undefined,
    treatment: 'strip',
    matchIds: [],
    link: null,
  };
  const notes = editions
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
  const told =
    moments.length > 0 ? [...moments, ...notes, record, ...plain] : [record, ...plain, ...notes];
  // While the finish is in doubt the card tells no story of that season.
  const options = isDisputed ? [record] : told;
  return {
    kind: 'card',
    card: {
      teamName,
      nameToday: now !== teamName ? now : null,
      seasonId: season.id,
      seasonName: season.name,
      divisionName: season.divisionName,
      finish: lastSeasonFinish(trusted.season),
      notice: noticeOf(isDisputed, hasRecord),
      parts,
      total,
      matches,
      options,
      lead: chooseLead(options),
    },
  };
};
