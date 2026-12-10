import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import TeamPerformanceCards from '../TeamPerformanceCards';

describe('TeamPerformanceCards', () => {
  it('shows dashes, not a red 0.0 and a place, before the first game', () => {
    render(
      <TeamPerformanceCards
        powerScore={null}
        rank={2}
        totalTeams={27}
        rankChange={1}
        wins={0}
        losses={0}
      />
    );

    expect(screen.getByText('No Power Score yet')).toBeInTheDocument();
    expect(screen.queryByText('0.0')).not.toBeInTheDocument();
    expect(screen.queryByText('2')).not.toBeInTheDocument();
    expect(screen.queryByText('/ 27')).not.toBeInTheDocument();
    expect(screen.getByText('0-0 Record')).toBeInTheDocument();
  });

  it('keeps the score and the place for a team with only ties', () => {
    render(<TeamPerformanceCards powerScore={41} rank={9} totalTeams={27} wins={0} losses={0} />);

    expect(screen.queryByText('No Power Score yet')).not.toBeInTheDocument();
    expect(screen.getByText('9')).toBeInTheDocument();
  });

  it('shows the score and the place once the team has played', () => {
    render(<TeamPerformanceCards powerScore={62} rank={2} totalTeams={27} wins={3} losses={1} />);

    expect(screen.queryByText('No Power Score yet')).not.toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('/ 27')).toBeInTheDocument();
  });
});
