import React, { ReactNode } from 'react';

import PageLayout from '@/components/layout/PageLayout';

/**
 * For a page that had no PageLayout before the paper look: paper with the
 * `paper-plain` scope.
 */
const PaperPlainPage: React.FC<{ children: ReactNode }> = ({ children }) => (
  <PageLayout paper className="paper-plain">
    {children}
  </PageLayout>
);

export default PaperPlainPage;
