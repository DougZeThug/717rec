import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { EditableTeam } from '../../hooks/useHistoryEditing';
import TeamDragOverlay from '../TeamDragOverlay';

const baseTeam: EditableTeam = {
  team_id: 'team-1',
  season_id: 'season-1',
  team_name: 'Bag Slingers',
  team_logo_url: null,
  team_image_url: null,
  division_name: 'Competitive',
  playoff_rank: 5,
  match_wins: 6,
  match_losses: 2,
  game_wins: 14,
  game_losses: 6,
  sos: 0.5,
  power_score: 0.7,
  champion: false,
  runner_up: false,
};

describe('TeamDragOverlay', () => {
  it.each([
    { name: 'its own place', playoff_rank: 5, isTied: false, label: '#5' },
    { name: 'a shared place', playoff_rank: 5, isTied: true, label: 'T5' },
    { name: 'no place', playoff_rank: null, isTied: false, label: '-' },
  ])('shows $name', ({ playoff_rank, isTied, label }) => {
    render(<TeamDragOverlay team={{ ...baseTeam, playoff_rank }} isTied={isTied} />);

    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('shows the stored place next to the crown', () => {
    const { container } = render(
      <TeamDragOverlay team={{ ...baseTeam, playoff_rank: 1, champion: true }} isTied={false} />
    );

    expect(screen.getByText('#1')).toBeInTheDocument();
    expect(container.querySelector('.lucide-crown')).toBeInTheDocument();
  });
});
