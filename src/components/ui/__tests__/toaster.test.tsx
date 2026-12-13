import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ isWinterTheme: false }));
const toasts = vi.hoisted(() => ({
  list: [{ id: 't1', title: 'Saved', description: 'All good', open: true }] as Array<{
    id: string;
    title?: string;
    description?: string;
    open: boolean;
    variant?: 'default' | 'destructive' | 'success';
  }>,
}));

vi.mock('@/hooks/useSeasonalTheme', () => ({ useSeasonalThemeBase: () => state }));
vi.mock('@/hooks/useToast', () => ({ useToast: () => ({ toasts: toasts.list }) }));

import { Toast, ToastProvider, ToastTitle, ToastViewport } from '../toast';
import { Toaster } from '../toaster';

// jsdom does no styling, so these pin the classes. The computed styles were
// checked against the old paper.css rules in a browser.

// The paper toast, as paper.css drew it before.
const paperToast = [
  'rounded-none',
  'border-[1.5px]',
  'border-solid',
  'border-paper-ink',
  'border-l-[6px]',
  'border-l-paper-orange',
  'shadow-[4px_4px_0_var(--color-paper-ink)]',
  'dark:border-paper-cream',
  'dark:border-l-paper-orange',
  'dark:shadow-[4px_4px_0_var(--color-paper-cream)]',
];
const paperTitle = ['font-mono', 'uppercase', 'tracking-[0.04em]'];

/** The classes a stock toast and title get, with no paper look. */
const stock = (variant?: 'default' | 'destructive' | 'success') => {
  const { unmount } = render(
    <ToastProvider>
      <Toast open variant={variant}>
        <ToastTitle>Stock</ToastTitle>
      </Toast>
      <ToastViewport />
    </ToastProvider>
  );
  const title = screen.getByText('Stock');
  const classes = {
    toast: title.closest('li')?.getAttribute('class'),
    title: title.getAttribute('class'),
  };
  unmount();
  return classes;
};

const toastOf = (text: string) => screen.getByText(text).closest('li');

describe('Toaster', () => {
  beforeEach(() => {
    state.isWinterTheme = false;
    toasts.list = [{ id: 't1', title: 'Saved', description: 'All good', open: true }];
  });

  it('gives each toast the paper look outside the winter theme', () => {
    render(<Toaster />);

    expect(toastOf('Saved')).toHaveClass(...paperToast);
    // The stock frame, border colour and soft shadow are gone.
    expect(toastOf('Saved')).not.toHaveClass('border', 'border-border', 'shadow-xl');
    expect(screen.getByText('Saved')).toHaveClass('text-sm', 'font-semibold', ...paperTitle);
    // The description keeps its own type.
    expect(screen.getByText('All good')).not.toHaveClass('font-mono');
  });

  it('keeps the fill of an error toast inside the paper frame', () => {
    toasts.list = [{ id: 't2', title: 'Failed', open: true, variant: 'destructive' }];
    render(<Toaster />);

    expect(toastOf('Failed')).toHaveClass(...paperToast, 'bg-destructive');
    expect(toastOf('Failed')).not.toHaveClass('border-destructive');
  });

  it('shows a toast with no title', () => {
    toasts.list = [{ id: 't3', description: 'Only a line', open: true }];
    render(<Toaster />);

    expect(toastOf('Only a line')).toHaveClass(...paperToast);
  });

  it.each([undefined, 'destructive', 'success'] as const)(
    'keeps the old %s toast, exactly, in the winter theme',
    (variant) => {
      const expected = stock(variant);
      expect(expected.toast).toContain('rounded-card border');
      state.isWinterTheme = true;
      toasts.list = [{ id: 't4', title: 'Saved', open: true, variant }];
      render(<Toaster />);

      expect(toastOf('Saved')?.getAttribute('class')).toBe(expected.toast);
      expect(screen.getByText('Saved').getAttribute('class')).toBe(expected.title);
    }
  );
});

describe('paper.css', () => {
  const paperCss = readFileSync(resolve(__dirname, '../../../styles/paper.css'), 'utf8');

  // The look lives in toaster.tsx now. A rule keyed on the old hook would paint twice.
  it('no longer styles toasts through a hook class', () => {
    expect(paperCss).not.toContain('paper-toast');
  });
});
