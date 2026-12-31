import { fireEvent, render, screen, within } from '@testing-library/react';
import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadRoundDraft, saveRoundDraft } from '@/utils/liveScoring/roundDraftStorage';

import { RoundScoreInput, type RoundSubmission } from '../RoundScoreInput';

const onSubmit = vi.fn<(submission: RoundSubmission) => Promise<'saved' | 'queued'>>();

/** The panel's part: a round that saves moves the number on. */
const Panel: React.FC = () => {
  const [round, setRound] = useState(4);
  const submit = async (submission: RoundSubmission) => {
    const outcome = await onSubmit(submission);
    setRound(round + 1);
    return outcome;
  };
  return (
    <RoundScoreInput
      roundNumber={round}
      team1Name="Baggers"
      team2Name="Tossers"
      gameId="game-1"
      onSubmit={submit}
      roundKey={`game-1:${round}`}
      isSubmitting={false}
      totals={{ team1: 12, team2: 9 }}
      delivery={{
        saved: round > 4 ? { round: 4, at: 1 } : null,
        refusedRound: null,
        isOnline: true,
        heldCount: 0,
      }}
    />
  );
};

const grid = (team: string) => screen.queryByRole('group', { name: `${team} round score` });
const press = (element: HTMLElement, at: { x: number; y: number }) =>
  fireEvent.click(element, { clientX: at.x, clientY: at.y, detail: 1 });
const FAR = { x: 200, y: 200 };
const NEAR = { x: 20, y: 20 };
const tapScore = (team: string, score: number, at = NEAR) =>
  press(
    within(screen.getByRole('group', { name: `${team} round score` })).getByRole('button', {
      name: String(score),
    }),
    at
  );
const option = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  localStorage.clear();
  onSubmit.mockReset();
  onSubmit.mockResolvedValue('saved');
});

describe('score entry where nothing moves', () => {
  // The points stand beside the team name; a longer name would wrap when they came.
  it('keeps the space of the points beside a whole team name from the start', () => {
    render(<Panel />);
    const name = screen.getAllByText('Baggers', { ignore: '.invisible, .invisible *' })[0];
    const note = name.nextElementSibling;
    expect(name.className).not.toMatch(/truncate|line-clamp/);
    expect(note?.querySelector('.invisible')).toHaveAttribute('aria-hidden', 'true');
    const space = note?.querySelector('.invisible')?.textContent ?? '';

    tapScore('Baggers', 10);

    expect(note?.querySelector('.invisible')).toHaveTextContent(space);
    expect(note?.lastElementChild?.textContent.length).toBeLessThanOrEqual(space.length);
  });

  it.each([
    [3, ['0 in / 3 on', '1 in / 0 on']],
    [4, ['0 in / 4 on', '1 in / 1 on']],
    [6, ['1 in / 3 on', '2 in / 0 on']],
  ])('a %i swaps only its own grid for the two legal ways', (score, names) => {
    render(<Panel />);
    tapScore('Baggers', score);

    const choice = screen.getByRole('group', {
      name: new RegExp(`^Baggers: ${score} points ?How many in the hole\\?$`),
    });
    expect(
      within(choice)
        .getAllByRole('button')
        .map((button) => button.textContent)
    ).toEqual([...names, 'Change points']);
    expect(grid('Baggers')).not.toBeInTheDocument();
    expect(grid('Tossers')).toBeInTheDocument();
    expect(choice).toHaveFocus();
  });

  it('ignores a second tap in the same spot, and takes one elsewhere at once', () => {
    render(<Panel />);
    tapScore('Baggers', 6);
    press(option('2 in / 0 on'), { x: NEAR.x + 4, y: NEAR.y + 4 });
    expect(option('2 in / 0 on')).toHaveAttribute('aria-pressed', 'false');

    press(option('2 in / 0 on'), FAR);
    expect(option('2 in / 0 on')).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the answer while the scorer looks at the numbers again', () => {
    render(<Panel />);
    tapScore('Baggers', 6);
    press(option('2 in / 0 on'), FAR);
    press(option('Change points'), { x: 100, y: 100 });

    expect(grid('Baggers')).toHaveFocus();
    expect(loadRoundDraft('game-1', 4)?.team1).toEqual({ score: 6, bagsIn: 2 });

    tapScore('Baggers', 5);
    expect(loadRoundDraft('game-1', 4)?.team1).toEqual({ score: 5, bagsIn: undefined });
  });

  it('brings a round back after a reload without moving the focus', () => {
    saveRoundDraft({
      gameId: 'game-1',
      roundNumber: 4,
      team1: { score: 6, bagsIn: 1 },
      team2: { score: 4, bagsIn: undefined },
    });
    render(<Panel />);
    expect(option('1 in / 3 on')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Save Round' })).toBeDisabled();
    expect(document.body).toHaveFocus();
    expect(screen.getByTestId('round-status')).toHaveTextContent(
      'Round 4 is on this phone only. Not saved yet.'
    );
  });

  it('saves the chosen bags, says so, and gives the grids back', async () => {
    render(<Panel />);
    expect(screen.getByText('12–9')).toBeInTheDocument();
    tapScore('Baggers', 6);
    press(option('1 in / 3 on'), FAR);
    tapScore('Tossers', 4, FAR);
    press(option('0 in / 4 on'), NEAR);
    expect(screen.getByTestId('net-preview')).toHaveTextContent('Baggers +2');
    fireEvent.click(screen.getByRole('button', { name: 'Save Round' }));

    expect(await screen.findByText('Round 4 saved to the league.')).toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledWith({
      team1Score: 6,
      team2Score: 4,
      team1Bags: { bagsIn: 1, bagsOn: 3, bagsOff: 0 },
      team2Bags: { bagsIn: 0, bagsOn: 4, bagsOff: 0 },
    });
    expect(grid('Baggers')).toBeInTheDocument();
    expect(grid('Tossers')).toBeInTheDocument();
  });

  it('says a refused round did not save, and keeps every tap', async () => {
    onSubmit.mockRejectedValueOnce(new Error('no'));
    render(<Panel />);
    tapScore('Baggers', 6);
    press(option('2 in / 0 on'), FAR);
    tapScore('Tossers', 0);
    fireEvent.click(screen.getByRole('button', { name: 'Save Round' }));

    expect(await screen.findByText(/Round 4 did not save/)).toBeInTheDocument();
    expect(option('2 in / 0 on')).toHaveAttribute('aria-pressed', 'true');
  });
});
