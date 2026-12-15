import { render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockTheme, mockIsMobile } = vi.hoisted(() => ({
  mockTheme: vi.fn(),
  mockIsMobile: vi.fn(),
}));

vi.mock('@/hooks/useThemeConsistency', () => ({ useThemeConsistency: () => mockTheme() }));
vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => mockIsMobile() }));

import PageLayout from '../PageLayout';

/** The text sits in the content wrapper, whose parent is the outer box. */
const shell = () => screen.getByText('page body').parentElement as HTMLElement;

describe('PageLayout', () => {
  beforeEach(() => {
    mockTheme.mockReturnValue({ isDark: false });
    mockIsMobile.mockReturnValue(false);
  });

  it('puts the page content in a plain wrapper', () => {
    render(<PageLayout>page body</PageLayout>);

    expect(screen.getByText('page body')).toBeInTheDocument();
  });

  it('uses the plain page background and a flat grey in light mode by default', () => {
    render(<PageLayout>page body</PageLayout>);

    expect(shell()).toHaveClass('bg-background', 'dark:bg-gray-900');
    expect(shell()).toHaveStyle({ background: '#f8f8f8' });
  });

  it('drops the flat grey in dark mode', () => {
    mockTheme.mockReturnValue({ isDark: true });
    render(<PageLayout>page body</PageLayout>);

    expect(shell().getAttribute('style') ?? '').not.toMatch(/f8f8f8/);
  });

  it('draws no background gradient when the page opts out', () => {
    render(<PageLayout withBackground={false}>page body</PageLayout>);

    expect(shell().className).not.toMatch(/bg-gradient|cornhole-bg/);
    expect(shell()).not.toHaveStyle({ background: '#f8f8f8' });
  });

  it('falls back to the cornhole background for the default variant', () => {
    render(<PageLayout gradientVariant="default">page body</PageLayout>);

    expect(shell()).toHaveClass('cornhole-bg');
  });

  it('paints the paper texture, with no flat grey or gradient, when the page asks for it', () => {
    render(<PageLayout paper>page body</PageLayout>);

    expect(shell()).toHaveClass('paper-ground');
    expect(shell().className).not.toMatch(/bg-gradient/);
    expect(shell().getAttribute('style') ?? '').not.toMatch(/f8f8f8/);
  });

  it('leaves the paper texture off when the page has no background', () => {
    render(
      <PageLayout paper withBackground={false}>
        page body
      </PageLayout>
    );

    expect(shell()).not.toHaveClass('paper-ground');
  });

  it('uses tighter padding on a phone', () => {
    mockIsMobile.mockReturnValue(true);
    render(<PageLayout>page body</PageLayout>);

    expect(shell()).toHaveClass('py-3');
  });
});
