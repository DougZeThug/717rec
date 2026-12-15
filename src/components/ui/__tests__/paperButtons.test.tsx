import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
} from '../alert-dialog';
import { Button } from '../button';
import { buttonClasses, buttonVariants } from '../button-variants';
import { Calendar } from '../calendar';

// jsdom does no styling, so these pin the classes. The button draws the paper
// look itself (button-variants.ts).
// The computed styles were checked against the old paper.css rules in a browser.

const cls = (name: string) => screen.getByRole('button', { name }).getAttribute('class');

const renderAlert = (actionVariant?: 'default' | 'danger') =>
  render(
    <AlertDialog open>
      <AlertDialogContent aria-describedby={undefined}>
        <AlertDialogTitle>Delete team?</AlertDialogTitle>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction variant={actionVariant}>Delete</AlertDialogAction>
      </AlertDialogContent>
    </AlertDialog>
  );

// The paper look, as paper.css drew it before.
const frame = [
  'border-[1.5px]',
  'border-solid',
  'border-paper-ink',
  'bg-none',
  'font-semibold',
  'font-mono',
  'uppercase',
  'tracking-[0.06em]',
  'shadow-[3px_3px_0_var(--color-paper-ink)]',
  'hover:shadow-[1px_1px_0_var(--color-paper-ink)]',
  'hover:translate-[2px]',
  'dark:border-paper-cream',
  'dark:shadow-[3px_3px_0_var(--color-paper-cream)]',
  'dark:hover:shadow-[1px_1px_0_var(--color-paper-cream)]',
];
const primary = [...frame, 'bg-paper-orange', 'hover:bg-paper-orange', 'text-paper-ink'];
const outline = [
  'border-[1.5px]!',
  'border-solid!',
  'border-paper-ink',
  'dark:border-paper-cream',
  'rounded-none',
  'font-semibold',
  'font-mono',
  'uppercase',
  'tracking-[0.06em]',
  'not-hover:bg-transparent',
];
const inkFocus = [
  'focus-visible:outline-2',
  'focus-visible:outline-solid',
  'focus-visible:outline-offset-2',
  'focus-visible:outline-paper-ink',
  'dark:focus-visible:outline-paper-cream',
];

describe('Button (paper)', () => {
  it('draws the default button as the orange paper primary, square and still', () => {
    render(<Button>Save</Button>);

    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toHaveClass(...primary, ...inkFocus, 'focus-visible:ring-0');
    // No navy gradient, white type, ring, grow or press.
    expect(save).not.toHaveClass(
      'bg-gradient-to-br',
      'text-white',
      'font-medium',
      'focus-visible:ring-2',
      'focus-visible:outline-hidden',
      'hover:scale-[1.02]',
      'active:scale-[0.97]',
      'hover:shadow-md',
      'active:shadow-xs'
    );
  });

  it('keeps the explicit default variant still too', () => {
    render(<Button variant="default">Save</Button>);

    expect(screen.getByRole('button', { name: 'Save' })).not.toHaveClass(
      'hover:scale-[1.02]',
      'active:scale-[0.97]'
    );
  });

  it('keeps a painted button (its own gradient) in its own colours, and still', () => {
    render(
      <Button variant="painted" className="bg-gradient-to-r from-amber-500 to-orange-500">
        Assign
      </Button>
    );

    const assign = screen.getByRole('button', { name: 'Assign' });
    expect(assign).toHaveClass('bg-gradient-to-r', 'from-amber-500', 'text-white', ...inkFocus);
    expect(assign).not.toHaveClass('bg-paper-orange');
    expect(assign).not.toHaveClass('border-paper-ink');
    expect(assign).not.toHaveClass('active:scale-[0.97]');
  });

  it('leaves a small painted .paper-button button to its own ink outline', () => {
    render(
      <Button variant="painted" className="paper-button">
        View Live Bracket
      </Button>
    );

    const bracket = screen.getByRole('button', { name: 'View Live Bracket' });
    expect(bracket).not.toHaveClass('bg-paper-orange');
    expect(bracket).not.toHaveClass('hover:translate-[2px]');
    expect(bracket).toHaveClass(...inkFocus);
  });

  it('gives a default button the paper primary even with a gradient of its own', () => {
    render(<Button className="bg-gradient-to-r from-amber-500 to-orange-500">Assign</Button>);

    expect(screen.getByRole('button', { name: 'Assign' })).toHaveClass(...primary);
  });

  it('draws the outline button as open paper with an ink edge, and keeps its ring', () => {
    render(<Button variant="outline">Cancel</Button>);

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel).toHaveClass(...outline, ...inkFocus, 'focus-visible:ring-2', 'hover:bg-accent');
    expect(cancel).not.toHaveClass('border-input', 'font-medium');
  });

  it('keeps a painted outline button (its own border colour) as it was', () => {
    render(
      <Button variant="outlinePainted" className="border-destructive text-destructive-text">
        Reject
      </Button>
    );

    const reject = screen.getByRole('button', { name: 'Reject' });
    expect(reject).toHaveClass('border', 'border-destructive', 'font-medium', ...inkFocus);
    expect(reject).not.toHaveClass(
      'border-[1.5px]',
      'border-paper-ink',
      'not-hover:bg-transparent'
    );
  });

  it('gives a .paper-button outline the same 1.5px edge', () => {
    render(
      <Button variant="outline" className="paper-button">
        Pick a date
      </Button>
    );

    expect(screen.getByRole('button', { name: 'Pick a date' })).toHaveClass(...outline);
  });

  // paper.css painted over these caller classes; the look still does.
  it('keeps the paper primary over a caller’s own fill, type colour and weight', () => {
    render(<Button className="w-full bg-green-600 hover:bg-green-700 font-bold">Activate</Button>);

    const activate = screen.getByRole('button', { name: 'Activate' });
    expect(activate).toHaveClass('w-full', ...primary);
    expect(activate).not.toHaveClass('bg-green-600', 'hover:bg-green-700', 'font-bold');
  });

  it('keeps the paper outline over a caller’s own weight, corners and dashed edge', () => {
    render(
      <Button variant="outline" className="font-normal rounded-xl border-dashed">
        Pick a date
      </Button>
    );

    const pick = screen.getByRole('button', { name: 'Pick a date' });
    expect(pick).toHaveClass(...outline);
    expect(pick).not.toHaveClass('font-normal', 'rounded-xl', 'border-dashed');
  });

  it('gives the alert buttons the same paper look', () => {
    renderAlert();

    expect(screen.getByRole('button', { name: 'Delete' })).toHaveClass(...primary, ...inkFocus);
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass(...outline, ...inkFocus);
  });

  // White type is too faint on the light red, so it is ink there and white in
  // dark mode (the contrast is checked in paperBaseTokens.test.ts).
  const dangerType = ['text-paper-ink', 'dark:text-destructive-foreground'];

  it('keeps a red danger confirm red, in the paper frame, with readable type', () => {
    renderAlert('danger');

    const confirm = screen.getByRole('button', { name: 'Delete' });
    expect(confirm).toHaveClass(
      ...frame,
      ...dangerType,
      ...inkFocus,
      'bg-destructive',
      'hover:bg-destructive/90'
    );
    expect(confirm).not.toHaveClass(
      'bg-paper-orange',
      'hover:bg-paper-orange',
      'text-destructive-foreground'
    );
  });

  it('keeps a red Button confirm red too, with the same type', () => {
    render(<Button variant="danger">Delete match</Button>);

    const confirm = screen.getByRole('button', { name: 'Delete match' });
    expect(confirm).toHaveClass(...frame, ...dangerType, 'bg-destructive');
    expect(confirm).not.toHaveClass('bg-paper-orange', 'text-white');
  });

  it('gives the calendar month arrows the outline look', () => {
    render(<Calendar mode="single" defaultMonth={new Date(2026, 10, 1)} />);

    expect(screen.getByRole('button', { name: /previous month/i })).toHaveClass(
      ...outline,
      'bg-transparent',
      'opacity-50'
    );
  });
});

// The other variants keep their stock classes, and every one but ghost keeps
// the press effect.
const base =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-input text-sm font-medium ring-offset-background transition-all duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 touch-manipulation';
const size = 'h-10 min-h-[44px] px-4 py-2';
const press = 'active:scale-[0.97] hover:shadow-md active:shadow-xs';

describe('Button keeps the stock look for the other variants', () => {
  it.each([
    [
      'destructive',
      `${base} bg-gradient-to-br from-destructive to-destructive/90 text-destructive-foreground hover:from-destructive/90 hover:to-destructive/80 ${size} ${press}`,
    ],
    [
      'secondary',
      `${base} bg-secondary text-secondary-foreground hover:bg-secondary/80 ${size} ${press}`,
    ],
    ['ghost', `${base} hover:bg-accent hover:text-accent-foreground ${size}`],
    ['link', `${base} text-primary underline-offset-4 hover:underline ${size} ${press}`],
    [
      'blueOrange',
      `${base} bg-primary text-primary-foreground hover:bg-primary/90 ${size} ${press}`,
    ],
  ] as const)('variant %s', (variant, expected) => {
    render(<Button variant={variant}>Go</Button>);

    expect(cls('Go')).toBe(expected);
  });
});

describe('buttonClasses', () => {
  it('adds the paper look that buttonVariants alone leaves off', () => {
    expect(buttonVariants()).not.toContain('paper-orange');
    expect(buttonClasses({})).toContain('bg-paper-orange');
  });
});

describe('paper.css', () => {
  const paperCss = readFileSync(resolve(__dirname, '../../../styles/paper.css'), 'utf8');

  // The look lives in button-variants.ts now. A rule keyed on the hooks would paint twice.
  it('no longer styles buttons through their hook classes', () => {
    // `\b` also matches before the dash of `.paper-btn-outline`.
    expect(paperCss).not.toMatch(/\.paper-btn\b/);
  });
});
