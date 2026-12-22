import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from '../toast';

const renderToast = (variant?: 'default' | 'destructive' | 'success') =>
  render(
    <ToastProvider>
      <Toast open variant={variant}>
        <ToastTitle>Season saved</ToastTitle>
        <ToastDescription>It is live.</ToastDescription>
        <ToastClose />
      </Toast>
      <ToastViewport />
    </ToastProvider>
  );

describe('Toast', () => {
  it('has a success variant that reads as a success', () => {
    renderToast('success');
    const toast = screen.getByText('Season saved').closest('li');
    expect(toast?.className).toContain('bg-success');
    expect(toast?.className).toContain('text-success-foreground');
  });

  it('keeps default and destructive looks apart from success', () => {
    renderToast('destructive');
    expect(screen.getByText('Season saved').closest('li')?.className).toContain('bg-destructive');
  });

  // White was 3.6:1 on the light red (3.2:1 for the 90% description). The
  // colours are checked in src/styles/__tests__/paperBaseTokens.test.ts.
  it('uses ink type on the light red and white on the dark red', () => {
    renderToast('destructive');
    expect(screen.getByText('Season saved').closest('li')).toHaveClass(
      'text-paper-ink',
      'dark:text-destructive-foreground'
    );
    expect(screen.getByText('It is live.')).toHaveClass(
      'group-[.destructive]:opacity-100',
      'dark:group-[.destructive]:opacity-90'
    );
  });

  it('keeps toasts below the notch on a phone, where they sit at the top', () => {
    renderToast();
    // The Radix viewport renders a list; the className lands on it.
    const viewport = screen.getByRole('region').querySelector('ol');
    // --sat is the top safe area (src/styles/base.css). From 640px up toasts sit
    // at the bottom right, so the plain 16px comes back.
    expect(viewport).toHaveClass('pt-[calc(1rem+var(--sat))]', 'sm:pt-4');
  });

  it('always shows a close button big enough to tap', () => {
    renderToast();
    const close = screen.getByRole('button', { name: 'Close notification' });
    // It used to be opacity-0 until hover, which a phone has not got.
    expect(close.className).not.toContain('opacity-0');
    expect(close.className).toContain('min-h-11');
    expect(close.className).toContain('min-w-11');
  });
});
