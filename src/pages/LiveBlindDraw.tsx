import { Radio } from 'lucide-react';
import React from 'react';

import PageLayout from '@/components/layout/PageLayout';
import { LiveBlindDrawView } from '@/components/live-blind-draw/LiveBlindDrawView';
import SeoHead from '@/components/seo/SeoHead';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import {
  useScoreholioLiveSettings,
  useScoreholioPublicOverlayKey,
} from '@/hooks/useScoreholioLive';
import { hasLinkContent } from '@/utils/scoreholioUrl';

const LiveBlindDraw: React.FC = () => {
  const { data: settings, isLoading, isError } = useScoreholioLiveSettings();
  const wantsCourts = Boolean(
    settings?.enabled && settings.overlayGameId && settings.overlayCourts.length
  );
  const { data: overlayKey, isLoading: keyLoading } = useScoreholioPublicOverlayKey(wantsCourts);
  const hasLinks = Boolean(settings && hasLinkContent(settings));
  const nativeReady = wantsCourts && Boolean(overlayKey);

  let content: React.ReactNode;
  if (isLoading) {
    content = (
      <>
        <h1 className="sr-only">Live Blind Draw</h1>
        <LoadingState message="Loading live blind draw…" variant="section" size="lg" />
      </>
    );
  } else if (isError) {
    content = (
      <EmptyState
        icon={Radio}
        title="Could not load the live blind draw"
        titleAs="h1"
        description="Check your connection and refresh the page."
      />
    );
  } else if (settings?.enabled && !hasLinks && wantsCourts && keyLoading) {
    content = (
      <>
        <h1 className="sr-only">Live Blind Draw</h1>
        <LoadingState message="Loading live scores…" variant="section" size="lg" />
      </>
    );
  } else if (!settings || !settings.enabled || (!hasLinks && !nativeReady)) {
    content = (
      <EmptyState
        icon={Radio}
        title="No live blind draw right now"
        titleAs="h1"
        description="Live scores show here during our Thursday blind draws. Check back on draw night!"
      />
    );
  } else {
    content = <LiveBlindDrawView settings={settings} overlayKey={overlayKey ?? null} />;
  }

  return (
    <>
      <SeoHead
        title="Live Blind Draw — 717REC"
        description="Follow 717REC offseason blind draw courts, scores and brackets live."
        path="/live"
      />
      <PageLayout className="pb-12">
        <div className="container mx-auto max-w-6xl px-4 pt-4 md:pt-8">{content}</div>
      </PageLayout>
    </>
  );
};

export default LiveBlindDraw;
