import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadRoundDraft, saveRoundDraft } from '@/utils/liveScoring/roundDraftStorage';

import { RoundScoreInput } from '../RoundScoreInput';

const onSubmit = vi.fn();
const onSelectionDiscarded = vi.fn();

const inputElement = (props: Partial<React.ComponentProps<typeof RoundScoreInput>> = {}) => (
  <RoundScoreInput
    roundNumber={3}
    team1Name="Baggers"
    team2Name="Tossers"
    gameId="game-1"
    onSubmit={onSubmit}
    roundKey="game-1:3"
    onSelectionDiscarded={onSelectionDiscarded}
    isSubmitting={false}
    totals={{ team1: 0, team2: 0 }}
    delivery={{ saved: null, refusedRound: null, isOnline: true, heldCount: 0 }}
    {...props}
  />
);

const renderInput = (props: Partial<React.ComponentProps<typeof RoundScoreInput>> = {}) =>
  render(inputElement(props));

const grid = (teamName: string) => screen.getByRole('group', { name: `${teamName} round score` });

const tapScore = async (teamName: string, score: number) => {
  const { getByRole } = await import('@testing-library/react').then((m) => ({
    getByRole: m.within(grid(teamName)).getByRole,
  }));
  await userEvent.click(getByRole('button', { name: String(score) }));
};

/** Answers the bag question away from the tap that opened it (see useSameSpotGuard). */
const answerBags = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }), { clientX: 200, clientY: 200, detail: 1 });

beforeEach(() => {
  vi.clearAllMocks();
  // clearAllMocks keeps implementations, so drop any rejection a test installed.
  onSubmit.mockReset();
  // The tapped round is kept on the phone between renders now, so a leftover
  // draft would seed the next test's grids.
  localStorage.clear();
});

describe('RoundScoreInput', () => {
  it('offers every valid score and never 11', () => {
    renderInput();
    const team1Grid = grid('Baggers');
    for (const score of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]) {
      expect(
        Array.from(team1Grid.querySelectorAll('button')).some(
          (b) => b.textContent === String(score)
        )
      ).toBe(true);
    }
    expect(
      Array.from(team1Grid.querySelectorAll('button')).some((b) => b.textContent === '11')
    ).toBe(false);
  });

  it('submits unambiguous scores with inferred bag breakdowns', async () => {
    renderInput();

    await tapScore('Baggers', 8);
    await tapScore('Tossers', 5);
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      team1Score: 8,
      team2Score: 5,
      team1Bags: { bagsIn: 2, bagsOn: 2, bagsOff: 0 },
      team2Bags: { bagsIn: 1, bagsOn: 2, bagsOff: 1 },
    });
  });

  it('blocks submission until an ambiguous score (6) is disambiguated', async () => {
    renderInput();

    await tapScore('Baggers', 6);
    await tapScore('Tossers', 0);

    const save = screen.getByRole('button', { name: /save round/i });
    expect(save).toBeDisabled();
    expect(screen.getByText(/how many in the hole/i)).toBeInTheDocument();

    answerBags('2 in / 0 on');
    expect(save).toBeEnabled();

    await userEvent.click(save);
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        team1Score: 6,
        team1Bags: { bagsIn: 2, bagsOn: 0, bagsOff: 2 },
      })
    );
  });

  it('previews the cancellation result once both scores are picked', async () => {
    renderInput();

    await tapScore('Baggers', 8);
    await tapScore('Tossers', 5);

    expect(screen.getByTestId('net-preview')).toHaveTextContent('Baggers +3');
  });

  // The scorer looks at Save Round before the press, so the result sits there.
  it('puts the result right above Save Round, with the points never cut', async () => {
    renderInput();

    await tapScore('Baggers', 8);
    await tapScore('Tossers', 5);

    const preview = screen.getByTestId('net-preview');
    const save = screen.getByRole('button', { name: /save round/i });
    expect(save.previousElementSibling).toContainElement(preview);
    expect(within(preview).getByText('+3')).toHaveClass('shrink-0');
  });

  // jsdom does no layout, so this pins how the space is kept (e2e/large-text measures it).
  it('keeps the space of every result from the start, and cuts no name', async () => {
    const [first, second] = ['Burning Holes & Taking Souls', 'Burning Holes & Taking Names'];
    renderInput({ team1Name: first, team2Name: second });
    const box = screen.getByText('Finish both teams to see the result.').parentElement;
    const unseen = () =>
      [...(box?.querySelectorAll('.invisible') ?? [])].map((line) => line.textContent);
    const spaces = [`${first} +1`, `${first} +10`, `${second} +1`, `${second} +10`];
    expect(unseen()).toEqual(spaces);

    await tapScore(first, 0);
    await tapScore(second, 9);

    const preview = screen.getByTestId('net-preview');
    expect(preview).toHaveTextContent(`${second} +9`);
    expect(preview.parentElement).toBe(box);
    expect(unseen()).toEqual([...spaces, 'Finish both teams to see the result.']);
    expect(box).toHaveAttribute('aria-hidden', 'true');
    expect(box?.outerHTML).not.toMatch(/truncate|line-clamp/);
  });

  it('gives no result until both teams have a full answer', async () => {
    renderInput();

    await tapScore('Baggers', 6);
    await tapScore('Tossers', 2);
    expect(screen.queryByTestId('net-preview')).not.toBeInTheDocument();
    expect(screen.getByText('Finish both teams to see the result.')).toBeInTheDocument();

    answerBags('2 in / 0 on');
    expect(screen.getByTestId('net-preview')).toHaveTextContent('Baggers +4');
  });

  it('speaks the full result once, apart from where the round is saved', async () => {
    renderInput();

    await tapScore('Baggers', 8);
    await tapScore('Tossers', 5);

    const spoken = screen
      .getAllByRole('status')
      .filter((region) => /plus 3|\+3/.test(region.textContent));
    expect(spoken).toHaveLength(1);
    expect(spoken[0]).toHaveTextContent(/^Baggers plus 3$/);
    // The visible copy is for eyes only.
    expect(screen.getByTestId('net-preview').closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getByTestId('round-status')).not.toHaveTextContent(/Baggers/);
  });

  it('previews a wash for tied scores', async () => {
    renderInput();

    await tapScore('Baggers', 5);
    await tapScore('Tossers', 5);

    expect(screen.getByTestId('net-preview')).toHaveTextContent(/^Wash$/);
    expect(screen.getByText('Wash, no points')).toHaveAttribute('role', 'status');
  });

  it('clears the selection after submitting', async () => {
    renderInput();

    await tapScore('Baggers', 8);
    await tapScore('Tossers', 5);
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    await waitFor(() => expect(screen.getByRole('button', { name: /save round/i })).toBeDisabled());
    expect(screen.queryByTestId('net-preview')).not.toBeInTheDocument();
  });

  it('keeps the selection when the save fails, so the scorer can retry', async () => {
    onSubmit.mockRejectedValue(new Error('Failed to fetch'));
    renderInput();

    await tapScore('Baggers', 8);
    await tapScore('Tossers', 5);
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(screen.getByTestId('net-preview')).toHaveTextContent('Baggers +3');
    expect(screen.getByRole('button', { name: /save round/i })).toBeEnabled();
  });

  it('keeps an ambiguous score and its bag answer when the save fails', async () => {
    onSubmit.mockRejectedValue(new Error('Failed to fetch'));
    renderInput();

    await tapScore('Baggers', 6);
    await tapScore('Tossers', 0);
    answerBags('2 in / 0 on');
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    // Save is only enabled while an ambiguous score still carries its bag
    // answer, so an enabled button proves both survived the failure.
    expect(screen.getByRole('button', { name: /save round/i })).toBeEnabled();
    expect(screen.getByTestId('net-preview')).toHaveTextContent('Baggers +6');
    expect(screen.getByRole('button', { name: '2 in / 0 on' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('drops kept scores and reports it when the round moves on', async () => {
    onSubmit.mockRejectedValue(new Error('Failed to fetch'));
    const { rerender } = renderInput();

    await tapScore('Baggers', 8);
    await tapScore('Tossers', 5);
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(screen.getByTestId('net-preview')).toBeInTheDocument();

    rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));

    expect(screen.queryByTestId('net-preview')).not.toBeInTheDocument();
    expect(onSelectionDiscarded).toHaveBeenCalledTimes(1);
  });

  it('ignores the round number moving while the save is still in flight', async () => {
    // Never settles, so the component stays mid-save for the whole test.
    onSubmit.mockReturnValue(new Promise(() => undefined));
    const { rerender } = renderInput();

    await tapScore('Baggers', 8);
    await tapScore('Tossers', 5);
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    // This is the optimistic round bumping the heading, not another scorer.
    rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4', isSubmitting: true }));

    expect(screen.getByTestId('net-preview')).toHaveTextContent('Baggers +3');
    expect(onSelectionDiscarded).not.toHaveBeenCalled();
  });

  it('says nothing when the round moved on because this scorer saved it', async () => {
    // The save is away but its promise has not resolved, so the grids still hold
    // the taps. The mutation can report itself finished a render before they are
    // cleared, and the optimistic round has already moved the heading on. That
    // gap used to announce the scorer's own round as scores taken away.
    let settle: () => void = () => undefined;
    onSubmit.mockReturnValue(
      new Promise<void>((resolve) => {
        settle = resolve;
      })
    );
    const { rerender } = renderInput();

    await tapScore('Baggers', 8);
    await tapScore('Tossers', 5);
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));

    expect(onSelectionDiscarded).not.toHaveBeenCalled();
    settle();
  });

  it('still reports another scorer taking the round while scores are tapped', async () => {
    const { rerender } = renderInput();

    // Tapped but never saved, so the round can only have moved on elsewhere.
    await tapScore('Baggers', 8);
    await tapScore('Tossers', 5);

    rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));

    expect(onSelectionDiscarded).toHaveBeenCalledTimes(1);
  });

  it('says nothing when the round moves on with no scores tapped', () => {
    const { rerender } = renderInput();

    rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));

    expect(screen.queryByTestId('net-preview')).not.toBeInTheDocument();
    expect(onSelectionDiscarded).not.toHaveBeenCalled();
  });

  // `isSubmitting` comes back from the parent a render later, so it cannot stop
  // the second press of one moment.
  describe('one press, one round', () => {
    const saveButton = () => screen.getByRole('button', { name: /save round/i });
    /** Two presses with no render between them: in the same tick, or one later. */
    const pressTwice = async (sameTick = true) => {
      const button = saveButton();
      await act(async () => {
        button.click();
        if (!sameTick) await Promise.resolve();
        button.click();
      });
    };

    it.each([
      ['with a signal, in one tick', 'saved', true],
      ['with a signal, a tick later', 'saved', false],
      ['with no signal, in one tick', 'queued', true],
      ['with no signal, a tick later', 'queued', false],
    ] as const)('files a double press once: %s', async (_name, outcome, sameTick) => {
      onSubmit.mockResolvedValue(outcome);
      renderInput();
      await tapScore('Baggers', 8);
      await tapScore('Tossers', 5);
      await pressTwice(sameTick);

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(within(grid('Baggers')).queryByRole('button', { pressed: true })).toBeNull();
    });

    it('takes the next round at once', async () => {
      onSubmit.mockResolvedValue('queued');
      const { rerender } = renderInput();
      await tapScore('Baggers', 8);
      await tapScore('Tossers', 5);
      await userEvent.click(saveButton());
      rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));

      await tapScore('Baggers', 0);
      await tapScore('Tossers', 9);
      await userEvent.click(saveButton());

      expect(onSubmit).toHaveBeenCalledTimes(2);
      expect(onSubmit).toHaveBeenLastCalledWith(
        expect.objectContaining({ team1Score: 0, team2Score: 9 })
      );
    });

    it('can try again after each refusal, with the taps still there', async () => {
      onSubmit.mockRejectedValueOnce(new Error('no')).mockRejectedValueOnce(new Error('no'));
      onSubmit.mockResolvedValue('saved');
      renderInput();
      await tapScore('Baggers', 8);
      await tapScore('Tossers', 5);
      for (const calls of [1, 2, 3]) {
        await pressTwice();
        expect(onSubmit).toHaveBeenCalledTimes(calls);
        expect(onSubmit).toHaveBeenLastCalledWith(
          expect.objectContaining({ team1Score: 8, team2Score: 5 })
        );
      }
      expect(saveButton()).toBeDisabled();
    });

    // The browser said there was a signal, and there was none: the save waits,
    // and its answer comes when the next round is already on the screen.
    it.each(['saved', 'refused'])('a late answer (%s) leaves the next round alone', async (end) => {
      let settle: () => void = () => undefined;
      onSubmit.mockReturnValue(
        new Promise((resolve, reject) => {
          settle = () => (end === 'saved' ? resolve('saved') : reject(new Error('no')));
        })
      );
      const { rerender } = renderInput();
      await tapScore('Baggers', 8);
      await tapScore('Tossers', 5);
      await userEvent.click(saveButton());
      rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));
      await tapScore('Baggers', 2);
      await act(async () => {
        settle();
        await Promise.resolve();
      });

      expect(within(grid('Baggers')).getByRole('button', { pressed: true })).toHaveTextContent('2');
      expect(screen.queryByText(/did not save/)).not.toBeInTheDocument();
      expect(onSelectionDiscarded).not.toHaveBeenCalled();
    });
  });

  it('disables everything while a round is being saved', () => {
    renderInput({ isSubmitting: true });

    expect(screen.getByRole('button', { name: /saving/i })).toBeDisabled();
    const team1Grid = grid('Baggers');
    for (const button of team1Grid.querySelectorAll('button')) {
      expect(button).toBeDisabled();
    }
  });
  // UX audit LS-03: the venue is where the connection drops, and a reload there
  // used to mean re-entering the round from memory.
  describe('the round kept for a reload', () => {
    it('hands the taps back after a reload of the same round', () => {
      saveRoundDraft({
        gameId: 'game-1',
        roundNumber: 3,
        team1: { score: 9, bagsIn: undefined },
        team2: { score: 0, bagsIn: undefined },
      });

      renderInput();

      expect(within(grid('Baggers')).getByRole('button', { name: '9' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      expect(within(grid('Tossers')).getByRole('button', { name: '0' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });

    it('does not offer a round the scorer is no longer on', () => {
      saveRoundDraft({
        gameId: 'game-1',
        roundNumber: 2,
        team1: { score: 9, bagsIn: undefined },
        team2: { score: 0, bagsIn: undefined },
      });

      renderInput();

      expect(within(grid('Baggers')).getByRole('button', { name: '9' })).toHaveAttribute(
        'aria-pressed',
        'false'
      );
    });

    it('keeps a copy as each score is tapped', async () => {
      renderInput();

      await tapScore('Baggers', 9);

      expect(loadRoundDraft('game-1', 3)?.team1.score).toBe(9);
    });

    it('lets go of the copy once the round is recorded', async () => {
      onSubmit.mockResolvedValue('saved');
      renderInput();

      await tapScore('Baggers', 9);
      await tapScore('Tossers', 0);
      await userEvent.click(screen.getByRole('button', { name: /save round/i }));

      await waitFor(() => expect(loadRoundDraft('game-1', 3)).toBeNull());
    });

    it('holds on to the copy while the round is only queued', async () => {
      onSubmit.mockResolvedValue('queued');
      renderInput();

      await tapScore('Baggers', 9);
      await tapScore('Tossers', 0);
      await userEvent.click(screen.getByRole('button', { name: /save round/i }));

      // The grids clear so the next round can be entered, but nothing has
      // reached the league, so the copy has to survive a reload.
      await waitFor(() =>
        expect(within(grid('Baggers')).getByRole('button', { name: '9' })).toHaveAttribute(
          'aria-pressed',
          'false'
        )
      );
      expect(loadRoundDraft('game-1', 3)?.team1.score).toBe(9);
    });

    it('keeps the copy when the save fails, alongside the taps on screen', async () => {
      onSubmit.mockRejectedValue(new Error('Failed to fetch'));
      renderInput();

      await tapScore('Baggers', 9);
      await tapScore('Tossers', 0);
      await userEvent.click(screen.getByRole('button', { name: /save round/i }));

      await waitFor(() => expect(onSubmit).toHaveBeenCalled());
      expect(loadRoundDraft('game-1', 3)?.team1.score).toBe(9);
    });

    // The offline save advances the round number itself the moment it queues,
    // which used to run the round-moved path and delete the copy it had just
    // deliberately kept.
    it('keeps the copy when the queued round advances the round number', async () => {
      onSubmit.mockResolvedValue('queued');
      const { rerender } = renderInput();

      await tapScore('Baggers', 9);
      await tapScore('Tossers', 0);
      await userEvent.click(screen.getByRole('button', { name: /save round/i }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalled());

      // The optimistic round lands, so the panel moves on to round 4.
      rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));

      expect(loadRoundDraft('game-1', 3)?.team1.score).toBe(9);
      // And nobody is told their taps were taken away: they filed them.
      expect(onSelectionDiscarded).not.toHaveBeenCalled();
    });

    // The round a scorer queues is kept for a reload, and the round number
    // moves on the moment it queues — so they are tapping the next round while
    // the last one is still held. One slot per game meant that first tap wrote
    // over the held round's only copy, and a tab that then died took the round
    // with it.
    it('keeps a queued round while the next round is being tapped', async () => {
      onSubmit.mockResolvedValue('queued');
      const { rerender } = renderInput();

      await tapScore('Baggers', 9);
      await tapScore('Tossers', 0);
      await userEvent.click(screen.getByRole('button', { name: /save round/i }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalled());

      rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));
      await tapScore('Baggers', 4);

      expect(loadRoundDraft('game-1', 3)?.team1.score).toBe(9);
      expect(loadRoundDraft('game-1', 4)?.team1.score).toBe(4);
    });

    // The whole point of keeping it: the tab dies, and the round comes back.
    it('hands a queued round back after a reload that finds the round unrecorded', async () => {
      onSubmit.mockResolvedValue('queued');
      const { rerender, unmount } = renderInput();

      await tapScore('Baggers', 9);
      await tapScore('Tossers', 0);
      await userEvent.click(screen.getByRole('button', { name: /save round/i }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalled());

      rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));
      await tapScore('Baggers', 4);
      unmount();

      // The held save never reached the league, so the server still puts the
      // scorer on round 3 — with their taps, not an empty grid.
      renderInput();
      expect(within(grid('Baggers')).getByRole('button', { name: '9' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });

    // The signal comes back, the held round is sent, and the league refuses it.
    // The optimistic round rolls back, so the number the scorer is on comes
    // back to the round they filed. Their grids were emptied when it queued, so
    // this copy is the only record of the taps left anywhere.
    it('keeps the copy when a held round is refused and the round comes back', async () => {
      onSubmit.mockResolvedValue('queued');
      const { rerender } = renderInput();

      await tapScore('Baggers', 9);
      await tapScore('Tossers', 0);
      await userEvent.click(screen.getByRole('button', { name: /save round/i }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalled());

      rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));
      rerender(inputElement({ roundNumber: 3, roundKey: 'game-1:3' }));

      expect(loadRoundDraft('game-1', 3)?.team1.score).toBe(9);
      expect(loadRoundDraft('game-1', 3)?.team2.score).toBe(0);
      // Nothing was taken away from them, so nothing is announced.
      expect(onSelectionDiscarded).not.toHaveBeenCalled();
    });

    // Same start, but the held round was refused because another scorer had
    // already filed round 3. The round number comes back and then moves on
    // again, and that second move is somebody else's — so the copy goes.
    it('drops the copy once the round moves on again after coming back', async () => {
      onSubmit.mockResolvedValue('queued');
      const { rerender } = renderInput();

      await tapScore('Baggers', 9);
      await tapScore('Tossers', 0);
      await userEvent.click(screen.getByRole('button', { name: /save round/i }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalled());

      rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));
      rerender(inputElement({ roundNumber: 3, roundKey: 'game-1:3' }));
      // The refetch after the refusal puts the other scorer's round 3 in place.
      rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));

      expect(loadRoundDraft('game-1', 3)).toBeNull();
    });

    // An undo moves the round number backwards as well, and that really is the
    // round being taken away — so it must not be mistaken for a held save of
    // this scorer's coming back.
    it('still reports an undo that takes the round back, with scores tapped', async () => {
      const { rerender } = renderInput({ roundNumber: 5, roundKey: 'game-1:5' });

      await tapScore('Baggers', 9);
      await waitFor(() => expect(loadRoundDraft('game-1', 5)).not.toBeNull());

      // Somebody undoes round 4, so the round on screen goes back to 4.
      rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));

      expect(onSelectionDiscarded).toHaveBeenCalled();
      expect(loadRoundDraft('game-1', 5)).toBeNull();
    });

    it('drops the copy when the round moves on under the scorer', async () => {
      onSubmit.mockRejectedValue(new Error('Failed to fetch'));
      const { rerender } = renderInput();

      await tapScore('Baggers', 9);
      await waitFor(() => expect(loadRoundDraft('game-1', 3)).not.toBeNull());

      rerender(inputElement({ roundNumber: 4, roundKey: 'game-1:4' }));

      expect(loadRoundDraft('game-1', 3)).toBeNull();
    });
  });
});
