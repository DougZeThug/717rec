import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '../tabs';

// jsdom does no styling, so these pin the classes. Every tab bar draws the
// paper tabs itself (tabs.tsx). The computed styles were checked against the
// old paper.css rules in a browser.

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

// The exact class list the tab panel had before the paper look.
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

describe('tabs (paper)', () => {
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

describe('paper.css', () => {
  const paperCss = readFileSync(resolve(__dirname, '../../../styles/paper.css'), 'utf8');

  // The look lives in tabs.tsx now. A rule keyed on the tab roles would paint twice.
  it('no longer styles tabs, and keeps the solid Schedule band', () => {
    expect(paperCss).not.toContain("[role='tab");
    expect(paperCss).not.toContain('.paper-tabs');
    expect(paperCss).toContain('.paper-ground .paper-tabbar {\n  background-color: #efe7d6;');
  });
});
