import { BRACKET_FORMATS, BRACKET_STATES } from '@/constants/brackets';

import { bracketRoundName } from './roundName';

/** The part of a bracket match that this reads. */
export interface RunMatch {
  round: number;
  /** 'winners', 'losers' or 'finals'. */
  matchType: string;
  team1Id: string | null;
  team2Id: string | null;
  team1Name?: string;
  team2Name?: string;
  team1Logo?: string;
  team2Logo?: string;
  winnerId: string | null;
}

export interface RunBracket {
  format: string;
  state: string;
  champion?: string | null;
  matches: readonly RunMatch[];
}

/** Where a team stands in its bracket. */
export type PlayoffRun =
  /** A match with a known opponent. */
  | {
      kind: 'assigned';
      round: string;
      opponent: { id: string; name: string; logoUrl: string | null };
      hadBye: boolean;
    }
  /** A match whose other slot is not filled yet. */
  | { kind: 'waiting'; round: string; hadBye: boolean }
  | { kind: 'champion' }
  | { kind: 'eliminated' }
  /** The bracket does not say. */
  | { kind: 'unknown' };

/** The halves of a bracket in the order a team goes through them. */
export const HALF_ORDER = ['winners', 'losers', 'finals'];
const GROUP_TYPES: Record<string, string> = {
  winners: 'winner-bracket',
  losers: 'loser-bracket',
  finals: 'final-group',
};

export const isIn = (match: RunMatch, teamId: string) =>
  match.team1Id === teamId || match.team2Id === teamId;

/** The later match first: a team moves from the winners to the losers side, never back. */
const byLatest = (a: RunMatch, b: RunMatch) =>
  HALF_ORDER.indexOf(b.matchType) - HALF_ORDER.indexOf(a.matchType) || b.round - a.round;

/** The round as the drawing names it. */
export const roundName = (match: RunMatch, { format, matches }: RunBracket): string => {
  const isSingle = format === BRACKET_FORMATS.SINGLE;
  // In a single elimination bracket the second half is the match for third place.
  if (isSingle && match.matchType !== 'winners') return 'Third-place match';
  const rounds = matches.filter((m) => m.matchType === match.matchType).map((m) => m.round);
  return bracketRoundName({
    groupType: isSingle ? 'single-bracket' : (GROUP_TYPES[match.matchType] ?? ''),
    roundNumber: match.round,
    roundCount: Math.max(...rounds),
  });
};

/** Nobody plays on the other side: the team has the win and there is no opponent. */
const isBye = (match: RunMatch, teamId: string) =>
  match.winnerId === teamId && (match.team1Id === null || match.team2Id === null);

/**
 * The second final, which is played only when the losers side (always the second
 * slot) wins the first. The bracket library fills in both teams either way, so an
 * unneeded one looks like a match to come.
 */
export const isUnneededFinal = (match: RunMatch, matches: readonly RunMatch[]): boolean => {
  if (match.matchType !== 'finals' || match.round === 1 || match.winnerId !== null) return false;
  const first = matches.find((m) => m.matchType === 'finals' && m.round === 1);
  return !first || first.winnerId === null || first.winnerId !== first.team2Id;
};

/**
 * Reads a team's place in its bracket from the bracket alone. It guesses
 * nothing: with no match to play and no loss that ends a run, it is 'unknown'.
 */
export const readPlayoffRun = (bracket: RunBracket, teamId: string): PlayoffRun => {
  if (bracket.state === BRACKET_STATES.COMPLETED && bracket.champion === teamId) {
    return { kind: 'champion' };
  }
  const mine = bracket.matches
    .filter((match) => isIn(match, teamId) && !isUnneededFinal(match, bracket.matches))
    .sort(byLatest);
  const last = mine[0];
  if (!last) return { kind: 'unknown' };

  if (last.winnerId === null && bracket.state !== BRACKET_STATES.COMPLETED) {
    // The bye is news only for the match right after it.
    const hadBye = mine.length > 1 && isBye(mine[1], teamId);
    const round = roundName(last, bracket);
    const isTeam1 = last.team1Id === teamId;
    const opponentId = isTeam1 ? last.team2Id : last.team1Id;
    if (!opponentId) return { kind: 'waiting', round, hadBye };
    const name = (isTeam1 ? last.team2Name : last.team1Name) ?? 'TBD';
    const logoUrl = (isTeam1 ? last.team2Logo : last.team1Logo) ?? null;
    return { kind: 'assigned', round, opponent: { id: opponentId, name, logoUrl }, hadBye };
  }

  const isLost = last.winnerId !== null && last.winnerId !== teamId;
  // One loss on the winners side of a double elimination bracket ends nothing:
  // the team moves to the losers side.
  const isLastChance = bracket.format === BRACKET_FORMATS.SINGLE || last.matchType !== 'winners';
  const isOver = isLastChance || bracket.state === BRACKET_STATES.COMPLETED;
  return isLost && isOver ? { kind: 'eliminated' } : { kind: 'unknown' };
};
