import { assertNever } from '@/utils/assertNever';

export type LogoStatus = 'optimized' | 'legacy' | 'missing';

export const getLogoStatus = (imageUrl: string | null | undefined): LogoStatus => {
  if (!imageUrl) return 'missing';

  // Check if it's the new optimized format (WebP in teams/teams/{id}/ path)
  if (imageUrl.includes('.webp') && imageUrl.includes('/teams/teams/')) {
    return 'optimized';
  }

  // Has an image but not optimized
  return 'legacy';
};

// skipcq: JS-0045 -- every case returns and the default returns assertNever(), which
// throws (return type `never`), so no path falls off the end of this function.
export const getStatusColor = (status: LogoStatus): string => {
  switch (status) {
    case 'optimized':
      return 'text-green-500';
    case 'legacy':
      return 'text-yellow-500';
    case 'missing':
      return 'text-red-500';
    default:
      return assertNever(status, 'logo status');
  }
};

// skipcq: JS-0045 -- every case returns and the default returns assertNever(), which
// throws (return type `never`), so no path falls off the end of this function.
export const getStatusLabel = (status: LogoStatus): string => {
  switch (status) {
    case 'optimized':
      return 'Optimized';
    case 'legacy':
      return 'Needs Update';
    case 'missing':
      return 'Missing';
    default:
      return assertNever(status, 'logo status');
  }
};

/** Fill colour class for the small square status dot shown next to the label. */
// skipcq: JS-0045 -- every case returns and the default returns assertNever(), which
// throws (return type `never`), so no path falls off the end of this function.
export const getStatusDotClass = (status: LogoStatus): string => {
  switch (status) {
    case 'optimized':
      return 'bg-green-600';
    case 'legacy':
      return 'bg-amber-500';
    case 'missing':
      return 'bg-destructive';
    default:
      return assertNever(status, 'logo status');
  }
};
