import { Lightbulb } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { ICON_SIZES, ICON_STROKE } from '@/styles/icon-system';

/** The way from Standings to League Insights. */
export const InsightsLink: React.FC<{ className?: string }> = ({ className }) => (
  <Button asChild variant="outline" size="sm" className={className}>
    <Link to="/insights">
      <Lightbulb
        size={ICON_SIZES.md}
        strokeWidth={ICON_STROKE.normal}
        className="paper-bulb mr-1.5 text-yellow-500"
        aria-hidden="true"
      />
      Insights
    </Link>
  </Button>
);
