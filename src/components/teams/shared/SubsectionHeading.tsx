import type { LucideIcon } from 'lucide-react';
import React from 'react';

/** The plain heading of a block inside an open team page section. No toggle. */
export const SubsectionHeading: React.FC<{ icon: LucideIcon; children: React.ReactNode }> = ({
  icon: Icon,
  children,
}) => (
  <h3 className="paper-kicker flex items-center gap-2 text-sm font-semibold text-muted-foreground mb-3">
    <Icon size={16} className="paper-icon" aria-hidden="true" />
    {children}
  </h3>
);
