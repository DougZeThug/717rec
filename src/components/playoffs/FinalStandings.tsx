import { Trophy } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { PaperPlacementSeal, type Placement } from '@/components/badges/PaperBadge';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useFinalStandings } from '@/hooks/brackets/useFinalStandings';
import { log } from '@/utils/logger';

import FinalStandingsSkeleton from './FinalStandingsSkeleton';
interface FinalStandingsProps {
  bracketId: string;
  show?: boolean;
  /** For the button at the top of the bracket that jumps to this heading. */
  headingId?: string;
}

const PAPER_SEALS: Record<number, { seal: Placement; label: string }> = {
  1: { seal: 'champion', label: 'Champion' },
  2: { seal: 'runner_up', label: 'Runner-up' },
  3: { seal: 'third_place', label: 'Third place' },
};

/** Quiet paper: the placement seal (orange, navy, ink) for places 1 to 3. */
const getPaperPlacementSeal = (placement: number) => {
  const mark = PAPER_SEALS[placement];
  if (!mark) return null;
  return (
    <>
      <PaperPlacementSeal placement={mark.seal} className="size-5" />
      <span className="sr-only">{mark.label}</span>
    </>
  );
};

export function FinalStandings({ bracketId, show = true, headingId }: FinalStandingsProps) {
  const renderCount = useRef(0);

  useEffect(() => {
    renderCount.current++;
    log(`🏆 FinalStandings render #${renderCount.current}`, { bracketId, show });
  });

  // Track component lifecycle
  useEffect(() => {
    log('✅ FinalStandings MOUNTED', { bracketId });
    return () => {
      log('❌ FinalStandings UNMOUNTED', { bracketId });
    };
  }, [bracketId]);

  const { data: standings, isLoading } = useFinalStandings(bracketId, show && Boolean(bracketId));

  if (!show) return null;
  if (isLoading) return <FinalStandingsSkeleton />;
  if (!standings || standings.length === 0) return null;

  return (
    <Card className="paper-panel paper-standings mx-auto max-w-3xl">
      <CardHeader className="paper-panel-head">
        <CardTitle
          id={headingId}
          tabIndex={-1}
          className="paper-title flex items-center gap-2 scroll-mt-4"
        >
          <Trophy size={20} strokeWidth={2} />
          Final Standings
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {standings.map((record) => {
            const team = record.teams;
            if (!team) return null;
            return (
              <div
                key={team.id}
                className="paper-standing flex items-center gap-3 p-3 rounded-lg border hover:bg-accent"
                data-place={record.placement}
              >
                <div className="w-6 shrink-0 text-center font-bold tabular-nums">
                  {record.placement}
                </div>
                {/* size-5 (20px) is the icon's size, so places 4 and up, which have no
                    icon, keep the same empty column and their logos line up with 1-3. */}
                <div className="size-5 shrink-0">{getPaperPlacementSeal(record.placement)}</div>
                <TeamLogo
                  imageUrl={team.image_url || team.logo_url}
                  teamName={team.name}
                  size="sm"
                  decorative
                  loading="lazy"
                  className="shrink-0"
                />
                <span className="min-w-0 flex-1 font-medium leading-snug wrap-break-word">
                  {team.name}
                </span>
                <div className="shrink-0 text-right">
                  <div className="paper-record text-lg font-bold tabular-nums leading-none">
                    {record.wins ?? 0}-{record.losses ?? 0}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {record.game_wins ?? 0}-{record.game_losses ?? 0} games
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
