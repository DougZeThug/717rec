import { AlertTriangle, Calendar, History, Loader2 } from 'lucide-react';
import React, { useState } from 'react';
import { useNavigate, useNavigationType } from 'react-router';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useHistoricalSeasons } from '@/hooks/useSeasons';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { clearOpenState } from '@/utils/historyOpenState';

import RecordBookSection from './RecordBookSection';
import SeasonAccordion from './SeasonAccordion';

const HistoryPageContent: React.FC = () => {
  const navigate = useNavigate();
  const navigationType = useNavigationType();

  // The page remembers which seasons and divisions are open, but only for Back, Forward and a
  // reload (POP, the same rule as the scroll position). Any other arrival (a link, the top bar)
  // opens fully collapsed, so forget first. The lazy initial value runs once, on mount, before
  // the accordions below are drawn and read the memory.
  useState(() => {
    if (navigationType !== 'POP') clearOpenState();
    return null;
  });

  const { data, isLoading, isError, error, refetch } = useHistoricalSeasons();
  const seasons = data ?? [];

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center h-64">
          <div className="flex items-center gap-2">
            <Loader2 className="size-6 animate-spin" />
            <span>Loading historical data...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Only when nothing loaded. A refresh that fails later (on returning to the
  // tab, say) keeps the seasons it had and sets the error beside them; the
  // list stays, rather than turning into this card over good data.
  if (isError && !data) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="text-center py-8">
            <AlertTriangle className="size-12 text-destructive-text mx-auto mb-4" />
            <h3 className="text-lg font-medium mb-2">Failed to load season history</h3>
            <p className="text-muted-foreground">{getUIErrorMessage(error)}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => {
                refetch();
              }}
            >
              Try again
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (seasons.length === 0) {
    return (
      <Card>
        <CardContent className="py-0">
          <EmptyState
            icon={History}
            title="No season history yet"
            description="Past seasons and champions will appear here once the first season is completed."
            actions={[
              {
                label: 'View Current Season',
                onClick: () => navigate('/schedule'),
                icon: Calendar,
              },
            ]}
            secondaryLink={{
              label: 'Learn how seasons work',
              href: '/help',
            }}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-2 md:space-y-4">
      <RecordBookSection />
      {seasons.map((season) => (
        <SeasonAccordion key={season.id} season={season} />
      ))}
    </div>
  );
};

export default HistoryPageContent;
