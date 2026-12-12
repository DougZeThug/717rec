import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Collapsible } from '@/components/ui/collapsible';

import { StandingsCardHeader } from '../StandingsCardHeader';

// The toggle reads the theme from the router; this test is about the title.
vi.mock('../ViewToggle', () => ({ default: () => <div>view toggle</div> }));

const renderHeader = (isMobile: boolean) =>
  render(
    <Collapsible open>
      <StandingsCardHeader
        theme={{ isWinterTheme: false, isLight: true }}
        isMobile={isMobile}
        isOpen
        view="division"
        onViewChange={vi.fn()}
      />
    </Collapsible>
  );

describe('StandingsCardHeader', () => {
  // On a desktop the page's "Standings" heading sits right above the card.
  it('drops the "Current Standings" title on a desktop, keeping the explainer and the line', () => {
    renderHeader(false);

    expect(screen.queryByText('Current Standings')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'What is Power Score?' })).toBeInTheDocument();
    expect(screen.getByText(/Based on opponent-weighted win percentage/)).toBeInTheDocument();
  });

  // On a phone the page heading is visually hidden, so the card names itself.
  it('keeps the "Current Standings" title on a phone', () => {
    renderHeader(true);

    expect(screen.getByText('Current Standings')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'What is Power Score?' })).toBeInTheDocument();
  });
});
