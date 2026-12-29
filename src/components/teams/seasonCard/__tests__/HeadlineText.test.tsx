import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HeadlineText from '../HeadlineText';

describe('HeadlineText', () => {
  it('gives each sentence a block of its own, and reads as one headline', () => {
    const { container } = render(
      <HeadlineText>They both swept us. We beat both for the title.</HeadlineText>
    );
    expect(container).toHaveTextContent('They both swept us. We beat both for the title.');
    expect([...container.querySelectorAll('span')].map((span) => span.textContent)).toEqual([
      'They both swept us.',
      'We beat both for the title.',
    ]);
  });

  it('leaves one sentence alone', () => {
    const { container } = render(<HeadlineText>First time against Toss D.Bag.</HeadlineText>);
    expect(container.innerHTML).toBe('First time against Toss D.Bag.');
  });
});
