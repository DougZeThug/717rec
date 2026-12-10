import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

const { mockWinter } = vi.hoisted(() => ({ mockWinter: vi.fn() }));

vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalThemeBase: () => ({ isWinterTheme: mockWinter() }),
}));
vi.mock('@/components/layout/PageLayout', () => ({
  default: ({
    children,
    paper,
    className,
  }: {
    children: React.ReactNode;
    paper?: boolean;
    className?: string;
  }) => (
    <div data-testid="layout" data-paper={String(paper)} className={className}>
      {children}
    </div>
  ),
}));

import PaperPlainPage from '../PaperPlainPage';

describe('PaperPlainPage', () => {
  it('wraps the page in a paper-plain PageLayout outside winter', () => {
    mockWinter.mockReturnValue(false);
    render(<PaperPlainPage>page body</PaperPlainPage>);

    const layout = screen.getByTestId('layout');
    expect(layout).toHaveAttribute('data-paper', 'true');
    expect(layout).toHaveClass('paper-plain');
    expect(layout).toHaveTextContent('page body');
  });

  it('renders the page with no PageLayout in winter', () => {
    mockWinter.mockReturnValue(true);
    render(<PaperPlainPage>page body</PaperPlainPage>);

    expect(screen.queryByTestId('layout')).not.toBeInTheDocument();
    expect(screen.getByText('page body')).toBeInTheDocument();
  });
});
