interface RoundPlace {
  /** The half of the bracket: "winner-bracket", "loser-bracket", "final-group" or "single-bracket". */
  groupType?: string;
  /** The round's place inside its half, from 1. */
  roundNumber: number;
  /** How many rounds that half has. */
  roundCount: number;
}

/** The name of a bracket round, on the drawing and on the member's playoff ticket. */
export const bracketRoundName = ({ groupType, roundNumber, roundCount }: RoundPlace): string => {
  if (groupType === 'final-group') {
    return roundNumber === 1 ? 'Grand Final' : 'Grand Final - Round 2';
  }

  if (groupType === 'winner-bracket') {
    if (roundNumber === roundCount) return 'Winners Final';
    if (roundNumber === roundCount - 1) return 'Winners Semi-Final';
    return `Winners Round ${roundNumber}`;
  }

  if (groupType === 'loser-bracket') {
    if (roundNumber === roundCount) return 'Losers Final';
    if (roundNumber === roundCount - 1) return 'Losers Semi-Final';
    return `Losers Round ${roundNumber}`;
  }

  // Without this branch a single-elimination final fell through to "Round N"
  // and hid the library's own "Final Round" label.
  if (groupType === 'single-bracket' && roundNumber === roundCount) return 'Final Round';

  return `Round ${roundNumber}`;
};
