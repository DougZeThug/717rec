import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

import type { RankingSortField } from '@/utils/rankingUtils';

type SortDirection = 'asc' | 'desc';

export interface SortParamValue<F extends string> {
  field: F;
  direction: SortDirection;
}

type SortParamUpdate<F extends string> =
  SortParamValue<F> | ((previous: SortParamValue<F>) => SortParamValue<F>);

const ASC_SUFFIX = '-asc';

const readSort = <F extends string>(
  raw: string | null,
  fields: readonly F[],
  fallback: SortParamValue<F>
): SortParamValue<F> => {
  if (!raw) return fallback;
  const ascending = raw.endsWith(ASC_SUFFIX);
  const field = ascending ? raw.slice(0, -ASC_SUFFIX.length) : raw;
  const known = fields.find((candidate) => candidate === field);
  return known ? { field: known, direction: ascending ? 'asc' : 'desc' } : fallback;
};

/**
 * Keeps a table's sort in the address as one parameter: `wins` for most
 * first, `wins-asc` for fewest first.
 *
 * It used to live in component state, so Back from a team page put the table
 * back in its default order: the reader lost the column they were reading.
 * Same rules as `useStandingsViewParam`: read straight from the address, the
 * default sort is written as *no* parameter (a plain `/stats` stays plain),
 * a value it does not know falls back to the default, and writes replace the
 * current history entry because a sort is a view, not a place.
 *
 * This only chooses the order the rows are shown in. The official standings
 * order is worked out elsewhere and does not read this.
 */
const useSortParam = <F extends string>(
  param: string,
  fields: readonly F[],
  defaultField: F
): [SortParamValue<F>, (update: SortParamUpdate<F>) => void] => {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get(param);

  // One object per address value, so tables that memoise on it do not re-sort
  // on every render.
  const sort = useMemo(
    () => readSort(raw, fields, { field: defaultField, direction: 'desc' }),
    [raw, fields, defaultField]
  );

  const setSort = useCallback(
    (update: SortParamUpdate<F>) => {
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current);
          const previous = readSort(params.get(param), fields, {
            field: defaultField,
            direction: 'desc',
          });
          const next = typeof update === 'function' ? update(previous) : update;
          if (next.field === defaultField && next.direction === 'desc') params.delete(param);
          else
            params.set(param, next.direction === 'asc' ? `${next.field}${ASC_SUFFIX}` : next.field);
          return params;
        },
        { replace: true }
      );
    },
    [setSearchParams, param, fields, defaultField]
  );

  return [sort, setSort];
};

const STANDINGS_SORT_FIELDS: readonly RankingSortField[] = [
  'powerScore',
  'winPercentage',
  'sos',
  'wins',
  'gamesWon',
  'gameWinPercentage',
  'streak',
  'teamName',
];

/** Every column the career table sorts by (see CareerRankingsDesktopView). */
const CAREER_SORT_FIELDS: readonly string[] = [
  'careerPowerScore',
  'careerMatchWins',
  'careerWinPercentage',
  'careerGameWins',
  'careerGameWinPercentage',
  'careerPlayoffWins',
  'championships',
  'careerSos',
];

/** The season standings sort, as `?sort=`. Default: power score, highest first. */
export const useStandingsSortParam = () =>
  useSortParam('sort', STANDINGS_SORT_FIELDS, 'powerScore');

/** The career rankings sort, as `?csort=`. Default: career power score, highest first. */
export const useCareerSortParam = () =>
  useSortParam('csort', CAREER_SORT_FIELDS, 'careerPowerScore');
