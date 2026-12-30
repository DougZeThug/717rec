import React from 'react';

import HeroSection from '@/components/home/HeroSection';
import {
  ContactSection,
  HeroCardsSection,
  HomeLoadFailures,
  MyNextMatchSection,
  ParticipationSection,
  PendingScoresSection,
  TeamOfTheWeekSection,
  TopTeamsSection,
  WeeklyRecapSection,
} from '@/components/home/IndexSections';
import LeagueHistoryBar from '@/components/home/LeagueHistoryBar';
import OffseasonSection from '@/components/home/OffseasonSection';
import { ScoreReportForms } from '@/components/home/ScoreReportForms';
import { PAGE_FRAME } from '@/components/layout/pageFrame';
import PageLayout from '@/components/layout/PageLayout';
import SeoHead from '@/components/seo/SeoHead';
import { useInstallButtonClearance } from '@/hooks/useInstallButtonClearance';
import { cn } from '@/lib/utils';

/**
 * The home page. It only decides the order of the sections: each one in
 * `components/home/IndexSections` loads its own data and draws its own loading,
 * error and empty states.
 */
const Index: React.FC = () => {
  useInstallButtonClearance();

  return (
    <>
      <SeoHead
        title="717REC — Lancaster's Premier Cornhole League"
        description="Standings, schedules, team rankings, and playoff brackets for Lancaster PA's premier recreational cornhole league."
        path="/"
      />
      <PageLayout className="flex flex-col gap-4 md:gap-8">
        {/* The gap-4 above sits on the outer div, but PageLayout puts its children
            in an inner one, so it never reached the hero. This spaces it from the
            first hero card: mb-4 on phones, md:mb-8 to match the md:gap-8 below.
            data-page="home" lets src/styles/base.css show the install button here only. */}
        <div className="mb-4 max-md:short:mb-0 md:mb-8" data-page="home">
          <HeroSection />
        </div>

        <div className={cn(PAGE_FRAME, 'flex flex-col gap-4 md:gap-8')}>
          {/* Draws no box of its own: in an outage it puts one notice above the
              first section and hides the sections' own "couldn't load" lines. */}
          <ScoreReportForms>
            <HomeLoadFailures>
              <MyNextMatchSection />
              <HeroCardsSection />

              {/* Between seasons only: last season's champions and the way in to Insights. */}
              <OffseasonSection />

              {/* League History shows on every width: the phone bottom nav has no
                  History tab. */}
              <LeagueHistoryBar />

              <ParticipationSection />
              <TeamOfTheWeekSection />
              <WeeklyRecapSection />
              <PendingScoresSection />
              <TopTeamsSection />
              <ContactSection />
            </HomeLoadFailures>
          </ScoreReportForms>
        </div>
      </PageLayout>
    </>
  );
};

export default Index;
