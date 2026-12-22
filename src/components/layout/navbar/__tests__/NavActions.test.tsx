import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import NavActions from '../NavActions';

// The three controls have their own tests; here only their order and the props
// they are given matter.
vi.mock('@/components/auth/UserMenu', () => ({
  default: () => <button type="button">Account</button>,
}));
vi.mock('@/components/notifications/NotificationBell', () => ({
  default: () => <button type="button">Notifications</button>,
}));
vi.mock('@/components/ui/theme/ThemeToggle', () => ({
  default: ({ size }: { size?: string }) => <button type="button">{`Theme ${size}`}</button>,
}));

const buttonNames = () => screen.getAllByRole('button').map((button) => button.textContent);

describe('NavActions', () => {
  it('shows the account menu, the notification bell and the theme button, in that order', () => {
    render(<NavActions />);

    expect(buttonNames()).toEqual(['Account', 'Notifications', 'Theme default']);
  });

  it('hands its size to the theme button', () => {
    render(<NavActions size="sm" />);

    expect(buttonNames()).toEqual(['Account', 'Notifications', 'Theme sm']);
  });

  it('adds the caller’s classes to its own, and wraps when the bar is narrow', () => {
    const { container } = render(<NavActions className="ml-auto" />);

    expect(container.firstChild).toHaveClass('ml-auto', 'flex', '@max-[20rem]:flex-wrap');
  });
});
