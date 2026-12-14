import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import React from 'react';

import { ICON_SIZES, ICON_STROKE } from '@/styles/icon-system';

interface RankTrendIndicatorProps {
  rankChange?: number;
}

// The arrow, the number and the colour say how far a team moved. There is no
// flash: every moved team used to pulse with a round green or red burst for
// 1.5 s on each load and each refetch.
const RankTrendIndicator: React.FC<RankTrendIndicatorProps> = ({ rankChange }) => {
  // Handle undefined, null, or 0 cases
  if (rankChange === undefined || rankChange === null) {
    return (
      <div className="flex items-center">
        <Minus
          size={ICON_SIZES.sm}
          strokeWidth={ICON_STROKE.normal}
          className="text-muted-foreground"
        />
        <span className="text-muted-foreground ml-0.5 text-xs">-</span>
      </div>
    );
  } else if (rankChange === 0) {
    return (
      <div className="flex items-center">
        <Minus
          size={ICON_SIZES.sm}
          strokeWidth={ICON_STROKE.normal}
          className="text-muted-foreground"
        />
        <span className="text-muted-foreground ml-0.5 text-xs font-medium">0</span>
      </div>
    );
  } else if (rankChange > 0) {
    // Positive change means team moved up in rankings
    return (
      <div className="flex items-center text-success">
        <TrendingUp size={ICON_SIZES.sm} strokeWidth={ICON_STROKE.normal} />
        <span className="ml-0.5 text-xs font-medium">+{rankChange}</span>
      </div>
    );
  } else {
    // Negative change means team moved down in rankings
    return (
      <div className="flex items-center text-destructive-text">
        <TrendingDown size={ICON_SIZES.sm} strokeWidth={ICON_STROKE.normal} />
        <span className="ml-0.5 text-xs font-medium">{rankChange}</span>
      </div>
    );
  }
};

export default RankTrendIndicator;
