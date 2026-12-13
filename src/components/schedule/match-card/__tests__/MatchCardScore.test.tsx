import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MatchCardScore } from '../MatchCardScore';

describe('MatchCardScore', () => {
  it('scales the numbers in while a new score lands', () => {
    render(
      <MatchCardScore
        team1Score={3}
        team2Score={1}
        team1IsWinner
        team2IsWinner={false}
        isAnimating
      />
    );

    expect(screen.getByText('3')).toHaveClass('animate-scale-in', 'text-success');
    expect(screen.getByText('1')).toHaveClass('animate-scale-in', 'text-muted-foreground');
  });

  it('holds the numbers still otherwise', () => {
    render(
      <MatchCardScore
        team1Score={3}
        team2Score={1}
        team1IsWinner
        team2IsWinner={false}
        isAnimating={false}
      />
    );

    expect(screen.getByText('3')).not.toHaveClass('animate-scale-in');
  });
});
