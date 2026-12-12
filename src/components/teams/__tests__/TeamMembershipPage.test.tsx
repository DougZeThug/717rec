import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockUseAuth, mockNavigate } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockNavigate: vi.fn(),
}));

vi.mock('@/contexts/auth-context', () => ({ useAuth: () => mockUseAuth() }));
vi.mock('react-router', () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: '/my-team', search: '', hash: '' }),
}));
vi.mock('@/components/layout/PageLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/layout/PageHeader', () => ({
  default: ({ title, description }: { title: string; description?: string }) => (
    <>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </>
  ),
}));
vi.mock('../TeamMembershipSection', () => ({
  default: () => <div>Join form</div>,
}));
vi.mock('../TeamEditSection', () => ({
  default: () => null,
}));

import TeamMembershipPage from '../TeamMembershipPage';

describe('TeamMembershipPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Signed out, the join form could only fail. The page asks for a sign-in
  // and comes back to My Team after it.
  it('asks a signed-out visitor to sign in instead of showing the join form', async () => {
    mockUseAuth.mockReturnValue({ user: null, isLoading: false, authInitialized: true });
    render(<TeamMembershipPage />);

    expect(screen.getByRole('heading', { name: 'My Team' })).toBeInTheDocument();
    // No filler subtitle under the title.
    expect(screen.queryByText(/Manage your team membership/)).not.toBeInTheDocument();
    expect(screen.getByText('Sign in to join your team')).toBeInTheDocument();
    expect(screen.queryByText('Join form')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Sign in / Sign up' }));
    expect(mockNavigate).toHaveBeenCalledWith('/auth', { state: { returnTo: '/my-team' } });
  });

  it('shows the join form to a signed-in player', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1' },
      isLoading: false,
      authInitialized: true,
    });
    render(<TeamMembershipPage />);

    expect(screen.getByText('Join form')).toBeInTheDocument();
    expect(screen.queryByText('Sign in to join your team')).not.toBeInTheDocument();
  });
});
