import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LiveCourtScores, type OverlayCourt } from '../LiveCourtScores';

type OnUpdate = (state: { courts: OverlayCourt[] }) => void;
type OnError = (message: string) => void;

const calls: Array<{ court: number[]; onUpdate: OnUpdate; onError?: OnError }> = [];
const unsubscribe = vi.fn();

const court = (n: number, s1: number, s2: number): OverlayCourt => ({
  court: n,
  label: `Court ${n}`,
  status: 'live',
  round: 2,
  team1: { name: `Team A${n}`, score: s1 },
  team2: { name: `Team B${n}`, score: s2 },
});

beforeEach(() => {
  calls.length = 0;
  unsubscribe.mockClear();
  vi.useFakeTimers();
  window.Scoreholio = {
    court: (target, onUpdate, onError) => {
      calls.push({ court: target.court as number[], onUpdate, onError });
      return { unsubscribe };
    },
  };
});

afterEach(() => {
  vi.useRealTimers();
  delete window.Scoreholio;
});

const flush = () => act(() => Promise.resolve());

describe('LiveCourtScores', () => {
  it('subscribes in groups of 4 courts and shows live scores', async () => {
    render(<LiveCourtScores overlayKey="sh_ovl_x" gameId="g1" courts={[1, 2, 3, 4, 5]} />);
    await flush();
    expect(calls.map((c) => c.court)).toEqual([[1, 2, 3, 4], [5]]);
    act(() => calls[1].onUpdate({ courts: [court(5, 11, 7)] }));
    expect(screen.getByText('Team A5')).toBeInTheDocument();
    expect(screen.getByText('11')).toBeInTheDocument();
  });

  it('times out when one court group never answers', async () => {
    render(<LiveCourtScores overlayKey="sh_ovl_x" gameId="g1" courts={[1, 2, 3, 4, 5]} />);
    await flush();
    act(() => calls[0].onUpdate({ courts: [court(1, 3, 2)] }));
    act(() => vi.advanceTimersByTime(15000));
    expect(screen.getByRole('alert')).toHaveTextContent('taking too long');
  });

  it('does not time out when every group answers', async () => {
    render(<LiveCourtScores overlayKey="sh_ovl_x" gameId="g1" courts={[1, 5, 6, 7, 8]} />);
    await flush();
    act(() => calls[0].onUpdate({ courts: [] }));
    act(() => calls[1].onUpdate({ courts: [] }));
    act(() => vi.advanceTimersByTime(15000));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the Scoreholio error and retries with a new subscription', async () => {
    render(<LiveCourtScores overlayKey="sh_ovl_x" gameId="g1" courts={[1]} />);
    await flush();
    act(() => calls[0].onError?.('Invalid key'));
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid key');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await flush();
    expect(calls).toHaveLength(2);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
