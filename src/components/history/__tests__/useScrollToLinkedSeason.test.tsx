import { act, fireEvent, render } from '@testing-library/react';
import { createMemoryRouter, NavigationType, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The hook keeps one fact per tab (has the first page been drawn?), so each
// test loads a fresh copy of it, as a new tab would.
let useScrollToLinkedSeason: (ready: boolean) => void;
let isReturnToHistory: typeof import('../useScrollToLinkedSeason').isReturnToHistory;

const Page = ({ ready }: { ready: boolean }) => {
  useScrollToLinkedSeason(ready);
  return (
    <main tabIndex={-1}>
      {ready && (
        <>
          <button type="button" id="record-book">
            League Record Book
          </button>
          <h3 id="season-s-fall" tabIndex={-1}>
            Fall 2025
          </h3>
          <button type="button">Other</button>
          <a href="/history#season-s-fall">Season recap</a>
        </>
      )}
    </main>
  );
};

const scrollIntoView = vi.fn();
const flushFrames = () =>
  act(() => {
    vi.advanceTimersByTime(50);
  });

beforeEach(async () => {
  vi.resetModules();
  ({ useScrollToLinkedSeason, isReturnToHistory } = await import('../useScrollToLinkedSeason'));
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout'] });
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  vi.useRealTimers();
});

const renderAt = (entries: string[], ready = true) => {
  const router = createMemoryRouter(
    [
      { path: '/history', element: <Page ready={ready} /> },
      { path: '/playoffs', element: <a href="/history#season-s-fall">Results in History</a> },
    ],
    { initialEntries: entries, initialIndex: entries.length - 1 }
  );
  const view = render(<RouterProvider router={router} />);
  return { router, view };
};

describe('useScrollToLinkedSeason', () => {
  it('scrolls to the linked season and focuses its heading after a link press', async () => {
    const { router } = renderAt(['/playoffs']);
    await act(async () => {
      await router.navigate('/history#season-s-fall');
    });
    flushFrames();

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toHaveAttribute('id', 'season-s-fall');
  });

  it('lands on the season when the tab first opens on a shared link', () => {
    renderAt(['/history#season-s-fall']);
    flushFrames();

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toHaveAttribute('id', 'season-s-fall');
  });

  it('lands on the Record Book by its address', async () => {
    const { router } = renderAt(['/playoffs']);
    await act(async () => {
      await router.navigate('/history#record-book');
    });
    flushFrames();

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toHaveAttribute('id', 'record-book');
  });

  it('gives the Record Book its focus on a return, and leaves the scroll alone', async () => {
    const { router } = renderAt(['/playoffs', '/history#record-book', '/playoffs']);
    await act(async () => {
      await router.navigate(-1);
    });
    flushFrames();

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.activeElement).toHaveAttribute('id', 'record-book');
  });

  it('leaves Back and Forward to the reader’s own scroll position', async () => {
    const { router } = renderAt(['/playoffs', '/history#season-s-fall', '/playoffs']);
    await act(async () => {
      await router.navigate(-1);
    });
    flushFrames();

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('skips a Back to the tab’s first page once that page has been drawn', async () => {
    // The History page asks the same question to decide whether to put the
    // reader's saved scroll position back: no on the first arrival, yes after.
    expect(isReturnToHistory('default', NavigationType.Pop)).toBe(false);
    const { router } = renderAt(['/history#season-s-fall']);
    flushFrames();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(isReturnToHistory('default', NavigationType.Pop)).toBe(true);
    expect(isReturnToHistory('k1', NavigationType.Push)).toBe(false);

    await act(async () => {
      await router.navigate('/playoffs');
    });
    await act(async () => {
      await router.navigate(-1);
    });
    flushFrames();

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('waits for the seasons, and does nothing for a plain /history or an unknown id', () => {
    renderAt(['/history#season-s-fall'], false);
    flushFrames();
    expect(scrollIntoView).not.toHaveBeenCalled();

    renderAt(['/history']);
    flushFrames();
    renderAt(['/history#season-s-gone']);
    flushFrames();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('holds the heading in place while the cards above it grow, until the reader acts', () => {
    const observed: Array<() => void> = [];
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          observed.push(callback);
        }
        observe = vi.fn();
        disconnect = disconnect;
      }
    );
    try {
      renderAt(['/history#season-s-fall']);
      flushFrames();
      expect(scrollIntoView).toHaveBeenCalledTimes(1);

      // A card above loads and grows: the heading is put back at the top.
      observed[0]();
      expect(scrollIntoView).toHaveBeenCalledTimes(2);
      expect(scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'auto', block: 'start' });

      // The reader scrolls: the page is theirs again.
      window.dispatchEvent(new Event('wheel'));
      expect(disconnect).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('lets go of the heading after a few seconds on its own', () => {
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        disconnect = disconnect;
      }
    );
    try {
      renderAt(['/history#season-s-fall']);
      flushFrames();
      expect(disconnect).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(4000);
      });
      expect(disconnect).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('takes a link on the same page to its season, focus moving from the pressed link', async () => {
    const { router, view } = renderAt(['/history']);
    flushFrames();
    expect(scrollIntoView).not.toHaveBeenCalled();

    view.getByRole('link', { name: 'Season recap' }).focus();
    await act(async () => {
      await router.navigate('/history#season-s-fall');
    });
    flushFrames();

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toHaveAttribute('id', 'season-s-fall');

    // The same link again is a new arrival: it scrolls again.
    view.getByRole('link', { name: 'Season recap' }).focus();
    await act(async () => {
      await router.navigate('/history#season-s-fall');
    });
    flushFrames();
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
  });

  it('puts the reader back where they pressed a same-page link, on that link, on Back', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(640);
    try {
      const { router, view } = renderAt(['/history']);
      flushFrames();
      const link = view.getByRole('link', { name: 'Season recap' });
      link.focus();
      await act(async () => {
        await router.navigate('/history#season-s-fall');
      });
      flushFrames();
      expect(document.activeElement).toHaveAttribute('id', 'season-s-fall');

      await act(async () => {
        await router.navigate(-1);
      });
      flushFrames();

      expect(scrollTo).toHaveBeenLastCalledWith({ top: 640, left: 0, behavior: 'instant' });
      expect(document.activeElement).toBe(link);
      // Back is not a new arrival: no second scroll to the season.
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    } finally {
      scrollTo.mockRestore();
      scrollY.mockRestore();
    }
  });

  // Safari (WebKit) does not focus a link on a click, so the pressed link is
  // found from the click itself, not from the focused element.
  it('finds the pressed link from the click where the browser does not focus it', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(640);
    // jsdom cannot follow a link; the router navigation below stands in for it.
    const stayOnPage = (event: MouseEvent) => event.preventDefault();
    document.addEventListener('click', stayOnPage);
    try {
      const { router, view } = renderAt(['/history']);
      flushFrames();
      const link = view.getByRole('link', { name: 'Season recap' });
      fireEvent.click(link);
      expect(document.activeElement).not.toBe(link);
      await act(async () => {
        await router.navigate('/history#season-s-fall');
      });
      flushFrames();
      expect(document.activeElement).toHaveAttribute('id', 'season-s-fall');

      await act(async () => {
        await router.navigate(-1);
      });
      flushFrames();

      expect(scrollTo).toHaveBeenLastCalledWith({ top: 640, left: 0, behavior: 'instant' });
      expect(document.activeElement).toBe(link);
    } finally {
      document.removeEventListener('click', stayOnPage);
      scrollTo.mockRestore();
      scrollY.mockRestore();
    }
  });

  it('puts the reader back with the plain scroll call where the browser refuses the options form', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation((arg?: unknown) => {
      if (typeof arg === 'object') throw new TypeError('options form not supported');
    });
    const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(640);
    try {
      const { router, view } = renderAt(['/history']);
      flushFrames();
      view.getByRole('link', { name: 'Season recap' }).focus();
      await act(async () => {
        await router.navigate('/history#season-s-fall');
      });
      flushFrames();
      await act(async () => {
        await router.navigate(-1);
      });
      flushFrames();

      expect(scrollTo).toHaveBeenLastCalledWith(0, 640);
    } finally {
      scrollTo.mockRestore();
      scrollY.mockRestore();
    }
  });

  it('never takes focus from something the reader chose', async () => {
    const { router, view } = renderAt(['/playoffs']);
    await act(async () => {
      await router.navigate('/history#season-s-fall');
    });
    view.getByRole('button', { name: 'Other' }).focus();
    flushFrames();

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toHaveTextContent('Other');
  });
});
