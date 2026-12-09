import { gradients } from '@/styles/design-system';

interface StandingsTheme {
  isWinterTheme: boolean;
  isLight: boolean;
}

/**
 * The three-way theme choices the standings card makes — winter, light, dark.
 * They were nested ternaries inside five `cn()` calls in the component, which
 * is most of what made its control flow hard to follow.
 */
// `paper-*` classes only take effect on a page with the paper ground (never in
// winter); see the "Paper hooks" block in src/styles/paper.css.
export const standingsCardClasses = ({ isWinterTheme, isLight }: StandingsTheme): string[] => [
  isWinterTheme ? 'winter-card-surface border-frost-primary/50' : 'border-border',
  !isWinterTheme && isLight ? gradients.card.blueOrange : '',
  'paper-panel',
];

export const standingsHeaderClasses = ({ isWinterTheme }: StandingsTheme): string => {
  if (isWinterTheme) return 'bg-frost-primary/5 border-b border-frost-border/30';
  return 'paper-panel-head bg-muted/40 border-b border-border';
};

export const standingsTitleClasses = ({ isWinterTheme }: StandingsTheme): string =>
  isWinterTheme ? 'text-[hsl(var(--foreground))]' : 'paper-title text-foreground';

/**
 * The description under the standings title.
 *
 * Light and dark used to be written out by hand — a forced `#444444` and
 * `text-gray-400`. Both are what `--muted-foreground` already resolves to in
 * their own theme, so neither arm is needed: `CardDescription` carries
 * `text-muted-foreground` and it is correct in every theme.
 */
export const standingsDescriptionClasses = ({ isWinterTheme }: StandingsTheme): string =>
  isWinterTheme ? 'text-[hsl(var(--muted-foreground))]' : '';

export const standingsContentClasses = ({ isWinterTheme }: StandingsTheme): string =>
  isWinterTheme ? 'bg-transparent' : 'paper-flat bg-gradient-to-br from-muted to-card';
