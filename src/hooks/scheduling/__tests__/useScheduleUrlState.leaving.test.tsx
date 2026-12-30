import { format } from 'date-fns';
import React, { useLayoutEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createBrowserRouter, RouterProvider, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { useScheduleUrlState } from '../useScheduleUrlState';

/**
 * The reader goes to another address while the page is still choosing its night. The browser
 * has the new address at once, and React draws it some milliseconds later. These tests run
 * React and a real browser router: act() would hide that gap, and a memory router has no address.
 */

const OPENING = new Date(2026, 8, 17);
const GUESS = '?date=2026-09-10';
const LINK = '/schedule?date=2026-08-27&q=pin';

/** The page's data comes with this address, in one and the same draw. */
let readyWith: string | null = null;

const Probe = () => {
  const { nightStatus, selectedDate, setSelectedDate, searchTerm, setSearchTerm } =
    useScheduleUrlState(() => new Date(2026, 8, 10));
  const { search } = useLocation();

  // As the Schedule page moves off its guess.
  useLayoutEffect(() => {
    if (nightStatus === 'guess' && search === readyWith) setSelectedDate(OPENING, true);
  }, [nightStatus, search, setSelectedDate]);

  return (
    <>
      <button data-do="open" onClick={() => setSelectedDate(OPENING, true)} />
      <button data-do="type" onClick={() => setSearchTerm((text) => `${text}a`)} />
      <output data-search={search}>{`${format(selectedDate, 'yyyy-MM-dd')} ${searchTerm}`}</output>
    </>
  );
};

const press = (name: string) =>
  document.querySelector<HTMLButtonElement>(`[data-do="${name}"]`)?.click();
const shown = () => document.querySelector('output')?.textContent;
/** The address of the last draw, which can be older than the router's. */
const drawnSearch = () => document.querySelector('output')?.dataset.search;
const address = () => window.location.pathname + window.location.search;

const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
const wasActEnvironment = actEnvironment.IS_REACT_ACT_ENVIRONMENT;
let stop: () => void = () => undefined;

/** Ends when the page's guess is in the address, in the router and, as a rule, on screen. */
const start = async ({ isDrawn = true } = {}) => {
  window.history.replaceState(null, '', '/schedule');
  const router = createBrowserRouter([
    { path: '/schedule', element: <Probe /> },
    { path: '/teams', element: <output>Teams</output> },
  ]);
  const written = new Promise<void>((resolve) => {
    router.subscribe(({ location }) => {
      if (location.search === GUESS) resolve();
    });
  });
  const root: Root = createRoot(document.body.appendChild(document.createElement('div')));
  stop = () => {
    root.unmount();
    router.dispose();
  };
  root.render(<RouterProvider router={router} />);
  await written;
  expect(address()).toBe(`/schedule${GUESS}`);
  if (isDrawn) await vi.waitFor(() => expect(drawnSearch()).toBe(GUESS));
};

/** The browser has the new address. The router hears of it with `arrive`. */
const goTo = (to: string) => window.history.pushState({ key: 'theirs', idx: 1 }, '', to);
const arrive = () =>
  window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));

describe('useScheduleUrlState: the reader leaves while the page chooses its night', () => {
  beforeAll(() => {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });
  afterAll(() => {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = wasActEnvironment;
  });
  afterEach(() => {
    stop();
    document.body.innerHTML = '';
    readyWith = null;
  });

  it('does not write its night over the address the reader just went to', async () => {
    await start();
    goTo(LINK);
    press('open');
    await vi.waitFor(() => expect(shown()).toBe('2026-09-17 '));
    expect(address()).toBe(LINK);

    arrive();
    await vi.waitFor(() => expect(shown()).toBe('2026-08-27 pin'));
    expect(address()).toBe(LINK);
  });

  it('takes the address the reader went to, also before its own first write is drawn', async () => {
    await start({ isDrawn: false });
    expect(drawnSearch()).toBe('');
    goTo(LINK);
    press('open');
    await vi.waitFor(() => expect(drawnSearch()).toBe(GUESS));
    expect(address()).toBe(LINK);

    arrive();
    await vi.waitFor(() => expect(shown()).toBe('2026-08-27 pin'));
    expect(address()).toBe(LINK);
  });

  it('does not pull the reader back from another page', async () => {
    await start();
    goTo('/teams');
    press('open');
    await vi.waitFor(() => expect(shown()).toBe('2026-09-17 '));

    arrive();
    await vi.waitFor(() => expect(shown()).toBe('Teams'));
    expect(address()).toBe('/teams');
  });

  it('shows the night of the address when the page is ready in that same draw', async () => {
    await start();
    readyWith = '?date=2026-08-27&q=pin';
    goTo(LINK);
    arrive();

    await vi.waitFor(() => expect(shown()).toBe('2026-08-27 pin'));
    expect(address()).toBe(LINK);
  });

  it('still writes the next letter while its own last write is on its way', async () => {
    await start();
    const before = window.history.state.key;
    press('type');
    for (let turn = 0; window.history.state.key === before && turn < 50; turn += 1) {
      await Promise.resolve();
    }
    expect(address()).toBe('/schedule?date=2026-09-10&q=a');
    press('type');

    await vi.waitFor(() => expect(address()).toBe('/schedule?date=2026-09-10&q=aa'));
    expect(shown()).toBe('2026-09-10 aa');
  });
});
