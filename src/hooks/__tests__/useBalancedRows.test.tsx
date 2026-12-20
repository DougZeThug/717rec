import { act, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useBalancedRows } from '../useBalancedRows';

// jsdom does no layout: the room and the seal size are given here. Seals are
// 40px with a 6px gap, as in the team header on a phone.
const layout = (room: number, item = 40) => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(room);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(item);
};

const Row: React.FC<{ count: number }> = ({ count }) => {
  const { ref, style } = useBalancedRows<HTMLDivElement>(count);
  return (
    <div>
      <div ref={ref} style={{ columnGap: '6px', ...style }} data-testid="row">
        {Array.from({ length: count }, (_, i) => (
          <button key={i} type="button" aria-label={`Seal ${i + 1}`} />
        ))}
      </div>
    </div>
  );
};

const maxWidth = (container: HTMLElement) =>
  (container.querySelector('[data-testid="row"]') as HTMLElement).style.maxWidth;

describe('useBalancedRows', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Cuzzo's Clinic: eight seals came out 6 + 2 at 320px and 7 + 1 at 390px.
  it.each([
    [288, 8, 4, '179px'], // 320 phone: 6 fit, so 4 + 4
    [358, 8, 4, '179px'], // 390 phone: 7 fit, so 4 + 4
    [288, 7, 4, '179px'], // 4 + 3
    [288, 9, 5, '225px'], // 5 + 4
    [150, 9, 3, '133px'], // 3 fit: 3 + 3 + 3
    [288, 12, 6, '271px'], // 320 phone: 6 fit, so 6 + 6
    [358, 12, 6, '271px'], // 390 phone: 7 fit, still 6 + 6 (not 7 + 5)
    [380, 12, 6, '271px'], // 412 phone: 8 fit, still 6 + 6 (not 8 + 4)
  ])('in %ipx, %i seals wrap evenly, %i to a line', (room, count, _perLine, expected) => {
    layout(room);
    const { container } = render(<Row count={count} />);

    expect(maxWidth(container)).toBe(expected);
  });

  it('keeps one line when every seal fits (eight at 412px)', () => {
    layout(380);
    const { container } = render(<Row count={8} />);

    expect(maxWidth(container)).toBe('');
  });

  // Nothing to balance: no seal, or one.
  it.each([0, 1])('leaves a row of %i seals alone', (count) => {
    layout(288);
    const { container } = render(<Row count={count} />);

    expect(maxWidth(container)).toBe('');
  });

  it('leaves the row alone with no layout to measure', () => {
    layout(0, 0);
    const { container } = render(<Row count={8} />);

    expect(maxWidth(container)).toBe('');
  });

  it('measures again when the window is resized', () => {
    layout(380);
    const { container } = render(<Row count={8} />);
    expect(maxWidth(container)).toBe('');

    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(288);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    expect(maxWidth(container)).toBe('179px');
  });

  it('follows a ResizeObserver on the parent and stops on unmount', () => {
    let notify: () => void = vi.fn();
    const observe = vi.fn();
    const disconnect = vi.fn();
    // A mock constructor: it keeps the callback so the test can fire it.
    const FakeResizeObserver = vi.fn(function fakeResizeObserver(callback: () => void) {
      notify = callback;
      return { observe, unobserve: vi.fn(), disconnect };
    });
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    layout(380);
    const { container, unmount } = render(<Row count={8} />);
    expect(observe).toHaveBeenCalledTimes(1);
    expect(maxWidth(container)).toBe('');

    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(288);
    act(() => {
      notify();
    });
    expect(maxWidth(container)).toBe('179px');

    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('measures a row that unmounts and comes back with the same count', () => {
    const Toggle: React.FC<{ shown: boolean }> = ({ shown }) => {
      const { ref, style } = useBalancedRows<HTMLDivElement>(8);
      return (
        <div>
          {shown && (
            <div ref={ref} style={{ columnGap: '6px', ...style }} data-testid="row">
              {Array.from({ length: 8 }, (_, i) => (
                <button key={i} type="button" aria-label={`Seal ${i + 1}`} />
              ))}
            </div>
          )}
        </div>
      );
    };
    layout(288);
    const { container, rerender } = render(<Toggle shown={false} />);
    rerender(<Toggle shown />);

    expect(maxWidth(container)).toBe('179px');
  });
});
