import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import MatchRow from '../MatchRow';
import { MatchWithTeams } from '../types';

vi.mock('@/utils/logger', () => ({
  scoreLog: vi.fn(),
}));

const createMockMatch = (overrides: Partial<MatchWithTeams> = {}): MatchWithTeams => ({
  id: 'match-1',
  team1Id: 'team-1',
  team2Id: 'team-2',
  team1Score: 0,
  team2Score: 0,
  date: '2024-01-01',
  location: 'Test Location',
  iscompleted: false,
  winnerId: null,
  loserId: null,
  round_number: 1,
  position: 1,
  bracket_id: 'bracket-1',
  match_type: undefined,
  next_match_id: undefined,
  next_loser_match_id: undefined,
  best_of: 3,
  created_at: '2024-01-01',
  team1: {
    id: 'team-1',
    name: 'Team Alpha',
    logoUrl: null,
    players: [],
    wins: 0,
    losses: 0,
    game_wins: 0,
    game_losses: 0,
    created_at: '',
    sos: 0.5,
    power_score: 0,
    win_percentage: 0,
    game_win_percentage: 0,
  },
  team2: {
    id: 'team-2',
    name: 'Team Beta',
    logoUrl: null,
    players: [],
    wins: 0,
    losses: 0,
    game_wins: 0,
    game_losses: 0,
    created_at: '',
    sos: 0.5,
    power_score: 0,
    win_percentage: 0,
    game_win_percentage: 0,
  },
  isEdited: false,
  isValid: true,
  ...overrides,
});

describe('MatchRow', () => {
  const defaultProps = {
    match: createMockMatch(),
    index: 0,
    onScoreChange: vi.fn(),
    onGameWinsChange: vi.fn(),
    onMarkCompleted: vi.fn(),
  };

  it('renders team names', () => {
    render(<MatchRow {...defaultProps} />);

    expect(screen.getByText('Team Alpha')).toBeInTheDocument();
    expect(screen.getByText('Team Beta')).toBeInTheDocument();
  });

  // Doug's decision (2026-12-15): the "Mark as final" switch is gone. A score
  // tap makes the row final; Clear undoes a wrong tap.
  it('has no "Mark as final" switch', () => {
    render(<MatchRow {...defaultProps} match={createMockMatch({ isEdited: true })} />);

    expect(screen.queryByText('Mark as final')).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('shows Clear only on a row with an unsaved edit', () => {
    const { rerender } = render(<MatchRow {...defaultProps} onClearMatch={vi.fn()} />);

    expect(
      screen.queryByRole('button', { name: /^clear unsaved score/iu })
    ).not.toBeInTheDocument();

    rerender(
      <MatchRow
        {...defaultProps}
        match={createMockMatch({ isEdited: true, iscompleted: true })}
        onClearMatch={vi.fn()}
      />
    );

    expect(
      screen.getByRole('button', { name: 'Clear unsaved score for Team Alpha vs Team Beta' })
    ).toHaveTextContent('Clear');
  });

  it('Clear sends the real match id, without the table index suffix', () => {
    const onClearMatch = vi.fn();
    render(
      <MatchRow
        {...defaultProps}
        match={createMockMatch({ id: 'match-1-index-3', isEdited: true })}
        onClearMatch={onClearMatch}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /^clear unsaved score/iu }));

    expect(onClearMatch).toHaveBeenCalledWith('match-1');
  });

  it('shows submitting state with loader', () => {
    const props = {
      ...defaultProps,
      match: createMockMatch({ isSubmitting: true }),
    };

    render(<MatchRow {...props} />);

    expect(screen.getByText('Submitting...')).toBeInTheDocument();
  });

  // One error message per row: the alert with the reason. The extra
  // "Submission failed - please retry" line said the same thing again.
  it('shows the failure once, as the alert with its reason', () => {
    const props = {
      ...defaultProps,
      match: createMockMatch({ submitError: true }),
      errorMessage: 'Match is locked',
    };

    render(<MatchRow {...props} />);

    expect(screen.getByText('Match is locked')).toBeInTheDocument();
    expect(screen.queryByText('Submission failed - please retry')).not.toBeInTheDocument();
  });

  it('applies correct styling when submitting', () => {
    const props = {
      ...defaultProps,
      match: createMockMatch({ isSubmitting: true }),
    };

    const { container } = render(<MatchRow {...props} />);

    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper.className).toContain('border-primary/50');
  });

  it('applies error styling when submitError is true', () => {
    const props = {
      ...defaultProps,
      match: createMockMatch({ submitError: true }),
    };

    const { container } = render(<MatchRow {...props} />);

    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper.className).toContain('border-destructive');
  });

  it('applies default styling when not submitting or error', () => {
    const { container } = render(<MatchRow {...defaultProps} />);

    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper.className).toContain('border-border');
  });

  // A row in the saving batch cannot be cleared: its score is on its way.
  it('hides Clear while the row is submitting', () => {
    render(
      <MatchRow
        {...defaultProps}
        match={createMockMatch({ isEdited: true, iscompleted: true, isSubmitting: true })}
        onClearMatch={vi.fn()}
      />
    );

    expect(
      screen.queryByRole('button', { name: /^clear unsaved score/iu })
    ).not.toBeInTheDocument();
  });

  it('uses prop hasError as fallback', () => {
    const props = {
      ...defaultProps,
      hasError: true,
    };

    const { container } = render(<MatchRow {...props} />);

    expect(screen.getByText('Error submitting match score')).toBeInTheDocument();
    expect((container.firstChild as HTMLElement).className).toContain('border-destructive');
  });

  // A row not in the batch stays usable while another row submits.
  it('is not submitting unless its own match is', () => {
    render(<MatchRow {...defaultProps} />);

    expect(screen.queryByText('Submitting...')).not.toBeInTheDocument();
    for (const button of screen.getAllByRole('button')) expect(button).toBeEnabled();
  });

  it('shows submitting, with the row box border, while its own submit runs', () => {
    const props = {
      ...defaultProps,
      match: createMockMatch({ isSubmitting: true, submitError: true }),
    };

    const { container } = render(<MatchRow {...props} />);

    expect(screen.getByText('Submitting...')).toBeInTheDocument();
    expect((container.firstChild as HTMLElement).className).toContain('border-primary/50');
  });
});
