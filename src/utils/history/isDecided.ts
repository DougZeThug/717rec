interface Sides {
  team1Id: string | null;
  team2Id: string | null;
  winnerId: string | null;
}

/** Decided between two real teams, and the winner is one of them. */
export const isDecided = <Match extends Sides>(
  match: Match
): match is Match & { team1Id: string; team2Id: string; winnerId: string } =>
  Boolean(match.team1Id) &&
  Boolean(match.team2Id) &&
  match.team1Id !== match.team2Id &&
  (match.winnerId === match.team1Id || match.winnerId === match.team2Id);
