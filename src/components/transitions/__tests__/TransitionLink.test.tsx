import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { interactive } from '@/styles/design-system';

import { TransitionLink } from '../TransitionLink';

describe('TransitionLink', () => {
  it.each([
    [undefined, interactive.link.default],
    ['default', interactive.link.default],
    ['subtle', interactive.link.subtle],
    ['underline', interactive.link.underline],
  ] as const)('styles the %s variant', (variant, expected) => {
    render(
      <MemoryRouter>
        <TransitionLink to="/teams" variant={variant}>
          Teams
        </TransitionLink>
      </MemoryRouter>
    );

    const link = screen.getByRole('link', { name: 'Teams' });
    for (const className of expected.split(' ')) {
      expect(link).toHaveClass(className);
    }
  });
});
