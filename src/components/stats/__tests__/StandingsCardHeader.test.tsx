import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Collapsible } from '@/components/ui/collapsible';

import { StandingsCardHeader } from '../StandingsCardHeader';

// The toggle has its own tests; this test is about the title.
vi.mock('../ViewToggle', () => ({ default: () => <div>view toggle</div> }));

const renderHeader = (isMobile: boolean) =>
  render(
    <Collapsible open>
      <StandingsCardHeader isMobile={isMobile} isOpen view="division" onViewChange={vi.fn()} />
    </Collapsible>
  );

describe('StandingsCardHeader', () => {
  // On a desktop the page's "Standings" heading sits right above the card, so
  // the title is hidden; screen readers still get it as the h2 above the
  // division names (h3).
  it('hides the "Current Standings" title on a desktop, keeping the explainer and the line', () => {
    renderHeader(false);

    const heading = screen.getByRole('heading', { level: 2, name: 'Current Standings' });
    expect(heading).toHaveClass('sr-only');
    expect(screen.getByRole('button', { name: 'What is Power Score?' })).toBeInTheDocument();
    expect(screen.getByText(/Based on opponent-weighted win percentage/)).toBeInTheDocument();
  });

  // Without the title, the "i" button must not sit alone on a line above the description.
  it('puts the explainer button on the same row as the description, after it, on a desktop', () => {
    renderHeader(false);

    const description = screen.getByText(/Based on opponent-weighted win percentage/);
    const infoButton = screen.getByRole('button', { name: 'What is Power Score?' });

    expect(infoButton.parentElement).toBe(description.parentElement);
    expect(infoButton.parentElement).toHaveClass('flex', 'items-center');
    expect(
      description.compareDocumentPosition(infoButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  // On a phone the page heading is visually hidden, so the card names itself.
  it('keeps the "Current Standings" title on a phone', () => {
    renderHeader(true);

    const heading = screen.getByRole('heading', { level: 2, name: 'Current Standings' });
    expect(heading).not.toHaveClass('sr-only');
    expect(screen.getByRole('button', { name: 'What is Power Score?' })).toBeInTheDocument();
  });
});
