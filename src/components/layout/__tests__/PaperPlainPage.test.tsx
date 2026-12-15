import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/layout/PageLayout', () => ({
  default: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="layout" className={className}>
      {children}
    </div>
  ),
}));

import PaperPlainPage from '../PaperPlainPage';

describe('PaperPlainPage', () => {
  it('wraps the page in a paper-plain PageLayout', () => {
    render(<PaperPlainPage>page body</PaperPlainPage>);

    const layout = screen.getByTestId('layout');
    expect(layout).toHaveClass('paper-plain');
    expect(layout).toHaveTextContent('page body');
  });
});
