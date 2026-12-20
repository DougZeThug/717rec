import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import DivisionBracketsCard from '../DivisionBracketsCard';

vi.mock('@/utils/logger', () => ({ bracketLog: vi.fn() }));

const bracket = (id: string, state: string) => ({
  id,
  name: `Bracket ${id}`,
  format: 'Double Elimination',
  state: state as 'pending' | 'in_progress' | 'completed',
  uses_brackets_manager: true,
});

describe('DivisionBracketsCard', () => {
  it('points a completed bracket at the final results, with no Completed tag', () => {
    render(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[bracket('done', 'completed')]}
        onViewBracket={vi.fn()}
      />
    );

    // The button already says the bracket is over; a tag would say it twice.
    expect(screen.queryByText('Completed')).not.toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'View Final Results' });
    // Paper: a plain ink button; only a live bracket is marked orange.
    expect(button).toHaveClass('paper-button');
    expect(button).not.toHaveAttribute('data-active');
    expect(screen.queryByText('No brackets yet for this division')).not.toBeInTheDocument();
  });

  it('lets a long bracket name wrap instead of cutting it off', () => {
    render(
      <DivisionBracketsCard
        division="Competitive"
        brackets={[bracket('done', 'completed')]}
        onViewBracket={vi.fn()}
      />
    );

    const name = screen.getByText('Bracket done');
    expect(name).not.toHaveClass('truncate');
    expect(name.parentElement).toHaveClass('flex-wrap');
  });

  it('leaves an in-progress bracket unbadged', () => {
    render(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[bracket('live', 'in_progress')]}
        onViewBracket={vi.fn()}
        seasonInPlay
      />
    );

    expect(screen.queryByText('Completed')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View Live Bracket' })).toHaveAttribute(
      'data-active',
      'true'
    );
  });

  // The open bracket says "Upcoming · not started" (BracketStatusLine), so
  // the list button must not call it live.
  it('calls a not-started bracket in the season being played upcoming, not live', () => {
    render(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[bracket('next', 'pending')]}
        onViewBracket={vi.fn()}
        seasonInPlay
      />
    );

    expect(screen.queryByRole('button', { name: 'View Live Bracket' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View Upcoming Bracket' })).toHaveAttribute(
      'data-active',
      'true'
    );
  });

  // Competitive Winter 2 2026 is still saved as "pending" though later
  // seasons have finished (Doug, 2026-12-18). Not finished is not live.
  it.each(['pending', 'in_progress'])(
    'shows a plain View Bracket for a %s bracket when its season is not being played',
    (state) => {
      render(
        <DivisionBracketsCard
          division="Competitive"
          brackets={[bracket('old', state)]}
          onViewBracket={vi.fn()}
          seasonInPlay={false}
        />
      );

      const button = screen.getByRole('button', { name: 'View Bracket' });
      expect(button).not.toHaveAttribute('data-active');
      expect(screen.queryByText(/Live/)).not.toBeInTheDocument();
    }
  );

  it('treats an unknown season as not live', () => {
    render(
      <DivisionBracketsCard
        division="Competitive"
        brackets={[bracket('old', 'pending')]}
        onViewBracket={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'View Bracket' })).not.toHaveAttribute('data-active');
  });

  it('keeps View Final Results for a completed bracket in the season being played', () => {
    render(
      <DivisionBracketsCard
        division="Competitive"
        brackets={[bracket('done', 'completed')]}
        onViewBracket={vi.fn()}
        seasonInPlay
      />
    );

    expect(screen.getByRole('button', { name: 'View Final Results' })).not.toHaveAttribute(
      'data-active'
    );
  });

  it('offers Create Bracket when the division already has one', async () => {
    const onCreateBracket = vi.fn();
    render(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[bracket('live', 'in_progress')]}
        onViewBracket={vi.fn()}
        onCreateBracket={onCreateBracket}
      />
    );

    // A division can hold more than one bracket, so this is the route to a
    // second one. It used to exist only in the empty state.
    await userEvent.click(screen.getByRole('button', { name: /create bracket/i }));

    expect(onCreateBracket).toHaveBeenCalledTimes(1);
  });

  it('offers Create Bracket when the division has none', async () => {
    const onCreateBracket = vi.fn();
    render(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[]}
        onViewBracket={vi.fn()}
        onCreateBracket={onCreateBracket}
      />
    );

    expect(screen.getByText('No brackets yet for this division')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /create bracket/i }));
    expect(onCreateBracket).toHaveBeenCalledTimes(1);
  });

  it('opens the bracket the reader picks', async () => {
    const onViewBracket = vi.fn();
    render(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[bracket('done', 'completed'), { ...bracket('', 'completed'), name: 'No id' }]}
        onViewBracket={onViewBracket}
      />
    );

    const [withId, withoutId] = screen.getAllByRole('button', { name: 'View Final Results' });
    await userEvent.click(withId);
    expect(onViewBracket).toHaveBeenCalledWith('done');

    // A row with no id has nothing to open.
    await userEvent.click(withoutId);
    expect(onViewBracket).toHaveBeenCalledTimes(1);
  });

  it('lets the caller replace the empty line, keeping Create Bracket below it', () => {
    render(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[]}
        onViewBracket={vi.fn()}
        onCreateBracket={vi.fn()}
        emptyStateSlot={<p>Projected seeds go here</p>}
      />
    );

    expect(screen.getByText('Projected seeds go here')).toBeInTheDocument();
    expect(screen.queryByText('No brackets yet for this division')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create bracket/i })).toBeInTheDocument();
  });

  it('ignores the slot when the division already has a bracket', () => {
    render(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[bracket('live', 'in_progress')]}
        onViewBracket={vi.fn()}
        emptyStateSlot={<p>Projected seeds go here</p>}
      />
    );

    expect(screen.queryByText('Projected seeds go here')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^View (Live )?Bracket$/ })).toBeInTheDocument();
  });

  // Double elimination is the form's default, so the row only names another format.
  it('names the format only when it is not double elimination', () => {
    render(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[
          bracket('double', 'completed'),
          { ...bracket('single', 'completed'), format: 'Single Elimination' },
        ]}
        onViewBracket={vi.fn()}
      />
    );

    expect(screen.queryByText('Double Elimination')).not.toBeInTheDocument();
    expect(screen.getByText('Single Elimination')).toBeInTheDocument();
  });

  describe('a bracket made with the older tool', () => {
    const LEGACY_NOTE =
      'Legacy brackets were made with an older tool and cannot be drawn. Their results are saved.';

    it('shows a note instead of the View button and keeps the Legacy badge', () => {
      render(
        <DivisionBracketsCard
          division="Intermediate"
          brackets={[{ ...bracket('old', 'completed'), uses_brackets_manager: false }]}
          onViewBracket={vi.fn()}
        />
      );

      expect(screen.getByText(LEGACY_NOTE)).toBeInTheDocument();
      expect(screen.getByText('Legacy')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /view/i })).not.toBeInTheDocument();
    });

    it('still lets an admin delete it', async () => {
      const onDeleteBracket = vi.fn();
      render(
        <DivisionBracketsCard
          division="Intermediate"
          brackets={[{ ...bracket('old', 'in_progress'), uses_brackets_manager: false }]}
          onViewBracket={vi.fn()}
          onDeleteBracket={onDeleteBracket}
        />
      );

      await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

      expect(onDeleteBracket).toHaveBeenCalledWith('old', 'Bracket old');
    });

    it('leaves a brackets-manager bracket with its button and no note', () => {
      render(
        <DivisionBracketsCard
          division="Intermediate"
          brackets={[bracket('live', 'in_progress')]}
          onViewBracket={vi.fn()}
        />
      );

      expect(screen.getByRole('button', { name: /^View (Live )?Bracket$/ })).toBeInTheDocument();
      expect(screen.queryByText(LEGACY_NOTE)).not.toBeInTheDocument();
      expect(screen.queryByText('Legacy')).not.toBeInTheDocument();
    });

    it('keeps the button when the row has no brackets-manager flag at all', () => {
      const { uses_brackets_manager: _flag, ...withoutFlag } = bracket('unknown', 'in_progress');
      render(
        <DivisionBracketsCard
          division="Intermediate"
          brackets={[withoutFlag]}
          onViewBracket={vi.fn()}
        />
      );

      expect(screen.getByRole('button', { name: /^View (Live )?Bracket$/ })).toBeInTheDocument();
      expect(screen.queryByText(LEGACY_NOTE)).not.toBeInTheDocument();
      // One rule for the tag and the button: no flag means not Legacy.
      expect(screen.queryByText('Legacy')).not.toBeInTheDocument();
    });

    it('says the note once per division, under the rows, however many are Legacy', () => {
      render(
        <DivisionBracketsCard
          division="Intermediate"
          brackets={[
            { ...bracket('old1', 'completed'), uses_brackets_manager: false },
            { ...bracket('old2', 'completed'), uses_brackets_manager: false },
            bracket('new', 'completed'),
          ]}
          onViewBracket={vi.fn()}
        />
      );

      expect(screen.getAllByText(LEGACY_NOTE)).toHaveLength(1);
      expect(screen.getAllByText('Legacy')).toHaveLength(2);
      // The modern bracket keeps its button.
      expect(screen.getAllByRole('button', { name: 'View Final Results' })).toHaveLength(1);
    });
  });
});
