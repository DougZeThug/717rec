import React from 'react';
import { useLocation, useNavigationType } from 'react-router';

import HistoryPageContent from '@/components/history/HistoryPageContent';
import { isReturnToHistory } from '@/components/history/useScrollToLinkedSeason';
import { PAGE_FRAME } from '@/components/layout/pageFrame';
import PageHeader from '@/components/layout/PageHeader';
import PageLayout from '@/components/layout/PageLayout';
import SeoHead from '@/components/seo/SeoHead';
import useScrollRestoration from '@/hooks/useScrollRestoration';
import { linkedPartFromHash } from '@/utils/historyLinks';

const History: React.FC = () => {
  // Back, Forward or a reload onto an entry this visit made: the reader is
  // returning, so their own scroll position wins. A fresh arrival on a link
  // that names one season (`#season-<id>`) or the Record Book has its own place to go, so the
  // season jump wins and the saved position is not put back over it. The
  // season jump uses the same test, so exactly one of the two runs.
  const { hash, key } = useLocation();
  const navigationType = useNavigationType();
  useScrollRestoration(
    '/history',
    isReturnToHistory(key, navigationType) || !linkedPartFromHash(hash)
  );

  return (
    <PageLayout>
      <SeoHead
        title="Season History | 717REC"
        description="Past 717REC seasons, division champions, final standings, and historical playoff results."
        path="/history"
      />
      {/* The title sits in the same frame as the content, so it lines up with
          the cards below. */}
      <div className={PAGE_FRAME}>
        <PageHeader className="paper-page-title" title="Season History" />
        <HistoryPageContent />
      </div>
    </PageLayout>
  );
};

export default History;
