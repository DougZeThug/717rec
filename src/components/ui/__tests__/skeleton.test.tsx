import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AvatarSkeleton, ShimmerSkeleton } from '../shimmer-skeleton';
import { Skeleton } from '../skeleton';

// jsdom does no styling, so these pin the classes. A skeleton prints dotted
// lines (skeleton-base.ts).
// The computed styles were checked against the old paper.css rules in a browser.

// The dotted print, as paper.css drew it before.
const dots = [
  'rounded-none',
  'bg-transparent',
  'opacity-35',
  'bg-[image:radial-gradient(circle,var(--color-paper-ink)_1px,transparent_1.4px)]',
  'dark:bg-[image:radial-gradient(circle,var(--color-paper-cream)_1px,transparent_1.4px)]',
  'bg-size-[6px_8px]',
  'bg-position-[0_50%]',
  'animate-[paper-print_1.6s_steps(12,end)_infinite]',
  'motion-reduce:animate-none',
  'before:hidden',
];

const cls = (id = 'skel') => screen.getByTestId(id).getAttribute('class');

describe('skeletons print dotted lines', () => {
  it('Skeleton keeps the hook and its size, and drops the shimmer fill and corners', () => {
    render(<Skeleton data-testid="skel" className="h-5 w-16 rounded-full" variant="pill" />);

    const skel = screen.getByTestId('skel');
    expect(skel).toHaveClass(...dots, 'paper-skel', 'h-5', 'w-16');
    // A pill is square on paper too: rounded-pill is left out, rounded-full dropped.
    expect(skel).not.toHaveClass('bg-muted', 'rounded-pill', 'rounded-full');
  });

  it('ShimmerSkeleton draws one placeholder per count, each dotted', () => {
    render(<ShimmerSkeleton data-testid="row" count={3} width={120} height={16} />);

    const rows = screen.getAllByTestId('row');
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row).toHaveClass(...dots);
      expect(row).toHaveStyle({ width: '120px', height: '16px' });
    }
  });

  it('a round ShimmerSkeleton is square on paper', () => {
    render(<ShimmerSkeleton data-testid="skel" circle variant="card" />);

    expect(screen.getByTestId('skel')).toHaveClass(...dots);
    expect(cls()).not.toContain('rounded-full');
  });

  it('AvatarSkeleton defaults to the medium size', () => {
    const { container } = render(<AvatarSkeleton />);

    expect(container.firstElementChild).toHaveClass(...dots, 'size-10');
  });

  it('AvatarSkeleton takes the small size', () => {
    const { container } = render(<AvatarSkeleton size="sm" className="shrink-0" />);

    expect(container.firstElementChild).toHaveClass('size-8', 'shrink-0');
  });
});

describe('paper.css', () => {
  const paperCss = readFileSync(resolve(__dirname, '../../../styles/paper.css'), 'utf8');

  // The look lives in skeleton-base.ts now; only the print keyframes stay.
  it('keeps the paper-print keyframes and no skeleton rule', () => {
    expect(paperCss).toContain('@keyframes paper-print {');
    expect(paperCss).not.toContain('.paper-skel');
  });
});
