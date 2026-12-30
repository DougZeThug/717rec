import { format } from 'date-fns';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';

import { readEntryNote } from '@/utils/historyEntry';
import { errorLog } from '@/utils/logger';

/**
 * Local midnight on the same day, with any time of day stripped.
 *
 * The page holds a league night (a day in America/New_York) as local midnight
 * on that calendar day, so the `yyyy-MM-dd` it writes to the address reads
 * back as the same league night in every timezone. Never `new Date(iso)`: that
 * would move the day for a phone west of UTC.
 */
const toLocalMidnight = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** 'yyyy-MM-dd' as a local-midnight Date, or null when the text is not one. */
const parseDayKey = (key: string | null): Date | null => {
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  // Rejects 2026-02-31 and friends, which Date would roll forward.
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
};

/** A display division, lowercased, or every division. */
export type DivisionFilter = 'all' | string;

/** Only the signed-in member's own matches, or everyone's. */
export type TeamFilter = 'all' | 'mine';

/** Anything that is not a plausible division slug is not one. */
const parseDivision = (raw: string | null): DivisionFilter =>
  raw && /^[a-z0-9][a-z0-9 -]{0,48}$/.test(raw) ? raw : 'all';

/** A time group's label as the page draws it ("7:00 PM", "BYE"), or nothing. */
const parseSlot = (raw: string | null): string | null =>
  raw && /^[A-Za-z0-9][A-Za-z0-9: ]{0,19}$/.test(raw) ? raw : null;

type NightStatus = 'guess' | 'named' | 'settled';

interface ScheduleUrlState {
  selectedDate: Date;
  /**
   * Stores local midnight on the given day, whatever time of day it carries.
   * `byPage` marks the page's own choice of night: it keeps the `#match-` part
   * of the address, which a night the reader picks drops.
   */
  setSelectedDate: (date: Date, byPage?: boolean) => void;
  searchTerm: string;
  setSearchTerm: React.Dispatch<React.SetStateAction<string>>;
  /**
   * How the night on screen was chosen:
   * - `guess`: the address named no date, so it is `defaultDate()`. The page may
   *   still move off it once it knows more (UX audit SC-01).
   * - `named`: the address the visit began with named it.
   * - `settled`: the page or the reader has set it. The page leaves it alone.
   */
  nightStatus: NightStatus;
  /**
   * Changes each time the reader goes to an address with no date, also while
   * the page is open (the Schedule link in the menu). That is a new visit: the
   * night and the tab are picked again.
   */
  visit: string;
  /**
   * The division chip, as its lowercased label. A value naming no real division
   * simply filters nothing — the chip row shows "All" — rather than being
   * rewritten, which would mean an effect writing the address on first paint.
   */
  division: DivisionFilter;
  setDivision: (division: DivisionFilter) => void;
  /** Whether the week is narrowed to the signed-in member's own team. */
  team: TeamFilter;
  setTeam: (team: TeamFilter) => void;
  /** Clears the search text and both chips. */
  clearFilters: () => void;
  /**
   * The time group the reader opened last on the selected night ("7:00 PM"),
   * or null. In the address so Back opens it again. A label the night does not
   * have simply opens nothing extra.
   */
  slot: string | null;
  setSlot: React.Dispatch<React.SetStateAction<string | null>>;
}

/**
 * Keeps the chosen night and the search text in the address.
 *
 * `/schedule` used to carry nothing, so the date and the search reset on every
 * visit and a link to a particular night could not be shared — which is also
 * why Home's "my match" row could only point at a bare `/schedule`. See UX audit
 * SC-04 and X-14.
 *
 * The address is read into state at mount and again whenever it changes, and
 * written back whenever the screen changes — the same read-and-write pairing
 * `useCompareUrlState` uses. Every write replaces the current history entry
 * rather than adding one, so typing in the search box does not fill the Back
 * button with a step per keystroke.
 *
 * The division and "my team" chips (UX audit SC-02) live here too rather than in
 * a hook of their own: this effect rebuilds the whole query string from what is
 * on screen, so a second writer doing the same would drop whichever parameter it
 * did not know about. One writer, one address. The open time group (`slot`) is
 * here for the same reason.
 */
export const useScheduleUrlState = (defaultDate: () => Date): ScheduleUrlState => {
  const [searchParams] = useSearchParams();
  const { hash, key: locationKey, pathname } = useLocation();
  const navigate = useNavigate();
  const pickedByReader = useRef(false);
  const lastWritten = useRef<string | null>(null);

  const [incoming] = useState(() => ({
    date: parseDayKey(searchParams.get('date')),
    search: searchParams.get('q') ?? '',
    division: parseDivision(searchParams.get('division')),
    team: searchParams.get('team') === 'mine' ? ('mine' as const) : ('all' as const),
    slot: parseSlot(searchParams.get('slot')),
  }));

  const [night, setNight] = useState<{ date: Date; status: NightStatus; visit: string }>(() => ({
    date: incoming.date ?? toLocalMidnight(defaultDate()),
    status: incoming.date ? 'named' : 'guess',
    visit: locationKey,
  }));
  const { date: selectedDate, visit } = night;

  const setSelectedDate = useCallback((date: Date, byPage = false) => {
    if (!byPage) pickedByReader.current = true;
    const day = toLocalMidnight(date);
    setNight((current) => ({
      ...current,
      // The same day keeps its Date, so nothing that depends on it runs again.
      date: current.date.getTime() === day.getTime() ? current.date : day,
      status: 'settled',
    }));
  }, []);
  const [searchTerm, setSearchTerm] = useState(incoming.search);
  const [division, setDivision] = useState<DivisionFilter>(incoming.division);
  const [team, setTeam] = useState<TeamFilter>(incoming.team);
  const [slot, setSlot] = useState<string | null>(incoming.slot);

  const clearFilters = useCallback(() => {
    setSearchTerm('');
    setDivision('all');
    setTeam('all');
  }, []);

  // Read the address back into state whenever it changes under us.
  //
  // Without this the hook was write-only after mount, so pressing "Schedule" in
  // the nav while already on a filtered week did nothing — the writer below
  // rebuilt the query string from stale state and put it straight back — and
  // Back and Forward between two `/schedule` entries were undone the same way.
  //
  // A parameter that is absent resets to its default rather than being left
  // alone. That is what makes a bare `/schedule` a reset: the nav links, the
  // bottom bar and the command palette all point at one. It also starts a new
  // visit, so the page picks the night and the tab as if it had just opened.
  //
  // The date is compared by value. `parseDayKey` and `toLocalMidnight` both
  // allocate a fresh Date every call, so comparing by identity would set state
  // on every pass, write the address, come back here and do it again — a loop
  // that ends in a hung test rather than a clean failure.
  //
  // A field takes the address's value only while it still shows what was on
  // screen when the address changed (`selectedDate`, `division` and the rest
  // below are that render's values, on purpose). A tap can land between that
  // commit and this effect, most often just after the writer's own write comes
  // back. That tap is newer than the address, so it stays, and the writer puts
  // it in the address. Comparing with the current value alone set the address's
  // older value over the tap in the same render: the tap was never drawn and
  // never written, so a date or division chip tap could be lost.
  useEffect(() => {
    const namedDate = parseDayKey(searchParams.get('date'));
    const incomingSearch = searchParams.get('q') ?? '';
    const incomingDivision = parseDivision(searchParams.get('division'));
    const incomingTeam = searchParams.get('team') === 'mine' ? 'mine' : 'all';
    const incomingSlot = parseSlot(searchParams.get('slot'));

    // Syncing state from the address is what this effect is for. Each setter
    // returns the current value unchanged when nothing applies, so a pass that
    // has nothing to apply schedules no render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNight((current) => {
      if (current.date.getTime() !== selectedDate.getTime()) return current;
      if (namedDate) {
        return namedDate.getTime() === current.date.getTime()
          ? current
          : { ...current, date: namedDate, status: 'settled' };
      }
      return current.visit === locationKey
        ? current
        : { date: toLocalMidnight(defaultDate()), status: 'guess', visit: locationKey };
    });
    setSearchTerm((current) => (current === searchTerm ? incomingSearch : current));
    setDivision((current) => (current === division ? incomingDivision : current));
    setTeam((current) => (current === team ? incomingTeam : current));
    setSlot((current) => (current === slot ? incomingSlot : current));
    // Only the address is a dependency. The on-screen values are read from the
    // render in which it changed (see above), and `defaultDate` is left out
    // because callers pass an inline lambda, which would run this on every
    // render of a hook that re-renders per keystroke. `locationKey` is that same
    // render's: it changes with every write of ours, which is not a new visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Keep the address in step with what is on screen. The date is always
  // written, even when the visit did not name one, so the night being looked at
  // can always be linked to or reloaded.
  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    const dayKey = format(selectedDate, 'yyyy-MM-dd');

    next.set('date', dayKey);
    if (searchTerm) next.set('q', searchTerm);
    else next.delete('q');
    // A filter that is off is written as no parameter at all, so a plain
    // `/schedule?date=…` link is what an unfiltered week looks like.
    if (division !== 'all') next.set('division', division);
    else next.delete('division');
    if (team === 'mine') next.set('team', 'mine');
    else next.delete('team');
    if (slot) next.set('slot', slot);
    else next.delete('slot');

    if (next.toString() === searchParams.toString()) return;
    // The reader has just gone to another address, and this page does not know it yet (React
    // draws it some milliseconds later). Writing now would replace that address: their link,
    // or their way to another page, would be lost. The reader effect above takes it next.
    const { pathname: livePath, search: liveSearch } = window.location;
    const liveKey = readEntryNote('key');
    const isLeaving = liveKey !== undefined && liveKey !== locationKey;
    if (isLeaving && `${livePath}${liveSearch}` !== lastWritten.current) return;
    lastWritten.current = `${pathname}?${next.toString()}`;
    // The page filling in or moving the date must not lose the match a link
    // names (`/schedule#match-…`). Every change the reader makes drops it.
    const keepHash = !pickedByReader.current && searchParams.get('date') !== dayKey;
    Promise.resolve(
      navigate({ search: next.toString(), hash: keepHash ? hash : '' }, { replace: true })
    ).catch((error: unknown) => errorLog('Could not update the Schedule address', error));
    // Neither `searchParams` nor `navigate` is a dependency. This effect
    // writes `searchParams`, so reacting to its own write would loop — and
    // `navigate` is a new function after a navigation. Leaving it in made a
    // navigation re-run this effect in the same pass the reader above ran,
    // before that reader's state landed, and write the stale values back over
    // the address just navigated to.
    // `visit` is one: a new visit can land on the night already on screen, and
    // its address still needs the date.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, searchTerm, division, team, slot, visit]);

  // The address has just named another night than the guess, and the effect above takes it.
  // The page must not choose a night in that same pass: its choice would look like a newer tap.
  const named = parseDayKey(searchParams.get('date'));
  const isNamedNow =
    night.status === 'guess' && named !== null && named.getTime() !== selectedDate.getTime();

  return {
    selectedDate,
    setSelectedDate,
    searchTerm,
    setSearchTerm,
    nightStatus: isNamedNow ? 'settled' : night.status,
    visit,
    division,
    setDivision,
    team,
    setTeam,
    clearFilters,
    slot,
    setSlot,
  };
};
