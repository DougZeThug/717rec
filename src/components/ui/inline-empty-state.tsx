import { LucideIcon } from 'lucide-react';
import React from 'react';

import { cn } from '@/lib/utils';

interface InlineEmptyStateProps {
  icon: LucideIcon;
  message: string;
  description?: string;
  className?: string;
}

/**
 * Compact empty state for tables, lists, and smaller contexts
 * Use EmptyState for full-page/card empty states
 */
const InlineEmptyState: React.FC<InlineEmptyStateProps> = ({
  icon: Icon,
  message,
  description,
  className,
}) => {
  return (
    <div
      className={cn(
        // `paper-note`: a printed note in a dashed frame on the paper pages.
        'paper-note flex flex-col items-center justify-center py-8 px-4 text-center',
        className
      )}
    >
      {/* On paper the note matches the full empty state: the icon prints in
          ink with no circle, the message in mono caps (src/styles/paper.css). */}
      <div className="paper-note-icon flex items-center justify-center size-12 rounded-full bg-muted/50 border border-border/50 mb-3">
        <Icon className="size-6 text-muted-foreground" />
      </div>
      <p className="paper-note-title text-sm font-medium text-muted-foreground">{message}</p>
      {description && (
        <p className="paper-note-text text-xs text-muted-foreground mt-1 max-w-xs">{description}</p>
      )}
    </div>
  );
};

export { InlineEmptyState };
