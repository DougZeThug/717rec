import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Tabs } from '@/components/ui/tabs';
import { buildDivisionOptions } from '@/utils/schedule/matchFilters';

import ScheduleToolbar from '../ScheduleToolbar';

const options = buildDivisionOptions([
  { id: 'a', name: 'Competitive', display_division: 'Competitive', division_weight: 3 },
  { id: 'b', name: 'Intermediate', display_division: 'Intermediate', division_weight: 2 },
]);

type ToolbarProps = React.ComponentProps<typeof ScheduleToolbar>;

const renderToolbar = (overrides: Partial<ToolbarProps> = {}) => {
  const props: ToolbarProps = {
    activeTab: 'upcoming',
    searchTerm: '',
    onSearchChange: vi.fn(),
    options,
    division: 'all',
    onDivisionChange: vi.fn(),
    team: 'all',
    onTeamChange: vi.fn(),
    showMyTeam: true,
    selectedDivision: null,
    isMyTeamOn: false,
    onClear: vi.fn(),
    ...overrides,
  };
  render(
    <Tabs value={props.activeTab}>
      <ScheduleToolbar {...props} />
    </Tabs>
  );
  return props;
};

const everythingOn = {
  searchTerm: 'rail',
  division: 'competitive',
  selectedDivision: options[0],
  team: 'mine' as const,
  isMyTeamOn: true,
};

const filterButton = () => screen.getByRole('button', { name: /^Search and filter/ });
const summary = () => screen.queryByText(/^Showing/);

describe('ScheduleToolbar', () => {
  it('shows the three tabs as words, with no icons', () => {
    renderToolbar();

    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Timeslots', 'Upcoming', 'Completed']);
    for (const tab of tabs) expect(tab.querySelector('svg')).toBeNull();
  });

  it('keeps the filter button beside the tabs, not in the tab list', () => {
    renderToolbar();

    expect(within(screen.getByRole('tablist')).queryByRole('button')).not.toBeInTheDocument();
    expect(filterButton()).toHaveAccessibleName('Search and filter');
  });

  describe('the filter pop-up', () => {
    it('holds the search, the divisions and My team', async () => {
      const { onSearchChange, onDivisionChange, onTeamChange } = renderToolbar();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

      await userEvent.click(filterButton());
      const popup = within(screen.getByRole('dialog', { name: 'Search and filter' }));

      await userEvent.type(popup.getByRole('textbox', { name: 'Search matches' }), 'r');
      expect(onSearchChange).toHaveBeenCalledWith('r');
      await userEvent.click(popup.getByRole('button', { name: /\(Competitive\)$/ }));
      expect(onDivisionChange).toHaveBeenCalledWith('competitive');
      await userEvent.click(popup.getByRole('button', { name: /my team/i }));
      expect(onTeamChange).toHaveBeenCalledWith('mine');
    });

    // A phone opens its keyboard over the chips when the field has the focus.
    it('takes the focus itself, not the search field', async () => {
      renderToolbar();
      await userEvent.click(filterButton());

      expect(screen.getByRole('dialog')).toHaveFocus();
    });

    it('says on Timeslots only that the search works on the other two tabs', async () => {
      const note = 'Search works on Upcoming and Completed only.';
      renderToolbar({ activeTab: 'timeslots' });
      await userEvent.click(filterButton());
      expect(screen.getByText(note)).toBeInTheDocument();
    });

    it('has no such note on the other tabs', async () => {
      renderToolbar();
      await userEvent.click(filterButton());
      expect(screen.queryByText(/^Search works on/)).not.toBeInTheDocument();
    });
  });

  describe('the line that says what is on', () => {
    it('is not there with nothing on, nor for spaces alone', () => {
      renderToolbar({ searchTerm: '  ' });

      expect(summary()).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
      expect(filterButton()).toHaveAccessibleName('Search and filter');
    });

    it('names everything that is on, counts it on the button, and clears it all', async () => {
      const { onClear } = renderToolbar(everythingOn);

      expect(summary()).toHaveTextContent('Showing all nights: Competitive, My team, "rail"');
      expect(filterButton()).toHaveAccessibleName('Search and filter, 3 on');
      await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
      expect(onClear).toHaveBeenCalledTimes(1);
      // Clear goes away with the line: the focus must not be lost with it.
      expect(filterButton()).toHaveFocus();
    });

    it('does not say on Timeslots that the search does something there', () => {
      renderToolbar({ ...everythingOn, activeTab: 'timeslots' });

      expect(summary()).toHaveTextContent(/^Showing: Competitive, My team$/);
    });

    // A division alone stays on the night in the band.
    it.each([
      ['a division', { selectedDivision: options[0] }, 'Showing: Competitive'],
      ['My team', { isMyTeamOn: true }, 'Showing all nights: My team'],
      ['a search', { searchTerm: 'rail' }, 'Showing all nights: "rail"'],
    ])('says if %s alone lists every night', (_name, props, text) => {
      renderToolbar(props);

      expect(summary()?.textContent).toBe(text);
    });

    it('still offers to clear a search on Timeslots', () => {
      renderToolbar({ activeTab: 'timeslots', searchTerm: 'rail' });

      expect(summary()).not.toBeInTheDocument();
      expect(screen.getByText('Search does not change Timeslots.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument();
    });

    it('cuts a very long search', () => {
      renderToolbar({ searchTerm: 'x'.repeat(80) });

      expect(summary()).toHaveTextContent(/^Showing all nights: "x{20,40}…"$/u);
    });

    // An address can name a division the league does not have, or My team for a
    // visitor. Neither narrows anything, so neither is on.
    it('does not count a choice that narrows nothing', () => {
      renderToolbar({ division: 'hyperbolic', team: 'mine' });

      expect(summary()).not.toBeInTheDocument();
      expect(filterButton()).toHaveAccessibleName('Search and filter');
    });
  });
});
