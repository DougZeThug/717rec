import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Collapsible } from '@/components/ui/collapsible';

import { StandingsCardHeader } from '../StandingsCardHeader';
import type { SortOptions } from '../types';

// The toggle has its own tests.
vi.mock('../ViewToggle', () => ({ default: () => <div>view toggle</div> }));

const renderHeader = ({
  sortOptions = { field: 'powerScore', direction: 'desc' },
  isOpen = true,
  onFindMyTeam,
}: { sortOptions?: SortOptions; isOpen?: boolean; onFindMyTeam?: () => void } = {}) =>
  render(
    <Collapsible open={isOpen}>
      <StandingsCardHeader
        isOpen={isOpen}
        view="division"
        onViewChange={vi.fn()}
        sortOptions={sortOptions}
        onFindMyTeam={onFindMyTeam}
      />
    </Collapsible>
  );

const rankedBy = () => screen.getByText(/^Ranked by/).textContent;

describe('StandingsCardHeader', () => {
  it('says what the rows are ranked by, and follows the sort', () => {
    const { unmount } = renderHeader();
    expect(rankedBy()).toBe('Ranked by Power Score, highest first');
    unmount();

    const sos = renderHeader({ sortOptions: { field: 'sos', direction: 'asc' } });
    expect(rankedBy()).toBe('Ranked by SOS, lowest first');
    sos.unmount();

    renderHeader({ sortOptions: { field: 'teamName', direction: 'desc' } });
    expect(rankedBy()).toBe('Ranked by Team name, Z to A');
  });

  it('offers Find my team only when the row is on screen', async () => {
    const { unmount } = renderHeader();
    expect(screen.queryByRole('button', { name: 'Find my team' })).not.toBeInTheDocument();
    unmount();

    const onFindMyTeam = vi.fn();
    renderHeader({ onFindMyTeam });
    await userEvent.click(screen.getByRole('button', { name: 'Find my team' }));
    expect(onFindMyTeam).toHaveBeenCalledTimes(1);
  });

  it('keeps only the line and the chevron while the card is collapsed', () => {
    renderHeader({ isOpen: false, onFindMyTeam: vi.fn() });
    expect(screen.queryByText('view toggle')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Find my team' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand current standings' })).toBeInTheDocument();
  });
});
