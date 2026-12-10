import React from 'react';

import HistoryPageContent from '@/components/history/HistoryPageContent';
import PageHeader from '@/components/layout/PageHeader';
import PageLayout from '@/components/layout/PageLayout';
import AnimatedBreadcrumbs from '@/components/navigation/AnimatedBreadcrumbs';
import SeoHead from '@/components/seo/SeoHead';
import PageTransition from '@/components/transitions/PageTransition';
import { useIsMobile } from '@/hooks/useMobile';
import useScrollRestoration from '@/hooks/useScrollRestoration';

const History: React.FC = () => {
  useScrollRestoration('/history');
  const isMobile = useIsMobile();

  return (
    <PageLayout
      className="flex flex-col gap-4 md:gap-8"
      compact={isMobile}
      gradientVariant="blueOrange"
      paper
    >
      <SeoHead
        title="Season History | 717REC"
        description="Past 717REC seasons, division champions, final standings, and historical playoff results."
        path="/history"
      />
      <PageTransition animation="fadeInSlideDown">
        {/* The title sits in the same padded container as the content, so it
            lines up with the cards below (16px from the edge on a phone). */}
        <div className="container mx-auto px-4">
          <AnimatedBreadcrumbs className="mb-2" />
          <PageHeader
            className="paper-page-title"
            title="Season History"
            description={isMobile ? undefined : 'Explore past seasons, champions, and standings'}
          />
        </div>
      </PageTransition>

      <div className="container mx-auto px-4">
        <PageTransition animation="fadeInSlideUp" delay="short">
          <HistoryPageContent />
        </PageTransition>
      </div>
    </PageLayout>
  );
};

export default History;
