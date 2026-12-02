import { ExternalLink } from 'lucide-react';
import React from 'react';

import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ScoreholioLiveSettings } from '@/services/ScoreholioLiveService';

import { LiveCourtScores } from './LiveCourtScores';
import { ScoreholioFrame } from './ScoreholioFrame';

interface LiveBlindDrawViewProps {
  settings: Pick<ScoreholioLiveSettings, 'title' | 'dashboardUrl' | 'bracketUrl' | 'courtUrls'> &
    Partial<Pick<ScoreholioLiveSettings, 'overlayGameId' | 'overlayCourts'>>;
  /** Overlay-only key (sh_ovl_). When set with a game and courts, live score cards show first. */
  overlayKey?: string | null;
  headingAs?: 'h1' | 'h2';
}

export const LiveBlindDrawView: React.FC<LiveBlindDrawViewProps> = ({
  settings,
  overlayKey,
  headingAs: Heading = 'h1',
}) => {
  const {
    title,
    dashboardUrl,
    bracketUrl,
    courtUrls,
    overlayGameId,
    overlayCourts = [],
  } = settings;
  const hasNative = Boolean(overlayKey && overlayGameId && overlayCourts.length > 0);
  const tabs = [
    dashboardUrl && { id: 'dashboard', label: 'Dashboard', url: dashboardUrl },
    bracketUrl && { id: 'bracket', label: 'Bracket', url: bracketUrl },
  ].filter((t): t is { id: string; label: string; url: string } => Boolean(t));
  const hasCourts = courtUrls.length > 0;
  const firstTab = hasNative ? 'live' : (tabs[0]?.id ?? 'widgets');
  const officialUrl = dashboardUrl ?? bracketUrl ?? courtUrls[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Heading className="font-bebas text-4xl text-foreground">{title}</Heading>
          <p className="text-sm text-muted-foreground">Live scores from Scoreholio.</p>
        </div>
        {officialUrl && (
          <Button asChild variant="outline" size="sm">
            <a href={officialUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-1 size-4" /> Open in Scoreholio
            </a>
          </Button>
        )}
      </div>
      {/* key: open Live scores when the overlay key arrives after first render */}
      <Tabs key={firstTab} defaultValue={firstTab}>
        {tabs.length + (hasCourts ? 1 : 0) + (hasNative ? 1 : 0) > 1 && (
          <TabsList className="w-full justify-start overflow-x-auto">
            {hasNative && <TabsTrigger value="live">Live scores</TabsTrigger>}
            {tabs.map((t) => (
              <TabsTrigger key={t.id} value={t.id}>
                {t.label}
              </TabsTrigger>
            ))}
            {hasCourts && <TabsTrigger value="widgets">Court scores</TabsTrigger>}
          </TabsList>
        )}
        {hasNative && overlayKey && overlayGameId && (
          <TabsContent value="live">
            <LiveCourtScores
              key={`${overlayKey}|${overlayGameId}|${overlayCourts.join(',')}`}
              overlayKey={overlayKey}
              gameId={overlayGameId}
              courts={overlayCourts}
            />
          </TabsContent>
        )}
        {tabs.map((t) => (
          <TabsContent key={t.id} value={t.id}>
            <ScoreholioFrame src={t.url} title={`${title} — ${t.label}`} />
          </TabsContent>
        ))}
        {hasCourts && (
          <TabsContent value="widgets">
            <div className="grid gap-4 md:grid-cols-2">
              {courtUrls.map((url, i) => (
                <ScoreholioFrame
                  key={url}
                  src={url}
                  title={`Court ${i + 1} live score`}
                  variant="widget"
                />
              ))}
            </div>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
};
