import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const mockToast = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useToast', () => ({ toast: mockToast }));

import { LiveScoringControls } from '../LiveScoringControls';

type Props = React.ComponentProps<typeof LiveScoringControls>;

const round = (round_number: number, overrides = {}) => ({
  id: `round-${round_number}`,
  round_number,
  team1_score: 6,
  team2_score: 3,
  ...overrides,
});

const makeProps = (overrides: Partial<Props> = {}) => ({
  gameId: 'game-1',
  gameNumber: 1,
  lastRound: round(3),
  blockedReason: null,
  isUndoing: false,
  onUndo: vi.fn(),
  soundEnabled: true,
  onSoundEnabledChange: vi.fn(),
  ...overrides,
});

const renderControls = (overrides: Partial<Props> = {}) => {
  const props = makeProps(overrides);
  render(<LiveScoringControls {...props} />);
  return props;
};

/** Opens "Undo last round?" on round 3, then shows what the league says next. */
const openThenChange = async (change: Partial<Props>) => {
  const user = userEvent.setup();
  const props = makeProps();
  const { rerender } = render(<LiveScoringControls {...props} />);
  await user.click(screen.getByRole('button', { name: 'Undo last round' }));
  rerender(<LiveScoringControls {...props} {...change} />);
  return { user, props, rerender };
};

describe('LiveScoringControls', () => {
  beforeAll(() => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
    HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  it('asks before undoing, names the round, and undoes only after confirming', async () => {
    const user = userEvent.setup();
    const props = renderControls();

    await user.click(screen.getByRole('button', { name: 'Undo last round' }));

    expect(
      await screen.findByText(
        'This removes round 3 (6–3) from Game 1. You can re-enter it afterwards.'
      )
    ).toBeInTheDocument();
    expect(props.onUndo).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Undo round' }));
    expect(props.onUndo).toHaveBeenCalledTimes(1);
    expect(props.onUndo).toHaveBeenCalledWith({
      gameId: 'game-1',
      gameNumber: 1,
      round: round(3),
    });
  });

  it('keeps the round when the scorer cancels', async () => {
    const user = userEvent.setup();
    const props = renderControls();

    await user.click(screen.getByRole('button', { name: 'Undo last round' }));
    await user.click(screen.getByRole('button', { name: 'Keep round' }));
    expect(props.onUndo).not.toHaveBeenCalled();
  });

  // The question stays about round 3. Whatever arrives while it is open, the
  // yes to it must never remove something else.
  describe('when the match changes while the question is open', () => {
    it.each<[string, Partial<Props>, string]>([
      [
        'round 4 arrives',
        { lastRound: round(4) },
        'Round 4 was saved after you asked. Nothing was removed.',
      ],
      [
        'round 3 is removed and entered again',
        { lastRound: round(3, { id: 'round-3b' }) },
        'Round 3 was entered again. Nothing was removed.',
      ],
      [
        'round 3 gets another score',
        { lastRound: round(3, { team1_score: 9 }) },
        'Round 3 was changed to 9–3. Nothing was removed.',
      ],
      ['another phone removes round 3', { lastRound: round(2) }, 'Round 3 is already removed.'],
      ['the only round goes', { lastRound: null }, 'Round 3 is already removed.'],
      [
        'the next game starts',
        { gameId: 'game-2', gameNumber: 2, lastRound: null },
        'Game 2 is on the screen now. Nothing was removed.',
      ],
      [
        'the signal goes',
        { blockedReason: 'No signal. Undo works again when it comes back.' },
        'No signal. Undo works again when it comes back.',
      ],
    ])('stops when %s', async (_name, change, reason) => {
      const { user, props } = await openThenChange(change);

      expect(screen.getByText(/This removes round 3 \(6–3\) from Game 1/)).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent(
        `${reason} Close this and check the score.`
      );
      const confirm = screen.getByRole('button', { name: 'Undo round' });
      expect(confirm).toBeDisabled();
      await user.click(confirm);
      expect(props.onUndo).not.toHaveBeenCalled();
    });

    it('asks about the new round only after a new press', async () => {
      const { user, props } = await openThenChange({ lastRound: round(4) });

      await user.click(screen.getByRole('button', { name: 'Close' }));
      await user.click(screen.getByRole('button', { name: 'Undo last round' }));
      expect(screen.getByText(/This removes round 4 \(6–3\) from Game 1/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Undo round' }));

      expect(props.onUndo).toHaveBeenCalledTimes(1);
      expect(props.onUndo).toHaveBeenCalledWith(expect.objectContaining({ round: round(4) }));
    });

    it('works again when the signal comes back to the same round', async () => {
      const { user, props, rerender } = await openThenChange({ blockedReason: 'No signal.' });
      rerender(<LiveScoringControls {...props} />);

      expect(screen.getByRole('status')).toBeEmptyDOMElement();
      await user.click(screen.getByRole('button', { name: 'Undo round' }));
      expect(props.onUndo).toHaveBeenCalledTimes(1);
    });

    // The game ended on another phone, or this one may not score any more.
    it('says so when the whole panel goes away', async () => {
      const user = userEvent.setup();
      const { unmount } = render(<LiveScoringControls {...makeProps()} />);
      await user.click(screen.getByRole('button', { name: 'Undo last round' }));
      unmount();
      expect(mockToast).toHaveBeenCalledWith({
        title: 'The match changed',
        description: 'The undo was closed. Nothing was removed.',
      });
    });
  });

  it('sends one undo for a double tap', async () => {
    const props = renderControls();
    await userEvent.click(screen.getByRole('button', { name: 'Undo last round' }));
    const confirm = screen.getByRole('button', { name: 'Undo round' });
    act(() => {
      confirm.click();
      confirm.click();
    });
    expect(props.onUndo).toHaveBeenCalledTimes(1);
  });

  it('says nothing when the panel goes away with no question open', () => {
    const { unmount } = render(<LiveScoringControls {...makeProps()} />);
    unmount();
    expect(mockToast).not.toHaveBeenCalled();
  });

  it('turns undo off when there is nothing to undo', () => {
    renderControls({ lastRound: null });
    expect(screen.getByRole('button', { name: 'Undo last round' })).toBeDisabled();
  });

  it('turns undo off while a round is on its way', () => {
    renderControls({ blockedReason: 'A round is still on its way to the league.' });
    expect(screen.getByRole('button', { name: 'Undo last round' })).toBeDisabled();
  });

  it('shows the undoing label while an undo runs', () => {
    renderControls({ isUndoing: true });
    expect(screen.getByRole('button', { name: 'Undoing…' })).toBeDisabled();
  });

  it('reports the sound switch', async () => {
    const user = userEvent.setup();
    const props = renderControls();

    await user.click(screen.getByRole('switch'));

    expect(props.onSoundEnabledChange).toHaveBeenCalledWith(false);
  });
});
