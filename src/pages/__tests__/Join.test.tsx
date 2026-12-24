import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ submit: vi.fn(), start: '2027-01-07' as string | null }));

vi.mock('react-helmet-async', () => ({
  Helmet: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/utils/nextSeason', () => ({ upcomingSeasonStart: () => mocks.start }));
vi.mock('@/services/contact/ContactSubmissionService', () => ({
  submitContactMessage: mocks.submit,
}));
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ user: null, profile: null }) }));
vi.mock('@/hooks/useTeamMembership', () => ({
  useTeamMembership: () => ({ activeMembership: null }),
}));

import Join from '../Join';

const renderJoin = () =>
  render(
    <MemoryRouter initialEntries={['/join']}>
      <Join />
    </MemoryRouter>
  );

const description = () =>
  document.querySelector('meta[name="description"]')?.getAttribute('content');

beforeEach(() => {
  mocks.start = '2027-01-07';
  mocks.submit.mockReset();
  mocks.submit.mockResolvedValue(undefined); // skipcq: JS-W1042
});

describe('Join Page', () => {
  it('gives the season’s details before the form asks anything', () => {
    renderJoin();

    expect(screen.getByRole('heading', { level: 1, name: 'Join the League' })).toBeInTheDocument();
    expect(screen.getByText('Next season starts Thursday, January 7.')).toBeInTheDocument();
    for (const fact of [
      'Thursdays',
      '6–10 PM, one-hour slots',
      'Marion Court Room',
      '7 E Marion St, Lancaster PA 17602',
      '$50',
      'Per team, not per player. Solo: free to start.',
      '2 players',
    ]) {
      expect(screen.getByText(fact)).toBeInTheDocument();
    }
    expect(description()).toBe(
      'Register for the next 717REC cornhole league season starting Jan 7, 2027 at Marion Court Room.'
    );
  });

  it('says what happens after the request is sent', () => {
    renderJoin();
    const steps = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(steps).toHaveLength(3);
    expect(steps[1]).toHaveTextContent(/24–48 hours/u);
    expect(steps[2]).toHaveTextContent('The first night is Thursday, January 7.');
    expect(screen.getByText('No partner?').parentElement).toHaveTextContent(
      'The league looks for one. You can play solo until then.'
    );
  });

  it('shows no old date once the first night has passed', () => {
    mocks.start = null;
    const { container } = renderJoin();

    expect(screen.getByText(/next start date is not set yet/i)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/Jan/);
    expect(description()).not.toMatch(/2027/);
    expect(screen.getByRole('button', { name: 'Send registration request' })).toBeEnabled();
  });

  it('confirms the request in place of the form, then can start another', async () => {
    renderJoin();
    await userEvent.type(screen.getByLabelText('Team name'), 'Bag Boys');
    await userEvent.type(screen.getByLabelText('Your name'), 'Jane Doe');
    await userEvent.type(screen.getByLabelText('Partner’s name (optional)'), 'Sam Smith');
    await userEvent.type(screen.getByLabelText('Email or phone'), 'jane@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Send registration request' }));

    const heading = await screen.findByRole('heading', { name: 'Request received' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByText(/not a confirmed spot yet/i)).toBeInTheDocument();
    for (const value of ['Bag Boys', 'Jane Doe and Sam Smith', 'jane@example.com']) {
      expect(screen.getByText(value)).toBeInTheDocument();
    }
    expect(screen.queryByLabelText('Team name')).not.toBeInTheDocument();
    // The next steps stay on the page.
    expect(screen.getByRole('heading', { name: 'What happens next' })).toBeInTheDocument();
    expect(screen.getByText('No partner?')).toBeInTheDocument();
    expect(screen.getByText(/Solo: free to start\./)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Send another' }));
    expect(screen.getByLabelText('Team name')).toHaveValue('');
  });
});
