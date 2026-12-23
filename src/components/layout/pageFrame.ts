/**
 * The one page frame: every page's content starts at the same edge and at the
 * same height. PageLayout gives the outer padding, so with it the edge is 12px
 * on a phone. Do not add a page's own side or top padding.
 */
export const PAGE_FRAME = 'mx-auto w-full max-w-7xl px-2 sm:px-4';

/** The same edge, but a narrower column, for text, forms and single lists. */
export const PAGE_FRAME_READING = 'mx-auto w-full max-w-3xl px-2 sm:px-4';
