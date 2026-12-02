import React, { useEffect, useState } from 'react';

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
    el.onload = () =>
      window.Scoreholio
        ? resolve(window.Scoreholio)
        : reject(new Error('Scoreholio script missing'));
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
    <span className="font-bebas text-3xl tabular-nums text-foreground">{team?.score ?? ''}</span>
  </div>
);

export const LiveCourtScores: React.FC<Props> = ({ overlayKey, gameId, courts }) => {
  const [byCourt, setByCourt] = useState<Record<number, OverlayCourt>>({});
  const [error, setError] = useState<string | null>(null);
  const courtsKey = courts.join(',');

  useEffect(() => {
    let cancelled = false;
    const subs: Array<{ unsubscribe: () => void }> = [];
    loadScript()
      .then((sh) => {
        if (cancelled) return;
        for (const group of chunkCourts(courtsKey.split(',').map(Number))) {
          subs.push(
            sh.court(
              { key: overlayKey, game: gameId, court: group },
              (state) => {
                if (cancelled) return;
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
        }
      })
      .catch(() => !cancelled && setError('Could not reach Scoreholio. Check your connection.'));
    return () => {
      cancelled = true;
      subs.forEach((s) => s.unsubscribe());
    };
  }, [overlayKey, gameId, courtsKey]);

  return (
    <section aria-label="Live court scores" className="space-y-3">
      {error && (
        <p role="alert" className="text-sm text-destructive-text">
          Live court scores are not available: {error}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {courts.map((n) => {
          const c = byCourt[n];
          const live = c?.status === 'live';
          const s1 = c?.team1?.score ?? 0;
          const s2 = c?.team2?.score ?? 0;
          return (
            <Card key={n}>
              <CardContent className="space-y-2 p-4">
                <div className="flex items-center justify-between text-xs uppercase tracking-wide text-muted-foreground">
                  <span>{c?.label ?? `Court ${n}`}</span>
                  <span>
                    {!c
                      ? 'Loading…'
                      : live
                        ? c.round
                          ? `Live · Round ${c.round}`
                          : 'Live'
                        : 'Open'}
                  </span>
                </div>
                {live ? (
                  <>
                    <TeamRow team={c.team1} leading={s1 > s2} />
                    <TeamRow team={c.team2} leading={s2 > s1} />
                  </>
                ) : (
                  <p className="py-3 text-sm text-muted-foreground">
                    {c ? 'No match on this court right now.' : 'Connecting…'}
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
