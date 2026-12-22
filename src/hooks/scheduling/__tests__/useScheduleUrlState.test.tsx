import { act, render, renderHook, screen } from '@testing-library/react';
import { format } from 'date-fns';
import React from 'react';
import { Link, MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';

import { useScheduleUrlState } from '../useScheduleUrlState';

const DEFAULT_DATE = new Date(2026, 8, 10); // Thu 10 Sep 2026, local midnight.
const defaultDate = () => DEFAULT_DATE;

const wrapperFor = (initialPath: string) =>
  function Wrapper({ children }: { children: React.ReactNode }) {
    return <MemoryRouter initialEntries={[initialPath]}>{children}</MemoryRouter>;
  };

const renderState = (initialPath = '/schedule') =>
  renderHook(() => useScheduleUrlState(defaultDate), { wrapper: wrapperFor(initialPath) });

describe('useScheduleUrlState', () => {
  it('opens on the guessed night when the address names none', () => {
    const { result } = renderState();

    expect(format(result.current.selectedDate, 'yyyy-MM-dd')).toBe('2026-09-10');
    expect(result.current.searchTerm).toBe('');
    expect(result.current.nightStatus).toBe('guess');
  });

  it('opens on the night in the address', () => {
    const { result } = renderState('/schedule?date=2026-09-03');

    expect(format(result.current.selectedDate, 'yyyy-MM-dd')).toBe('2026-09-03');
    expect(result.current.nightStatus).toBe('named');
  });

  // The Date constructor would roll 31 February forward to March.
  it('ignores an address that names no real date', () => {
    expect(renderState('/schedule?date=not-a-date').result.current.nightStatus).toBe('guess');
    expect(renderState('/schedule?date=2026-02-31').result.current.nightStatus).toBe('guess');
    expect(renderState('/schedule?date=2026-9-3').result.current.nightStatus).toBe('guess');
  });

  it('reads the search text from the address', () => {
    const { result } = renderState('/schedule?q=amigos');

    expect(result.current.searchTerm).toBe('amigos');
  });

  // A midnight-local Date, never `new Date(string)`, or the night shifts by one
  // in timezones behind UTC.
  it('keeps the night in local time', () => {
    const { result } = renderState('/schedule?date=2026-09-03');

    expect(result.current.selectedDate.getHours()).toBe(0);
    expect(result.current.selectedDate.getDate()).toBe(3);
    expect(result.current.selectedDate.getMonth()).toBe(8);
  });
});

/** Reports the address so the writes can be checked. */
const Probe = () => {
  const state = useScheduleUrlState(defaultDate);
  const location = useLocation();
  return (
    <>
      <div data-testid="url">{location.pathname + location.search + location.hash}</div>
      <output>{state.nightStatus}</output>
      <p data-testid="visit">{state.visit}</p>
      <Link to="/schedule">Schedule link</Link>
      <Link to="/schedule?date=2026-08-27">August link</Link>
      <button onClick={() => state.setSelectedDate(new Date(2026, 8, 3))}>pick night</button>
      <button onClick={() => state.setSelectedDate(new Date(2026, 8, 3), true)}>page moves</button>
      <button onClick={() => state.setSearchTerm('amigos')}>search</button>
      <button onClick={() => state.setSearchTerm('')}>clear search</button>
      <button onClick={() => state.setDivision('intermediate')}>pick division</button>
      <button onClick={() => state.setDivision('all')}>every division</button>
      <button onClick={() => state.setTeam('mine')}>my team</button>
      <button onClick={() => state.clearFilters()}>clear filters</button>
      <button onClick={() => state.setSlot('8:00 PM')}>open slot</button>
      <button onClick={() => state.setSlot(null)}>close slot</button>
    </>
  );
};

describe('useScheduleUrlState writes', () => {
  const renderProbe = (initialPath = '/schedule') =>
    render(
      <MemoryRouter initialEntries={[initialPath]}>
        <Probe />
      </MemoryRouter>
    );

  const url = () => screen.getByTestId('url').textContent;

  it('writes the night being looked at, so it can always be linked to', () => {
    renderProbe();

    expect(url()).toBe('/schedule?date=2026-09-10');
  });

  it('follows a night the visitor picks', () => {
    renderProbe();

    act(() => screen.getByText('pick night').click());

    expect(url()).toBe('/schedule?date=2026-09-03');
  });

  it('adds and removes the search text', () => {
    renderProbe('/schedule?date=2026-09-03');

    act(() => screen.getByText('search').click());
    expect(url()).toBe('/schedule?date=2026-09-03&q=amigos');

    act(() => screen.getByText('clear search').click());
    expect(url()).toBe('/schedule?date=2026-09-03');
  });

  // Typing must not fill the Back button with a step per keystroke.
  it('replaces the address rather than adding history', () => {
    renderProbe('/schedule?date=2026-09-03');

    act(() => screen.getByText('search').click());
    act(() => screen.getByText('pick night').click());

    // MemoryRouter starts at index 0; replace-mode writes keep it there.
    expect(window.history.length).toBeGreaterThan(0);
    expect(url()).toBe('/schedule?date=2026-09-03&q=amigos');
  });

  it('leaves an unrelated parameter alone', () => {
    renderProbe('/schedule?date=2026-09-03&ref=email');

    expect(url()).toContain('ref=email');
  });

  // A link to one match (`/schedule#match-m1`) must keep naming it while the
  // page fills in the date and moves to the night of that match.
  it('keeps the match a link names through the page own date writes', () => {
    renderProbe('/schedule#match-m1');
    expect(url()).toBe('/schedule?date=2026-09-10#match-m1');

    act(() => screen.getByText('page moves').click());
    expect(url()).toBe('/schedule?date=2026-09-03#match-m1');
  });

  it('drops that match once the reader picks a night', () => {
    renderProbe('/schedule?date=2026-09-10#match-m1');
    act(() => screen.getByText('pick night').click());
    expect(url()).toBe('/schedule?date=2026-09-03');
  });

  it('drops it for a search too', () => {
    renderProbe('/schedule?date=2026-09-10#match-m1');
    act(() => screen.getByText('search').click());
    expect(url()).toBe('/schedule?date=2026-09-10&q=amigos');
  });
});

// The Schedule link in the menu, pressed while the page is open.
describe('useScheduleUrlState on a new visit', () => {
  const renderProbe = (initialPath = '/schedule') =>
    render(
      <MemoryRouter initialEntries={[initialPath]}>
        <Probe />
      </MemoryRouter>
    );
  const url = () => screen.getByTestId('url').textContent;
  const visit = () => screen.getByTestId('visit').textContent;
  const status = () => screen.getByRole('status').textContent;
  const press = (name: string) => act(() => screen.getByText(name).click());

  it.each(['/schedule', '/schedule?date=2026-08-20'])(
    'asks for the opening night again, after a visit to %s and a pick by hand',
    (path) => {
      renderProbe(path);
      const firstVisit = visit();
      press('pick night');
      press('search');
      expect(status()).toBe('settled');
      expect(visit()).toBe(firstVisit);

      press('Schedule link');

      expect(url()).toBe('/schedule?date=2026-09-10');
      expect(status()).toBe('guess');
      expect(visit()).not.toBe(firstVisit);
    }
  );

  it('writes the night again when the visit lands on the one on screen', () => {
    renderProbe();
    press('Schedule link');
    expect(url()).toBe('/schedule?date=2026-09-10');
  });

  it('is not a new visit when the address names a night', () => {
    renderProbe();
    const firstVisit = visit();
    press('August link');
    expect(url()).toBe('/schedule?date=2026-08-27');
    expect(status()).toBe('settled');
    expect(visit()).toBe(firstVisit);
  });
});

describe('useScheduleUrlState date handling', () => {
  it('stores local midnight whatever time of day it is given', () => {
    const { result } = renderState();

    act(() => result.current.setSelectedDate(new Date(2026, 8, 3, 19, 30, 45)));

    expect(result.current.selectedDate.getHours()).toBe(0);
    expect(result.current.selectedDate.getMinutes()).toBe(0);
    expect(format(result.current.selectedDate, 'yyyy-MM-dd')).toBe('2026-09-03');
  });

  it('strips the time of day from the guessed night too', () => {
    const { result } = renderHook(() => useScheduleUrlState(() => new Date(2026, 8, 10, 14, 5)), {
      wrapper: wrapperFor('/schedule'),
    });

    expect(result.current.selectedDate.getHours()).toBe(0);
  });
});

describe('useScheduleUrlState filters', () => {
  const renderProbe = (initialPath = '/schedule') =>
    render(
      <MemoryRouter initialEntries={[initialPath]}>
        <Probe />
      </MemoryRouter>
    );

  const url = () => screen.getByTestId('url').textContent;

  it('reads the division chip from the address', () => {
    const { result } = renderState('/schedule?division=intermediate');

    expect(result.current.division).toBe('intermediate');
  });

  it('reads the my-team chip from the address', () => {
    const { result } = renderState('/schedule?team=mine');

    expect(result.current.team).toBe('mine');
  });

  // Anything else in that parameter is not a division slug.
  it('ignores a division value that could not be one', () => {
    expect(renderState('/schedule?division=%3Cscript%3E').result.current.division).toBe('all');
    expect(renderState('/schedule?division=').result.current.division).toBe('all');
  });

  it('treats any other team value as everyone', () => {
    expect(renderState('/schedule?team=t-123').result.current.team).toBe('all');
  });

  it('writes a chip that is on, and no parameter at all for one that is off', () => {
    renderProbe();

    act(() => screen.getByText('pick division').click());
    expect(url()).toBe('/schedule?date=2026-09-10&division=intermediate');

    act(() => screen.getByText('every division').click());
    expect(url()).toBe('/schedule?date=2026-09-10');
  });

  it('writes both chips together', () => {
    renderProbe();

    act(() => screen.getByText('pick division').click());
    act(() => screen.getByText('my team').click());

    expect(url()).toBe('/schedule?date=2026-09-10&division=intermediate&team=mine');
  });

  it('clears the search and both chips at once and leaves the night alone', () => {
    renderProbe('/schedule?date=2026-09-03&q=amigos&division=intermediate&team=mine');

    act(() => screen.getByText('clear filters').click());

    expect(url()).toBe('/schedule?date=2026-09-03');
  });

  // One hook owns this address. A chip must never drop the night or the search.
  it('keeps the night and the search text when a chip changes', () => {
    renderProbe('/schedule?date=2026-09-03&q=amigos');

    act(() => screen.getByText('pick division').click());

    expect(url()).toBe('/schedule?date=2026-09-03&q=amigos&division=intermediate');
  });

  it('still leaves an unrelated parameter alone', () => {
    renderProbe('/schedule?date=2026-09-03&ref=email');

    act(() => screen.getByText('my team').click());

    expect(url()).toContain('ref=email');
    expect(url()).toContain('team=mine');
  });
});

// Back from a team page used to open the night with only its first time group,
// whichever one the reader had open. The slot they opened is in the address now.
describe('useScheduleUrlState open time group', () => {
  const renderProbe = (initialPath = '/schedule') =>
    render(
      <MemoryRouter initialEntries={[initialPath]}>
        <Probe />
      </MemoryRouter>
    );

  const url = () => screen.getByTestId('url').textContent;

  it('reads the slot from the address, and none when it names none', () => {
    expect(renderState('/schedule?slot=8%3A00+PM').result.current.slot).toBe('8:00 PM');
    expect(renderState('/schedule?slot=BYE').result.current.slot).toBe('BYE');
    expect(renderState('/schedule').result.current.slot).toBeNull();
  });

  it('ignores a slot value that could not be a time label', () => {
    expect(renderState('/schedule?slot=%3Cscript%3E').result.current.slot).toBeNull();
    expect(renderState('/schedule?slot=').result.current.slot).toBeNull();
    expect(renderState(`/schedule?slot=${'9'.repeat(30)}`).result.current.slot).toBeNull();
  });

  it('writes the slot beside the night and the chips, and drops it when closed', () => {
    renderProbe('/schedule?date=2026-09-03&division=intermediate');

    act(() => screen.getByText('open slot').click());
    expect(url()).toBe('/schedule?date=2026-09-03&division=intermediate&slot=8%3A00+PM');

    act(() => screen.getByText('close slot').click());
    expect(url()).toBe('/schedule?date=2026-09-03&division=intermediate');
  });

  it('keeps the slot when a chip changes', () => {
    renderProbe('/schedule?date=2026-09-03&slot=8%3A00+PM');

    act(() => screen.getByText('pick division').click());

    expect(url()).toBe('/schedule?date=2026-09-03&slot=8%3A00+PM&division=intermediate');
  });
});
