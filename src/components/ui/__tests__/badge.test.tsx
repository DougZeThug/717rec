import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Badge } from '../badge';
import { badgeClasses } from '../badge-variants';

// jsdom does no styling, so these pin the classes. The badge draws the paper
// tag itself (badge-variants.ts).
// The computed styles were checked against the old paper.css rules in a browser.

const cls = (text: string) => screen.getByText(text).getAttribute('class');

describe('Badge paper hooks', () => {
  it('carries the paper-tag hook and names its variant', () => {
    render(<Badge variant="doubleHeader">Double</Badge>);
    const tag = screen.getByText('Double');
    expect(tag).toHaveClass('paper-tag');
    expect(tag).toHaveAttribute('data-variant', 'doubleHeader');
  });

  it('names the default variant when none is given', () => {
    render(<Badge>Win</Badge>);
    expect(screen.getByText('Win')).toHaveAttribute('data-variant', 'default');
  });
});

// The paper tag, as paper.css drew it before.
const shape = [
  'rounded-none',
  'bg-none',
  'shadow-none',
  'font-mono',
  'font-semibold',
  'tracking-[0.04em]',
  'uppercase',
  'text-[12px]',
  'leading-[1.5]',
];
const frame = ['border', 'border-solid'];
const outline = [
  'border-paper-ink',
  'bg-transparent',
  'hover:bg-transparent',
  'text-paper-ink',
  'dark:border-paper-cream',
  'dark:bg-transparent',
  'dark:hover:bg-transparent',
  'dark:text-paper-cream',
];
const solid = [
  'border-paper-ink',
  'bg-paper-ink',
  'hover:bg-paper-ink',
  'text-paper-cream',
  'dark:border-paper-cream',
  'dark:bg-paper-cream',
  'dark:hover:bg-paper-cream',
  'dark:text-paper-ink',
];
const yellow = [
  'border-paper-ink',
  'bg-[#ffc629]',
  'hover:bg-[#ffc629]',
  'text-paper-ink',
  'dark:border-paper-ink',
  'dark:bg-[#ffc629]',
  'dark:hover:bg-[#ffc629]',
  'dark:text-paper-ink',
];

describe('Badge (paper)', () => {
  it('draws the default variant as a solid ink tag', () => {
    render(<Badge>Final</Badge>);

    expect(screen.getByText('Final')).toHaveClass(...shape, ...frame, ...solid);
    // The stock pill and gradient are gone.
    expect(screen.getByText('Final')).not.toHaveClass(
      'rounded-full',
      'bg-gradient-to-r',
      'text-xs',
      'font-medium',
      'text-primary-foreground'
    );
  });

  it.each(['secondary', 'destructive', 'outline', 'recreational', 'competitive'] as const)(
    'draws %s as an ink outline',
    (variant) => {
      render(<Badge variant={variant}>Tag</Badge>);

      expect(screen.getByText('Tag')).toHaveClass(...shape, ...frame, ...outline);
    }
  );

  it('drops a tier variant’s own hover fill', () => {
    render(<Badge variant="intermediate">Tag</Badge>);

    expect(cls('Tag')).not.toContain('hover:bg-[hsl');
  });

  it('draws a double header in yellow', () => {
    render(<Badge variant="doubleHeader">DH</Badge>);

    expect(screen.getByText('DH')).toHaveClass(...shape, ...frame, ...yellow);
    expect(screen.getByText('DH')).not.toHaveClass('bg-gradient-to-br', 'text-gray-950');
  });

  it('draws paper-tag-alert in yellow', () => {
    render(
      <Badge variant="outline" className="paper-tag-alert">
        Postponed
      </Badge>
    );

    expect(screen.getByText('Postponed')).toHaveClass(...frame, ...yellow);
  });

  it('draws paper-tag-solid as solid ink over the caller’s fill and hover', () => {
    render(
      <Badge variant="default" className="paper-tag-solid h-5 bg-green-600 hover:bg-green-600">
        Win
      </Badge>
    );

    const win = screen.getByText('Win');
    expect(win).toHaveClass(...solid, 'h-5');
    expect(win).not.toHaveClass('bg-green-600', 'hover:bg-green-600');
  });

  it('keeps a division tag (paper-tag-plain) as an outline, even on the default variant', () => {
    render(<Badge className="paper-tag-plain">Competitive</Badge>);

    expect(screen.getByText('Competitive')).toHaveClass(...outline);
    expect(screen.getByText('Competitive')).not.toHaveClass('bg-paper-ink');
  });

  it('beats a caller’s dark-mode fill and border', () => {
    render(
      <Badge
        variant="outline"
        className="bg-amber-100 dark:bg-amber-900/40 border-amber-300 dark:border-amber-800"
      >
        Bye
      </Badge>
    );

    const bye = screen.getByText('Bye');
    expect(bye).toHaveClass(...outline);
    expect(bye).not.toHaveClass(
      'bg-amber-100',
      'dark:bg-amber-900/40',
      'border-amber-300',
      'dark:border-amber-800'
    );
  });

  it('gives a paper-tag-keep tag the shape only: it keeps its own colours', () => {
    render(
      <Badge variant="outline" className="paper-tag-keep bg-white/10 text-white">
        3 teams
      </Badge>
    );

    const tag = screen.getByText('3 teams');
    expect(tag).toHaveClass(...shape, 'bg-white/10', 'text-white', 'border', 'border-border');
    expect(tag).not.toHaveClass('border-solid', 'border-paper-ink', 'text-paper-ink');
  });

  it('keeps the solid colours off a paper-tag-keep default tag', () => {
    render(<Badge className="paper-tag-keep bg-green-700 text-white">Approved</Badge>);

    expect(screen.getByText('Approved')).toHaveClass('bg-green-700', 'text-white');
    expect(screen.getByText('Approved')).not.toHaveClass('bg-paper-ink', 'border-solid');
  });
});

describe('badgeClasses', () => {
  it('adds the paper tag', () => {
    expect(badgeClasses({})).toContain('font-mono');
    expect(badgeClasses({})).toContain('bg-paper-ink');
  });

  it('reads a null variant as the default one', () => {
    expect(badgeClasses({ variant: null })).toContain('bg-paper-ink');
  });

  it('gives a yellow paper-tag-keep tag the yellow colours but no frame', () => {
    const classes = badgeClasses({
      variant: 'doubleHeader',
      className: 'paper-tag-keep',
    }).split(' ');

    expect(classes).toEqual(expect.arrayContaining([...shape, ...yellow]));
    expect(classes).not.toContain('border-solid');
  });
});

describe('paper.css', () => {
  const paperCss = readFileSync(resolve(__dirname, '../../../styles/paper.css'), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    ''
  );

  // Badge draws its own tag now. A rule that reached a Badge would paint twice.
  it('keeps its tag rules off Badges (they carry data-variant)', () => {
    const rules = paperCss.match(/[^{}]*\.paper-tag\.paper-tag[^{]*\{/g) ?? [];

    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      for (const selector of rule.replace('{', '').split(/,\n/)) {
        expect(selector).toContain(':not([data-variant])');
      }
    }
    expect(paperCss).not.toContain("[data-variant='");
  });
});
