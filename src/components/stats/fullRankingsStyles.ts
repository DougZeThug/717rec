import { gradients } from '@/styles/design-system';

interface StandingsTheme {
  isLight: boolean;
}

/**
 * The theme choices the standings card makes — light or dark — and the
 * classes its header, title and body share in both. They were nested
 * ternaries inside five `cn()` calls in the component, which is most of what
 * made its control flow hard to follow.
 */
// `paper-*` classes only take effect on a page with the paper ground; see the
// "Paper hooks" block in src/styles/paper.css.
export const standingsCardClasses = ({ isLight }: StandingsTheme): string[] => [
  'border-border',
  isLight ? gradients.card.blueOrange : '',
  'paper-panel',
];

export const STANDINGS_HEADER_CLASSES = 'paper-panel-head bg-muted/40 border-b border-border';

export const STANDINGS_TITLE_CLASSES = 'paper-title text-foreground';

export const STANDINGS_CONTENT_CLASSES = 'paper-flat bg-gradient-to-br from-muted to-card';
