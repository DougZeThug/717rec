import React from 'react';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { PaperStamp } from '@/components/ui/PaperStamp';
import { cn } from '@/lib/utils';
import { blueAmber } from '@/styles/design-system';
import { Team } from '@/types';

interface ChampionDisplayProps {
  championId?: string;
  teams: Team[];
}

const ChampionCard: React.FC<{ champion: Team }> = ({ champion }) => (
  <div className="paper-champion-card flex items-center justify-center gap-3 p-4">
    <div className="size-12 shrink-0">
      <TeamLogo
        imageUrl={champion.imageUrl || champion.logoUrl}
        teamName={champion.name}
        size="fill"
        decorative
      />
    </div>
    <div className="text-left">
      <h4 className="font-bold text-lg">{champion.name}</h4>
      <p className="text-sm text-muted-foreground">{champion.divisionName || 'Division Winner'}</p>
    </div>
  </div>
);

const ChampionDisplay: React.FC<ChampionDisplayProps> = ({ championId, teams }) => {
  // No confetti here: it fires once, when an admin finalizes the playoffs
  // (SeasonFinalizePlayoffsDialog), not each time someone opens the bracket.
  const champion = championId ? teams.find((team) => team.id === championId) : undefined;

  if (!champion) return null;

  return (
    <div className="paper-champion py-6 px-4 text-center">
      <div className="max-w-md mx-auto">
        {/* The champion gets the big orange stamp (paper look). */}
        <PaperStamp
          icon="trophy"
          rotate={-4}
          size={30}
          className="mb-3 bg-paper-orange text-paper-ink"
        />
        <h3 className={cn('paper-caps text-xl font-bold mb-2', blueAmber.text.heading)}>
          Tournament Champion
        </h3>
        <ChampionCard champion={champion} />
      </div>
    </div>
  );
};

export default ChampionDisplay;
