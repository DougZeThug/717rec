import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import CareerReviewNote from '../CareerReviewNote';

const breakdown = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/teams/seasonBreakdown', () => ({ useTeamSeasonBreakdown: breakdown }));

const season = (seasonName: string, isCorrected: boolean) => ({
  seasonName,
  correction: isCorrected ? { hasRecord: true, hasGames: true } : null,
});

describe('CareerReviewNote', () => {
  it('names the seasons whose new result the career figures count', () => {
    breakdown.mockReturnValue({
      advancedStats: { seasons: [season('Fall 2026', true), season('Summer 2026', false)] },
    });
    render(<CareerReviewNote teamId="t1" />);
    expect(
      screen.getByText(
        'A result changed after the season closed: Fall 2026. These career figures count the new result. The ones that it leaves open are under review.'
      )
    ).toBeInTheDocument();
  });

  it.each([
    ['no season was corrected', { seasons: [season('Fall 2026', false)] }],
    ['the check has no answer', undefined],
  ])('says nothing when %s', (_, advancedStats) => {
    breakdown.mockReturnValue({ advancedStats });
    const { container } = render(<CareerReviewNote teamId="t1" />);
    expect(container).toBeEmptyDOMElement();
  });
});
