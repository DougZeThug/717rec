/**
 * A playoff match's place in its own bracket, for one team: the play-in
 * rounds first (they are played before the bracket starts), then the winners
 * bracket, then the losers bracket, then the finals. A team never goes back
 * to the winners bracket after a loss, so for any one team this group order,
 * then round, then position, is the order it played in. Round alone is not:
 * the finals restart at round 1, so "round, position" put a grand final
 * before the semi-final. A reset final is finals round 2, a real second match.
 */
const PLAYOFF_GROUP_ORDER: Record<string, number> = {
  'play-in': 0,
  'play-in-2': 1,
  winners: 2,
  losers: 3,
  finals: 4,
};

export const playoffGroup = (matchType: string | null): number =>
  PLAYOFF_GROUP_ORDER[matchType ?? ''] ?? PLAYOFF_GROUP_ORDER.losers;
