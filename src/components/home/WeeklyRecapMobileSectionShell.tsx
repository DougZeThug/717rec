import React from 'react';

import { cn } from '@/lib/utils';
import { typeScale } from '@/styles/design-system';

function MobileSectionShell({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    // paper-recap-shell / -head: square ruled box on quiet paper (src/styles/paper.css).
    <div className="paper-recap-shell rounded-lg border border-border/40 p-2.5 space-y-2">
      <div className="paper-recap-head flex items-center gap-1.5">
        {icon}
        <span
          className={cn(
            typeScale.caption,
            'font-semibold uppercase tracking-wider text-muted-foreground'
          )}
        >
          {title}
        </span>
      </div>
      {children}
    </div>
  );
}

export default MobileSectionShell;
