// skipcq: JS-C1003 -- Radix documents this namespace import; its parts are used as Name.Root, Name.Content and so on.
import * as TabsPrimitive from '@radix-ui/react-tabs';
import React from 'react';

import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

const Tabs = TabsPrimitive.Root;

/**
 * The paper tab bar, outside winter: no fill, no padding, square, one ink
 * rule under the tabs (cream in dark mode).
 */
const paperTabsList =
  'rounded-none bg-transparent p-0 border-b border-b-paper-ink dark:border-b-paper-cream';

/**
 * A paper tab: square mono caps on the paper (no fill, no shadow), in ink
 * (cream in dark mode). The open tab is underlined with a 3px ink rule. On
 * phones 380px wide or less the tracking goes, so three tabs stay on screen.
 * Keyboard focus is an orange outline (#c2560b, 3:1 on the light paper; logo
 * orange in dark mode) instead of the ring.
 */
const paperTabsTrigger = [
  'rounded-none shadow-none bg-transparent bg-none active:bg-transparent',
  'font-mono font-semibold uppercase tracking-[0.06em] [@media(max-width:380px)]:tracking-[0]',
  'text-paper-ink dark:text-paper-cream',
  'data-[state=active]:bg-transparent data-[state=active]:shadow-none',
  'data-[state=active]:text-paper-ink dark:data-[state=active]:text-paper-cream',
  'data-[state=active]:border-b-[3px] data-[state=active]:border-b-paper-ink dark:data-[state=active]:border-b-paper-cream',
  'focus-visible:ring-0 focus-visible:ring-offset-0',
  'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[#c2560b] dark:focus-visible:outline-paper-orange',
].join(' ');

// Paper outside winter. The paper classes come after the caller's, so they win
// where they clash (a caller's fill or underline), as the paper.css rules they
// replace did. Winter keeps the old classes exactly.
const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => {
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <TabsPrimitive.List
      ref={ref}
      className={cn(
        'inline-flex min-h-[44px] items-center justify-center rounded-card bg-muted p-1 text-muted-foreground',
        className,
        paper && paperTabsList
      )}
      {...props}
    />
  );
});
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => {
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(
        // 44px tall to tap, like a Button. (An invisible area was not enough: tab rows that wrap touch each other.)
        'inline-flex items-center justify-center whitespace-nowrap rounded-input px-3 py-2 min-h-[44px] text-sm font-medium ring-offset-background',
        // Pressed state for tactile feedback
        'active:scale-[0.98] active:bg-accent/30',
        // Fast transition for snappy response
        'transition-all duration-100',
        'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        'disabled:pointer-events-none disabled:opacity-50',
        'data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs',
        className,
        paper && paperTabsTrigger
      )}
      {...props}
    />
  );
});
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      'mt-2 ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
      className
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsContent, TabsList, TabsTrigger };
