import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { BadgeType, TeamBadgeEvent } from '@/types/badges';

import { PaperBadgeMark } from '../PaperBadge';

const badge = (
  badge_type: BadgeType,
  metadata: TeamBadgeEvent['metadata'] = {},
  id = 'badge-1'
): TeamBadgeEvent => ({
  id,
  team_id: 'team-1',
  badge_type,
  season_id: 'season-1',
  awarded_at: '2025-06-15T12:00:00Z',
  metadata,
  is_active: true,
  created_at: '2025-06-15T12:00:00Z',
});

const arcTexts = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('textPath')).map((el) => el.textContent);

describe('PaperBadgeMark seals', () => {
  it('prints the place on top and the division and season below', () => {
    const { container } = render(
      <PaperBadgeMark
        badge={badge('competitive_champion', {
          division: 'Competitive',
          season_name: 'Summer 2 2026',
        })}
        large
      />
    );
    expect(arcTexts(container)).toEqual(['CHAMPION', 'COMP · SUMMER 2 2026']);
    expect(container.querySelector('[data-paper-badge="seal"]')).not.toBeNull();
  });

  // The seal's text is the visible label of the team page's seal buttons.
  // With no space between the arcs it read "CHAMPIONCOMP · ...", and
  // Lighthouse flagged every button's name (label in name, WCAG 2.5.3).
  it('keeps a space between the two arcs, so the printed words stay apart', () => {
    const { container } = render(
      <PaperBadgeMark
        badge={badge('competitive_champion', { division: 'Competitive', season_name: 'Fall 2026' })}
        large
      />
    );
    expect(container.querySelector('svg')?.textContent).toBe('CHAMPION COMP · FALL 2026');
  });

  it('paints the champion orange, the runner-up navy and third place as an outline', () => {
    const disc = (type: BadgeType) =>
      render(<PaperBadgeMark badge={badge(type)} />).container.querySelector('circle');
    expect(disc('recreational_champion')).toHaveClass('fill-paper-orange');
    expect(disc('intermediate_runner_up')).toHaveClass('fill-paper-navy');
    // Third place is an outline with a solid page-colour backing.
    expect(disc('competitive_third_place')).toHaveClass(
      'fill-[#efe7d6]',
      'dark:fill-[#16182a]',
      'stroke-current'
    );
  });

  it('uses the badge type and award year when the metadata is empty', () => {
    const { container } = render(<PaperBadgeMark badge={badge('intermediate_runner_up')} large />);
    expect(arcTexts(container)).toEqual(['RUNNER-UP', 'INT · 2025']);
  });

  it('uses the badge type and award year when the badge has no metadata at all', () => {
    const { container } = render(
      <PaperBadgeMark badge={badge('competitive_champion', null)} large />
    );
    expect(arcTexts(container)).toEqual(['CHAMPION', 'COMP · 2025']);
  });

  it('reads the older division_name key and shortens it', () => {
    const { container } = render(
      <PaperBadgeMark
        badge={badge('intermediate_third_place', {
          division_name: 'Intermediate High',
          season_name: 'Fall 2025',
        })}
        large
      />
    );
    expect(arcTexts(container)).toEqual(['THIRD PLACE', 'INT HIGH · FALL 2025']);
  });

  it('reads the older season key', () => {
    const { container } = render(
      <PaperBadgeMark
        badge={badge('competitive_champion', { division: 'Competitive', season: 'Summer 1 2025' })}
        large
      />
    );
    expect(arcTexts(container)[1]).toBe('COMP · SUMMER 1 2025');
  });

  it('drops the division when the text is too long for the ring', () => {
    const { container } = render(
      <PaperBadgeMark
        badge={badge('recreational_champion', {
          division: 'Recreational',
          season_name: 'Summer League 2026',
        })}
        large
      />
    );
    expect(arcTexts(container)[1]).toBe('SUMMER LEAGUE 2026');
  });

  it('draws a small seal with no ring text in lists', () => {
    const { container } = render(<PaperBadgeMark badge={badge('competitive_champion')} />);
    expect(container.querySelector('[data-paper-badge="seal"]')).not.toBeNull();
    expect(container.querySelector('textPath')).toBeNull();
  });
});

describe('PaperBadgeMark word stamps', () => {
  it('prints the word for a large stamp', () => {
    const { container } = render(<PaperBadgeMark badge={badge('hot_streak')} large />);
    const stamp = container.querySelector('[data-paper-badge="word"]');
    expect(stamp).toHaveTextContent('Hot streak');
    expect(stamp).toHaveClass('border-[3px]');
  });

  it('draws a small square stamp with only an icon in lists', () => {
    const { container } = render(<PaperBadgeMark badge={badge('king_slayer')} />);
    const stamp = container.querySelector('[data-paper-badge="word"]');
    expect(stamp?.tagName.toLowerCase()).toBe('svg');
    const rects = stamp?.querySelectorAll('rect');
    expect(rects).toHaveLength(2);
    // A solid backing keeps it readable on a logo or a cream tile.
    expect(rects?.[0]).toHaveClass('fill-[#efe7d6]', 'dark:fill-[#16182a]');
  });

  it('falls back to a plain ink stamp for an unknown badge type', () => {
    const { container } = render(<PaperBadgeMark badge={badge('mystery' as BadgeType)} large />);
    expect(container.querySelector('[data-paper-badge="word"]')).toHaveTextContent('Badge');
  });

  it('tilts each badge by a fixed amount taken from its id', () => {
    const tilt = (id: string) =>
      (
        render(<PaperBadgeMark badge={badge('bully', {}, id)} />).container.querySelector(
          '[data-paper-badge]'
        ) as HTMLElement
      ).style.transform;
    // 'a' and 'b' land on different entries of the tilt list.
    expect(tilt('a')).toBe('rotate(3deg)');
    expect(tilt('b')).toBe('rotate(-2deg)');
    expect(tilt('a')).toBe(tilt('a'));
  });
});
