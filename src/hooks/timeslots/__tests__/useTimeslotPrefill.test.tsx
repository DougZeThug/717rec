import { act, render, renderHook } from '@testing-library/react';
import React from 'react';
import {
  type Location,
  MemoryRouter,
  type NavigateFunction,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router';
import { describe, expect, it } from 'vitest';

import { type TimeslotPrefill, useTimeslotPrefill } from '../useTimeslotPrefill';

const TEAM_ID = '3f1b2c8e-5a41-4c9d-9f2a-77b0d6e8c123';
const OTHER_TEAM_ID = '8c2d4a19-6b03-4f77-a1e5-902c4b7d3e81';

const renderPrefill = (entry: string) => {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <MemoryRouter initialEntries={[entry]}>{children}</MemoryRouter>
  );

  return renderHook(
    () => {
      const [, setSearchParams] = useSearchParams();
      return {
        prefill: useTimeslotPrefill(),
        search: useLocation().search,
        /** Stands in for a second approval changing only the query string. */
        setSearch: (next: string) => setSearchParams(new URLSearchParams(next)),
      };
    },
    { wrapper }
  );
};

describe('useTimeslotPrefill', () => {
  it('reads the night, the team and the block out of the address', () => {
    const { result } = renderPrefill(
      `/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00%20PM`
    );

    expect(result.current.prefill.teamId).toBe(TEAM_ID);
    expect(result.current.prefill.slot).toBe('7:00 PM');
    expect(result.current.prefill.hasPrefill).toBe(true);
  });

  // Noon, not midnight: the night is later combined with a time of day, and a
  // midnight base is one daylight-saving hour from becoming the day before.
  it('reads the night as local noon on the day named', () => {
    const { result } = renderPrefill(`/admin/timeslots?date=2026-09-17&team=${TEAM_ID}`);
    const night = result.current.prefill.date as Date;

    expect(night.getFullYear()).toBe(2026);
    expect(night.getMonth()).toBe(8);
    expect(night.getDate()).toBe(17);
    expect(night.getHours()).toBe(12);
  });

  it('ignores a day that does not exist', () => {
    const { result } = renderPrefill(`/admin/timeslots?date=2026-02-31&team=${TEAM_ID}`);

    expect(result.current.prefill.date).toBeNull();
  });

  it.each(['not-a-date', '17-09-2026', ''])('ignores %s as a night', (value) => {
    const { result } = renderPrefill(`/admin/timeslots?date=${value}&team=${TEAM_ID}`);

    expect(result.current.prefill.date).toBeNull();
  });

  it('ignores a team that is not an id', () => {
    const { result } = renderPrefill('/admin/timeslots?date=2026-09-17&team=3-amigos');

    expect(result.current.prefill.teamId).toBeNull();
    expect(result.current.prefill.hasPrefill).toBe(false);
  });

  // Only a time that starts a block can be booked. 9:30 PM is a real stored
  // time and starts none, so it is not accepted as an instruction.
  it.each(['9:30 PM', '7ish', 'BYE WEEK', 'lunchtime'])('ignores %s as a block', (value) => {
    const { result } = renderPrefill(
      `/admin/timeslots?team=${TEAM_ID}&slot=${encodeURIComponent(value)}`
    );

    expect(result.current.prefill.slot).toBeNull();
  });

  it('accepts a bye', () => {
    const { result } = renderPrefill(`/admin/timeslots?team=${TEAM_ID}&slot=BYE`);

    expect(result.current.prefill.slot).toBe('BYE');
  });

  it('takes the instruction out of the address when it is cleared', () => {
    const { result } = renderPrefill(
      `/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00%20PM`
    );

    act(() => result.current.prefill.clear());

    expect(result.current.search).toBe('');
    expect(result.current.prefill.hasPrefill).toBe(false);
    expect(result.current.prefill.teamId).toBeNull();
  });

  it('leaves anything else in the address alone', () => {
    const { result } = renderPrefill(`/admin/timeslots?team=${TEAM_ID}&keep=this`);

    act(() => result.current.prefill.clear());

    expect(result.current.search).toBe('?keep=this');
  });

  // Clearing takes the instruction out of the address, so re-reading it cannot
  // put a dismissed card back — the instruction is gone, not just ignored.
  it('stays cleared even though the address is read on every render', () => {
    const { result, rerender } = renderPrefill(`/admin/timeslots?team=${TEAM_ID}&slot=BYE`);

    act(() => result.current.prefill.clear());
    rerender();

    expect(result.current.prefill.hasPrefill).toBe(false);
  });

  // A second approval can arrive while Timeslots is already open. Reading the
  // address once left it changed with nothing on screen.
  it('picks up a second instruction without being remounted', () => {
    const { result } = renderPrefill(`/admin/timeslots?team=${TEAM_ID}&slot=BYE`);

    act(() => result.current.prefill.clear());
    expect(result.current.prefill.hasPrefill).toBe(false);

    act(() => result.current.setSearch(`?date=2026-09-24&team=${OTHER_TEAM_ID}&slot=7%3A00%20PM`));

    expect(result.current.prefill.hasPrefill).toBe(true);
    expect(result.current.prefill.teamId).toBe(OTHER_TEAM_ID);
    expect(result.current.prefill.slot).toBe('7:00 PM');
    expect(result.current.prefill.dateKey).toBe('2026-09-24');
  });

  it('carries the words a team used when they name no block', () => {
    const { result } = renderPrefill(
      `/admin/timeslots?team=${TEAM_ID}&asked=${encodeURIComponent('as early as possible')}`
    );

    expect(result.current.prefill.askedFor).toBe('as early as possible');
    expect(result.current.prefill.slot).toBeNull();
  });

  it('takes the words out of the address along with the rest', () => {
    const { result } = renderPrefill(`/admin/timeslots?team=${TEAM_ID}&asked=7ish`);

    act(() => result.current.prefill.clear());

    expect(result.current.search).toBe('');
    expect(result.current.prefill.askedFor).toBeNull();
  });

  it('reports no night when the address names none', () => {
    const { result } = renderPrefill(`/admin/timeslots?team=${TEAM_ID}`);

    expect(result.current.prefill.dateKey).toBeNull();
  });
});

// A move takes a moment to save. Its `clear` runs after that, and by then the
// address can hold something else.
describe('useTimeslotPrefill, clearing after the address has changed', () => {
  const FIRST = `/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00+PM`;

  /** The section and the router apart, so either can change without the other. */
  const renderSection = (entry: string) => {
    const seen = {} as {
      prefill: TimeslotPrefill;
      location: Location;
      navigate: NavigateFunction;
    };
    const Section = () => {
      const prefill = useTimeslotPrefill();
      React.useEffect(() => {
        seen.prefill = prefill;
      });
      return null;
    };
    const RouterProbe = () => {
      const location = useLocation();
      const navigate = useNavigate();
      React.useEffect(() => {
        seen.location = location;
        seen.navigate = navigate;
      });
      return null;
    };
    const page = (withSection: boolean) => (
      <MemoryRouter initialEntries={[entry]}>
        <RouterProbe />
        {withSection && <Section />}
      </MemoryRouter>
    );

    const { rerender } = render(page(true));
    return {
      seen,
      goTo: (to: string, state?: unknown) =>
        act(async () => {
          await seen.navigate(to, { state });
        }),
      closeSection: () => rerender(page(false)),
    };
  };

  it.each([
    ['another night', `/admin/timeslots?date=2026-09-24&team=${TEAM_ID}&slot=7%3A00+PM`],
    ['another team', `/admin/timeslots?date=2026-09-17&team=${OTHER_TEAM_ID}&slot=7%3A00+PM`],
    ['another block', `/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=8%3A00+PM`],
    ['other words', `${FIRST}&asked=7ish`],
    // The raw text decides: an empty field is not the same as no field.
    ['an empty field', `${FIRST}&asked=`],
  ])('does not clear a newer instruction that names %s', async (_name, second) => {
    const { seen, goTo } = renderSection(FIRST);
    const clearFirst = seen.prefill.clear;

    await goTo(second);
    const { key } = seen.location;
    act(() => clearFirst());

    expect(seen.location.pathname + seen.location.search).toBe(second);
    // The same key: it did not navigate at all, not even to the same address.
    expect(seen.location.key).toBe(key);

    act(() => seen.prefill.clear());
    expect(seen.location.search).toBe('');
  });

  it('keeps the newest value of everything else in the address', async () => {
    const { seen, goTo } = renderSection(`${FIRST}&keep=old#before`);
    const clearFirst = seen.prefill.clear;

    await goTo(`${FIRST}&keep=new&more=1#after`, { from: 'toast' });
    act(() => clearFirst());

    expect(seen.location.pathname).toBe('/admin/timeslots');
    expect(seen.location.search).toBe('?keep=new&more=1');
    expect(seen.location.hash).toBe('#after');
    expect(seen.location.state).toEqual({ from: 'toast' });
    expect(seen.prefill.hasPrefill).toBe(false);
  });

  it('does not navigate when the address is another page now', async () => {
    const { seen, goTo } = renderSection(FIRST);
    const clearFirst = seen.prefill.clear;

    // The same four fields, on a page they do not instruct.
    await goTo(FIRST.replace('/admin/timeslots', '/admin/requests'));
    const { key } = seen.location;
    act(() => clearFirst());

    expect(seen.location.pathname).toBe('/admin/requests');
    expect(seen.location.key).toBe(key);
  });

  it('does not navigate once the section has closed', () => {
    const { seen, closeSection } = renderSection(FIRST);
    const clearFirst = seen.prefill.clear;
    const { key } = seen.location;

    closeSection();
    act(() => clearFirst());

    expect(seen.location.pathname + seen.location.search).toBe(FIRST);
    expect(seen.location.key).toBe(key);
  });
});
