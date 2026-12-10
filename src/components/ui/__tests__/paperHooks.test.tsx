import { render, screen } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { EmptyState } from '../empty-state';
import { InlineEmptyState } from '../inline-empty-state';
import { Skeleton } from '../skeleton';

// The paper pages restyle these through hook classes (src/styles/paper.css).
describe('paper hook classes', () => {
  it('marks empty states as printed notes', () => {
    render(
      <>
        <EmptyState icon={Inbox} title="No matches" description="Nothing yet" />
        <InlineEmptyState icon={Inbox} message="No games" />
      </>
    );

    expect(screen.getByText('No matches').closest('.paper-note')).toBeInTheDocument();
    expect(screen.getByText('No games').closest('.paper-note')).toBeInTheDocument();
  });

  it('marks skeletons so they print as dotted lines', () => {
    render(<Skeleton data-testid="skel" />);

    expect(screen.getByTestId('skel')).toHaveClass('paper-skel');
  });
});
