/**
 * Brings a standings row into view and puts keyboard focus on it, for "Find my
 * team". Focus goes to the row's team link (a real control, read with the
 * "Your team" cue), or to the row itself when it has none. The list order is
 * never touched.
 */
export const focusTeamRow = (row: Element | null | undefined, behavior: ScrollBehavior): void => {
  if (!(row instanceof HTMLElement)) return;
  row.scrollIntoView({ behavior, block: 'center' });
  const link = row.querySelector<HTMLElement>('a[href^="/teams/"]');
  if (link) {
    link.focus({ preventScroll: true });
    return;
  }
  if (!row.hasAttribute('tabindex')) row.setAttribute('tabindex', '-1');
  row.focus({ preventScroll: true });
};
