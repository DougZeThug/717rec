import React from 'react';

import { cn } from '@/lib/utils';

interface InlineEmptyStateProps {
  message: string;
  description?: string;
  /** One link or button under the words. */
  action?: React.ReactNode;
  className?: string;
}

/**
 * Compact empty state for tables, lists, and smaller contexts
 * Use EmptyState for full-page/card empty states
 */
const InlineEmptyState: React.FC<InlineEmptyStateProps> = ({
  message,
  description,
  action,
  className,
}) => {
  return (
    <div
      className={cn(
        // `paper-note`: a plain printed note on the paper pages.
        'paper-note flex flex-col items-center justify-center py-8 px-4 text-center',
        className
      )}
    >
      {/* On paper the note matches the full empty state: no icon, and the
          message in Inter semibold ink (src/styles/paper.css). Every use sits
          on paper, so there is no icon at all. */}
      <p className="paper-note-title text-sm font-medium text-muted-foreground">{message}</p>
      {description && (
        <p className="paper-note-text text-xs text-muted-foreground mt-1 max-w-xs">{description}</p>
      )}
      {action}
    </div>
  );
};

export { InlineEmptyState };
