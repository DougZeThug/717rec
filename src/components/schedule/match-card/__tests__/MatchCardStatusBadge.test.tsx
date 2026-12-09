import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MatchCardStatusBadge } from '../MatchCardStatusBadge';

describe('MatchCardStatusBadge paper hooks', () => {
  it('marks Final as a solid tag', () => {
    render(<MatchCardStatusBadge status="completed" isUpsetResult={false} />);
    expect(screen.getByText('Final')).toHaveClass('paper-tag', 'paper-tag-solid');
  });

  it('marks Postponed as a yellow alert tag', () => {
    render(<MatchCardStatusBadge status="postponed" isUpsetResult={false} />);
    const tag = screen.getByText(/postponed/i);
    expect(tag).toHaveClass('paper-tag', 'paper-tag-alert');
  });

  it('leaves Canceled as a plain outline tag', () => {
    render(<MatchCardStatusBadge status="canceled" isUpsetResult={false} />);
    const tag = screen.getByText(/cancel/i);
    expect(tag).toHaveClass('paper-tag');
    expect(tag).not.toHaveClass('paper-tag-solid');
    expect(tag).not.toHaveClass('paper-tag-alert');
  });

  it('shows nothing for a scheduled match', () => {
    const { container } = render(<MatchCardStatusBadge status="scheduled" isUpsetResult={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});
