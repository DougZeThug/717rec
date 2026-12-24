import React, { lazy, Suspense } from 'react';

import { HelpAdminCTA } from '@/components/help/HelpAdminCTA';
import { HelpQuickLinks, HelpStartHere } from '@/components/help/HelpQuickLinks';
import { AccessibilitySection } from '@/components/help/sections/AccessibilitySection';
import { FAQSection } from '@/components/help/sections/FAQSection';
import { HistorySection } from '@/components/help/sections/HistorySection';
import { MessageBoardSection } from '@/components/help/sections/MessageBoardSection';
import { PlayoffsSection } from '@/components/help/sections/PlayoffsSection';
import { ScheduleSection } from '@/components/help/sections/ScheduleSection';
import { StandingsSection } from '@/components/help/sections/StandingsSection';
import { TeamsSection } from '@/components/help/sections/TeamsSection';
import { WelcomeSection } from '@/components/help/sections/WelcomeSection';
import { PAGE_FRAME_READING } from '@/components/layout/pageFrame';
import PageHeader from '@/components/layout/PageHeader';
import PaperPlainPage from '@/components/layout/PaperPlainPage';
import SeoHead from '@/components/seo/SeoHead';
import { Accordion } from '@/components/ui/accordion';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { usePowerScoreWeights } from '@/hooks/usePowerScoreWeights';
import { PowerScoreWeights } from '@/utils/powerScore/weights';

// Loaded only once the admin check passes, so the admin guide's text is not in
// the code every visitor downloads with this page.
const AdminSections = lazy(() =>
  import('@/components/help/sections/admin/AdminSections').then((module) => ({
    default: module.AdminSections,
  }))
);

// Inside the component (not module scope) because the Power Score answer
// quotes the LIVE weights, which are admin-adjustable.
const buildFaqJsonLd = (weights: PowerScoreWeights) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'How is the Power Score calculated?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: `Power Score is a 0-100 rating made of three parts: ${weights.win}% match win rate, ${weights.sos}% strength of schedule and ${weights.game}% game win rate. Wins and games are weighted by the division of the opponent played, so beating a stronger team is worth more than beating a weaker one.`,
      },
    },
    {
      '@type': 'Question',
      name: 'What does SOS (Strength of Schedule) mean?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: "SOS is the average division strength of the opponents you've faced. A higher SOS means you've played tougher competition, and it raises your Power Score -- which is why two teams with the same record can be ranked differently.",
      },
    },
    {
      '@type': 'Question',
      name: 'How do playoff seeds work?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Seeds are typically based on regular season standings or power rankings. Higher seeds get favorable bracket positions.',
      },
    },
    {
      '@type': 'Question',
      name: "Can I see my team's historical performance?",
      acceptedAnswer: {
        '@type': 'Answer',
        text: "Yes! Visit the History page to view past seasons, or check your team's page for career statistics.",
      },
    },
  ],
});

const Help: React.FC = () => {
  const { isAdminAccessGranted } = useAdminAccess();
  const weights = usePowerScoreWeights();

  return (
    <PaperPlainPage>
      <SeoHead
        title="Help & Getting Started | 717REC"
        description="Learn how 717REC standings, schedules, playoffs, and power scores work."
        path="/help"
        jsonLd={buildFaqJsonLd(weights)}
      />

      <div className={PAGE_FRAME_READING}>
        <PageHeader className="mb-8" title="Help & Getting Started" />

        <HelpStartHere />

        <Accordion type="single" collapsible defaultValue="welcome" className="space-y-4">
          <WelcomeSection />
          <StandingsSection />
          <ScheduleSection />
          <TeamsSection />
          <PlayoffsSection />
          <MessageBoardSection />
          <HistorySection />
          <AccessibilitySection />
          {isAdminAccessGranted && (
            <Suspense fallback={null}>
              <AdminSections />
            </Suspense>
          )}
          <FAQSection />
        </Accordion>

        <HelpQuickLinks />

        {isAdminAccessGranted && <HelpAdminCTA />}
      </div>
    </PaperPlainPage>
  );
};

export default Help;
