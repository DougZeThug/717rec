import React from 'react';

import { cn } from '@/lib/utils';

interface ThrowerOption {
  id: string;
  name: string;
}

interface ThrowerSideProps {
  label: string;
  options: ThrowerOption[];
  activeId: string | null;
  onChange: (id: string) => void;
  disabled: boolean;
}

/** One team's labeled column of tappable player pills for selecting the active thrower. */
const ThrowerSide: React.FC<ThrowerSideProps> = ({
  label,
  options,
  activeId,
  onChange,
  disabled,
}) => (
  <div className="min-w-0 flex-1">
    <div className="mb-1 text-xs uppercase tracking-wide text-muted-foreground [overflow-wrap:anywhere]">
      {label}
    </div>
    {/* One name to a row on a phone, whatever its length: names load after the
        page ("Player" until then), and must not move the score grids below. */}
    <div className="grid gap-1.5 min-[480px]:grid-cols-2">
      {options.length === 0 ? (
        <span className="text-xs text-muted-foreground">No players selected</span>
      ) : (
        options.map((option) => (
          <button
            key={option.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option.id)}
            aria-pressed={option.id === activeId}
            className={cn(
              // paper-chip: a square ink-outlined chip on paper; the active
              // thrower keeps its fill (src/styles/paper.css).
              'paper-chip min-h-[44px] truncate rounded-full border px-3 text-xs font-medium transition-colors',
              option.id === activeId
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-muted-foreground hover:bg-muted',
              disabled && 'opacity-60'
            )}
          >
            {option.name}
          </button>
        ))
      )}
    </div>
  </div>
);

interface ThrowerBarProps {
  team1Label: string;
  team2Label: string;
  team1Options: ThrowerOption[];
  team2Options: ThrowerOption[];
  team1ActiveId: string | null;
  team2ActiveId: string | null;
  onChangeTeam1: (id: string) => void;
  onChangeTeam2: (id: string) => void;
  disabled?: boolean;
}

/** Shows who is throwing this round; auto-alternates, tap to override. */
export const ThrowerBar: React.FC<ThrowerBarProps> = ({
  team1Label,
  team2Label,
  team1Options,
  team2Options,
  team1ActiveId,
  team2ActiveId,
  onChangeTeam1,
  onChangeTeam2,
  disabled = false,
}) => (
  <div className="@container rounded-lg border bg-card p-3">
    <div className="flex gap-4 @max-[15rem]:flex-col">
      <ThrowerSide
        label={`${team1Label} throwing`}
        options={team1Options}
        activeId={team1ActiveId}
        onChange={onChangeTeam1}
        disabled={disabled}
      />
      <ThrowerSide
        label={`${team2Label} throwing`}
        options={team2Options}
        activeId={team2ActiveId}
        onChange={onChangeTeam2}
        disabled={disabled}
      />
    </div>
  </div>
);
