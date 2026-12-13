import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({ useSeasonalThemeBase: () => theme }));

import { Tabs, TabsContent, TabsList, TabsTrigger } from '../tabs';

// jsdom does no styling, so these pin the classes. Outside winter every tab bar
// draws the paper tabs itself (tabs.tsx); winter keeps the old classes. The
// computed styles were checked against the old paper.css rules in a browser.

const renderTabs = (listClass?: string, triggerClass?: string) =>
  render(
    <Tabs defaultValue="one">
      <TabsList className={listClass}>
        <TabsTrigger value="one" className={triggerClass}>
          One
        </TabsTrigger>
        <TabsTrigger value="two" className={triggerClass}>
          Two
        </TabsTrigger>
      </TabsList>
      <TabsContent value="one">First panel</TabsContent>
    </Tabs>
  );

const cls = (element: HTMLElement) => element.getAttribute('class');

// The exact class lists tabs had before the paper look moved into them.
const stockList =
  'inline-flex min-h-[44px] items-center justify-center rounded-card bg-muted p-1 text-muted-foreground';
const stockTrigger =
  'inline-flex items-center justify-center whitespace-nowrap rounded-input px-3 py-2 min-h-[44px] text-sm font-medium ring-offset-background active:scale-[0.98] active:bg-accent/30 transition-all duration-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs';
const stockContent =
  'mt-2 ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

// The paper tabs, as paper.css drew them before.
const paperList = [
  'rounded-none',
  'bg-transparent',
  'p-0',
  'border-b',
  'border-b-paper-ink',
  'dark:border-b-paper-cream',
];
const paperTab = [
  'rounded-none',
  'shadow-none',
  'bg-transparent',
  'bg-none',
  'active:bg-transparent',
  'font-mono',
  'font-semibold',
  'uppercase',
  'tracking-[0.06em]',
  '[@media(max-width:380px)]:tracking-[0]',
  'text-paper-ink',
  'dark:text-paper-cream',
  'data-[state=active]:bg-transparent',
  'data-[state=active]:shadow-none',
  'data-[state=active]:text-paper-ink',
  'dark:data-[state=active]:text-paper-cream',
  'data-[state=active]:border-b-[3px]',
  'data-[state=active]:border-b-paper-ink',
  'dark:data-[state=active]:border-b-paper-cream',
];
// Keyboard focus: an orange outline, no ring.
const orangeFocus = [
  'focus-visible:ring-0',
  'focus-visible:ring-offset-0',
  'focus-visible:outline-2',
  'focus-visible:outline-solid',
  'focus-visible:outline-offset-2',
  'focus-visible:outline-[#c2560b]',
  'dark:focus-visible:outline-paper-orange',
];

describe('tabs outside winter (paper)', () => {
  beforeEach(() => {
    theme.isWinterTheme = false;
  });

  it('draws the tab bar as one ink rule with no fill', () => {
    renderTabs('grid grid-cols-2 bg-secondary');

    const list = screen.getByRole('tablist');
    expect(list).toHaveClass(...paperList, 'grid', 'grid-cols-2');
    expect(list).not.toHaveClass('bg-muted', 'bg-secondary', 'p-1');
  });

  it('draws each tab as square mono caps, the open one underlined in ink', () => {
    renderTabs();

    const open = screen.getByRole('tab', { name: 'One' });
    expect(open).toHaveAttribute('data-state', 'active');
    expect(open).toHaveClass(...paperTab, ...orangeFocus);
    expect(open).not.toHaveClass(
      'font-medium',
      'focus-visible:outline-hidden',
      'focus-visible:ring-2',
      'data-[state=active]:bg-background',
      'data-[state=active]:shadow-xs'
    );
    expect(screen.getByRole('tab', { name: 'Two' })).toHaveClass(...paperTab);
  });

  // The Schedule bar paints its own tab fill and coloured underline.
  it('beats a caller’s tab fill and underline colour', () => {
    renderTabs(
      undefined,
      'flex-1 data-[state=active]:bg-card data-[state=active]:border-b-2 data-[state=active]:border-amber-600 dark:data-[state=active]:border-amber-400'
    );

    const open = screen.getByRole('tab', { name: 'One' });
    expect(open).toHaveClass('flex-1', 'data-[state=active]:border-b-[3px]');
    expect(open).not.toHaveClass('data-[state=active]:bg-card', 'data-[state=active]:border-b-2');
  });

  it('leaves the tab panel as it was', () => {
    renderTabs();

    expect(cls(screen.getByRole('tabpanel'))).toBe(stockContent);
  });
});

describe('tabs in winter keep their old classes', () => {
  beforeEach(() => {
    theme.isWinterTheme = true;
  });

  it('list, tabs and panel', () => {
    renderTabs();

    expect(cls(screen.getByRole('tablist'))).toBe(stockList);
    expect(cls(screen.getByRole('tab', { name: 'One' }))).toBe(stockTrigger);
    expect(cls(screen.getByRole('tab', { name: 'Two' }))).toBe(stockTrigger);
    expect(cls(screen.getByRole('tabpanel'))).toBe(stockContent);
  });

  it('merges a caller’s classes as before', () => {
    renderTabs('w-full font-inter bg-secondary', 'flex-1 data-[state=active]:bg-card px-2');

    expect(cls(screen.getByRole('tablist'))).toBe(
      `${stockList.replace(' bg-muted', '')} w-full font-inter bg-secondary`
    );
    expect(cls(screen.getByRole('tab', { name: 'One' }))).toBe(
      `${stockTrigger.replace(' px-3', '').replace(' data-[state=active]:bg-background', '')} flex-1 data-[state=active]:bg-card px-2`
    );
  });
});

describe('paper.css', () => {
  const paperCss = readFileSync(resolve(__dirname, '../../../styles/paper.css'), 'utf8');

  // The look lives in tabs.tsx now. A rule keyed on the tab roles would paint twice.
  it('no longer styles tabs, and keeps the solid Schedule band', () => {
    expect(paperCss).not.toContain("[role='tab");
    expect(paperCss).not.toContain('.paper-tabs');
    expect(paperCss).toContain('.paper-ground .paper-tabbar {\n  background-color: #efe7d6;');
  });
});
