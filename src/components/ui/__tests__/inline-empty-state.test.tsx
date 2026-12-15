import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { InlineEmptyState } from '../inline-empty-state';

describe('InlineEmptyState', () => {
  it('shows the message and the description', () => {
    render(<InlineEmptyState message="No Match History" description="Later" />);
    expect(screen.getByText('No Match History')).toBeInTheDocument();
    expect(screen.getByText('Later')).toBeInTheDocument();
  });

  it('leaves the description out when there is none', () => {
    const { container } = render(<InlineEmptyState message="Nothing" />);
    expect(container.querySelector('.paper-note-text')).toBeNull();
  });

  it('carries the printed-note hooks for the paper pages', () => {
    const { container } = render(<InlineEmptyState message="Nothing" />);
    expect(container.firstChild).toHaveClass('paper-note');
    // Every use is on paper, which shows no icon, so none is drawn.
    expect(container.querySelector('.paper-note-icon, svg')).toBeNull();
    expect(screen.getByText('Nothing')).toHaveClass('paper-note-title');
  });
});
