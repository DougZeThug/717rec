import { useTheme } from 'next-themes';
import React from 'react';

import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';
import { gradients } from '@/styles/design-system';

const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => {
    const { resolvedTheme } = useTheme();
    // Card only needs the winter flag, not homepage detection — using the
    // location-free base hook avoids needless re-renders on route changes
    // and keeps Card renderable outside a Router (e.g. in unit tests).
    const { isWinterTheme } = useSeasonalThemeBase();
    const isLight = resolvedTheme === 'light';

    // Light mode default card gradient
    const gradientClass = gradients.card.default;

    // Check if this is an interactive card (has onClick)
    const isInteractive = Boolean(props.onClick);

    // Apply winter styling
    const applyWinter = isWinterTheme;

    return (
      <div
        ref={ref}
        className={cn(
          // Unified: rounded-card, border only (no shadow), consistent border color
          // paper-card: a stable hook for paper.css (twMerge can drop bg-card
          // when the light gradient is added).
          'paper-card rounded-card border border-border bg-card text-card-foreground shadow-none',
          // Fast transition for pressed states
          'transition-all duration-100',
          // Interactive cards get pressed feedback and focus ring
          isInteractive &&
            'cursor-pointer hover:shadow-md active:scale-[0.98] active:shadow-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          // Winter theme: frosted card surface with frost edge
          applyWinter && 'winter-card-surface frost-edge relative',
          // Light mode gradient (skip when winter theme active)
          isLight && !applyWinter ? gradientClass : '',
          className
        )}
        {...props}
      />
    );
  }
);
Card.displayName = 'Card';

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-col space-y-1.5 p-6', className)} {...props} />
  )
);
CardHeader.displayName = 'CardHeader';

interface CardTitleProps extends React.HTMLAttributes<HTMLHeadingElement> {
  /**
   * Heading level. Defaults to h3. Pass "h1" on a card that is the page's own
   * title, so the page has an h1 instead of starting at h3.
   */
  as?: 'h1' | 'h2' | 'h3' | 'h4';
}

const CardTitle = React.forwardRef<HTMLParagraphElement, CardTitleProps>(
  ({ className, as: Heading = 'h3', ...props }, ref) => (
    <Heading
      ref={ref}
      className={cn(
        'paper-card-title text-2xl font-semibold leading-none tracking-tight',
        className
      )}
      {...props}
    />
  )
);
CardTitle.displayName = 'CardTitle';

const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn('text-sm text-muted-foreground leading-relaxed', className)}
    {...props}
  />
));
CardDescription.displayName = 'CardDescription';

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('p-6 pt-0', className)} {...props} />
  )
);
CardContent.displayName = 'CardContent';

const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex items-center p-6 pt-0', className)} {...props} />
  )
);
CardFooter.displayName = 'CardFooter';

export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
