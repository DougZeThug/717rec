/**
 * The paper look for pop-ups: dialogs, alerts, bottom sheets, menus, selects,
 * popovers and the search palette. Pop-ups
 * portal to <body>, outside .paper-ground, so each one adds these classes
 * itself when the winter theme is off (`useSeasonalThemeBase`). Winter keeps
 * the old classes. Ink, cream and orange are the paper tokens in
 * src/index.css; #1b1e38 is the dark paper (the dark --popover).
 */

/** The dimmed page behind a dialog or sheet. No blur. */
export const paperBackdrop = 'bg-[rgb(22_24_47/0.6)] dark:bg-[rgb(0_0_0/0.7)]';

/** Cream paper, ink text and an ink frame colour (reversed in dark mode). */
const paperSheet =
  'border-paper-ink bg-paper-cream text-paper-ink dark:border-paper-cream dark:bg-[#1b1e38] dark:text-paper-cream';

/** A dialog or alert: square corners, a 1px ink frame and a hard 6px edge, no blur. */
export const paperDialog = `${paperSheet} shadow-[6px_6px_0_var(--color-paper-ink)] dark:shadow-[6px_6px_0_rgb(244_241_234/0.85)]`;

/** A menu, select or popover: the same frame with a smaller 4px edge. */
export const paperMenu = `${paperSheet} shadow-[4px_4px_0_var(--color-paper-ink)] dark:shadow-[4px_4px_0_rgb(244_241_234/0.85)]`;

/**
 * The search list (cmdk) always sits inside a dialog or popover, which draws
 * the frame. The list itself is plain paper: no frame, no edge.
 */
export const paperCommand = 'bg-paper-cream text-paper-ink dark:bg-[#1b1e38] dark:text-paper-cream';

/** A bottom sheet has no edge below it: one ink rule on top and a 4px edge above. */
export const paperDrawer = `${paperSheet} rounded-none border-0 border-t shadow-[0_-4px_0_var(--color-paper-ink)] dark:shadow-[0_-4px_0_rgb(244_241_234/0.85)]`;

/** The bottom sheet's handle: a short square ink bar. */
export const paperDrawerGrip = 'h-[4px] w-[48px] rounded-none bg-paper-ink dark:bg-paper-cream';

/** A pop-up title prints as a poster head. Font and casing only: the size stays. */
export const paperOverlayTitle = 'font-archivo font-black tracking-[0] uppercase';

/** Small labels (a select group label) print as mono caps. */
export const paperOverlayLabel = 'font-mono font-semibold tracking-[0.06em] uppercase';

/** The same mono caps for the search list's group headings. */
export const paperCommandGroupHeading =
  '**:[[cmdk-group-heading]]:font-mono **:[[cmdk-group-heading]]:font-semibold **:[[cmdk-group-heading]]:tracking-[0.06em] **:[[cmdk-group-heading]]:uppercase';

/** The focused or highlighted row of a menu or select is a solid ink bar (cream in dark mode). */
export const paperOverlayItem =
  'focus:bg-paper-ink focus:text-paper-cream data-highlighted:bg-paper-ink data-highlighted:text-paper-cream dark:focus:bg-paper-cream dark:focus:text-paper-ink dark:data-highlighted:bg-paper-cream dark:data-highlighted:text-paper-ink';

/** The picked row of the search list is the same ink bar. */
export const paperCommandItem = `${paperOverlayItem} data-[selected='true']:bg-paper-ink data-[selected=true]:text-paper-cream dark:data-[selected='true']:bg-paper-cream dark:data-[selected=true]:text-paper-ink`;
