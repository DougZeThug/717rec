import { act, renderHook } from '@testing-library/react';
import type React from 'react';
import { MemoryRouter, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';

import { __resetEntryMemoryForTests } from '@/hooks/useEntryState';
import type { Match } from '@/types';

import { useLinkedMatch } from '../useLinkedMatch';

const NIGHT = '2026-12-10';
const OTHER_NIGHT = '2026-12-17';

// 7:00 PM in the league's time zone, which is the next day in UTC.
const toPlay: Match = { id: 'A', team1Id: 't1', team2Id: 't2', date: '2026-12-11T00:00:00Z' };
const played: Match = { ...toPlay, id: 'B', iscompleted: true, winnerId: 't1' };
const matches = [toPlay, played];

/** `list` null: the matches have not loaded. */
const renderAt = (address: string, list: Match[] | null = matches, nightKey = NIGHT) =>
  renderHook(
    () => ({ link: useLinkedMatch(list ?? undefined, nightKey), navigate: useNavigate() }),
    {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <MemoryRouter initialEntries={[address]}>{children}</MemoryRouter>
      ),
    }
  ).result;

describe('useLinkedMatch', () => {
  beforeEach(__resetEntryMemoryForTests);

  it('keeps the tab on return to a dated first entry', () => {
    const url = '/schedule?date=' + NIGHT;
    expect(renderAt(url).current.link.isReturning).toBe(false);
    expect(renderAt(url).current.link.isReturning).toBe(true);
  });
  it('names no match, and leaves the saved scroll position alone, without a match link', () => {
    expect(renderAt('/schedule').current.link).toEqual({
      linkedMatchId: undefined,
      linkedNight: null,
      linkedTab: null,
      isReturning: false,
      restoresScroll: true,
    });
  });

  it('gives the night and the tab of a match still to play', () => {
    expect(renderAt('/schedule#match-A').current.link).toEqual({
      linkedMatchId: 'A',
      linkedNight: NIGHT,
      linkedTab: 'upcoming',
      isReturning: false,
      restoresScroll: false,
    });
  });

  it('gives the Completed tab for a played match', () => {
    expect(renderAt('/schedule#match-B').current.link.linkedTab).toBe('completed');
  });

  it('gives no tab while another night is on screen', () => {
    expect(renderAt('/schedule#match-A', matches, OTHER_NIGHT).current.link).toMatchObject({
      linkedNight: NIGHT,
      linkedTab: null,
    });
  });

  it.each([
    ['the matches have not loaded', '/schedule#match-A', null],
    ['no match has that id', '/schedule#match-gone', matches],
  ])('still names the match, with no night, when %s', (_name, address, list) => {
    expect(renderAt(address, list).current.link).toMatchObject({
      linkedNight: null,
      linkedTab: null,
      restoresScroll: false,
    });
  });

  it('lets a reader who comes Back keep the place they left', async () => {
    const result = renderAt('/schedule');
    await act(() => result.current.navigate('/schedule#match-A'));
    expect(result.current.link).toMatchObject({ linkedNight: NIGHT, isReturning: false });

    await act(() => result.current.navigate('/teams'));
    await act(() => result.current.navigate(-1));

    expect(result.current.link).toEqual({
      linkedMatchId: 'A',
      linkedNight: null,
      linkedTab: null,
      isReturning: true,
      restoresScroll: true,
    });
  });
});
