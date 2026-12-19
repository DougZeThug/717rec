import { act, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useFitsWidth } from '../useFitsWidth';

// jsdom does no layout: the element's width is given here.
const width = (px: number) =>
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(px);

const Box: React.FC<{ min: number }> = ({ min }) => {
  const { ref, fits } = useFitsWidth<HTMLDivElement>(min);
  return (
    <div ref={ref} data-testid="box">
      {fits ? 'table' : 'cards'}
    </div>
  );
};

describe('useFitsWidth', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fits when the element is at least as wide as needed', () => {
    width(858);
    render(<Box min={858} />);
    expect(screen.getByTestId('box')).toHaveTextContent('table');
  });

  it('does not fit when the element is narrower (768 window, about 672px card)', () => {
    width(672);
    render(<Box min={858} />);
    expect(screen.getByTestId('box')).toHaveTextContent('cards');
  });

  it('counts width 0 (no layout yet) as fits', () => {
    width(0);
    render(<Box min={858} />);
    expect(screen.getByTestId('box')).toHaveTextContent('table');
  });

  it('measures again on window resize when there is no ResizeObserver', () => {
    // jsdom has no ResizeObserver, so the hook falls back to window resize.
    expect(globalThis.ResizeObserver).toBeUndefined();
    width(1000);
    render(<Box min={858} />);
    expect(screen.getByTestId('box')).toHaveTextContent('table');

    width(700);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(screen.getByTestId('box')).toHaveTextContent('cards');
  });

  it('follows a ResizeObserver and stops on unmount', () => {
    let notify: () => void = vi.fn();
    const observe = vi.fn();
    const disconnect = vi.fn();
    // A mock constructor: it keeps the callback so the test can fire it.
    const FakeResizeObserver = vi.fn(function fakeResizeObserver(callback: () => void) {
      notify = callback;
      return { observe, unobserve: vi.fn(), disconnect };
    });
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    width(1000);
    const { unmount } = render(<Box min={858} />);
    expect(observe).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('box')).toHaveTextContent('table');

    width(700);
    act(() => {
      notify();
    });
    expect(screen.getByTestId('box')).toHaveTextContent('cards');

    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
