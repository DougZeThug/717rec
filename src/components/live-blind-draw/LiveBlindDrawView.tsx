import { ExternalLink } from 'lucide-react';
import React from 'react';

import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ScoreholioLiveSettings } from '@/services/ScoreholioLiveService';

import { ScoreholioFrame } from './ScoreholioFrame';

interface LiveBlindDrawViewProps {
  settings: Pick<ScoreholioLiveSettings, 'title' | 'dashboardUrl' | 'bracketUrl' | 'courtUrls'>;
  headingAs?: 'h1' | 'h2';
}

export const LiveBlindDrawView: React.FC<LiveBlindDrawViewProps> = ({
  settings,
  headingAs: Heading = 'h1',
}) => {
  const { title, dashboardUrl, bracketUrl, courtUrls } = settings;
  const tabs = [
    dashboardUrl && { id: 'courts', label: 'Courts', url: dashboardUrl },
    bracketUrl && { id: 'bracket', label: 'Bracket', url: bracketUrl },
  ].filter((t): t is { id: string; label: string; url: string } => Boolean(t));
  const hasCourts = courtUrls.length > 0;
  const firstTab = tabs[0]?.id ?? 'widgets';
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
      <Tabs defaultValue={firstTab}>
        {tabs.length + (hasCourts ? 1 : 0) > 1 && (
          <TabsList className="w-full justify-start overflow-x-auto">
            {tabs.map((t) => (
              <TabsTrigger key={t.id} value={t.id}>
                {t.label}
              </TabsTrigger>
            ))}
            {hasCourts && <TabsTrigger value="widgets">Court scores</TabsTrigger>}
          </TabsList>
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
