import { gradients } from '@/styles/design-system';

export interface CareerCardTheme {
  isWinterTheme: boolean;
  isLight: boolean;
}

/**
 * The theme and size choices the two career cards make.
 *
 * These were nested ternaries inside `cn()` calls, which is most of what made
 * their control flow hard to follow — the same split as `fullRankingsStyles.ts`
 * one directory up. They started as private helpers in
 * `AllTeamsCareerPowerScoreChart`, and moved here when the rankings card turned
 * out to make byte-identical choices; a second private copy would have been two
 * places to keep in step.
 *
 * Note `isLight` already excludes winter at both call sites
 * (`!isWinterTheme && resolvedTheme === 'light'`), so nothing here needs to
 * guard against the two being true together.
 */
// `paper-*` classes only take effect on a page with the paper ground (never in
// winter); see the "Paper hooks" block in src/styles/paper.css.
export const careerCardClasses = ({ isWinterTheme, isLight }: CareerCardTheme): string[] => [
  isWinterTheme ? 'border-frost-border/50 bg-[hsl(var(--card))]' : 'border-border',
  isLight ? gradients.card.blueOrange : '',
  'paper-panel',
];

export const careerHeaderClasses = ({ isWinterTheme }: CareerCardTheme): string[] => {
  if (isWinterTheme) {
    return ['bg-[hsl(var(--card))]', 'border-b border-frost-border/30'];
  }
  // Light and dark share the flat header tint the full rankings table uses.
  return ['bg-muted/40', 'border-b border-border', 'paper-panel-head'];
};

/** Header padding: tighter on a phone. */
export const careerHeaderPadding = (isMobile: boolean): string =>
  isMobile ? 'py-2.5 px-3' : 'py-4';

/** The card heading: solid text; the winter theme draws its own gradient. */
export const careerTitleClasses = (isMobile: boolean): string[] => [
  'font-bebas uppercase tracking-wide',
  isMobile ? 'text-lg' : 'text-xl sm:text-2xl',
  'text-foreground',
  'heading-winter',
  'paper-title',
];

/** The rankings card's body, which sits under a different surface in winter. */
export const careerContentClasses = ({ isWinterTheme }: CareerCardTheme): string =>
  isWinterTheme ? 'bg-[hsl(var(--card))]' : 'paper-flat bg-gradient-to-br from-muted to-card';

/** The Export button, which borrows the card's border colour. */
export const careerExportButtonClasses = ({ isWinterTheme }: CareerCardTheme): string =>
  isWinterTheme
    ? 'border-frost-border/50 hover:bg-frost-primary/10'
    : 'border-muted-foreground/30 hover:bg-muted';
