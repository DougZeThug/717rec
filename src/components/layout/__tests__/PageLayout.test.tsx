import { render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockIsMobile } = vi.hoisted(() => ({
  mockIsMobile: vi.fn(),
}));

vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => mockIsMobile() }));

import PageLayout from '../PageLayout';

/** The text sits in the content wrapper, whose parent is the outer box. */
const shell = () => screen.getByText('page body').parentElement as HTMLElement;

describe('PageLayout', () => {
  beforeEach(() => {
    mockIsMobile.mockReturnValue(false);
  });

  it('puts the page content in a plain wrapper', () => {
    render(<PageLayout>page body</PageLayout>);

    expect(screen.getByText('page body')).toBeInTheDocument();
  });

  it('always paints the paper texture, with no flat grey or gradient', () => {
    render(<PageLayout>page body</PageLayout>);

    expect(shell()).toHaveClass('paper-ground');
    expect(shell().className).not.toMatch(/bg-gradient|cornhole-bg|bg-background/);
    expect(shell().getAttribute('style') ?? '').not.toMatch(/f8f8f8/);
  });

  it('adds the page class next to the paper ground', () => {
    render(<PageLayout className="paper-plain">page body</PageLayout>);

    expect(shell()).toHaveClass('paper-ground', 'paper-plain');
  });

  it('uses tighter padding on a phone', () => {
    mockIsMobile.mockReturnValue(true);
    render(<PageLayout>page body</PageLayout>);

    expect(shell()).toHaveClass('py-3');
  });

  it('uses roomier padding on a wide screen', () => {
    render(<PageLayout>page body</PageLayout>);

    expect(shell()).toHaveClass('py-5');
  });
});
