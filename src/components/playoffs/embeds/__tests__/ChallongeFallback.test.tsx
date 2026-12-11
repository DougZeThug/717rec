import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const hookMocks = vi.hoisted(() => ({
  config: {
    data: {
      id: 'cfg-1',
      enabled: true,
      header_title: 'My Playoffs',
      header_subtitle: 'Live brackets here',
    } as { id: string; enabled: boolean; header_title: string; header_subtitle: string } | null,
  },
  brackets: {
    data: [
      { id: 'b-1', title: 'Competitive', slug: 'abc123', sort_order: 0 },
      { id: 'b-2', title: 'Recreational', slug: 'xyz789', sort_order: 1 },
    ] as Array<{ id: string; title: string; slug: string; sort_order: number }>,
  },
}));

vi.mock('@/hooks/useChallongeFallback', () => ({
  useChallongeFallbackConfig: () => hookMocks.config,
  useChallongeFallbackBrackets: () => hookMocks.brackets,
}));

import { ChallongeFallback } from '../ChallongeFallback';

describe('ChallongeFallback', () => {
  beforeEach(() => {
    hookMocks.config.data = {
      id: 'cfg-1',
      enabled: true,
      header_title: 'My Playoffs',
      header_subtitle: 'Live brackets here',
    };
    hookMocks.brackets.data = [
      { id: 'b-1', title: 'Competitive', slug: 'abc123', sort_order: 0 },
      { id: 'b-2', title: 'Recreational', slug: 'xyz789', sort_order: 1 },
    ];
  });

  it('renders nothing when there are no brackets', () => {
    hookMocks.brackets.data = [];
    const { container } = render(<ChallongeFallback />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders header title, subtitle, and one row per bracket', () => {
    render(<ChallongeFallback />);
    expect(screen.getByRole('heading', { name: 'My Playoffs' })).toBeInTheDocument();
    expect(screen.getByText('Live brackets here')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Competitive' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recreational' })).toBeInTheDocument();
  });

  it('toggles the expand-all button label', async () => {
    const user = userEvent.setup();
    render(<ChallongeFallback />);
    const button = screen.getByRole('button', { name: /expand all/i });
    await user.click(button);
    expect(screen.getByRole('button', { name: /collapse all/i })).toBeInTheDocument();
  });

  it('shows the iframe for a bracket when clicked', async () => {
    const user = userEvent.setup();
    render(<ChallongeFallback />);
    await user.click(screen.getByRole('heading', { name: 'Competitive' }));
    const iframe = screen.getByTitle('Competitive Bracket') as HTMLIFrameElement;
    expect(iframe.src).toContain('challonge.com/abc123/module');
  });

  const iframes = () => screen.queryAllByTitle(/ Bracket$/);

  it('opens every bracket on Expand All and closes them on Collapse All', async () => {
    const user = userEvent.setup();
    render(<ChallongeFallback />);
    expect(iframes()).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: /expand all/i }));
    expect(iframes()).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: /collapse all/i }));
    expect(iframes()).toHaveLength(0);
  });

  it('keeps a bracket closed by hand until the next Expand All', async () => {
    const user = userEvent.setup();
    render(<ChallongeFallback />);

    await user.click(screen.getByRole('button', { name: /expand all/i }));
    await user.click(screen.getByRole('heading', { name: 'Competitive' }));
    expect(screen.queryByTitle('Competitive Bracket')).not.toBeInTheDocument();
    expect(screen.getByTitle('Recreational Bracket')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /collapse all/i }));
    await user.click(screen.getByRole('button', { name: /expand all/i }));
    expect(iframes()).toHaveLength(2);
  });

  it('opens a bracket that appears while Expand All is on', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ChallongeFallback />);
    await user.click(screen.getByRole('button', { name: /expand all/i }));

    hookMocks.brackets.data = [
      ...hookMocks.brackets.data,
      { id: 'b-3', title: 'Intermediate', slug: 'mid456', sort_order: 2 },
    ];
    rerender(<ChallongeFallback />);

    expect(screen.getByTitle('Intermediate Bracket')).toBeInTheDocument();
    expect(iframes()).toHaveLength(3);
  });
});
