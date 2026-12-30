/**
 * The scoring questions (Undo, End Game, Reopen, Confirm) at large text sizes.
 * A phone set to 200% text doubles every `rem`, so the stock pop-up lost most of
 * its width to its own gaps, and buttons that never wrap pushed past its edge.
 * The `vw` limits change nothing at normal text on a screen of 320 px or more.
 */

/** For AlertDialogContent: bounded gaps, and a column that can shrink. */
export const scoringDialog =
  'w-[calc(100%-min(2rem,10vw))] grid-cols-[minmax(0,1fr)] p-[min(1.5rem,7.5vw)] [overflow-wrap:anywhere]';

/** For its buttons: the words wrap inside the button, 44 px tall at least. */
export const scoringDialogButton = 'h-auto min-h-[44px] px-[min(1rem,5vw)] whitespace-normal';
