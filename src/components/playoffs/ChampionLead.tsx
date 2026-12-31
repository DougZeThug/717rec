import React from 'react';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { CardDescription, CardTitle } from '@/components/ui/card';
import type { TeamPath } from '@/utils/playoffs/teamPath';

const FINAL_NAMES: Record<string, string> = {
  'Final Round': 'final',
  'Grand Final': 'grand final',
};

interface ChampionLeadProps {
  /** The verified champion's matches: the last one won the title. */
  path: TeamPath;
  /** It carries the division and the season ("Recreational Fall 2026"). */
  bracketName: string;
}

/** The top of a finished bracket: who won it, and the match that decided it. */
const ChampionLead: React.FC<ChampionLeadProps> = ({ path, bracketName }) => {
  const { opponent, score, round } = path.steps[path.steps.length - 1];
  return (
    <>
      <p className="paper-mono text-xs text-muted-foreground">{bracketName}</p>
      {/* With very large text the crest goes above, so the name keeps whole words. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
        <TeamLogo imageUrl={path.logoUrl} teamName={path.teamName} size="title" decorative />
        <CardTitle className="paper-title min-w-[min(100%,9rem)] flex-1 text-balance [overflow-wrap:anywhere]">
          {path.teamName} take the title.
        </CardTitle>
      </div>
      <CardDescription className="text-base text-foreground">
        Beat <b>{opponent?.name}</b>
        {score && (
          <>
            {' '}
            <b className="whitespace-nowrap">{score}</b>
          </>
        )}{' '}
        in the {FINAL_NAMES[round] ?? 'second grand final'}.
      </CardDescription>
    </>
  );
};

export default ChampionLead;
