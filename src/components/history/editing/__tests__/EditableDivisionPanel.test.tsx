import { DndContext } from '@dnd-kit/core';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { EditableTeam } from '../../hooks/useHistoryEditing';
import EditableDivisionPanel from '../EditableDivisionPanel';

const team = (name: string, playoff_rank: number | null): EditableTeam => ({
  team_id: name,
  season_id: 'season-1',
  team_name: name,
  team_logo_url: null,
  team_image_url: null,
  division_name: 'Competitive',
  playoff_rank,
  match_wins: 1,
  match_losses: 1,
  game_wins: 2,
  game_losses: 2,
  sos: null,
  power_score: null,
  champion: false,
  runner_up: false,
});

describe('EditableDivisionPanel', () => {
  it('shows the stored places, not the row numbers', () => {
    render(
      <DndContext>
        <EditableDivisionPanel
          divisionName="Competitive"
          teams={[team('A', 4), team('B', 5), team('C', 5), team('D', 7), team('E', null)]}
          onRenameDivision={vi.fn()}
          onRemoveDivision={vi.fn()}
          existingDivisions={['Competitive']}
        />
      </DndContext>
    );

    const badges = screen
      .getAllByLabelText('Drag to reorder')
      .map((handle) => handle.nextElementSibling?.textContent);
    expect(badges).toEqual(['#4', 'T5', 'T5', '#7', '-']);
  });
});
