/**
 * Division color utilities for styling division-specific UI elements
 */

/**
 * Softer, theme-friendly division styling.
 * Same hue identity as the standard tier colors, but desaturated so large
 * surfaces (playoff cards) do not fight the app theme.
 */
export interface DivisionSoftClasses {
  text: string;
  border: string;
  borderLeft: string;
  borderTop: string;
  iconBg: string;
  button: string;
  /** Tinted surface only, no text/border. */
  softBg: string;
  /** Small badge/chip: tinted fill + tier text + hairline border. */
  badge: string;
}

// `text` and `button` read the `-soft-text` tokens, not `-soft`. The soft tones are
// fine as fills and borders, but as text on a white or tinted surface they measured
// 3.2 to 4.5:1 in the light theme. The two sets are identical in the dark theme.
const SOFT_CLASSES: Record<'competitive' | 'intermediate' | 'recreational', DivisionSoftClasses> = {
  competitive: {
    text: 'text-[hsl(var(--competitive-soft-text))]',
    border: 'border-[hsl(var(--competitive-soft)/0.35)]',
    borderLeft: 'border-l-[hsl(var(--competitive-soft)/0.55)]',
    borderTop: 'border-t-[hsl(var(--competitive-soft)/0.5)]',
    iconBg: 'bg-[hsl(var(--competitive-soft)/0.12)]',
    softBg: 'bg-[hsl(var(--competitive-soft)/0.12)]',
    badge:
      'bg-[hsl(var(--competitive-soft)/0.15)] text-[hsl(var(--competitive-soft))] border border-[hsl(var(--competitive-soft)/0.3)]',
    button:
      'bg-[hsl(var(--competitive-soft)/0.15)] hover:bg-[hsl(var(--competitive-soft)/0.25)] text-[hsl(var(--competitive-soft-text))] border border-[hsl(var(--competitive-soft)/0.35)]',
  },
  intermediate: {
    text: 'text-[hsl(var(--intermediate-soft-text))]',
    border: 'border-[hsl(var(--intermediate-soft)/0.35)]',
    borderLeft: 'border-l-[hsl(var(--intermediate-soft)/0.55)]',
    borderTop: 'border-t-[hsl(var(--intermediate-soft)/0.5)]',
    iconBg: 'bg-[hsl(var(--intermediate-soft)/0.12)]',
    softBg: 'bg-[hsl(var(--intermediate-soft)/0.12)]',
    badge:
      'bg-[hsl(var(--intermediate-soft)/0.15)] text-[hsl(var(--intermediate-soft))] border border-[hsl(var(--intermediate-soft)/0.3)]',
    button:
      'bg-[hsl(var(--intermediate-soft)/0.15)] hover:bg-[hsl(var(--intermediate-soft)/0.25)] text-[hsl(var(--intermediate-soft-text))] border border-[hsl(var(--intermediate-soft)/0.35)]',
  },
  recreational: {
    text: 'text-[hsl(var(--recreational-soft-text))]',
    border: 'border-[hsl(var(--recreational-soft)/0.35)]',
    borderLeft: 'border-l-[hsl(var(--recreational-soft)/0.55)]',
    borderTop: 'border-t-[hsl(var(--recreational-soft)/0.5)]',
    iconBg: 'bg-[hsl(var(--recreational-soft)/0.12)]',
    softBg: 'bg-[hsl(var(--recreational-soft)/0.12)]',
    badge:
      'bg-[hsl(var(--recreational-soft)/0.15)] text-[hsl(var(--recreational-soft))] border border-[hsl(var(--recreational-soft)/0.3)]',
    button:
      'bg-[hsl(var(--recreational-soft)/0.15)] hover:bg-[hsl(var(--recreational-soft)/0.25)] text-[hsl(var(--recreational-soft-text))] border border-[hsl(var(--recreational-soft)/0.35)]',
  },
};

const NEUTRAL_SOFT: DivisionSoftClasses = {
  text: 'text-muted-foreground',
  border: 'border-border',
  borderLeft: 'border-l-muted-foreground/50',
  borderTop: 'border-t-muted-foreground/50',
  iconBg: 'bg-muted',
  softBg: 'bg-muted',
  badge: 'bg-muted text-muted-foreground border border-border',
  button: 'bg-muted hover:bg-muted/80 text-foreground border border-border',
};

export const getDivisionSoftClasses = (
  division: string | null | undefined
): DivisionSoftClasses => {
  const divisionLower = (division ?? '').toLowerCase();
  if (divisionLower.includes('competitive')) return SOFT_CLASSES.competitive;
  if (divisionLower.includes('intermediate')) return SOFT_CLASSES.intermediate;
  if (divisionLower.includes('recreational')) return SOFT_CLASSES.recreational;
  return NEUTRAL_SOFT;
};

// Division badge color classes (for small badges/chips)
// On the quiet paper pages a division tag is plain ink (the name says the
// division); `paper-tag-plain` is the hook for that in src/styles/paper.css.
// That rule skips a Badge, so a Badge with these classes takes `tone="outline"`.
const PAPER_PLAIN = 'paper-tag-plain';

export const getDivisionBadgeColor = (division: string): string => {
  const divisionNameLower = division.toLowerCase();

  // "Hidden" divisions keep the competitive identity.
  if (divisionNameLower.includes('hidden'))
    return `${SOFT_CLASSES.competitive.badge} ${PAPER_PLAIN}`;

  return `${getDivisionSoftClasses(division).badge} ${PAPER_PLAIN}`;
};
