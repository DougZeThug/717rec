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

interface FrameTab {
  id: string;
  label: string;
  url: string;
}

function buildFrameTabs(dashboardUrl?: string | null, bracketUrl?: string | null): FrameTab[] {
  const tabs: FrameTab[] = [];
  if (dashboardUrl) tabs.push({ id: 'dashboard', label: 'Dashboard', url: dashboardUrl });
  if (bracketUrl) tabs.push({ id: 'bracket', label: 'Bracket', url: bracketUrl });
  return tabs;
}

const ViewHeader: React.FC<{
  title: string;
  officialUrl?: string | null;
  Heading: 'h1' | 'h2';
}> = ({ title, officialUrl, Heading }) => (
  <div className="paper-page-title paper-fit flex flex-wrap items-center justify-between gap-3">
    <div>
      <Heading className="paper-live-title font-bebas text-4xl text-foreground">{title}</Heading>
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
);

const CourtWidgets: React.FC<{ courtUrls: string[] }> = ({ courtUrls }) => (
  <div className="grid gap-4 md:grid-cols-2">
    {courtUrls.map((url, i) => (
      <ScoreholioFrame key={url} src={url} title={`Court ${i + 1} live score`} variant="widget" />
    ))}
  </div>
);

interface NativeScores {
  overlayKey: string;
  gameId: string;
  courts: number[];
}

function getNative(
  overlayKey: string | null | undefined,
  gameId: string | null | undefined,
  courts: number[]
): NativeScores | null {
  if (!overlayKey || !gameId || courts.length === 0) return null;
  return { overlayKey, gameId, courts };
}

export const LiveBlindDrawView: React.FC<LiveBlindDrawViewProps> = ({
  settings,
  overlayKey,
  headingAs = 'h1',
}) => {
  const {
    title,
    dashboardUrl,
    bracketUrl,
    courtUrls,
    overlayGameId,
    overlayCourts = [],
  } = settings;
  const native = getNative(overlayKey, overlayGameId, overlayCourts);
  const tabs = buildFrameTabs(dashboardUrl, bracketUrl);
  const hasCourts = courtUrls.length > 0;
  const firstTab = native ? 'live' : (tabs[0]?.id ?? 'widgets');
  const tabCount = tabs.length + Number(hasCourts) + Number(Boolean(native));

  return (
    <div className="space-y-4">
      <ViewHeader
        title={title}
        officialUrl={dashboardUrl ?? bracketUrl ?? courtUrls[0]}
        Heading={headingAs}
      />
      {/* key: open Live scores when the overlay key arrives after first render */}
      <Tabs key={firstTab} defaultValue={firstTab} className="paper-tabs">
        {tabCount > 1 && (
          // The scroll box sits outside the list, 4px wider on each side, so a
          // tab's focus outline (2px out, 2px thick) is not clipped by it.
          <div className="-m-1 overflow-x-auto p-1">
            <TabsList className="w-max min-w-full justify-start">
              {native && <TabsTrigger value="live">Live scores</TabsTrigger>}
              {tabs.map((t) => (
                <TabsTrigger key={t.id} value={t.id}>
                  {t.label}
                </TabsTrigger>
              ))}
              {hasCourts && <TabsTrigger value="widgets">Court scores</TabsTrigger>}
            </TabsList>
          </div>
        )}
        {native && (
          <TabsContent value="live">
            <LiveCourtScores
              key={`${native.overlayKey}|${native.gameId}|${native.courts.join(',')}`}
              overlayKey={native.overlayKey}
              gameId={native.gameId}
              courts={native.courts}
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
            <CourtWidgets courtUrls={courtUrls} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
};
