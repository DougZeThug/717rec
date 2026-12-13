import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import AuthContainer from '../AuthContainer';

// The real wrapper needs the navigation context; the card is what matters here.
vi.mock('@/components/transitions/PageTransition', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

describe('AuthContainer', () => {
  it('shows the default welcome heading around the form, with no filler line under it', () => {
    render(
      <AuthContainer>
        <button type="button">Sign in</button>
      </AuthContainer>
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Welcome to 717Rec' })
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Sign in or create an account to access all features')
    ).not.toBeInTheDocument();
    // No empty description paragraph is left in the card header either.
    const header = screen.getByRole('heading', { level: 1 }).parentElement;
    expect(header?.querySelectorAll('p')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('uses a custom title and description and only draws the footer when given one', () => {
    const { rerender } = render(
      <AuthContainer title="Reset password" description="Pick a new password">
        <p>form</p>
      </AuthContainer>
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Reset password' })).toBeInTheDocument();
    expect(screen.getByText('Pick a new password')).toBeInTheDocument();
    expect(screen.queryByText('Back to sign in')).not.toBeInTheDocument();

    rerender(
      <AuthContainer
        title="Reset password"
        description="Pick a new password"
        footer="Back to sign in"
      >
        <p>form</p>
      </AuthContainer>
    );
    expect(screen.getByText('Back to sign in')).toBeInTheDocument();
  });

  // jsdom does no layout, so this pins the class. Without it the card sat 4px from a phone's
  // edge (the page gives only px-1); px-4 makes it 20px like the other pages.
  it('keeps the card 16px in from the page edge', () => {
    render(
      <AuthContainer>
        <p>form</p>
      </AuthContainer>
    );

    const card = screen.getByRole('heading', { level: 1 }).closest('.rounded-card');
    expect(card?.parentElement).toHaveClass('px-4');
  });
});
