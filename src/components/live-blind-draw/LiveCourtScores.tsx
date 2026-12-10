import React, { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { chunkCourts } from '@/utils/scoreholioUrl';

/** Official Scoreholio overlay script (docs: https://api.scoreholio.com/docs). */
const SCRIPT_SRC = 'https://api.scoreholio.com/overlay/v1.js';

interface OverlayTeam {
  name: string;
  score: number;
}
export interface OverlayCourt {
  court: number;
  label: string;
  status: 'live' | 'idle' | string;
  stage?: string;
  round?: number | null;
  team1: OverlayTeam | null;
  team2: OverlayTeam | null;
}
interface OverlayState {
  courts: OverlayCourt[];
}
interface ScoreholioGlobal {
  court: (
    target: { key: string; game: string; court: number | number[] },
    onUpdate: (state: OverlayState) => void,
    onError?: (message: string) => void
  ) => { unsubscribe: () => void };
}
declare global {
  interface Window {
    Scoreholio?: ScoreholioGlobal;
  }
}

let scriptPromise: Promise<ScoreholioGlobal> | null = null;
const loadScript = (): Promise<ScoreholioGlobal> => {
  if (window.Scoreholio) return Promise.resolve(window.Scoreholio);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = SCRIPT_SRC;
    el.async = true;
    el.onload = () => {
      if (window.Scoreholio) {
        resolve(window.Scoreholio);
        return;
      }
      scriptPromise = null;
      el.remove();
      reject(new Error('Scoreholio script missing'));
    };
    el.onerror = () => {
      scriptPromise = null;
      el.remove();
      reject(new Error('Could not load Scoreholio'));
    };
    document.body.appendChild(el);
  });
  return scriptPromise;
};

interface Props {
  overlayKey: string;
  gameId: string;
  courts: number[];
}

const TeamRow: React.FC<{ team: OverlayTeam | null; leading: boolean }> = ({ team, leading }) => (
  <div className="flex items-center justify-between gap-3">
    <span
      className={`truncate ${leading ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}
    >
      {team?.name ?? '—'}
    </span>
    <span className="paper-court-score font-bebas text-3xl tabular-nums text-foreground">
      {team?.score ?? ''}
    </span>
  </div>
);

export const LiveCourtScores: React.FC<Props> = ({ overlayKey, gameId, courts }) => {
  const [byCourt, setByCourt] = useState<Record<number, OverlayCourt>>({});
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const courtsKey = courts.join(',');

  useEffect(() => {
    let cancelled = false;
    // Count each court group that answered, so one stalled group still times out.
    const answered = new Set<number>();
    let groupCount = Number.POSITIVE_INFINITY;
    // Same 15 s limit as the framed pages, so a stalled script offers Retry.
    const timer = window.setTimeout(() => {
      if (!cancelled && answered.size < groupCount)
        setError('Scoreholio is taking too long to answer.');
    }, 15000);
    const subs: Array<{ unsubscribe: () => void }> = [];
    loadScript()
      .then((sh) => {
        if (cancelled) return;
        const groups = chunkCourts(courtsKey.split(',').map(Number));
        groupCount = groups.length;
        groups.forEach((group, groupIndex) => {
          subs.push(
            sh.court(
              { key: overlayKey, game: gameId, court: group },
              (state) => {
                if (cancelled) return;
                answered.add(groupIndex);
                setError(null);
                setByCourt((prev) => {
                  const next = { ...prev };
                  for (const c of state.courts ?? []) next[c.court] = c;
                  return next;
                });
              },
              (message) => !cancelled && setError(message || 'Scoreholio rejected the request.')
            )
          );
        });
      })
      .catch(() => !cancelled && setError('Could not reach Scoreholio. Check your connection.'));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      subs.forEach((s) => s.unsubscribe());
    };
  }, [overlayKey, gameId, courtsKey, attempt]);

  return (
    <section aria-label="Live court scores" className="space-y-3">
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-destructive-text">
            Live court scores are not available: {error}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setByCourt({});
              setError(null);
              setAttempt((n) => n + 1);
            }}
          >
            Retry
          </Button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {courts.map((courtNumber) => {
          const court = byCourt[courtNumber];
          const live = court?.status === 'live';
          const score1 = court?.team1?.score ?? 0;
          const score2 = court?.team2?.score ?? 0;
          return (
            <Card
              key={courtNumber}
              className="paper-panel paper-box paper-court"
              data-live={live || undefined}
            >
              <CardContent className="space-y-2 p-4">
                <div className="paper-caps flex items-center justify-between text-xs uppercase tracking-wide text-muted-foreground">
                  <span>{court?.label ?? `Court ${courtNumber}`}</span>
                  <span>
                    {!court
                      ? 'Loading…'
                      : live
                        ? court.round
                          ? `Live · Round ${court.round}`
                          : 'Live'
                        : 'Open'}
                  </span>
                </div>
                {live ? (
                  <>
                    <TeamRow team={court.team1} leading={score1 > score2} />
                    <TeamRow team={court.team2} leading={score2 > score1} />
                  </>
                ) : (
                  <p className="py-3 text-sm text-muted-foreground">
                    {court ? 'No match on this court right now.' : 'Connecting…'}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">Powered by Scoreholio</p>
    </section>
  );
};
