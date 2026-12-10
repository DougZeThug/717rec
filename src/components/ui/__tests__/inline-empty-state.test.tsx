import { render, screen } from '@testing-library/react';
import { History } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { InlineEmptyState } from '../inline-empty-state';

describe('InlineEmptyState', () => {
  it('shows the message and the description', () => {
    render(<InlineEmptyState icon={History} message="No Match History" description="Later" />);
    expect(screen.getByText('No Match History')).toBeInTheDocument();
    expect(screen.getByText('Later')).toBeInTheDocument();
  });

  it('leaves the description out when there is none', () => {
    const { container } = render(<InlineEmptyState icon={History} message="Nothing" />);
    expect(container.querySelector('.paper-note-text')).toBeNull();
  });

  it('carries the printed-note hooks for the paper pages', () => {
    const { container } = render(<InlineEmptyState icon={History} message="Nothing" />);
    expect(container.firstChild).toHaveClass('paper-note');
    expect(container.querySelector('.paper-note-icon')).not.toBeNull();
    expect(screen.getByText('Nothing')).toHaveClass('paper-note-title');
  });
});
