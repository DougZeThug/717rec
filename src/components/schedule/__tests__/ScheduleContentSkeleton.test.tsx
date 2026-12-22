import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TabsList, TabsTrigger } from '@/components/ui/tabs';

import ScheduleContentSkeleton from '../ScheduleContentSkeleton';

const TOOLBAR = (
  <TabsList>
    <TabsTrigger value="timeslots">Timeslots</TabsTrigger>
    <TabsTrigger value="completed">Completed</TabsTrigger>
  </TabsList>
);

describe('ScheduleContentSkeleton', () => {
  // The page hands both views the same tab row, so nothing jumps between them.
  // useScheduleTabs starts on 'timeslots' for a first visit, and stays there
  // until the data loads.
  it.each(['timeslots', 'completed'])('marks the %s tab as selected while loading', (activeTab) => {
    render(<ScheduleContentSkeleton activeTab={activeTab} toolbar={TOOLBAR} />);

    expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleName(
      new RegExp(activeTab, 'i')
    );
  });
});
