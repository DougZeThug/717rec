import { Grid2x2, List } from 'lucide-react';

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';

interface ViewToggleProps {
  view: 'division' | 'all';
  onViewChange: (view: 'division' | 'all') => void;
}

const ViewToggle = ({ view, onViewChange }: ViewToggleProps) => {
  return (
    <ToggleGroup
      type="single"
      value={view}
      onValueChange={(value) => value && onViewChange(value as 'division' | 'all')}
      className="paper-toggle border-2 p-1 rounded-lg shadow-md bg-card border-border"
    >
      <ToggleGroupItem
        value="division"
        aria-label="View by Division"
        className={cn(
          'transition-all duration-200 min-h-11 min-w-11 px-2 min-[360px]:px-2.5 md:px-3 py-1.5 text-xs md:text-sm font-medium rounded-md',
          view === 'division'
            ? 'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground shadow-xs'
            : 'text-muted-foreground hover:bg-accent'
        )}
      >
        <Grid2x2 className="size-4 mr-1.5 hidden md:block" />
        Division
      </ToggleGroupItem>
      <ToggleGroupItem
        value="all"
        aria-label="View All Teams"
        className={cn(
          'transition-all duration-200 min-h-11 min-w-11 px-2 min-[360px]:px-2.5 md:px-3 py-1.5 text-xs md:text-sm font-medium rounded-md',
          view === 'all'
            ? 'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground shadow-xs'
            : 'text-muted-foreground hover:bg-accent'
        )}
      >
        <List className="size-4 mr-1.5 hidden md:block" />
        All
      </ToggleGroupItem>
    </ToggleGroup>
  );
};

export default ViewToggle;
