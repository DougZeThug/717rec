import { gradients } from '@/styles/design-system';

interface CareerCardTheme {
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
 */
// `paper-*` classes only take effect on a page with the paper ground; see the
// "Paper hooks" block in src/styles/paper.css.
export const careerCardClasses = ({ isLight }: CareerCardTheme): string[] => [
  'border-border',
  isLight ? gradients.card.blueOrange : '',
  'paper-panel',
];

/** Light and dark share the flat header tint the full rankings table uses. */
export const CAREER_HEADER_CLASSES = ['bg-muted/40', 'border-b border-border', 'paper-panel-head'];

/** Header padding: tighter on a phone. */
export const careerHeaderPadding = (isMobile: boolean): string =>
  isMobile ? 'py-2.5 px-3' : 'py-4';

/** The card heading: solid text. */
export const careerTitleClasses = (isMobile: boolean): string[] => [
  'font-bebas uppercase tracking-wide',
  isMobile ? 'text-lg' : 'text-xl sm:text-2xl',
  'text-foreground',
  'heading-winter',
  'paper-title',
];

/** The rankings card's body. */
export const CAREER_CONTENT_CLASSES = 'paper-flat bg-gradient-to-br from-muted to-card';

/** The Export button, which borrows the card's border colour. */
export const CAREER_EXPORT_BUTTON_CLASSES = 'border-muted-foreground/30 hover:bg-muted';
