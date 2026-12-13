import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { EmptyState } from '../empty-state';
import { InlineEmptyState } from '../inline-empty-state';
import { Skeleton } from '../skeleton';

// The paper pages restyle these through hook classes (src/styles/paper.css).
describe('paper hook classes', () => {
  it('marks empty states as printed notes', () => {
    render(
      <>
        <EmptyState icon={Inbox} title="No matches" description="Nothing yet" />
        <InlineEmptyState icon={Inbox} message="No games" />
      </>
    );

    expect(screen.getByText('No matches').closest('.paper-note')).toBeInTheDocument();
    expect(screen.getByText('No games').closest('.paper-note')).toBeInTheDocument();
  });

  // Paper hides the whole picture block, margin and all, so no gap is left
  // above the title.
  it("wraps the full empty state's picture in one hook paper can hide", () => {
    const { container } = render(
      <EmptyState icon={Inbox} title="No matches" description="Nothing yet" />
    );

    const art = container.querySelector('.paper-note-art');
    expect(art).not.toBeNull();
    expect(art).toHaveClass('mb-6');
    expect(art?.querySelector('.paper-note-icon svg')).not.toBeNull();
    // The title is not inside the hidden block.
    expect(art).not.toContainElement(screen.getByRole('heading', { name: 'No matches' }));
  });

  it('marks skeletons so they print as dotted lines', () => {
    render(<Skeleton data-testid="skel" />);

    expect(screen.getByTestId('skel')).toHaveClass('paper-skel');
  });
});

// One empty-state style on paper: no frame, no picture, a plain Inter title.
describe('paper.css empty-state note', () => {
  const paperCss = readFileSync(resolve(__dirname, '../../../styles/paper.css'), 'utf8');

  it('hides only the note picture hooks, never every icon in a note', () => {
    expect(paperCss).toContain(
      '.paper-ground .paper-note :is(.paper-note-icon, .paper-note-glyph, .paper-note-art) {\n  display: none;'
    );
    // The Join page's info icon sits in a note and must stay.
    expect(paperCss).not.toMatch(/\.paper-note\s+svg\s*\{/);
  });

  it('draws no frame round a note and keeps the frame of a card that holds one', () => {
    expect(paperCss).not.toMatch(/\.paper-note[^{]*\{[^}]*dashed/);
    expect(paperCss).not.toContain('.paper-note:only-child');
  });

  // The sign-in prompt brings a grey box for the pages off paper.
  it('drops the fill and frame of a bare note on paper', () => {
    expect(paperCss).toContain(
      '.paper-ground .paper-note.paper-note-bare {\n  border-width: 0;\n  background-color: transparent;\n}'
    );
  });

  it('sets the note title in Inter, normal case, with no tracking', () => {
    const start = paperCss.indexOf('.paper-ground .paper-note :is(h1, h2, h3),');
    const rule = paperCss.slice(start, paperCss.indexOf('}', start));
    expect(rule).toContain('font-family: var(--font-inter);');
    expect(rule).toContain('font-weight: 600;');
    expect(rule).toContain('text-transform: none;');
    expect(rule).toContain('letter-spacing: normal;');
  });
});
