import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { DivisionTag } from '../DivisionTag';
import { SectionDivisionContext } from '../sectionDivision';

const renderUnder = (section: string | null, division: string | null) =>
  render(
    <SectionDivisionContext.Provider value={section}>
      <DivisionTag division={division} className="text-xs" />
    </SectionDivisionContext.Provider>
  );

describe('DivisionTag', () => {
  it('prints the division when no heading names one (All Teams)', () => {
    renderUnder(null, 'Competitive');

    expect(screen.getByText('Competitive')).toHaveClass('paper-tag');
  });

  it('leaves the tag to a screen reader under a heading that says the same', () => {
    renderUnder('Competitive', 'Competitive');

    expect(screen.getByText('Competitive')).toHaveClass('sr-only');
    expect(screen.getByText('Competitive')).not.toHaveClass('paper-tag');
  });

  it.each([
    ['Competitive', 'Competitive Low'],
    ['Competitive Low', 'Competitive'],
    ['Intermediate', 'Intermediate High'],
  ])('keeps the tag when the heading says %s and the team is in %s', (section, division) => {
    renderUnder(section, division);

    expect(screen.getByText(division)).toHaveClass('paper-tag');
  });

  it('prints nothing for a team with no division', () => {
    const { container } = renderUnder('Competitive', null);

    expect(container).toBeEmptyDOMElement();
  });
});
