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

type LiveStatus = 'loading' | 'error' | 'keyLoading' | 'off' | 'live';

interface LiveStatusInput {
  isLoading: boolean;
  isError: boolean;
  enabled: boolean;
  hasLinks: boolean;
  wantsCourts: boolean;
  keyLoading: boolean;
  hasKey: boolean;
}

/** Picks which screen /live shows. Pure, so the page stays simple. */
function getLiveStatus(input: LiveStatusInput): LiveStatus {
  if (input.isLoading) return 'loading';
  if (input.isError) return 'error';
  if (!input.enabled) return 'off';
  if (input.hasLinks) return 'live';
  if (!input.wantsCourts) return 'off';
  if (input.keyLoading) return 'keyLoading';
  return input.hasKey ? 'live' : 'off';
}

const Loading: React.FC<{ message: string }> = ({ message }) => (
  <>
    <h1 className="sr-only">Live Blind Draw</h1>
    <LoadingState message={message} variant="section" size="lg" />
  </>
);

const LiveContent: React.FC = () => {
  const { data: settings, isLoading, isError } = useScoreholioLiveSettings();
  const wantsCourts = Boolean(
    settings?.enabled && settings.overlayGameId && settings.overlayCourts.length
  );
  const { data: overlayKey, isLoading: keyLoading } = useScoreholioPublicOverlayKey(wantsCourts);
  const status = getLiveStatus({
    isLoading,
    isError,
    enabled: Boolean(settings?.enabled),
    hasLinks: Boolean(settings && hasLinkContent(settings)),
    wantsCourts,
    keyLoading,
    hasKey: Boolean(overlayKey),
  });

  if (status === 'loading') return <Loading message="Loading live blind draw…" />;
  if (status === 'keyLoading') return <Loading message="Loading live scores…" />;
  if (status === 'error') {
    return (
      <EmptyState
        icon={Radio}
        title="Could not load the live blind draw"
        titleAs="h1"
        description="Check your connection and refresh the page."
      />
    );
  }
  if (status === 'off' || !settings) {
    return (
      <EmptyState
        icon={Radio}
        title="No live blind draw right now"
        titleAs="h1"
        description="Live scores show here during our Thursday blind draws. Check back on draw night."
        secondaryLink={{ label: 'Sign up for the next Thursday blind draw', href: '/' }}
      />
    );
  }
  return <LiveBlindDrawView settings={settings} overlayKey={overlayKey ?? null} />;
};

const LiveBlindDraw: React.FC = () => {
  return (
    <>
      <SeoHead
        title="Live Blind Draw — 717REC"
        description="Follow 717REC offseason blind draw courts, scores and brackets live."
        path="/live"
      />
      <PageLayout paper className="pb-12">
        <div className="container mx-auto max-w-6xl px-4 pt-4 md:pt-8">
          <LiveContent />
        </div>
      </PageLayout>
    </>
  );
};

export default LiveBlindDraw;
