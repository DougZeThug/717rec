import { cn } from '@/lib/utils';

/**
 * Heading style system for consistent styling across the app.
 * The names keep "blueAmber" so callers do not change, but headings are now
 * solid text (the flyer look: no gradient text).
 */
export const blueAmber = {
  // Solid heading text
  // heading-winter class allows winter CSS to override
  text: {
    heading: 'text-foreground heading-winter',
  },

  // Background gradients for cards and sections
  background: {
    card: 'bg-gradient-to-br from-white to-blue-50/30 dark:from-gray-800 dark:to-gray-900',
  },
};

// Helper utility to apply the heading style to any element
// Winter theme overrides this via CSS (.winter-frozen .heading-winter)
export function blueAmberHeading(className?: string) {
  return cn('font-bebas uppercase tracking-wide text-foreground heading-winter', className);
}
