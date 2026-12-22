import { handleDatabaseError } from '@/utils/errorHandler';

/**
 * PostgREST returns at most this many rows in a single response. Any query that
 * can exceed it must page through results, or rows past the cap vanish silently.
 */
export const SUPABASE_PAGE_SIZE = 1000;

/**
 * Fetch every row of a query by paging through PostgREST's row cap.
 *
 * Supabase/PostgREST caps a single response at `pageSize` rows, so one query
 * silently truncates larger result sets. This helper calls `buildPage(from, to)`
 * with successive `.range()` windows and concatenates the pages until it gets a
 * short (non-full) page — the last one.
 *
 * IMPORTANT: `buildPage` MUST apply a stable, total ORDER BY (a unique column or
 * unique composite). Range pagination over an unstable order can skip or repeat
 * rows across page boundaries.
 *
 * @param buildPage Builds the query for one `.range(from, to)` window.
 * @param context   Message passed to `handleDatabaseError` if a page fails.
 * @param pageSize  Rows per page; defaults to PostgREST's cap.
 * @param pagesAtOnce Windows to ask for together. Use 2 or more only for a
 *                  table that is known to be larger than one page.
 * @throws {DatabaseError} When a page the rows need returns an error. A window
 *                  after the first short page is past the end and is ignored.
 */
export async function fetchAllPages<Row>(
  buildPage: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>,
  context: string,
  pageSize: number = SUPABASE_PAGE_SIZE,
  pagesAtOnce = 1
): Promise<Row[]> {
  const rows: Row[] = [];
  let from = 0;
  const batch = Math.max(1, Math.floor(pagesAtOnce));

  // Keep fetching pages until we get a short (non-full) page — that is the last one.
  // With `pagesAtOnce` above 1, that many windows are asked for together, so a
  // table known to span two pages costs one round trip, not two. Pages are
  // still joined in order, and the walk stops at the first short page, so the
  // rows are exactly those of the one-at-a-time walk. A window past the end
  // just comes back empty, and its error is ignored: that walk never asked
  // for it.
  while (true) {
    const starts = Array.from({ length: batch }, (_, i) => from + i * pageSize);
    const results = await Promise.all(
      starts.map((start) => buildPage(start, start + pageSize - 1))
    );

    for (const { data, error } of results) {
      if (error) handleDatabaseError(error as never, context);
      const page = data ?? [];
      rows.push(...page);
      if (page.length < pageSize) return rows;
    }
    from += batch * pageSize;
  }
}
