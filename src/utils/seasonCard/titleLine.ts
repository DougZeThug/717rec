import type { SeasonCardSource } from '@/types/seasonCard';

import { buildSeasonCard, type CardTeam } from './buildSeasonCard';

/** What a list of champions can say about one title. */
export type TitleLine =
  /** How it was won, by the same rules as the team's season card. */
  | { kind: 'story'; text: string }
  /** The results hold the title, and no story about it. */
  | { kind: 'plain' }
  /** The playoff results do not hold the title that the season record names. */
  | { kind: 'doubt' };

export const readTitleLine = (
  source: SeasonCardSource,
  teamId: string,
  teams: readonly CardTeam[]
): TitleLine => {
  const result = buildSeasonCard(source, teamId, teams);
  if (result.kind !== 'card') return { kind: 'plain' };
  if (result.card.finish !== 'Champion') return { kind: 'doubt' };
  const text = result.card.options.find((option) => option.line)?.line;
  return text ? { kind: 'story', text } : { kind: 'plain' };
};
