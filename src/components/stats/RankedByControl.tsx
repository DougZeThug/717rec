import { ArrowDown, ArrowUp } from 'lucide-react';
import React, { useId } from 'react';

import { Button } from '@/components/ui/button';
import type { RankingSortField } from '@/utils/rankingUtils';

import { SORT_LABELS, sortDirectionWords } from './sortLabels';
import type { SortOptions } from './types';

const PHONE_SORTS: readonly RankingSortField[] = ['powerScore', 'winPercentage', 'sos', 'wins'];

/**
 * "Ranked by Power Score ↓": the phone's one line that says what orders the
 * cards, and the control that changes it. It took the place of a row of four
 * sort buttons that only the Detailed view had.
 */
export const RankedByControl: React.FC<{
  sortOptions: SortOptions;
  /** A new column sorts highest first; the same column again turns it round. */
  onSortChange: (field: RankingSortField) => void;
}> = ({ sortOptions, onSortChange }) => {
  const id = useId();
  const { field, direction } = sortOptions;
  // A shared address can carry a column only the desktop table offers.
  const fields = PHONE_SORTS.includes(field) ? PHONE_SORTS : [...PHONE_SORTS, field];
  const DirectionIcon = direction === 'asc' ? ArrowUp : ArrowDown;

  return (
    <div className="flex items-center text-foreground">
      <label htmlFor={id} className="mr-1 text-sm">
        Ranked by
      </label>
      {/* The phone's own picker. 16px text: iOS zooms the page into a smaller field. */}
      <select
        id={id}
        value={field}
        onChange={(event) => onSortChange(event.target.value as RankingSortField)}
        className="min-h-11 bg-transparent text-base font-bold focus-visible:outline-2 focus-visible:outline-current"
      >
        {fields.map((option) => (
          <option key={option} value={option} className="bg-background text-foreground">
            {SORT_LABELS[option]}
          </option>
        ))}
      </select>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="-mx-2"
        onClick={() => onSortChange(field)}
        aria-label={`Sorted ${sortDirectionWords(field, direction)}. Turn the order round.`}
      >
        <DirectionIcon className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );
};
