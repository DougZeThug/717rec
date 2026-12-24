import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { expectNoAxeViolations } from '@/test/a11y';
import { BusinessLogicError } from '@/types/errors';

import { CompleteMatchDialog } from '../CompleteMatchDialog';

const renderDialog = (
  onConfirm = vi.fn(),
  {
    isFinalizing = false,
    finalizeError,
  }: {
    isFinalizing?: boolean;
    finalizeError?: unknown;
  } = {}
) => {
  render(
    <CompleteMatchDialog
      team1Name="Baggers"
      team2Name="Tossers"
      winnerName="Baggers"
      gameWins={{ team1: 2, team2: 1 }}
      gameLines={[
        { gameNumber: 1, team1Total: 21, team2Total: 18, winnerName: 'Baggers' },
        { gameNumber: 2, team1Total: 15, team2Total: 21, winnerName: 'Tossers' },
        { gameNumber: 3, team1Total: 22, team2Total: 20, winnerName: 'Baggers' },
      ]}
      isFinalizing={isFinalizing}
      finalizeError={finalizeError}
      onConfirm={onConfirm}
    />
  );
  return onConfirm;
};

describe('CompleteMatchDialog accessibility', () => {
  it('has no WCAG 2 A/AA axe violations when opened', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole('button', { name: /confirm official result/i }));

    await expectNoAxeViolations(document.body);
  });
});

describe('CompleteMatchDialog', () => {
  it('opens with the decided best-of-3 summary and confirms finalization', async () => {
    const onConfirm = renderDialog();

    await userEvent.click(screen.getByRole('button', { name: /confirm official result/i }));

    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Baggers wins 2–1')).toBeInTheDocument();
    // Each game score sits in its own no-break span, so read the whole line, not just its own text.
    expect(screen.getByText(/^Game 1: Baggers/iu)).toHaveTextContent(
      'Game 1: Baggers 21–18 Tossers'
    );
    expect(screen.getByText(/^Game 2: Baggers/iu)).toHaveTextContent(
      'Game 2: Baggers 15–21 Tossers'
    );
    expect(screen.getByText(/^Game 3: Baggers/iu)).toHaveTextContent(
      'Game 3: Baggers 22–20 Tossers'
    );
    // jsdom does no layout, so this pins the class that keeps "21–18" from splitting
    // ("21–" then "18").
    for (const score of ['21–18', '15–21', '22–20']) {
      expect(screen.getByText(score)).toHaveClass('whitespace-nowrap');
    }

    await userEvent.click(screen.getByRole('button', { name: 'Confirm result' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('cancels without calling finalize', async () => {
    const onConfirm = renderDialog();

    await userEvent.click(screen.getByRole('button', { name: /confirm official result/i }));
    await userEvent.click(await screen.findByRole('button', { name: 'Not yet' }));

    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('disables the trigger and shows the confirming label while finalization is pending', () => {
    renderDialog(vi.fn(), { isFinalizing: true });

    expect(screen.getByRole('button', { name: /confirming result/i })).toBeDisabled();
  });

  it('renders finalize errors outside the dialog after the confirm action closes it', async () => {
    const onConfirm = vi.fn();
    const { rerender } = render(
      <CompleteMatchDialog
        team1Name="Baggers"
        team2Name="Tossers"
        winnerName="Baggers"
        gameWins={{ team1: 2, team2: 1 }}
        gameLines={[
          { gameNumber: 1, team1Total: 21, team2Total: 18, winnerName: 'Baggers' },
          { gameNumber: 2, team1Total: 15, team2Total: 21, winnerName: 'Tossers' },
          { gameNumber: 3, team1Total: 22, team2Total: 20, winnerName: 'Baggers' },
        ]}
        isFinalizing={false}
        onConfirm={onConfirm}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: /confirm official result/i }));
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm result' }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    rerender(
      <CompleteMatchDialog
        team1Name="Baggers"
        team2Name="Tossers"
        winnerName="Baggers"
        gameWins={{ team1: 2, team2: 1 }}
        gameLines={[
          { gameNumber: 1, team1Total: 21, team2Total: 18, winnerName: 'Baggers' },
          { gameNumber: 2, team1Total: 15, team2Total: 21, winnerName: 'Tossers' },
          { gameNumber: 3, team1Total: 22, team2Total: 20, winnerName: 'Baggers' },
        ]}
        isFinalizing={false}
        finalizeError={new BusinessLogicError('This match already has an official result.')}
        onConfirm={onConfirm}
      />
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not confirm result');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This match already has an official result.'
    );
  });

  it('shows a dash for a finished game that records no winner', async () => {
    // A legacy game row on a completed match carries no winner. The summary
    // used to print the opposing team's name here, inventing a win directly
    // above the button that writes the official result.
    render(
      <CompleteMatchDialog
        team1Name="Baggers"
        team2Name="Tossers"
        winnerName="Baggers"
        gameWins={{ team1: 2, team2: 0 }}
        gameLines={[
          { gameNumber: 1, team1Total: 21, team2Total: 18, winnerName: 'Baggers' },
          { gameNumber: 2, team1Total: 0, team2Total: 0, winnerName: null },
        ]}
        isFinalizing={false}
        onConfirm={vi.fn()}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: /confirm official result/i }));

    const gameTwo = (await screen.findByText(/Game 2:/)).closest('li');
    expect(gameTwo).not.toBeNull();

    // The winner sits in the row's second span; the first holds the score line,
    // which names both teams legitimately.
    const winnerCell = gameTwo?.querySelector('span.font-medium');
    expect(winnerCell).toHaveTextContent('—');

    // Game 1 still names its real winner, so the dash is not a blanket change.
    const gameOne = screen.getByText(/Game 1:/).closest('li');
    expect(gameOne?.querySelector('span.font-medium')).toHaveTextContent('Baggers');
  });
});
