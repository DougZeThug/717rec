import React, { ReactNode } from 'react';

import PageLayout from '@/components/layout/PageLayout';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';

/**
 * For a page that had no PageLayout before the paper look: paper with the
 * `paper-plain` scope outside winter. In winter the page stays as it was (no
 * PageLayout), so it does not get the winter page background it never had.
 */
const PaperPlainPage: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { isWinterTheme } = useSeasonalThemeBase();
  if (isWinterTheme) return <>{children}</>;
  return (
    <PageLayout paper className="paper-plain">
      {children}
    </PageLayout>
  );
};

export default PaperPlainPage;
