import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { LiveScoringControls } from '../LiveScoringControls';

const renderControls = (
  overrides: Partial<React.ComponentProps<typeof LiveScoringControls>> = {}
) => {
  const props = {
    canScore: true,
    canUndo: true,
    isUndoing: false,
    lastRound: { gameId: 'g', roundId: 'r', roundNumber: 3, team1Score: 8, team2Score: 5 },
    onStale: vi.fn(),
    onUndo: vi.fn(),
    soundEnabled: true,
    onSoundEnabledChange: vi.fn(),
    ...overrides,
  };
  render(<LiveScoringControls {...props} />);
  return props;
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
      await screen.findByText(/This removes round 3 \(8–5\) from the game/)
    ).toBeInTheDocument();
    expect(props.onUndo).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Undo round' }));
    expect(props.onUndo).toHaveBeenCalledTimes(1);
    expect(props.onUndo).toHaveBeenCalledWith(props.lastRound);
  });

  it('keeps the round when the scorer cancels', async () => {
    const user = userEvent.setup();
    const props = renderControls();

    await user.click(screen.getByRole('button', { name: 'Undo last round' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Keep round' }));
    expect(props.onUndo).not.toHaveBeenCalled();
  });

  it('turns undo off when there is nothing to undo or an undo is running', () => {
    renderControls({ canUndo: false });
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
