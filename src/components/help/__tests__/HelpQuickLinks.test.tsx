import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { HelpAdminCTA } from '@/components/help/HelpAdminCTA';
import { HelpQuickLinks, HelpStartHere } from '@/components/help/HelpQuickLinks';

describe('Help sections', () => {
  it('leads with joining, finding a match and reporting a score', () => {
    render(
      <MemoryRouter>
        <HelpStartHere />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Start here' })).toBeInTheDocument();
    // The link says the job only; its sentence stands outside the link's name.
    const jobs = screen
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')]);
    expect(jobs).toEqual([
      ['Join the league', '/join'],
      ['Find your match', '/schedule'],
      ['Report a score', '/'],
    ]);
    screen.getAllByRole('link').forEach((link) => expect(link).toHaveClass('min-h-11'));
    // Two readers, one short instruction each.
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual([
      'Approved on your team',
      'Everyone else',
    ]);
    const [member, other] = screen.getAllByRole('definition');
    expect(member).toHaveTextContent(
      'In Your matches on Home, tap Score on match night. Once the match says Score owed, tap Report final.'
    );
    expect(other).toHaveTextContent(
      'Look under Pending Scores on Home. A match with no score is there by the next afternoon.'
    );
  });

  it('renders quick link CTAs with expected routes', () => {
    render(
      <MemoryRouter>
        <HelpQuickLinks />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: /Teams/i })).toHaveAttribute('href', '/teams');
    expect(screen.getByRole('link', { name: /Schedule/i })).toHaveAttribute('href', '/schedule');
    expect(screen.getByRole('link', { name: /Standings/i })).toHaveAttribute('href', '/stats');
    expect(screen.getByRole('link', { name: /Playoffs/i })).toHaveAttribute('href', '/playoffs');
    // X-02: neither page was in any menu in the app. "Compare" rather than
    // "Compare Teams", so the /Teams/ query above stays unambiguous.
    expect(screen.getByRole('link', { name: /Compare/i })).toHaveAttribute('href', '/compare');
    expect(screen.getByRole('link', { name: /Insights/i })).toHaveAttribute('href', '/insights');
  });

  it('renders admin CTA action and supports user interaction', () => {
    render(
      <MemoryRouter>
        <HelpAdminCTA />
      </MemoryRouter>
    );

    const ctaLink = screen.getByRole('link', { name: /Admin Dashboard/i });
    expect(ctaLink).toHaveAttribute('href', '/admin');

    fireEvent.click(screen.getByRole('button', { name: /Admin Dashboard/i }));
    expect(screen.getByText('Ready to manage your league?')).toBeInTheDocument();
  });

  it('matches snapshot for quick links section', () => {
    const { asFragment } = render(
      <MemoryRouter>
        <HelpQuickLinks />
      </MemoryRouter>
    );

    expect(asFragment()).toMatchSnapshot();
  });
});
