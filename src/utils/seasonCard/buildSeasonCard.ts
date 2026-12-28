/**
 * A team's season card: one finished season, its full record, and the moments
 * its own results can prove. The team picks what the card says. Pure functions
 * over the stored rows; the reads live in services/seasonCard.
 */
import type { CardEdition, CardMatch, SeasonCardSource } from '@/types/seasonCard';
import { playoffGroup } from '@/utils/history/recordBook';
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
}

export interface SeasonCardOption {
  /** Goes in the shared link, so it never changes with the wording. */
  key: string;
  /** What the picker calls it. */
  label: string;
  headline: string;
  text: string;
  /** How the results are drawn: in order, as scores, or as a title. */
  treatment: 'strip' | 'ledger' | 'title';
  /** The matches the headline is about. */
  matchIds: string[];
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
    (a.playoff.round ?? 0) - (b.playoff.round ?? 0)
  );
};

const recordOf = (matches: readonly CardMatch[]) => ({
  wins: matches.filter((match) => match.result === 'W').length,
  losses: matches.filter((match) => match.result === 'L').length,
});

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
  const all = recordOf(mine);
  // A row that is missing, or stored twice, would print a false pattern.
  const addsUp = all.wins === season.matchWins && all.losses === season.matchLosses;
  const matches = (addsUp ? mine : []).map((match): NamedMatch => {
    const id = match.opponentId;
    const opponentName = id && !source.droppedOut.includes(id) ? nameOf(id) : null;
    const opponentLogoUrl = opponentName ? (today.get(id ?? '')?.logoUrl ?? null) : null;
    return { ...match, opponentName, opponentLogoUrl };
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
      ? { label: 'Open the series', to: `/compare?team1=${teamId}&team2=${opponentId}` }
      : null;
  const { moments, plain } = findMoments({ source, season, teamName, matches, compareLink });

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
      finish: lastSeasonFinish(season),
      parts,
      total,
      matches,
      options: moments.length > 0 ? [...moments, ...notes, record] : [record, ...plain, ...notes],
    },
  };
};
