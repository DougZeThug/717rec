import React from 'react';

import type { TeamPath } from '@/utils/playoffs/teamPath';

interface ShowTeamPickerProps {
  teams: readonly TeamPath[];
  /** The team whose matches lead the page, or '' for the bracket's own view. */
  teamId: string;
  /** What '' reads as. */
  noTeamLabel: string;
  onShowTeam: (teamId: string) => void;
}

/** Puts the matches of another team of a finished bracket first. */
const ShowTeamPicker: React.FC<ShowTeamPickerProps> = ({
  teams,
  teamId,
  noTeamLabel,
  onShowTeam,
}) => (
  <label className="block max-w-md px-4 py-4 text-sm font-medium has-[+section]:pb-0 sm:px-6">
    Show another team
    <select
      value={teamId}
      onChange={(event) => onShowTeam(event.target.value)}
      className="mt-1 block min-h-11 w-full border border-input bg-background px-3 text-base text-foreground"
    >
      <option value="">{noTeamLabel}</option>
      {teams.map((team) => (
        <option key={team.teamId} value={team.teamId}>
          {team.teamName}
        </option>
      ))}
    </select>
  </label>
);

export default ShowTeamPicker;
