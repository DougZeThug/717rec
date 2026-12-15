import { screen } from '@testing-library/dom';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { Team } from '@/types';
import { mockTeams } from '@/utils/test/autoSchedule/mockData';

import { TimeBlockTeamsList } from '../TimeBlockTeamsList';

describe('TimeBlockTeamsList', () => {
  it('should render a message when no teams are available', () => {
    render(<TimeBlockTeamsList teams={[]} />);

    expect(screen.getByText('No Teams in This Block')).toBeInTheDocument();
  });

  it('should render teams when they are provided', () => {
    render(<TimeBlockTeamsList teams={mockTeams} />);

    // Should display each team name
    expect(screen.getByText('Tigers')).toBeInTheDocument();
    expect(screen.getByText('Lions')).toBeInTheDocument();
    expect(screen.getByText('Eagles')).toBeInTheDocument();
    expect(screen.getByText('Bears')).toBeInTheDocument();

    // Should render team logos
    const teamLogos = screen.getAllByRole('img');
    expect(teamLogos).toHaveLength(4);
  });

  it('should handle teams with missing properties', () => {
    const incompleteTeam: Team[] = [
      {
        id: 'team5',
        name: 'Incomplete Team',
        // Optional team properties are intentionally omitted.
      },
    ];

    // Should render without errors
    render(<TimeBlockTeamsList teams={incompleteTeam} />);

    expect(screen.getByText('Incomplete Team')).toBeInTheDocument();
  });
});

// jsdom does no styling, so this pins the light and dark amber of an unmatched team.
describe('TimeBlockTeamsList unmatched teams', () => {
  it('marks an unmatched team in amber, with an Unmatched tag', () => {
    render(<TimeBlockTeamsList teams={mockTeams} unmatchedTeamIds={['team2']} />);

    // The tag prints as a paper tag; the paper look replaces its amber fill.
    const tag = screen.getByText('Unmatched');
    expect(tag).toHaveClass('paper-tag', 'mt-1');
    expect(screen.getAllByText('Unmatched')).toHaveLength(1);
    expect(tag.closest('.rounded-md')).toHaveClass(
      'border-amber-300',
      'bg-amber-50',
      'dark:border-amber-800',
      'dark:bg-amber-900/20'
    );
  });
});
