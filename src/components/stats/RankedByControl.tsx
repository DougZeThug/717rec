import { ArrowDown, ArrowUp } from 'lucide-react';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { sortDirectionWords } from './sortLabels';
import type { SortDirection } from './types';

interface RankedByControlProps<F extends string> {
  /** The columns the picker always offers. */
  fields: readonly F[];
  labels: Record<F, string>;
  sortOptions: { field: F; direction: SortDirection };
  /** A new column sorts highest first; the same column again turns it round. */
  onSortChange: (field: F) => void;
  className?: string;
}

/**
 * "Ranked by Power Score ↓": the one line that says what orders the cards, and
 * the control that changes it. The season standings and the career cards use it.
 */
export const RankedByControl = <F extends string>({
  fields,
  labels,
  sortOptions,
  onSortChange,
  className,
}: RankedByControlProps<F>) => {
  const id = useId();
  const { field, direction } = sortOptions;
  // A shared address can carry a column only the desktop table offers.
  const offered = fields.includes(field) ? fields : [...fields, field];
  const DirectionIcon = direction === 'asc' ? ArrowUp : ArrowDown;

  return (
    <div className={cn('flex items-center text-foreground', className)}>
      <label htmlFor={id} className="mr-1 text-sm">
        Ranked by
      </label>
      {/* The phone's own picker. 16px text: iOS zooms the page into a smaller field. */}
      <select
        id={id}
        value={field}
        onChange={(event) => onSortChange(event.target.value as F)}
        className="min-h-11 bg-transparent text-base font-bold focus-visible:outline-2 focus-visible:outline-current"
      >
        {offered.map((option) => (
          <option key={option} value={option} className="bg-background text-foreground">
            {labels[option]}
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
