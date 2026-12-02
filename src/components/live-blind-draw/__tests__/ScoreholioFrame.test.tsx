import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ScoreholioFrame } from '../ScoreholioFrame';

const SRC = 'https://app.scoreholio.com/d';
const frame = () => document.querySelector('iframe') as HTMLIFrameElement;

describe('ScoreholioFrame', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows the error with Retry after 15 seconds without a load', () => {
    render(<ScoreholioFrame src={SRC} title="Dashboard" />);
    expect(screen.getByText('Loading live scores…')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(15000));
    expect(screen.getByText('Live scores did not load.')).toBeInTheDocument();
  });

  it('Retry loads a new frame', () => {
    render(<ScoreholioFrame src={SRC} title="Dashboard" />);
    act(() => vi.advanceTimersByTime(15000));
    const first = frame();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(frame()).not.toBe(first);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not time out once the frame loads', () => {
    render(<ScoreholioFrame src={SRC} title="Dashboard" variant="widget" />);
    fireEvent.load(frame());
    act(() => vi.advanceTimersByTime(15000));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('Loading live scores…')).toBeNull();
  });

  it('shows offline, then reloads the frame when the connection returns', () => {
    render(<ScoreholioFrame src={SRC} title="Dashboard" />);
    const first = frame();
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByText('You are offline.')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByText('You are offline.')).toBeNull();
    expect(frame()).not.toBe(first);
  });
});
