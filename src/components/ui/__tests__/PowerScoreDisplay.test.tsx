import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PowerScoreDisplay } from '../PowerScoreDisplay';

describe('PowerScoreDisplay', () => {
  // A Power Score is a statistic: same-width digits, so a list of scores lines up.
  it.each(['text', 'badge', 'compact'] as const)(
    'prints the %s score with fixed-width digits',
    (display) => {
      render(<PowerScoreDisplay score={71.25} source="calculated" display={display} />);

      const score = screen.getByText('71.3');
      if (display === 'compact') expect(score).toHaveClass('font-mono');
      else expect(score).toHaveClass('tabular-nums');
    }
  );

  it('keeps one decimal place', () => {
    render(<PowerScoreDisplay score={0.5} source="team_season_stats" display="text" />);

    expect(screen.getByText('50.0')).toBeInTheDocument();
  });
});
