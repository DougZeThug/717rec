import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SocialAuthButtons from '../SocialAuthButtons';

function renderButtons(overrides: Partial<React.ComponentProps<typeof SocialAuthButtons>> = {}) {
  const props = {
    onGoogleSignIn: vi.fn(() => Promise.resolve()),
    onNativeGoogleSignIn: vi.fn(() => Promise.resolve()),
    isNative: false,
    isSubmitting: false,
    ...overrides,
  };
  render(<SocialAuthButtons {...props} />);
  return props;
}

describe('SocialAuthButtons', () => {
  it('shows only the web Google button on the web, and it signs in', () => {
    const props = renderButtons();
    expect(screen.getByText('Or continue with')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Google Login' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Google' }));
    expect(props.onGoogleSignIn).toHaveBeenCalledTimes(1);
  });

  it('also shows the native Google button in the app, and it signs in', () => {
    const props = renderButtons({ isNative: true });
    fireEvent.click(screen.getByRole('button', { name: 'Google Login' }));
    expect(props.onNativeGoogleSignIn).toHaveBeenCalledTimes(1);
  });

  it('disables both buttons while a sign-in is running', () => {
    renderButtons({ isNative: true, isSubmitting: true });
    expect(screen.getByRole('button', { name: 'Google' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Google Login' })).toBeDisabled();
  });
});
