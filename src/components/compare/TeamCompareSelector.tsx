import { ArrowLeftRight } from 'lucide-react';
import React, { useState, useTransition } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { Team } from '@/types';
import { teamInitials } from '@/utils/teamInitials';

interface TeamCompareSelectorProps {
  teams: Team[];
  team1: Team | null;
  team2: Team | null;
  onTeam1Change: (team: Team | null) => void;
  onTeam2Change: (team: Team | null) => void;
  onSwap: () => void;
}

const TeamOption: React.FC<{ team: Team }> = ({ team }) => (
  <div className="flex items-center gap-2">
    <Avatar className="size-6 rounded-none">
      <AvatarImage src={team.logoUrl || undefined} alt={team.name} className="object-contain" />
      {/* Named like the logo it stands in for (alt = the team name). */}
      <AvatarFallback className="rounded-none text-xs bg-muted" role="img" aria-label={team.name}>
        <span aria-hidden="true">{teamInitials(team.name)}</span>
      </AvatarFallback>
    </Avatar>
    <span className="truncate">{team.name}</span>
  </div>
);

interface TeamSelectProps {
  label: string;
  teams: Team[];
  selected: Team | null;
  /** The team picked on the other side, left out of this list. */
  excluded: Team | null;
  onChange: (value: string) => void;
}

const TeamSelect: React.FC<TeamSelectProps> = ({ label, teams, selected, excluded, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isOpening, startOpening] = useTransition();

  // The list draws every team with its logo, which held the tap for over 200 ms on a
  // slow phone. The button now answers first (its open look), then the list opens.
  const handleOpenChange = (open: boolean) => {
    if (open) startOpening(() => setIsOpen(true));
    else setIsOpen(false);
  };

  return (
    <Select
      value={selected?.id || ''}
      onValueChange={onChange}
      open={isOpen}
      onOpenChange={handleOpenChange}
    >
      {/* The placeholder is the only text here, and it disappears the
          moment a team is picked, leaving the control with no name. */}
      <SelectTrigger
        className={cn('w-full h-12', (isOpening || isOpen) && 'border-foreground')}
        aria-label={label}
      >
        <SelectValue placeholder={`Select ${label}`}>
          {selected && <TeamOption team={selected} />}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {teams
          .filter((t) => t.id !== excluded?.id)
          .map((team) => (
            <SelectItem key={team.id} value={team.id} textValue={team.name}>
              <TeamOption team={team} />
            </SelectItem>
          ))}
      </SelectContent>
    </Select>
  );
};

export const TeamCompareSelector: React.FC<TeamCompareSelectorProps> = ({
  teams,
  team1,
  team2,
  onTeam1Change,
  onTeam2Change,
  onSwap,
}) => {
  const handleTeam1Change = (value: string) => {
    const team = teams.find((t) => t.id === value) || null;
    onTeam1Change(team);
  };

  const handleTeam2Change = (value: string) => {
    const team = teams.find((t) => t.id === value) || null;
    onTeam2Change(team);
  };

  return (
    <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-4 w-full">
      {/* Team 1 Selector */}
      <div className="flex-1 w-full">
        <TeamSelect
          label="Team 1"
          teams={teams}
          selected={team1}
          excluded={team2}
          onChange={handleTeam1Change}
        />
      </div>

      {/* Swap Button */}
      <Button
        variant="outline"
        size="icon"
        onClick={onSwap}
        disabled={!team1 && !team2}
        className="shrink-0"
        aria-label="Swap teams"
      >
        <ArrowLeftRight className="size-4" aria-hidden="true" />
      </Button>

      {/* Team 2 Selector */}
      <div className="flex-1 w-full">
        <TeamSelect
          label="Team 2"
          teams={teams}
          selected={team2}
          excluded={team1}
          onChange={handleTeam2Change}
        />
      </div>
    </div>
  );
};
