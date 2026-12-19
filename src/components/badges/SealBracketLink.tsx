import React from 'react';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { useTeamPlayoffBrackets } from '@/hooks/history/useTeamPlayoffBrackets';
import { findTeamSeasonBracketHref } from '@/utils/history/bracketLinks';

interface SealBracketLinkProps {
  teamId: string;
  seasonId: string;
}

/**
 * "View bracket" inside a placing seal's dialog: the bracket the team played
 * in that season. It mounts only while the dialog is open, so a page full of
 * seals reads nothing until one is pressed. No link while loading, on an
 * error, for a legacy bracket (it cannot be drawn) or when the team played in
 * more than one bracket that season.
 */
const SealBracketLink: React.FC<SealBracketLinkProps> = ({ teamId, seasonId }) => {
  const { data } = useTeamPlayoffBrackets(teamId);
  const href = findTeamSeasonBracketHref(data, seasonId);
  if (!href) return null;

  return (
    <div className="flex justify-center pt-2">
      <Button asChild variant="outline" size="sm" className="min-h-11 px-4">
        <Link to={href}>View bracket</Link>
      </Button>
    </div>
  );
};

export default SealBracketLink;
