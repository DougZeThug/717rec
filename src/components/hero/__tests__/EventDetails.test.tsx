import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import EventDetails from '../EventDetails';

describe('EventDetails', () => {
  // The four tile labels were 11px, under the 12px floor for text a reader needs.
  it('draws the tile labels at 12px', () => {
    render(<EventDetails checkInTimeStr="" startTimeStr="" buyIn="$10" payouts="Top 3" />);

    for (const label of ['Check-in', 'Start', 'Buy-in', 'Payouts']) {
      const el = screen.getByText(label);
      expect(el).toHaveClass('text-xs');
      expect(el).not.toHaveClass('text-2xs');
    }
  });

  it('stamps only the check-in label in the paper look', () => {
    const { container } = render(
      <EventDetails checkInTimeStr="" startTimeStr="" buyIn="$10" payouts="Top 3" />
    );

    expect(container.querySelectorAll('.paper-stamp-box')).toHaveLength(1);
    expect(screen.getByText('Check-in').querySelector('.paper-stamp-box')).not.toBeNull();
  });

  // Event times are Lancaster time. 23:30 UTC on 12 Nov 2026 is 6:30 PM EST
  // (daylight time ended on 1 Nov), and 00:00 UTC on 13 Nov is 7:00 PM EST.
  it('shows the check-in and start times in Lancaster time with the zone name', () => {
    render(
      <EventDetails
        checkInTimeStr="2026-11-12T23:30:00Z"
        startTimeStr="2026-11-13T00:00:00Z"
        buyIn="$10"
        payouts="Top 3"
      />
    );

    // toLocaleTimeString puts a narrow no-break space before "PM"; match any space.
    expect(screen.getByText(/^6:30\sPM\sEST$/)).toBeInTheDocument();
    expect(screen.getByText(/^7:00\sPM\sEST$/)).toBeInTheDocument();
    expect(screen.queryByText('TBD')).not.toBeInTheDocument();
  });

  it('shows daylight time in summer', () => {
    render(
      <EventDetails
        checkInTimeStr="2026-07-09T22:30:00Z"
        startTimeStr=""
        buyIn="$10"
        payouts="Top 3"
      />
    );

    expect(screen.getByText(/^6:30\sPM\sEDT$/)).toBeInTheDocument();
    // An empty start time still reads TBD.
    expect(screen.getByText('TBD')).toBeInTheDocument();
  });

  // A saved time that cannot be read printed "Invalid Date": it is not known.
  it('reads TBD for a start time that cannot be read', () => {
    render(
      <EventDetails
        checkInTimeStr="2026-11-12T23:30:00Z"
        startTimeStr="garbage"
        buyIn="$10"
        payouts="Top 3"
      />
    );

    const start = screen.getByText('Start').nextElementSibling;
    expect(start).toHaveTextContent(/^TBD$/);
    expect(screen.queryByText(/invalid date/i)).not.toBeInTheDocument();
    // The check-in time beside it still reads.
    expect(screen.getByText(/^6:30\sPM\sEST$/)).toBeInTheDocument();
  });

  // A past night: the results lead, so the old logistics are one small line
  // in full cream ink (no faded text on the orange card), with no stamp.
  it('prints a past night as one small line of the same four facts', () => {
    const { container } = render(
      <EventDetails
        checkInTimeStr="2026-11-12T23:30:00Z"
        startTimeStr="2026-11-13T00:00:00Z"
        buyIn="$10"
        payouts="Top 3"
        compact
      />
    );

    const list = container.querySelector('dl');
    expect(list).toHaveClass('text-xs', 'flex-wrap');
    expect(list?.className).not.toMatch(/text-paper-cream\/|opacity/);
    expect(screen.getByText(/^6:30\sPM\sEST$/)).toBeInTheDocument();
    expect(screen.getByText('$10')).toBeInTheDocument();
    expect(screen.getByText('Top 3')).toBeInTheDocument();
    expect(container.querySelector('.paper-display')).toBeNull();
    expect(container.querySelectorAll('.paper-stamp-box')).toHaveLength(0);
  });
});
