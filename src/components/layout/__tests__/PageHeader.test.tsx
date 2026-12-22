import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/useMobile', () => ({
  useIsMobile: () => false,
}));

import PageHeader from '../PageHeader';

describe('PageHeader', () => {
  it('leaves the title out of focus by default', () => {
    render(<PageHeader title="Standings" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Standings' })).not.toHaveAttribute(
      'tabindex'
    );
  });

  // Standings moves focus to its title after a retry brings the data back.
  it('hands the title to a page that moves focus to it', () => {
    const headingRef = React.createRef<HTMLHeadingElement>();
    render(<PageHeader title="Standings" headingRef={headingRef} />);

    const heading = screen.getByRole('heading', { level: 1, name: 'Standings' });
    expect(headingRef.current).toBe(heading);
    expect(heading).toHaveAttribute('tabindex', '-1');
    heading.focus();
    expect(heading).toHaveFocus();
  });
});
