import { cn } from '@/lib/utils';

/**
 * Heading style system for consistent styling across the app.
 * The names keep "blueAmber" so callers do not change, but headings are now
 * solid text (the flyer look: no gradient text).
 */
export const blueAmber = {
  // Solid heading text
  text: {
    heading: 'text-foreground',
  },

  // Background gradients for cards and sections
  background: {
    card: 'bg-gradient-to-br from-white to-blue-50/30 dark:from-gray-800 dark:to-gray-900',
  },
};

// Helper utility to apply the heading style to any element
export function blueAmberHeading(className?: string) {
  return cn('font-bebas uppercase tracking-wide text-foreground', className);
}
