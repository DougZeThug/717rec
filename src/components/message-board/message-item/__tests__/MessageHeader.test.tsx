import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import MessageHeader from '../MessageHeader';

const baseProps = {
  username: 'cornhole_fan',
  teamName: 'Bag Bandits',
  timeString: '3 weeks ago',
  isAnnouncement: false,
};

describe('MessageHeader', () => {
  it('shows who posted, their team, and a labelled timestamp', () => {
    render(
      <MessageHeader
        {...baseProps}
        timeTitle="Sep 9, 2026, 7:00 PM"
        timeDateTime="2026-09-09T19:00:00Z"
        powerScore={72.46}
      />
    );

    expect(screen.getByText('cornhole_fan')).toBeInTheDocument();
    expect(screen.getByText('Bag Bandits')).toBeInTheDocument();
    const time = screen.getByText('3 weeks ago');
    expect(time).toHaveAttribute('datetime', '2026-09-09T19:00:00Z');
    expect(time).toHaveAttribute('title', 'Sep 9, 2026, 7:00 PM');
    expect(time).toHaveAttribute('aria-label', 'Sep 9, 2026, 7:00 PM');
    expect(screen.queryByText('Announcement')).not.toBeInTheDocument();
  });

  it('leaves the time attributes off when none are given and flags announcements', () => {
    render(<MessageHeader {...baseProps} teamName={null} isAnnouncement />);

    const time = screen.getByText('3 weeks ago');
    expect(time).not.toHaveAttribute('datetime');
    expect(time).not.toHaveAttribute('title');
    expect(screen.getByText('Announcement')).toBeInTheDocument();
    expect(screen.queryByText('Bag Bandits')).not.toBeInTheDocument();
  });

  it('shows the power score tooltip when the team name is hovered', async () => {
    render(<MessageHeader {...baseProps} powerScore={72.46} />);

    await userEvent.hover(screen.getByText('cornhole_fan'));

    expect((await screen.findAllByText('Team Power Score: 72.5')).length).toBeGreaterThan(0);
  });

  it('shows a score of 0 only in the tooltip, never as a stray "0" in the post', async () => {
    const { container } = render(<MessageHeader {...baseProps} powerScore={0} />);

    expect(container).not.toHaveTextContent('0');

    await userEvent.hover(screen.getByText('cornhole_fan'));

    expect((await screen.findAllByText('Team Power Score: 0.0')).length).toBeGreaterThan(0);
  });

  it('shows no score tooltip for a team with no Power Score', async () => {
    const { container } = render(<MessageHeader {...baseProps} />);

    await userEvent.hover(screen.getByText('cornhole_fan'));

    // The tooltip opens on hover; with no score it has nothing to show.
    const trigger = screen.getByText('cornhole_fan').closest('[data-state]');
    await waitFor(() => expect(trigger).toHaveAttribute('data-state', 'delayed-open'));
    expect(screen.queryByText(/Team Power Score/)).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent('0');
  });

  // On a phone a long username or team name must end in "..." and never push
  // the post time out of the row.
  it('lets the name shrink and keeps the time whole', () => {
    render(
      <MessageHeader
        {...baseProps}
        username="a_really_long_username_that_never_ends"
        teamName="The Extremely Long Team Name Of Champions"
      />
    );

    const time = screen.getByText('3 weeks ago');
    expect(time).toHaveClass('shrink-0');
    const row = time.parentElement as HTMLElement;
    expect(row).toHaveClass('min-w-0');
    // On a narrow phone the time wraps under the name instead of crushing it.
    expect(row).toHaveClass('flex-wrap');
    expect(row).not.toHaveClass('max-w-full');
    // The tooltip trigger wraps the name block and must be allowed to shrink.
    expect(row.firstElementChild).toHaveClass('min-w-0');
  });
});
