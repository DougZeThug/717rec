import { render, screen, waitFor } from '@testing-library/react';
import { format } from 'date-fns';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { useScheduleUrlState } from '../useScheduleUrlState';

const { navigate, errorLog } = vi.hoisted(() => ({
  navigate: vi.fn<() => Promise<void>>(),
  errorLog: vi.fn(),
}));

vi.mock('react-router', async () => ({
  ...(await vi.importActual('react-router')),
  useNavigate: () => navigate,
}));

vi.mock('@/utils/logger', async () => ({
  ...(await vi.importActual('@/utils/logger')),
  errorLog,
}));

const DEFAULT_DATE = new Date(2026, 8, 10); // Thu 10 Sep 2026, local midnight.
const defaultDate = () => DEFAULT_DATE;

const Probe = () => {
  const { selectedDate } = useScheduleUrlState(defaultDate);
  return <div data-testid="date">{format(selectedDate, 'yyyy-MM-dd')}</div>;
};

describe('useScheduleUrlState when the address cannot be updated', () => {
  it('logs the problem and keeps the night on screen', async () => {
    const failure = new Error('navigation failed');
    navigate.mockRejectedValue(failure);

    render(
      <MemoryRouter initialEntries={['/schedule']}>
        <Probe />
      </MemoryRouter>
    );

    await waitFor(() =>
      expect(errorLog).toHaveBeenCalledWith('Could not update the Schedule address', failure)
    );
    expect(screen.getByTestId('date')).toHaveTextContent('2026-09-10');
  });
});
