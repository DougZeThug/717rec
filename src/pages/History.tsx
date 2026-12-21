import React from 'react';
import { useLocation, useNavigationType } from 'react-router';

import HistoryPageContent from '@/components/history/HistoryPageContent';
import { isReturnToHistory } from '@/components/history/useScrollToLinkedSeason';
import PageHeader from '@/components/layout/PageHeader';
import PageLayout from '@/components/layout/PageLayout';
import PageBreadcrumbs from '@/components/navigation/PageBreadcrumbs';
import SeoHead from '@/components/seo/SeoHead';
import useScrollRestoration from '@/hooks/useScrollRestoration';
import { seasonIdFromHash } from '@/utils/historyLinks';

const History: React.FC = () => {
  // Back, Forward or a reload onto an entry this visit made: the reader is
  // returning, so their own scroll position wins. A fresh arrival on a link
  // that names one season (`#season-<id>`) has its own place to go, so the
  // season jump wins and the saved position is not put back over it. The
  // season jump uses the same test, so exactly one of the two runs.
  const { hash, key } = useLocation();
  const navigationType = useNavigationType();
  useScrollRestoration(
    '/history',
    isReturnToHistory(key, navigationType) || !seasonIdFromHash(hash)
  );

  return (
    <PageLayout className="flex flex-col gap-4 md:gap-8">
      <SeoHead
        title="Season History | 717REC"
        description="Past 717REC seasons, division champions, final standings, and historical playoff results."
        path="/history"
      />
      {/* The title sits in the same padded container as the content, so it
          lines up with the cards below (16px from the edge on a phone). */}
      <div className="container mx-auto px-4">
        <PageBreadcrumbs className="mb-2" />
        <PageHeader className="paper-page-title" title="Season History" />
      </div>

      <div className="container mx-auto px-4">
        <HistoryPageContent />
      </div>
    </PageLayout>
  );
};

export default History;
