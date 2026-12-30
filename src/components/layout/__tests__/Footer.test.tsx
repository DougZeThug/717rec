import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import Footer from '@/components/layout/Footer';

const renderFooter = () =>
  render(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>
  );

describe('Footer', () => {
  it('shows the logo, both ways to make contact, and the copyright', () => {
    renderFooter();

    expect(screen.getByAltText('717 Rec Logo')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'admin@717rec.com' })).toHaveAttribute(
      'href',
      'mailto:admin@717rec.com'
    );
    expect(screen.getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', '/contact');
    expect(screen.getByText(`© ${new Date().getFullYear()} 717REC`)).toBeInTheDocument();
    expect(screen.queryByText(/All rights reserved/)).toBeNull();
  });

  it('is a contentinfo landmark', () => {
    renderFooter();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });

  it('takes its colours from tokens', () => {
    renderFooter();

    // The point of L2: one class per role, no hand-written light/dark pair.
    const footer = screen.getByRole('contentinfo');
    expect(footer.className).toContain('bg-muted');
    expect(footer.className).toContain('border-border');
    expect(footer.className).not.toMatch(/\b(bg|border)-(gray|slate)-\d/);
    // Quiet paper small print, with the copyright line sized to fit a phone.
    expect(footer).toHaveClass('paper-footer');
    expect(screen.getByText(/^© \d{4} 717REC$/)).toHaveClass(
      'text-muted-foreground',
      'text-[0.7rem]'
    );
    // Both links share one style, with the token hover colour.
    for (const name of ['admin@717rec.com', 'Contact us']) {
      expect(screen.getByRole('link', { name })).toHaveClass('min-h-11', 'hover:text-foreground');
    }
  });

  it('separates the two contact links for a screen reader', () => {
    renderFooter();
    // The "·" between them is decoration, not content.
    expect(screen.getByText('·')).toHaveAttribute('aria-hidden', 'true');
  });

  // jsdom does no layout, so this pins the classes (e2e/large-text measures them).
  it('drops the dot where the two links stand under each other', () => {
    renderFooter();
    const dot = screen.getByText('·');

    expect(dot).toHaveClass('@max-[18.5rem]:hidden');
    expect(dot.parentElement).toHaveClass('@max-[18.5rem]:flex-col');
    expect(dot.closest('.\\@container')).not.toBeNull();
  });
});
