import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format } from 'date-fns';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import type { Match } from '@/types';
import { leagueDayDate } from '@/utils/leagueNight';
import { countNight } from '@/utils/schedule/leagueNights';

import ScheduleContent from '../ScheduleContent';

const liveProgress = vi.hoisted(() => ({ byId: new Map<string, unknown>() }));

vi.mock('@/hooks/live-scoring/useLiveProgress', () => ({
  useLiveProgress: () => liveProgress.byId,
  useLiveProgressCheck: (ids: string[]) => ({
    liveProgress: liveProgress.byId,
    failedCheck: null,
    checkedIds: new Set(ids),
    isKnown: true,
  }),
}));

vi.mock('@/hooks/live-scoring/useLiveScoredMatchIds', () => ({
  useLiveScoredMatchIds: () => ({
    liveScoredIds: new Set<string>(),
    isLoading: false,
  }),
}));

interface SeasonRow {
  id: string;
  name: string;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  playoffs_active: boolean | null;
}
const history = vi.hoisted(() => ({
  read: vi.fn((): { data?: unknown; isLoading?: boolean } => ({})),
}));
vi.mock('@/hooks/useSeasons', () => ({ useHistoricalSeasons: history.read }));
const seasonNight = vi.hoisted(() => ({
  read: vi.fn((): { data?: unknown[]; isLoading?: boolean } => ({ data: [] })),
}));
vi.mock('@/hooks/history/useSeasonNight', () => ({ useSeasonNight: seasonNight.read }));

interface ListProps {
  matches: Match[];
  openSlot?: string | null;
}

const ids = (matches: Match[]) => matches.map((match) => match.id).join(' ');

// The one night's time groups.
vi.mock('../TimeSlotList', () => ({
  default: ({ matches, openSlot }: ListProps) => (
    <div data-testid="night-list" data-open-slot={openSlot ?? 'none'}>
      {ids(matches)}
    </div>
  ),
}));

// One night among many, with its own date heading.
vi.mock('../DateMatchGroup', () => ({
  default: ({ date, matches, openSlot }: ListProps & { date: Date }) => (
    <div data-testid="date-match-group" data-open-slot={openSlot ?? 'none'}>
      {`${format(date, 'yyyy-MM-dd')}: ${ids(matches)}`}
    </div>
  ),
}));

vi.mock('../TimeslotGrouping', () => ({
  default: ({
    openSlot,
    matchupsToCome,
    search,
  }: {
    openSlot?: string | null;
    matchupsToCome?: boolean;
    search?: string;
  }) => (
    <div data-testid="timeslot-grouping" data-open-slot={openSlot ?? 'none'} data-search={search}>
      {matchupsToCome ? 'match-ups to come' : 'timeslots only'}
    </div>
  ),
}));

const buildMatch = (id: string, day: string, overrides: Partial<Match> = {}): Match => ({
  id,
  team1Id: 't1',
  team2Id: 't2',
  // 7 PM in the league's zone.
  date: `${day}T23:00:00Z`,
  iscompleted: false,
  ...overrides,
});

const done = { iscompleted: true };

type ContentProps = React.ComponentProps<typeof ScheduleContent>;

/** `night` is counted from the matches, as the page does it. */
const contentProps = (overrides: Partial<ContentProps> = {}): ContentProps => {
  const { filteredMatches = [], selectedDate = leagueDayDate('2026-07-15') } = overrides;
  return {
    activeTab: 'upcoming',
    setActiveTab: vi.fn(),
    toolbar: <p>tab row</p>,
    filteredMatches,
    selectedDate,
    night: countNight(filteredMatches, format(selectedDate, 'yyyy-MM-dd')),
    outlook: 'toCome',
    knowsAllNights: true,
    groupedTimeslots: {},
    timeslotsLoading: false,
    hasAnyTimeslots: false,
    onDateSelect: vi.fn(),
    onOpenNight: vi.fn(),
    onClear: vi.fn(),
    ...overrides,
  };
};

const renderContent = (overrides?: Partial<ContentProps>) => {
  const props = contentProps(overrides);
  return { ...render(<ScheduleContent {...props} />), ...props };
};

const nightList = () => screen.queryByTestId('night-list');
const dateGroups = () =>
  screen.queryAllByTestId('date-match-group').map((group) => group.textContent);

// The three nights of these tests are all still to come.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-07-14T16:00:00.000Z'));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('ScheduleContent', () => {
  it('draws the tab row it is handed', () => {
    renderContent();

    expect(screen.getByText('tab row')).toBeInTheDocument();
  });

  // The tab panel takes keyboard focus and the browser scrolls it to the top of
  // the page, under the 60px sticky bar. scroll-mt-16 leaves room for the bar.
  it.each(['timeslots', 'upcoming', 'completed'])(
    'leaves room under the sticky bar when the %s panel is scrolled into view',
    (activeTab) => {
      renderContent({ activeTab });

      expect(screen.getByRole('tabpanel')).toHaveClass('scroll-mt-16');
    }
  );

  // Doug, 2026-12-22: one night at a time, on a phone and on a desktop.
  describe('one night at a time', () => {
    const season = [
      buildMatch('u1', '2026-07-15'),
      buildMatch('u2', '2026-07-15'),
      buildMatch('u3', '2026-07-22'),
      buildMatch('c1', '2026-07-15', done),
      buildMatch('c2', '2026-07-22', done),
    ];

    it('lists the picked night only, with no second date heading', () => {
      renderContent({ filteredMatches: season });

      expect(nightList()).toHaveTextContent(/^u1 u2$/);
      expect(dateGroups()).toEqual([]);
    });

    it('does the same on Completed, and follows the picked night', () => {
      const props = contentProps({ activeTab: 'completed', filteredMatches: season });
      const { rerender } = render(<ScheduleContent {...props} />);
      expect(nightList()).toHaveTextContent(/^c1$/);

      rerender(<ScheduleContent {...props} selectedDate={leagueDayDate('2026-07-22')} />);
      expect(nightList()).toHaveTextContent(/^c2$/);
    });

    it('stays on the one night for a division alone', () => {
      renderContent({ filteredMatches: season, hasFilters: true });

      expect(nightList()).toHaveTextContent(/^u1 u2$/);
      expect(dateGroups()).toEqual([]);
    });

    it('lists every night with its date for a search or My team, soonest first', () => {
      renderContent({ filteredMatches: season, showAllNights: true });

      expect(dateGroups()).toEqual(['2026-07-15: u1 u2', '2026-07-22: u3']);
      expect(nightList()).not.toBeInTheDocument();
    });

    it('puts the newest night first on Completed', () => {
      renderContent({ activeTab: 'completed', filteredMatches: season, showAllNights: true });

      expect(dateGroups()).toEqual(['2026-07-22: c2', '2026-07-15: c1']);
    });

    it('starts another night from its own first time group', () => {
      const props = contentProps({ filteredMatches: season });
      const { rerender } = render(<ScheduleContent {...props} />);
      const first = nightList();

      rerender(<ScheduleContent {...props} filteredMatches={[...season]} />);
      expect(nightList()).toBe(first);

      rerender(<ScheduleContent {...props} selectedDate={leagueDayDate('2026-07-22')} />);
      expect(nightList()).not.toBe(first);
    });

    // `iscompleted` is nullable. The tab split used to compare it strictly
    // against a boolean, so a null row matched neither tab and was visible to
    // nobody (UX audit X-13 / L1).
    it('puts a match with no recorded result on Upcoming, not on Completed', () => {
      const filteredMatches = [buildMatch('m1', '2026-07-15', { iscompleted: null })];
      const { unmount } = renderContent({ filteredMatches });
      expect(nightList()).toHaveTextContent('m1');
      unmount();

      renderContent({ activeTab: 'completed', filteredMatches });
      expect(nightList()).not.toBeInTheDocument();
    });
  });

  // Time labels repeat every week, so the slot kept in the address belongs to
  // the selected night only: another night's 8:00 PM must not open with it.
  describe('the kept time group', () => {
    it('goes to the one night', () => {
      renderContent({
        filteredMatches: [buildMatch('m1', '2026-07-15')],
        openSlot: '7:00 PM',
      });

      expect(nightList()).toHaveAttribute('data-open-slot', '7:00 PM');
    });

    it('goes to the selected night only when every night is listed', () => {
      renderContent({
        filteredMatches: [buildMatch('m1', '2026-07-15'), buildMatch('m2', '2026-07-22')],
        showAllNights: true,
        openSlot: '7:00 PM',
      });

      const groups = screen.getAllByTestId('date-match-group');
      expect(groups.map((group) => group.getAttribute('data-open-slot'))).toEqual([
        '7:00 PM',
        'none',
      ]);
    });

    it('goes to the Timeslots tab', () => {
      renderContent({
        activeTab: 'timeslots',
        groupedTimeslots: { '7:00 PM': [] },
        hasAnyTimeslots: true,
        openSlot: '7:00 PM',
      });

      expect(screen.getByTestId('timeslot-grouping')).toHaveAttribute('data-open-slot', '7:00 PM');
    });
  });

  it('tells the Timeslots tab that match-ups are to come, until the night has one', () => {
    const slots = {
      activeTab: 'timeslots',
      groupedTimeslots: { '7:00 PM': [] },
      hasAnyTimeslots: true,
    };
    const props = contentProps(slots);
    const { rerender } = render(<ScheduleContent {...props} />);
    const tab = screen.getByTestId('timeslot-grouping');
    expect(tab).toHaveTextContent('match-ups to come');

    rerender(<ScheduleContent {...props} night={{ completed: 0, upcoming: 1, open: 1 }} />);
    expect(tab).toHaveTextContent('timeslots only');

    rerender(<ScheduleContent {...props} outlook="bracket" />);
    expect(tab).toHaveTextContent('timeslots only');
  });

  describe('a night with nothing on this tab', () => {
    it('says the night is played, and offers its results', async () => {
      const { setActiveTab } = renderContent({
        night: { completed: 3, upcoming: 0, open: 0 },
      });

      expect(screen.getByText('No matches left to play on WED 07.15')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'View Completed' }));
      expect(setActiveTab).toHaveBeenCalledWith('completed');
    });

    it('says there are no results yet, and offers the matches to play', async () => {
      const { setActiveTab } = renderContent({
        activeTab: 'completed',
        night: { completed: 0, upcoming: 3, open: 3 },
      });

      expect(screen.getByText('No results yet for WED 07.15')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'View Upcoming' }));
      expect(setActiveTab).toHaveBeenCalledWith('upcoming');
    });

    // A button to the other tab must not lead to a second empty list.
    it.each(['upcoming', 'completed'])(
      'offers Timeslots, not the other tab, while only slots are posted (%s)',
      async (activeTab) => {
        const { setActiveTab } = renderContent({ activeTab, hasAnyTimeslots: true });

        expect(screen.getByText('Match-ups for WED 07.15 are not posted yet')).toBeInTheDocument();
        expect(screen.getAllByRole('button')).toHaveLength(1);
        await userEvent.click(screen.getByRole('button', { name: 'View Timeslots' }));
        expect(setActiveTab).toHaveBeenCalledWith('timeslots');
      }
    );

    it('does not promise match-ups for a night that is over', () => {
      renderContent({
        selectedDate: leagueDayDate('2026-07-08'),
        outlook: 'slotsOnly',
        hasAnyTimeslots: true,
      });

      expect(screen.getByText('No matches on WED 07.08')).toBeInTheDocument();
      expect(screen.getByText('This night has timeslots only.')).toBeInTheDocument();
    });

    // A playoff night, a night of an archived season: its matches exist, not here.
    describe.each(['upcoming', 'completed'])('on %s, with slots only', (activeTab) => {
      it.each([
        ['bracket', 'No league matches on', 'Playoff match-ups are on the Playoffs page.'],
        ['notHere', 'No results here for', 'Past seasons and playoffs are not on this page.'],
        ['unknown', 'No results here for', 'Past seasons and playoffs are not on this page.'],
      ] as const)('claims nothing false when the outlook is %s', (outlook, title, text) => {
        renderContent({ activeTab, outlook, hasAnyTimeslots: true });

        expect(screen.getByText(`${title} WED 07.15`)).toBeInTheDocument();
        expect(screen.getByText(text)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'View Timeslots' })).toBeInTheDocument();
      });
    });

    // The results of a past season are on the History page.
    describe('on a night of a past season', () => {
      const season = (id: string, name: string, start_date: string, rest = {}): SeasonRow => ({
        id,
        name,
        start_date,
        end_date: null,
        is_active: false,
        playoffs_active: false,
        ...rest,
      });
      // Newest first, as the service reads them.
      const seasons = [
        season('s5', 'Winter 2027', '2027-01-07'),
        season('s4', 'Winter 1 2026', '2026-12-10', { is_active: true }),
        season('s3', 'Playoffs 2026', '2026-11-26', { playoffs_active: true }),
        // Ended before the night: its playoffs ran on after the end date.
        season('s2', 'Fall 2026', '2026-09-10', { end_date: '2026-11-01', playoffs_active: null }),
        season('s1', 'Summer 2026', '2026-06-04'),
      ];
      const renderPastNight = (
        activeTab: string,
        night = '2026-11-19',
        overrides: Parameters<typeof contentProps>[0] = {}
      ) => {
        const props = contentProps({
          activeTab,
          outlook: 'notHere',
          hasAnyTimeslots: true,
          selectedDate: leagueDayDate(night),
          ...overrides,
        });
        render(<ScheduleContent {...props} />, { wrapper: MemoryRouter });
        return props;
      };

      // The night moved to History. The search text did not empty the tab.
      it.each(['upcoming', 'completed'])(
        'keeps the recap while a search is set, with no spelling tip (%s)',
        (activeTab) => {
          history.read.mockReturnValue({ data: seasons });
          renderPastNight(activeTab, '2026-11-19', { searchTerm: 'Amigos', showAllNights: true });

          expect(screen.getByRole('link', { name: 'View Fall 2026 recap' })).toHaveAttribute(
            'href',
            '/history?night=2026-11-19#season-s2'
          );
          expect(screen.queryByText(/check the spelling/i)).not.toBeInTheDocument();
        }
      );

      it.each(['upcoming', 'completed'])(
        'links to the recap of that season, with Timeslots second (%s)',
        async (activeTab) => {
          history.read.mockReturnValue({ data: seasons });
          const { setActiveTab } = renderPastNight(activeTab);

          expect(screen.getByText('No results here for THU 11.19')).toBeInTheDocument();
          const recap = screen.getByRole('link', { name: 'View Fall 2026 recap' });
          expect(recap).toHaveAttribute('href', '/history?night=2026-11-19#season-s2');
          const slots = screen.getByRole('button', { name: 'View Timeslots' });
          expect(
            recap.compareDocumentPosition(slots) & Node.DOCUMENT_POSITION_FOLLOWING
          ).toBeTruthy();
          // A link, not a button inside a link.
          expect(screen.getAllByRole('button')).toEqual([slots]);
          expect(recap).toHaveClass('bg-paper-orange');
          expect(slots).not.toHaveClass('bg-paper-orange');

          await userEvent.click(slots);
          expect(setActiveTab).toHaveBeenCalledWith('timeslots');
        }
      );

      const answerNight = (answer: { data?: unknown[]; isLoading?: boolean }) => {
        history.read.mockReturnValue({ data: seasons });
        seasonNight.read.mockReturnValue(answer);
        onTestFinished(() => void seasonNight.read.mockReset().mockReturnValue({ data: [] }));
      };

      it('names the night when that night has results, and keeps the address', () => {
        answerNight({ data: [{ id: 'm1' }, { id: 'm2' }] });
        renderPastNight('completed');

        expect(seasonNight.read).toHaveBeenCalledWith('s2', '2026-11-19');
        expect(screen.getByRole('link', { name: 'View November 19 results' })).toHaveAttribute(
          'href',
          '/history?night=2026-11-19#season-s2'
        );
        expect(screen.queryByRole('link', { name: /recap/ })).not.toBeInTheDocument();
        // The words say the same as the button.
        expect(
          screen.getByRole('heading', { name: 'November 19 results are in Fall 2026 history' })
        ).toBeInTheDocument();
        expect(screen.getByText('This night has 2 results.')).toBeInTheDocument();
        expect(screen.queryByText(/No results here|not on this page/)).not.toBeInTheDocument();
      });

      it.each([
        ['the read runs', { isLoading: true }, 'Looking for the November 19 results'],
        ['the read failed', {}, 'The November 19 results could not be checked'],
        ['the night has none', { data: [] }, 'No results here for THU 11.19'],
      ])('says what it knows, with the recap as the way on, when %s', (_case, answer, title) => {
        answerNight(answer);
        renderPastNight('completed');

        expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'View Fall 2026 recap' })).toBeInTheDocument();
      });

      it('does not say "No results here" while the seasons load', () => {
        history.read.mockReturnValue({ isLoading: true });
        renderPastNight('completed');

        expect(screen.getByText('Looking for the November 19 results')).toBeInTheDocument();
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
      });

      it('counts the first night of a season as part of it', () => {
        history.read.mockReturnValue({ data: seasons });
        renderPastNight('completed', '2026-06-04');

        expect(screen.getByRole('link', { name: 'View Summer 2026 recap' })).toBeInTheDocument();
      });

      it.each([
        ['no season began by then', { data: seasons }, '2026-01-01'],
        // Not the season before it: the night is not in that recap.
        ['the playoffs of its season still run', { data: seasons }, '2026-11-26'],
        ['its season is still active', { data: seasons }, '2026-12-10'],
        ['the seasons did not load', {}, '2026-11-19'],
      ])('offers Timeslots alone when %s', (_case, read, night) => {
        history.read.mockReturnValue(read);
        renderPastNight('completed', night);

        expect(screen.queryByRole('link')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'View Timeslots' })).toHaveClass(
          'bg-paper-orange'
        );
      });

      it.each(['toCome', 'slotsOnly', 'bracket', 'unknown'] as const)(
        'does not read the seasons for another kind of night (%s)',
        (outlook) => {
          renderContent({ activeTab: 'completed', outlook, hasAnyTimeslots: true });

          expect(history.read).not.toHaveBeenCalled();
        }
      );
    });

    it.each(['timeslots', 'upcoming', 'completed'])(
      'says nothing is scheduled on a day with neither, on every tab (%s)',
      (activeTab) => {
        renderContent({ activeTab });

        expect(screen.getByText('Nothing scheduled for WED 07.15.26')).toBeInTheDocument();
      }
    );
  });

  // A search that finds nothing used to say "No Upcoming Matches ... check back
  // soon", a claim about the league that the search caused.
  // A read that failed is not a night with nothing on it.
  describe('when the timeslots of the night do not load', () => {
    const failed = { timeslotsFailed: true, lastPlayedDate: leagueDayDate('2026-07-09') };

    it.each(['timeslots', 'upcoming', 'completed'])(
      'says so on %s, with a way to try again',
      async (activeTab) => {
        const { onRetryTimeslots } = renderContent({
          ...failed,
          activeTab,
          onRetryTimeslots: vi.fn(),
        });

        expect(screen.getByRole('alert')).toHaveTextContent(
          "We couldn't load the timeslots for this night."
        );
        expect(screen.queryByText(/nothing scheduled|not posted yet/i)).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(onRetryTimeslots).toHaveBeenCalledTimes(1);
      }
    );

    it('leaves the matches of the night alone', () => {
      renderContent({ ...failed, filteredMatches: [buildMatch('u1', '2026-07-15')] });

      expect(nightList()).toHaveTextContent('u1');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('waits for them on an empty Upcoming, and says nothing before', () => {
      renderContent({ timeslotsLoading: true });

      expect(screen.queryByText(/nothing scheduled/i)).not.toBeInTheDocument();
      expect(screen.getByTestId('timeslot-grouping')).toBeInTheDocument();
    });
  });

  describe('a search that finds nothing', () => {
    const search = (searchTerm: string) => ({ searchTerm, showAllNights: true });

    it.each(['upcoming', 'completed'])(
      'says nothing matches, names what was typed, and offers to clear it (%s)',
      async (activeTab) => {
        const { onClear } = renderContent({ activeTab, ...search('zzzz') });

        expect(screen.getByRole('heading', { name: 'No matches' })).toBeInTheDocument();
        expect(screen.getByText(/Nothing matches "zzzz"/)).toBeInTheDocument();
        expect(screen.queryByText(/WED 07\.15/)).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
        expect(onClear).toHaveBeenCalledTimes(1);
      }
    );

    it('lets a division or My team chip win, because it is the likelier cause', async () => {
      const { onClear } = renderContent({ ...search('zzzz'), hasFilters: true });

      expect(screen.getByText('No matches match these filters')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button'));
      expect(onClear).toHaveBeenCalledTimes(1);
    });

    it('cuts a very long word short so it cannot push the page sideways', () => {
      const longWord = 'x'.repeat(80);
      renderContent(search(longWord));

      expect(screen.queryByText(new RegExp(longWord, 'u'))).not.toBeInTheDocument();
      expect(screen.getByText(/Nothing matches "x{20,40}…"/u)).toBeInTheDocument();
    });

    describe('on Timeslots', () => {
      const slots = { activeTab: 'timeslots', hasAnyTimeslots: true };

      it('names the search and the night, and offers to clear it', async () => {
        const { onClear } = renderContent({ ...slots, ...search(' zzzz ') });

        expect(
          screen.getByRole('heading', { name: 'No team called "zzzz" on WED 07.15.' })
        ).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
        expect(onClear).toHaveBeenCalledTimes(1);
      });

      it('names both causes when a division or My team is on too', async () => {
        const { onClear } = renderContent({ ...slots, ...search('zzzz'), hasFilters: true });

        expect(
          screen.getByRole('heading', { name: 'Nothing matches your search and filters.' })
        ).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
        expect(onClear).toHaveBeenCalledTimes(1);
      });

      it('does not blame the search on a night with no timeslots', () => {
        renderContent({ activeTab: 'timeslots', ...search('zzzz') });

        expect(screen.getByText('Nothing scheduled for WED 07.15.26')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
      });

      it('claims nothing before the timeslots have loaded', () => {
        renderContent({ ...slots, ...search('zzzz'), timeslotsLoading: true });

        expect(screen.queryByText(/^No team called/)).not.toBeInTheDocument();
        expect(screen.getByTestId('timeslot-grouping')).toBeInTheDocument();
      });

      it('hands the list the search it is narrowed to', () => {
        renderContent({ ...slots, ...search(' Amigos'), groupedTimeslots: { '7:00 PM': [] } });

        expect(screen.getByTestId('timeslot-grouping')).toHaveAttribute('data-search', 'amigos');
      });
    });
  });

  // The button goes away with its message, which dropped the focus to <body>.
  describe('the focus after a clear', () => {
    const slots = { activeTab: 'timeslots', hasAnyTimeslots: true };

    it.each<[string, string, Partial<ContentProps>]>([
      ['Clear search', 'Upcoming', { searchTerm: 'zzzz', showAllNights: true }],
      ['Clear filters', 'Upcoming', { hasFilters: true, showAllNights: true }],
      ['Clear', 'Timeslots', { ...slots, searchTerm: 'zzzz' }],
      ['Clear filters', 'Timeslots', { ...slots, hasFilters: true }],
    ])('goes to the tab panel, without a scroll (%s on %s)', async (name, _tab, narrowed) => {
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      const Page = () => {
        const [cleared, setCleared] = React.useState(false);
        const all: Partial<ContentProps> = {
          activeTab: narrowed.activeTab ?? 'upcoming',
          hasAnyTimeslots: true,
          filteredMatches: [buildMatch('m1', '2026-07-15')],
          groupedTimeslots: { '7:00 PM': [] },
        };
        return (
          <ScheduleContent
            {...contentProps(cleared ? all : narrowed)}
            onClear={() => setCleared(true)}
          />
        );
      };
      render(<Page />);
      screen.getByRole('button', { name }).focus();

      await userEvent.keyboard('{Enter}');

      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
      expect(screen.getByRole('tabpanel')).toHaveFocus();
      expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
      focus.mockRestore();
    });
  });

  describe('a division that empties the night', () => {
    it('blames the chip when the night has matches in other divisions', () => {
      renderContent({ hasFilters: true, night: { completed: 0, upcoming: 4, open: 4 } });

      expect(screen.getByText('No matches match these filters')).toBeInTheDocument();
    });

    it('blames the night when it has none in any division', () => {
      renderContent({ hasFilters: true });

      expect(screen.getByText('Nothing scheduled for WED 07.15.26')).toBeInTheDocument();
    });

    it('blames the chip on Timeslots when the night has slots', () => {
      renderContent({ activeTab: 'timeslots', hasFilters: true, hasAnyTimeslots: true });

      expect(screen.getByText('No matches match these filters')).toBeInTheDocument();
    });
  });

  // One night at a time hides last month's unscored match. This line is the way
  // back to it.
  describe('other matches that still need a score', () => {
    const old = [
      buildMatch('o1', '2026-07-08'),
      buildMatch('o2', '2026-07-01'),
      buildMatch('called-off', '2026-06-24', { status: 'canceled' }),
      buildMatch('scored', '2026-06-17', done),
    ];
    const line = () => screen.queryByRole('button', { name: /other match/ });

    it('counts them and goes to the oldest night, on the same tab', async () => {
      const { onOpenNight, setActiveTab } = renderContent({
        filteredMatches: [...old, buildMatch('m1', '2026-07-15')],
      });

      expect(line()).toHaveTextContent('2 other matches still need a score');
      await userEvent.click(line() as HTMLElement);

      expect(onOpenNight).toHaveBeenCalledWith(leagueDayDate('2026-07-01'));
      expect(setActiveTab).not.toHaveBeenCalled();
    });

    it('does not count a match that live scoring already decided', () => {
      liveProgress.byId = new Map([['o1', { isDecided: true, gameWins: { t1: 2 } }]]);
      renderContent({ filteredMatches: old });
      liveProgress.byId = new Map();

      expect(line()).toHaveTextContent('1 other match still needs a score');
    });

    it('says one match in the singular, also under an empty night', () => {
      renderContent({ filteredMatches: [old[0]] });

      expect(line()).toHaveTextContent('1 other match still needs a score');
      expect(screen.getByText('Nothing scheduled for WED 07.15.26')).toBeInTheDocument();
    });

    it('does not count the night on screen', () => {
      renderContent({ filteredMatches: [old[0]], selectedDate: leagueDayDate('2026-07-08') });

      expect(line()).not.toBeInTheDocument();
    });

    it('goes away once the score is in', () => {
      const props = contentProps({ filteredMatches: [old[0]] });
      const { rerender } = render(<ScheduleContent {...props} />);
      expect(line()).toBeInTheDocument();

      rerender(<ScheduleContent {...props} filteredMatches={[{ ...old[0], ...done }]} />);
      expect(line()).not.toBeInTheDocument();
    });

    it('is not on the other tabs, nor beside a list of every night', () => {
      renderContent({ activeTab: 'timeslots', filteredMatches: old });
      renderContent({ activeTab: 'completed', filteredMatches: old });
      renderContent({ filteredMatches: old, showAllNights: true });

      expect(line()).not.toBeInTheDocument();
    });
  });

  // UX audit SC-01: a date with no timeslots and no matches rendered a bare
  // "No timeslots scheduled for this date." card with nothing to do next.
  describe('the timeslots tab with nothing scheduled', () => {
    const lastPlayedDate = leagueDayDate('2026-07-09');
    const nextScheduledDate = leagueDayDate('2026-07-23');

    it('names the empty date and offers both ways out', async () => {
      const user = userEvent.setup();
      const { onDateSelect, setActiveTab } = renderContent({
        activeTab: 'timeslots',
        lastPlayedDate,
        nextScheduledDate,
      });

      expect(screen.getByText('Nothing scheduled for WED 07.15.26')).toBeInTheDocument();
      expect(screen.getByText('The next league night is THU 07.23.26.')).toBeInTheDocument();
      expect(screen.queryByText('No timeslots scheduled for this date.')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /see results from thu 07\.09\.26/i }));
      expect(onDateSelect).toHaveBeenCalledWith(lastPlayedDate);
      expect(setActiveTab).toHaveBeenCalledWith('completed');

      await user.click(screen.getByRole('button', { name: /go to thu 07\.23\.26/i }));
      expect(onDateSelect).toHaveBeenCalledWith(nextScheduledDate);
      expect(setActiveTab).toHaveBeenCalledWith('timeslots');
    });

    it('says so plainly when no further night is scheduled', () => {
      renderContent({ activeTab: 'timeslots', lastPlayedDate, nextScheduledDate: null });

      expect(
        screen.getByText('No more league nights are on the schedule yet.')
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^go to /i })).not.toBeInTheDocument();
    });

    it('does not say the season is over when the page cannot know', () => {
      renderContent({ activeTab: 'timeslots', knowsAllNights: false });

      expect(screen.getByText('This night has no matches and no timeslots.')).toBeInTheDocument();
      expect(screen.queryByText(/No more league nights/)).not.toBeInTheDocument();
    });

    it('stays out of the way when there are slots, a load, or a match that day', () => {
      renderContent({ activeTab: 'timeslots', hasAnyTimeslots: true, lastPlayedDate });
      renderContent({ activeTab: 'timeslots', timeslotsLoading: true, lastPlayedDate });
      renderContent({
        activeTab: 'timeslots',
        night: { completed: 0, upcoming: 1, open: 1 },
        lastPlayedDate,
      });

      expect(screen.queryByText(/nothing scheduled for/i)).not.toBeInTheDocument();
      expect(screen.getAllByTestId('timeslot-grouping')).toHaveLength(3);
    });
  });
});
