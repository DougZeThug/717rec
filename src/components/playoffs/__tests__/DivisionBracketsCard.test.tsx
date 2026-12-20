import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import DivisionBracketsCard from '../DivisionBracketsCard';

vi.mock('@/utils/logger', () => ({ bracketLog: vi.fn() }));

// A legacy row links to History, so the card needs a router.
const renderCard = (ui: React.ReactElement) => render(ui, { wrapper: MemoryRouter });

/** A bracket's row: the whole row is the one button. */
const row = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

const bracket = (id: string, state: string) => ({
  id,
  name: `Bracket ${id}`,
  format: 'Double Elimination',
  state: state as 'pending' | 'in_progress' | 'completed',
  uses_brackets_manager: true,
});

describe('DivisionBracketsCard', () => {
  it('says a completed bracket is final, with no Completed tag', () => {
    renderCard(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[bracket('done', 'completed')]}
        onViewBracket={vi.fn()}
      />
    );

    // The status already says the bracket is over; a tag would say it twice.
    expect(screen.queryByText('Completed')).not.toBeInTheDocument();
    const button = row('Bracket done');
    expect(button).toHaveTextContent(/Bracket done\s*Final\s*View bracket/);
    // The whole row is the control, 44px tall at least; only a bracket in play is orange.
    expect(button).toHaveClass('min-h-11', 'w-full');
    expect(button).not.toHaveAttribute('data-active');
    expect(screen.queryByText('No brackets yet for this division')).not.toBeInTheDocument();
  });

  it('lets a long bracket name wrap instead of cutting it off', () => {
    renderCard(
      <DivisionBracketsCard
        division="Competitive"
        brackets={[bracket('done', 'completed')]}
        onViewBracket={vi.fn()}
      />
    );

    const name = screen.getByText('Bracket done');
    expect(name).not.toHaveClass('truncate');
    expect(name).toHaveClass('break-words');
  });

  it('marks an in-progress bracket in the season being played, orange', () => {
    renderCard(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[bracket('live', 'in_progress')]}
        onViewBracket={vi.fn()}
        seasonInPlay
      />
    );

    expect(screen.queryByText('Completed')).not.toBeInTheDocument();
    expect(screen.getByText('In progress')).toBeInTheDocument();
    expect(row('Bracket live')).toHaveAttribute('data-active', 'true');
  });

  // The open bracket says "Upcoming · not started" (BracketStatusLine), so
  // the list button must not call it live.
  it('calls a not-started bracket in the season being played upcoming, not live', () => {
    renderCard(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[bracket('next', 'pending')]}
        onViewBracket={vi.fn()}
        seasonInPlay
      />
    );

    expect(screen.queryByText('In progress')).not.toBeInTheDocument();
    expect(screen.getByText('Upcoming')).toBeInTheDocument();
    expect(row('Bracket next')).toHaveAttribute('data-active', 'true');
  });

  // Competitive Winter 2 2026 is still saved as "pending" though later
  // seasons have finished (Doug, 2026-12-18). Not finished is not live.
  it.each(['pending', 'in_progress'])(
    'says "Not finished" for a %s bracket when its season is not being played',
    (state) => {
      renderCard(
        <DivisionBracketsCard
          division="Competitive"
          brackets={[bracket('old', state)]}
          onViewBracket={vi.fn()}
          seasonInPlay={false}
        />
      );

      expect(screen.getByText('Not finished')).toBeInTheDocument();
      expect(row('Bracket old')).not.toHaveAttribute('data-active');
      expect(screen.queryByText(/Live|In progress|Upcoming/)).not.toBeInTheDocument();
    }
  );

  it('treats an unknown season as not live', () => {
    renderCard(
      <DivisionBracketsCard
        division="Competitive"
        brackets={[bracket('old', 'pending')]}
        onViewBracket={vi.fn()}
      />
    );

    expect(screen.getByText('Not finished')).toBeInTheDocument();
    expect(row('Bracket old')).not.toHaveAttribute('data-active');
  });

  it('keeps Final, not orange, for a completed bracket in the season being played', () => {
    renderCard(
      <DivisionBracketsCard
        division="Competitive"
        brackets={[bracket('done', 'completed')]}
        onViewBracket={vi.fn()}
        seasonInPlay
      />
    );

    expect(screen.getByText('Final')).toBeInTheDocument();
    expect(row('Bracket done')).not.toHaveAttribute('data-active');
  });

  it('offers Create Bracket when the division already has one', async () => {
    const onCreateBracket = vi.fn();
    renderCard(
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
    renderCard(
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
    renderCard(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[bracket('done', 'completed'), { ...bracket('', 'completed'), name: 'No id' }]}
        onViewBracket={onViewBracket}
      />
    );

    const [withId, withoutId] = screen.getAllByRole('button', { name: /View bracket$/ });
    await userEvent.click(withId);
    expect(onViewBracket).toHaveBeenCalledWith('done');

    // A row with no id has nothing to open.
    await userEvent.click(withoutId);
    expect(onViewBracket).toHaveBeenCalledTimes(1);
  });

  it('lets the caller replace the empty line, keeping Create Bracket below it', () => {
    renderCard(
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
    renderCard(
      <DivisionBracketsCard
        division="Intermediate"
        brackets={[bracket('live', 'in_progress')]}
        onViewBracket={vi.fn()}
        emptyStateSlot={<p>Projected seeds go here</p>}
      />
    );

    expect(screen.queryByText('Projected seeds go here')).not.toBeInTheDocument();
    expect(row('Bracket live')).toBeInTheDocument();
  });

  // Double elimination is the form's default, so the row only names another format.
  it('names the format only when it is not double elimination', () => {
    renderCard(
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
      'Old format brackets were made with an older tool and cannot be drawn. Their results are saved.';

    it('shows a note and a link to the saved results instead of a bracket to open', () => {
      renderCard(
        <DivisionBracketsCard
          division="Intermediate"
          brackets={[{ ...bracket('old', 'completed'), uses_brackets_manager: false }]}
          onViewBracket={vi.fn()}
        />
      );

      expect(screen.getByText(LEGACY_NOTE)).toBeInTheDocument();
      expect(screen.getByText('Old format')).toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Results in History' })).toHaveAttribute(
        'href',
        '/history'
      );
    });

    it('still lets an admin delete it', async () => {
      const onDeleteBracket = vi.fn();
      renderCard(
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
      renderCard(
        <DivisionBracketsCard
          division="Intermediate"
          brackets={[bracket('live', 'in_progress')]}
          onViewBracket={vi.fn()}
        />
      );

      expect(row('Bracket live')).toBeInTheDocument();
      expect(screen.queryByText(LEGACY_NOTE)).not.toBeInTheDocument();
      expect(screen.queryByText('Old format')).not.toBeInTheDocument();
    });

    it('keeps the button when the row has no brackets-manager flag at all', () => {
      const { uses_brackets_manager: _flag, ...withoutFlag } = bracket('unknown', 'in_progress');
      renderCard(
        <DivisionBracketsCard
          division="Intermediate"
          brackets={[withoutFlag]}
          onViewBracket={vi.fn()}
        />
      );

      expect(row('Bracket unknown')).toBeInTheDocument();
      expect(screen.queryByText(LEGACY_NOTE)).not.toBeInTheDocument();
      // One rule for the tag and the button: no flag means not Legacy.
      expect(screen.queryByText('Old format')).not.toBeInTheDocument();
    });

    it('says the note once per division, under the rows, however many are Legacy', () => {
      renderCard(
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
      expect(screen.getAllByText('Old format')).toHaveLength(2);
      // The modern bracket keeps its row button.
      expect(screen.getAllByRole('button')).toHaveLength(1);
      expect(row('Bracket new')).toBeInTheDocument();
    });
  });
});
