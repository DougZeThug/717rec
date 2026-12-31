import { Eye, Radio } from 'lucide-react';
import React from 'react';

import { Badge } from '@/components/ui/badge';
import { TeamLogo } from '@/components/ui/team';
import { cn } from '@/lib/utils';

interface MatchScoringHeaderProps {
  team1Name: string;
  team2Name: string;
  team1Logo: string | null;
  team2Logo: string | null;
  gameWins: { team1: number; team2: number };
  canScore: boolean;
  realtimeStatus: string;
}

/**
 * What the realtime channel is doing, in words about the feature rather than
 * the socket. Saving a round is an ordinary request and does not use this
 * channel, so "off" must never read as "your scores are not being saved".
 *
 * `connecting` is the seeded state before the first subscribe answer;
 * CHANNEL_ERROR, TIMED_OUT and CLOSED all retry in the background, and all of
 * them mean the same thing to a scorer: rounds saved on the other phone are not
 * arriving here yet.
 *
 * Keep it to one short line. "· your scores still save" stood here and wrapped
 * on a narrow phone, so the score buttons jumped a line each time the channel
 * came or went. The line under Save Round says where each round is instead.
 */
const realtimeLabel = (status: string): string => {
  if (status === 'SUBSCRIBED') return 'Live updates: on';
  if (status === 'connecting') return 'Live updates: connecting';
  return 'Live updates: off';
};

export const MatchScoringHeader: React.FC<MatchScoringHeaderProps> = ({
  team1Name,
  team2Name,
  team1Logo,
  team2Logo,
  gameWins,
  canScore,
  realtimeStatus,
}) => {
  const isLive = realtimeStatus === 'SUBSCRIBED';

  return (
    <div className="paper-live-card @container rounded-lg border bg-card p-4">
      {!canScore && (
        <div className="mb-2 flex justify-end">
          <Badge variant="secondary" className="gap-1">
            <Eye className="size-3" aria-hidden /> View only
          </Badge>
        </div>
      )}

      {/* The names wrap and are never cut. With large text the teams stand one under the
          other (the width counts in rem). */}
      <div className="flex items-start justify-center gap-1 sm:gap-3 @max-[15rem]:flex-col @max-[15rem]:items-stretch">
        <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <TeamLogo imageUrl={team1Logo} teamName={team1Name} size="md" />
          <span className="max-w-full text-center text-sm font-semibold [overflow-wrap:anywhere]">
            {team1Name}
          </span>
        </div>

        <div className="flex flex-col items-center px-2">
          <span
            className="paper-live-number font-display text-3xl font-bold tabular-nums"
            data-testid="game-wins"
          >
            {gameWins.team1}–{gameWins.team2}
          </span>
          <span className="text-xs uppercase tracking-wide text-muted-foreground">Games</span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <TeamLogo imageUrl={team2Logo} teamName={team2Name} size="md" />
          <span className="max-w-full text-center text-sm font-semibold [overflow-wrap:anywhere]">
            {team2Name}
          </span>
        </div>
      </div>

      {/*
        Below the score, not above it: this is a footnote about the channel, and
        it used to be the first thing on the screen.
      */}
      <div className="mt-3 flex justify-center">
        <span
          className={cn(
            'inline-flex flex-wrap items-center justify-center gap-1.5 text-xs font-medium',
            isLive ? 'text-success' : 'text-muted-foreground'
          )}
          data-testid="realtime-status"
        >
          <Radio className={cn('size-3.5', isLive && 'animate-pulse')} aria-hidden />
          {realtimeLabel(realtimeStatus)}
        </span>
      </div>
    </div>
  );
};
