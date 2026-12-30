import React, { useContext } from 'react';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

import { SectionDivisionContext } from './sectionDivision';

// Badge variant derived from the (case-insensitive) division name.
const divisionBadgeVariant = (lower: string) => {
  if (lower.includes('hidden')) return 'secondary';
  if (lower.includes('competitive')) return 'competitive';
  if (lower.includes('intermediate')) return 'intermediate';
  return 'recreational';
};

/**
 * A team card's division. Under a heading that names the same division only a
 * screen reader gets it; a name that differs ("Competitive Low" under
 * "Competitive") still shows.
 */
export const DivisionTag: React.FC<{
  division: string | null | undefined;
  className: string;
}> = ({ division, className }) => {
  const section = useContext(SectionDivisionContext);
  if (!division) return null;
  if (division === section) return <span className="sr-only">{division}</span>;

  const lower = division.toLowerCase();
  return (
    <Badge
      variant={divisionBadgeVariant(lower)}
      className={cn(
        'paper-tag self-start font-inter uppercase tracking-widest',
        className,
        lower.includes('hidden') && 'bg-muted text-muted-foreground border-muted'
      )}
    >
      {division}
    </Badge>
  );
};
