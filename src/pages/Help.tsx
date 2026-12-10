import { HelpCircle } from 'lucide-react';
import React from 'react';

import { HelpAdminCTA } from '@/components/help/HelpAdminCTA';
import { HelpQuickLinks } from '@/components/help/HelpQuickLinks';
import { AccessibilitySection } from '@/components/help/sections/AccessibilitySection';
import { AdminSections } from '@/components/help/sections/admin/AdminSections';
import { FAQSection } from '@/components/help/sections/FAQSection';
import { HistorySection } from '@/components/help/sections/HistorySection';
import { MessageBoardSection } from '@/components/help/sections/MessageBoardSection';
import { PlayoffsSection } from '@/components/help/sections/PlayoffsSection';
import { ScheduleSection } from '@/components/help/sections/ScheduleSection';
import { StandingsSection } from '@/components/help/sections/StandingsSection';
import { TeamsSection } from '@/components/help/sections/TeamsSection';
import { WelcomeSection } from '@/components/help/sections/WelcomeSection';
import PageHeader from '@/components/layout/PageHeader';
import PageLayout from '@/components/layout/PageLayout';
import SeoHead from '@/components/seo/SeoHead';
import { Accordion } from '@/components/ui/accordion';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { usePowerScoreWeights } from '@/hooks/usePowerScoreWeights';
import { PowerScoreWeights } from '@/utils/powerScore/weights';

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
    <PageLayout paper className="paper-plain">
      <SeoHead
        title="Help & Getting Started | 717REC"
        description="Learn how 717REC standings, schedules, playoffs, and power scores work."
        path="/help"
        jsonLd={buildFaqJsonLd(weights)}
      />

      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <PageHeader
          className="mb-8"
          title={
            <span className="flex items-center gap-3">
              <HelpCircle className="paper-hide size-8 text-primary" aria-hidden="true" />
              <span>Help & Getting Started</span>
            </span>
          }
          description="Everything you need to know about using 717REC for league management and participation."
        />

        <HelpQuickLinks />

        <Accordion type="single" collapsible className="space-y-4">
          <WelcomeSection />
          <StandingsSection />
          <ScheduleSection />
          <TeamsSection />
          <PlayoffsSection />
          <MessageBoardSection />
          <HistorySection />
          <AccessibilitySection />
          {isAdminAccessGranted && <AdminSections />}
          <FAQSection />
        </Accordion>

        {isAdminAccessGranted && <HelpAdminCTA />}
      </div>
    </PageLayout>
  );
};

export default Help;
