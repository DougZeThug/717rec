import { formatPlayoffPlace } from '@/utils/career/playoffPlace';

interface PlacedTeam {
  team_id: string;
  playoff_rank: number | null;
}

interface PlaceEntry {
  teamId: string;
  /** The place the team had before the move. Null: the moved team, with a place of its own. */
  sharedPlace: number | null;
}

/** Best place first, then the teams with no place by match wins. */
export const compareByPlace = (
  a: { playoff_rank: number | null; match_wins: number },
  b: { playoff_rank: number | null; match_wins: number }
): number => {
  if (a.playoff_rank !== null && b.playoff_rank !== null) return a.playoff_rank - b.playoff_rank;
  if (a.playoff_rank !== null) return -1;
  if (b.playoff_rank !== null) return 1;
  return b.match_wins - a.match_wins;
};

/** "#4", "T5" for a shared place, or a dash for no place. */
export const formatEditorPlace = (rank: number | null, isTied: boolean): string =>
  rank === null ? '-' : formatPlayoffPlace(rank, isTied);

const toEntries = (teams: readonly PlacedTeam[]): PlaceEntry[] =>
  teams
    .filter((team) => team.playoff_rank !== null)
    .map((team) => ({ teamId: team.team_id, sharedPlace: team.playoff_rank }));

/** Place = 1 + the number of teams above. Neighbours that shared a place share the new one. */
const numberEntries = (entries: readonly PlaceEntry[]): Map<string, number> => {
  const places = new Map<string, number>();
  let place = 1;
  entries.forEach((entry, index) => {
    if (index > 0 && entry.sharedPlace !== entries[index - 1].sharedPlace) place = index + 1;
    places.set(entry.teamId, place);
  });
  return places;
};

/** New places of a division after a team left it. `teams`: the teams that stay, best place first. */
export const placesAfterLeave = (teams: readonly PlacedTeam[]): Map<string, number> =>
  numberEntries(toEntries(teams));

/**
 * New places of a division after a team was dropped at `index`. `others`: the
 * division without the moved team, best place first. The moved team gets its own
 * place, but between two teams that share a place it joins them.
 * Teams with no place are not in the result: they keep none.
 */
export const placesAfterDrop = (
  others: readonly PlacedTeam[],
  movedTeamId: string,
  index: number
): Map<string, number> => {
  const entries = toEntries(others);
  const dropIndex = Math.max(0, Math.min(index, entries.length));
  const above = entries[dropIndex - 1]?.sharedPlace;
  const below = entries[dropIndex]?.sharedPlace;
  const joinedPlace = above !== undefined && above === below ? above : null;
  entries.splice(dropIndex, 0, { teamId: movedTeamId, sharedPlace: joinedPlace });
  return numberEntries(entries);
};
