import { format } from 'date-fns';
import React, { useLayoutEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { useScheduleUrlState } from '../useScheduleUrlState';

/**
 * A tap that lands between the commit in which the address changed and the
 * hook's reader effect. The router commits a navigation in a transition, so
 * the effect runs a moment later, and a tap can land in between, most often
 * just after the hook's own write comes back. act() would flush both at once
 * and hide the gap, so these tests run React and the router for real.
 */

type Tap = 'night-17' | 'night-24' | 'comp' | 'search' | 'mine' | 'slot';

/** Tap these controls once the address first reads `when`, before the effect runs. */
let tapInTheGap: { when: string; tap: Tap | Tap[] } | null = null;
let tappedInTheGap = false;

const press = (tap: Tap) => {
  const button = document.querySelector<HTMLButtonElement>(`[data-tap="${tap}"]`);
  if (!button) throw new Error(`No "${tap}" button on screen`);
  button.click();
};

const Probe = () => {
  const state = useScheduleUrlState(() => new Date(2026, 8, 10));
  const { search } = useLocation();

  // Runs in the commit that shows the new address. A microtask runs before
  // React's passive effects, so the tap lands in the gap.
  useLayoutEffect(() => {
    const plan = tapInTheGap;
    if (!plan || search !== plan.when) return;
    tapInTheGap = null;
    queueMicrotask(() => {
      tappedInTheGap = true;
      for (const tap of [plan.tap].flat()) press(tap);
    });
  });

  return (
    <>
      <button data-tap="night-17" onClick={() => state.setSelectedDate(new Date(2026, 8, 17))} />
      <button data-tap="night-24" onClick={() => state.setSelectedDate(new Date(2026, 8, 24))} />
      <button data-tap="comp" onClick={() => state.setDivision('competitive')} />
      <button data-tap="search" onClick={() => state.setSearchTerm('pin')} />
      <button data-tap="mine" onClick={() => state.setTeam('mine')} />
      <button data-tap="slot" onClick={() => state.setSlot('8:00 PM')} />
      <output data-testid="shown">
        {`${format(state.selectedDate, 'yyyy-MM-dd')} ${state.division}`}
      </output>
      <output data-testid="filters">
        {`${state.searchTerm} ${state.team} ${state.slot ?? 'none'}`}
      </output>
    </>
  );
};

const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
const wasActEnvironment = actEnvironment.IS_REACT_ACT_ENVIRONMENT;

let root: Root | null = null;

const start = async (initialPath: string) => {
  const router = createMemoryRouter([{ path: '/schedule', element: <Probe /> }], {
    initialEntries: [initialPath],
  });
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  root.render(<RouterProvider router={router} />);
  await vi.waitFor(() => expect(document.querySelector('[data-tap]')).not.toBeNull());
  return router;
};

const shown = () => document.querySelector('[data-testid="shown"]')?.textContent;

describe('useScheduleUrlState: a tap just after the address changes', () => {
  beforeAll(() => {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  afterAll(() => {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = wasActEnvironment;
  });

  afterEach(() => {
    root?.unmount();
    root = null;
    document.body.innerHTML = '';
    tapInTheGap = null;
    tappedInTheGap = false;
  });

  it('keeps a night tapped just after the last night tapped reaches the address', async () => {
    const router = await start('/schedule?date=2026-09-03');

    tapInTheGap = { when: '?date=2026-09-17', tap: 'night-24' };
    press('night-17');

    await vi.waitFor(() => expect(tappedInTheGap).toBe(true));
    // The tap used to be set back to the 17th in the same render, so it was
    // never drawn and never written.
    await vi.waitFor(() => expect(router.state.location.search).toBe('?date=2026-09-24'));
    expect(shown()).toBe('2026-09-24 all');
  });

  it('keeps a division tapped just after a night reaches the address', async () => {
    const router = await start('/schedule?date=2026-09-03');

    tapInTheGap = { when: '?date=2026-09-17', tap: 'comp' };
    press('night-17');

    await vi.waitFor(() => expect(tappedInTheGap).toBe(true));
    await vi.waitFor(() =>
      expect(router.state.location.search).toBe('?date=2026-09-17&division=competitive')
    );
    expect(shown()).toBe('2026-09-17 competitive');
  });

  it('keeps a search, a My team tap and an opened slot made just after a night reaches the address', async () => {
    const router = await start('/schedule?date=2026-09-03');

    tapInTheGap = { when: '?date=2026-09-17', tap: ['search', 'mine', 'slot'] };
    press('night-17');

    await vi.waitFor(() => expect(tappedInTheGap).toBe(true));
    await vi.waitFor(() =>
      expect(router.state.location.search).toBe('?date=2026-09-17&q=pin&team=mine&slot=8%3A00+PM')
    );
    expect(document.querySelector('[data-testid="filters"]')?.textContent).toBe('pin mine 8:00 PM');
  });

  // The other half of the rule: a field nobody has touched since the address
  // changed still follows it, so Back, Forward and the nav links keep working.
  it('still follows a navigation to another night and division', async () => {
    const router = await start('/schedule?date=2026-09-03');

    await router.navigate('/schedule?date=2026-09-24&division=intermediate');

    await vi.waitFor(() => expect(shown()).toBe('2026-09-24 intermediate'));
    expect(router.state.location.search).toBe('?date=2026-09-24&division=intermediate');
  });
});
