import { Trophy } from 'lucide-react';
import { useTheme } from 'next-themes';
import React, { useEffect } from 'react';

import { PaperStamp } from '@/components/ui/PaperStamp';
import { SeasonalIcon } from '@/components/ui/seasonal-icon';
import { FALLBACK_TEAM_IMAGE } from '@/constants/images';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';
import { blueAmber } from '@/styles/design-system';
import { ICON_SIZES, ICON_STROKE } from '@/styles/icon-system';
import { Team } from '@/types';
import { fireChampionConfettiOnce } from '@/utils/confetti';

interface ChampionDisplayProps {
  championId?: string;
  teams: Team[];
}

interface ChampionCardProps {
  champion: Team;
  isLight: boolean;
}

const ChampionCard: React.FC<ChampionCardProps> = ({ champion, isLight }) => (
  <div
    className={cn(
      'paper-champion-card flex items-center justify-center gap-3 p-4 rounded-lg',
      isLight
        ? 'bg-white shadow-xs border border-amber-200'
        : 'bg-gray-800/50 border border-amber-900/30'
    )}
  >
    <div className="size-12 rounded-full overflow-hidden bg-gray-200">
      {(champion.imageUrl || champion.logoUrl) && (
        <img
          src={champion.imageUrl || champion.logoUrl || undefined}
          alt={champion.name}
          className="size-full object-contain"
          onError={(e) => {
            (e.target as HTMLImageElement).src = FALLBACK_TEAM_IMAGE;
          }}
        />
      )}
    </div>
    <div className="text-left">
      <h4 className="font-bold text-lg">{champion.name}</h4>
      <p className="text-sm text-muted-foreground">{champion.divisionName || 'Division Winner'}</p>
    </div>
  </div>
);

const ChampionDisplay: React.FC<ChampionDisplayProps> = ({ championId, teams }) => {
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const { isWinterTheme } = useSeasonalThemeBase();

  const champion = championId ? teams.find((team) => team.id === championId) : undefined;
  const championFoundId = champion?.id;

  useEffect(() => {
    // skipcq: JS-0098 -- fire and forget: `void` marks the promise as deliberately not awaited.
    if (championFoundId) void fireChampionConfettiOnce(championFoundId);
  }, [championFoundId]);

  if (!champion) return null;

  return (
    <div
      className={cn(
        'paper-champion py-6 px-4 text-center',
        isLight
          ? 'bg-gradient-to-r from-blue-50 via-amber-50/50 to-blue-50'
          : 'bg-gradient-to-r from-gray-900 via-gray-800/50 to-gray-900'
      )}
    >
      <div className="max-w-md mx-auto">
        {isWinterTheme ? (
          <div
            className={cn(
              'inline-flex items-center justify-center p-2 mb-2 rounded-full',
              isLight
                ? 'bg-gradient-to-r from-amber-100 to-amber-200'
                : 'bg-gradient-to-r from-amber-900/30 to-amber-800/20'
            )}
          >
            <SeasonalIcon
              defaultIcon={Trophy}
              winterGlyph="frozen-trophy"
              size={ICON_SIZES.xl}
              strokeWidth={ICON_STROKE.light}
              className="text-amber-500"
            />
          </div>
        ) : (
          // The champion gets the big orange stamp (paper look). Winter keeps
          // its frozen trophy above.
          <PaperStamp
            icon="trophy"
            rotate={-4}
            size={30}
            className="mb-3 bg-paper-orange text-paper-ink"
          />
        )}
        <h3
          className={cn(
            'paper-caps text-xl font-bold mb-2',
            blueAmber.text.heading,
            'text-gradient-winter-glow'
          )}
        >
          Tournament Champion
        </h3>
        <ChampionCard champion={champion} isLight={isLight} />
      </div>
    </div>
  );
};

export default ChampionDisplay;
