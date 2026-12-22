import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import Join from '../Join';

vi.mock('react-helmet-async', () => ({
  Helmet: ({ children }: { children: React.ReactNode }) => children,
}));

describe('Join Page', () => {
  it('renders league facts correctly', () => {
    render(
      <MemoryRouter>
        <Join />
      </MemoryRouter>
    );

    expect(screen.getByText('Jan 7, 2027')).toBeInTheDocument();
    expect(document.querySelector('meta[name="description"]')).toHaveAttribute(
      'content',
      'Register for the upcoming 717REC cornhole league season starting Jan 7, 2027 at Marion Court Room.'
    );
    expect(screen.getByText(/Thursdays/iu)).toBeInTheDocument();
    expect(screen.getByText(/6:00 PM – 10:00 PM/iu)).toBeInTheDocument();
    expect(screen.getByText(/Marion Court Room/iu)).toBeInTheDocument();
    expect(screen.getByText(/7 E Marion St, Lancaster PA 17602/iu)).toBeInTheDocument();
    expect(screen.getByText(/\$50 per team/iu)).toBeInTheDocument();
    expect(screen.getByText(/2 players \(Solo allowed\)/iu)).toBeInTheDocument();
  });

  it('contains links to contact form with correct types', () => {
    render(
      <MemoryRouter>
        <Join />
      </MemoryRouter>
    );

    const teamLink = screen.getByRole('link', { name: /Join as a Team/i });
    expect(teamLink).toHaveAttribute('href', '/contact?type=join_league&source=join_page');

    const soloLink = screen.getByRole('link', { name: /Join as a Solo Player/i });
    expect(soloLink).toHaveAttribute(
      'href',
      '/contact?type=join_league&solo=true&source=join_page'
    );
  });

  it('carries the sign-up flyer hooks for the paper page', () => {
    const { container } = render(
      <MemoryRouter>
        <Join />
      </MemoryRouter>
    );

    // The navy flyer block with the poster title (src/styles/paper.css).
    expect(screen.getByRole('heading', { level: 1, name: 'Join the League' })).toHaveClass(
      'paper-flyer-title'
    );
    expect(container.querySelector('.paper-flyer')).not.toBeNull();
    // Two numbered fact sections, the big price and the orange calls to action.
    expect(container.querySelectorAll('section.paper-section')).toHaveLength(2);
    expect(screen.getByText('$50 per team')).toHaveClass('paper-price');
    expect(screen.getByRole('link', { name: /Join as a Team/i })).toHaveClass('paper-cta');
    expect(screen.getByRole('link', { name: /Join as a Solo Player/i })).toHaveClass(
      'paper-button'
    );
  });
});
