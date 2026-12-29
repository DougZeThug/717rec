import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { GameWonBanner } from '../GameWonBanner';

type BannerProps = React.ComponentProps<typeof GameWonBanner>;

const UNDO_ADVICE = /undo the last round/i;
const onConfirm = vi.fn();

const banner = (props: Partial<BannerProps> = {}) => (
  <GameWonBanner
    gameNumber={1}
    team1Name="Baggers"
    team2Name="Tossers"
    winnerSide={2}
    totals={{ team1: 17, team2: 21 }}
    nextStep="set up Game 2"
    canScore
    canUndo
    blockedReason={null}
    isConfirming={false}
    onConfirm={onConfirm}
    {...props}
  />
);

const openDialog = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'End Game 1' }));
  return screen.findByRole('alertdialog');
};

describe('GameWonBanner', () => {
  // The banner said 21–17 and the dialog an unlabelled 17–21 for one result.
  it.each([
    [2, { team1: 17, team2: 21 }, 'Tossers won 21–17.'],
    [1, { team1: 23, team2: 15 }, 'Baggers won 23–15.'],
  ] as const)(
    'says one winner-first result in both places when side %i wins',
    async (winnerSide, totals, sentence) => {
      render(banner({ winnerSide, totals }));
      expect(screen.getByText(`Game 1: ${sentence}`)).toBeInTheDocument();

      const dialog = await openDialog();
      expect(dialog).toHaveAccessibleName(`End Game 1? ${sentence}`);
      expect(dialog).not.toHaveTextContent(`${totals.team2}–${totals.team1} `);
      expect(dialog.textContent?.match(/\d+–\d+/g)).toHaveLength(1);
    }
  );

  it.each(['set up Game 2', 'review the match result'])(
    'names the next step in both places: %s',
    async (nextStep) => {
      render(banner({ nextStep }));
      expect(screen.getByText(`Next: ${nextStep}.`)).toBeInTheDocument();
      expect(await openDialog()).toHaveAccessibleDescription(`Next: ${nextStep}.`);
    }
  );

  // Above the button, the reason pushed it up as the signal came back.
  it('keeps the reason and the advice under the button', () => {
    const { rerender } = render(banner());
    const isUnderButton = (text: string | RegExp) =>
      Boolean(
        screen
          .getByRole('button', { name: 'End Game 1' })
          .compareDocumentPosition(screen.getByText(text)) & Node.DOCUMENT_POSITION_FOLLOWING
      );
    expect(isUnderButton(UNDO_ADVICE)).toBe(true);
    rerender(banner({ blockedReason: 'Waiting for a signal.', canUndo: false }));
    expect(isUnderButton('Waiting for a signal.')).toBe(true);
  });

  it('keeps a long name whole in the dialog', async () => {
    const team2Name = 'Burning Holes & Taking Souls of Lancaster County';
    render(banner({ team2Name }));
    expect(await openDialog()).toHaveAccessibleName(`End Game 1? ${team2Name} won 21–17.`);
  });

  it('files nothing when the scorer keeps scoring', async () => {
    render(banner());
    await openDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Keep scoring' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('says why it is blocked when the block comes after the dialog opened', async () => {
    const { rerender } = render(banner());
    const dialog = await openDialog();
    rerender(banner({ blockedReason: 'Waiting for a signal.', canUndo: false }));

    expect(within(dialog).getByRole('status')).toHaveTextContent('Waiting for a signal.');
    expect(within(dialog).getByRole('button', { name: 'End game' })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'End game' }));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('gives the undo advice only while undo works', () => {
    const { rerender } = render(banner());
    expect(screen.getByText(UNDO_ADVICE)).toBeInTheDocument();
    rerender(banner({ canUndo: false, blockedReason: 'Waiting for a signal.' }));
    expect(screen.queryByText(UNDO_ADVICE)).not.toBeInTheDocument();
  });

  it('shows a watcher the result, with no advice and no button', () => {
    render(banner({ canScore: false }));
    expect(screen.getByText('Game 1: Tossers won 21–17.')).toBeInTheDocument();
    expect(screen.queryByText(UNDO_ADVICE)).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
