import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useLocation: () => ({ state: null, pathname: '/auth', search: '', hash: '' }),
  };
});

const mockUseAuth = vi.fn();
vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockUseAuthForm = vi.fn();
vi.mock('@/hooks/useAuthForm', () => ({
  useAuthForm: () => mockUseAuthForm(),
}));

vi.mock('@/hooks/useNativePlatform', () => ({
  useNativePlatform: () => ({ isNative: false }),
}));

vi.mock('@/utils/logger', () => ({
  authLog: vi.fn(),
  teamLog: vi.fn(),
  matchLog: vi.fn(),
  errorLog: vi.fn(),
  warnLog: vi.fn(),
  scoreLog: vi.fn(),
  dbLog: vi.fn(),
}));

vi.mock('@/utils/auth/sanitizeReturnTo', () => ({
  sanitizeReturnTo: (path: string | undefined) => path ?? '/',
}));

// Lightweight stubs for heavy components
vi.mock('@/components/layout/PageLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="page-layout">{children}</div>
  ),
}));

vi.mock('@/components/auth/AuthContainer', () => ({
  default: ({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) => (
    <div data-testid="auth-container">
      {children}
      {footer}
    </div>
  ),
}));

vi.mock('@/components/auth/SocialAuthButtons', () => ({
  default: ({ onGoogleSignIn }: { onGoogleSignIn: () => void }) => (
    <div data-testid="social-auth-buttons">
      <button type="button" onClick={onGoogleSignIn}>
        Continue with Google
      </button>
    </div>
  ),
}));

vi.mock('@/components/auth/AuthForm', () => ({
  default: ({ type, onSubmit }: { type: string; onSubmit: (e: React.FormEvent) => void }) => (
    <form data-testid={`auth-form-${type}`} onSubmit={onSubmit}>
      <button type="submit">Submit {type}</button>
    </form>
  ),
}));

// Import after mocks
import React from 'react';

import Auth from '../Auth';

// ─── Default mock values ──────────────────────────────────────────────────────

const defaultAuthFormValues = {
  activeTab: 'login' as const,
  setActiveTab: vi.fn(),
  isSubmitting: false,
  emailError: '',
  passwordError: '',
  authError: '',
  handleSignIn: vi.fn(),
  handleSignUp: vi.fn(),
  handleGoogleSignIn: vi.fn(),
  handleNativeGoogleSignIn: vi.fn(),
};

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('Auth page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ user: null, authInitialized: true });
    mockUseAuthForm.mockReturnValue({ ...defaultAuthFormValues });
  });

  it('renders the auth container', () => {
    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    expect(screen.getByTestId('auth-container')).toBeInTheDocument();
  });

  it('shows Sign in and Sign up tab triggers', () => {
    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    expect(screen.getByRole('tab', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Sign up' })).toBeInTheDocument();
  });

  it('shows the login form when activeTab is login', () => {
    mockUseAuthForm.mockReturnValue({ ...defaultAuthFormValues, activeTab: 'login' });

    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    expect(screen.getByTestId('auth-form-login')).toBeInTheDocument();
  });

  it('shows the signup form when activeTab is signup', () => {
    mockUseAuthForm.mockReturnValue({ ...defaultAuthFormValues, activeTab: 'signup' });

    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    expect(screen.getByTestId('auth-form-signup')).toBeInTheDocument();
  });

  it('renders social auth buttons', () => {
    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    expect(screen.getByTestId('social-auth-buttons')).toBeInTheDocument();
  });

  it('redirects to / when user is already authenticated', () => {
    mockUseAuth.mockReturnValue({ user: { id: 'user-1' }, authInitialized: true });

    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    expect(mockNavigate).toHaveBeenCalledWith('/', { replace: true });
  });

  it('does not redirect when auth is not yet initialized', () => {
    mockUseAuth.mockReturnValue({ user: null, authInitialized: false });

    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('does not redirect when user is not logged in', () => {
    mockUseAuth.mockReturnValue({ user: null, authInitialized: true });

    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('shows footer link to switch from login to signup', () => {
    mockUseAuthForm.mockReturnValue({ ...defaultAuthFormValues, activeTab: 'login' });

    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    expect(screen.getByText("Don't have an account?")).toBeInTheDocument();
    // A 44px tap area; the drawn link does not grow.
    expect(screen.getByRole('button', { name: 'Sign up' })).toHaveClass('hit-area-44');
  });

  it('shows footer link to switch from signup to login', () => {
    mockUseAuthForm.mockReturnValue({ ...defaultAuthFormValues, activeTab: 'signup' });

    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    expect(screen.getByText('Already have an account?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toHaveClass('hit-area-44');
  });

  it('calls setActiveTab when footer Sign up button is clicked', () => {
    const setActiveTab = vi.fn();
    mockUseAuthForm.mockReturnValue({
      ...defaultAuthFormValues,
      activeTab: 'login',
      setActiveTab,
    });

    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
    expect(setActiveTab).toHaveBeenCalledWith('signup');
  });

  it('calls setActiveTab when footer Sign in button is clicked', () => {
    const setActiveTab = vi.fn();
    mockUseAuthForm.mockReturnValue({
      ...defaultAuthFormValues,
      activeTab: 'signup',
      setActiveTab,
    });

    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(setActiveTab).toHaveBeenCalledWith('login');
  });
  // The Google button must carry the page the user came from, or a sign-in
  // started from a deep link drops them back on the home page.
  it('passes the sanitized return path to the Google sign-in handler', () => {
    const handleGoogleSignIn = vi.fn();
    mockUseAuthForm.mockReturnValue({ ...defaultAuthFormValues, handleGoogleSignIn });

    render(
      <MemoryRouter initialEntries={['/auth?next=/teams']}>
        <Auth />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(handleGoogleSignIn).toHaveBeenCalledWith('/teams');
  });

  it('falls back to the home page when no return path is given', () => {
    const handleGoogleSignIn = vi.fn();
    mockUseAuthForm.mockReturnValue({ ...defaultAuthFormValues, handleGoogleSignIn });

    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(handleGoogleSignIn).toHaveBeenCalledWith('/');
  });
});
