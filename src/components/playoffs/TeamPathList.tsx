import React from 'react';

import { TeamLogo } from '@/components/shared/TeamLogo';
import type { PathStep, TeamPath } from '@/utils/playoffs/teamPath';

/** "Winners Final: beat Here for Fireball 2–0." */
const speak = ({ round, opponent, isWon, score }: PathStep): string => {
  if (isWon === null) {
    return `${round}: ${opponent ? `to play against ${opponent.name}` : 'opponent not decided yet'}.`;
  }
  return `${round}: ${isWon ? 'beat' : 'lost to'} ${opponent?.name}${score ? ` ${score}` : ''}.`;
};

/**
 * One team's matches in a bracket, in the order it played them. It stands above
 * the full bracket for a reader who came by a link about that team.
 */
const TeamPathList: React.FC<{
  path: TeamPath;
  /** For a list under a heading that names the team already. */
  title?: string;
}> = ({ path: { teamName, steps }, title = `${teamName}, match by match` }) => (
  <section aria-labelledby="team-path-title" className="px-4 py-6 sm:px-6">
    <h3 id="team-path-title" className="paper-title text-xl font-bold [overflow-wrap:anywhere]">
      {title}
    </h3>
    <ol className="mt-2 max-w-2xl divide-y divide-border border-y border-border">
      {steps.map((step) => (
        <li key={step.id} className="py-2">
          <p className="sr-only">{speak(step)}</p>
          <div aria-hidden="true" className="flex min-h-11 flex-wrap items-center gap-x-3">
            {step.opponent && (
              <TeamLogo
                imageUrl={step.opponent.logoUrl}
                teamName={step.opponent.name}
                size="sm"
                decorative
                className="shrink-0"
              />
            )}
            {/* With very large text the parts stack, so a name keeps whole words. */}
            <div className="min-w-[min(100%,8rem)] flex-1">
              <p className="paper-mono text-xs text-muted-foreground">{step.round}</p>
              <p className="font-medium leading-snug [overflow-wrap:anywhere]">
                {step.opponent?.name ?? 'Opponent not decided yet'}
              </p>
            </div>
            <p className="paper-mono shrink-0 text-right font-bold tabular-nums">
              {step.isWon === null
                ? 'To play'
                : `${step.isWon ? 'Won' : 'Lost'} ${step.score ?? ''}`}
            </p>
          </div>
        </li>
      ))}
    </ol>
  </section>
);

export default TeamPathList;
