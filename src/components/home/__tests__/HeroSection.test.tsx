import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import HeroSection from '../HeroSection';

const mockAuth = vi.hoisted(() => vi.fn());
const mockMembership = vi.hoisted(() => vi.fn());
const mockPlayoffSeason = vi.hoisted(() => vi.fn());
const mockActiveSeason = vi.hoisted(() => vi.fn());
const mockMyNextMatch = vi.hoisted(() => vi.fn());
const mockSeasonStart = vi.hoisted(() => vi.fn());

vi.mock('@/contexts/auth-context', () => ({ useAuth: () => mockAuth() }));
vi.mock('@/hooks/useTeamMembership', () => ({ useTeamMembership: () => mockMembership() }));
vi.mock('@/hooks/useSeasons', () => ({
  usePlayoffActiveSeason: () => mockPlayoffSeason(),
  useActiveSeason: () => mockActiveSeason(),
}));
vi.mock('@/utils/nextSeason', () => ({ upcomingSeasonStart: () => mockSeasonStart() }));
vi.mock('@/hooks/useMyNextMatch', () => ({ useMyNextMatch: () => mockMyNextMatch() }));

const SESSION_KEY = 'sb-wcitdamvochthvxvtxyb-auth-token';
const member = {
  team_id: 'team-7',
  is_approved: true,
  team: { id: 'team-7', name: "Cuzzo's Clinic" },
};
const loaded = <T,>(data: T) => ({ data, isPending: false, isError: false });
const pending = { data: undefined, isPending: true, isError: false };

const setVisitor = () => {
  mockAuth.mockReturnValue({ user: null, authInitialized: true });
  mockMembership.mockReturnValue({ activeMembership: null, isFetching: false });
};
const setMember = () => {
  mockAuth.mockReturnValue({ user: { id: 'u1' }, authInitialized: true });
  mockMembership.mockReturnValue({ activeMembership: member, isFetching: false });
};

beforeEach(() => {
  setVisitor();
  mockSeasonStart.mockReturnValue(null);
  mockPlayoffSeason.mockReturnValue(loaded(null));
  mockActiveSeason.mockReturnValue(loaded({ id: 's1', name: 'Fall 2026' }));
  mockMyNextMatch.mockReturnValue({ matches: [{ weekNumber: 8 }], isPreviousMatches: false });
});

afterEach(() => {
  localStorage.clear();
});

const renderHero = () =>
  render(
    <MemoryRouter>
      <HeroSection />
    </MemoryRouter>
  );

/** Which top block is on screen: the poster, the masthead or its placeholder. */
const heroKind = (container: HTMLElement) =>
  container.querySelector('[data-hero]')?.getAttribute('data-hero') ?? 'poster';

describe('Home join buttons', () => {
  it('links to Join on phone and desktop without removing current links', () => {
    render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    const links = screen.getAllByRole('link', { name: 'Join the League' });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('href', '/join');
    expect(screen.getByRole('link', { name: 'View Standings' })).toHaveAttribute('href', '/stats');
    expect(screen.getByRole('link', { name: 'See Schedule' })).toHaveAttribute('href', '/schedule');
    expect(screen.queryByText(/^Starts/)).not.toBeInTheDocument();
  });

  it('says when the next season starts, in both Join bars, while the day is known', () => {
    mockSeasonStart.mockReturnValue('2027-01-07');
    renderHero();

    expect(screen.getAllByText('Starts Jan 7')).toHaveLength(2);
    const links = screen.getAllByRole('link', { name: 'Join the League, starts January 7' });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('href', '/join');
    // The bars keep their height, and the other two say nothing about a start.
    expect(links[0]).toHaveClass('h-14');
    expect(links[1]).toHaveClass('h-16');
    expect(screen.getByRole('link', { name: 'View Standings' })).toBeInTheDocument();
  });
});

describe('Paper hero', () => {
  // jsdom does no layout, so this pins the class. The navbar above already pads
  // the notch, so the phone hero must not add the safe-area inset again.
  it('puts the phone hero first and adds no inline safe-area padding', () => {
    render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    // The phone hero comes first; md:hidden proves it is not the desktop hero.
    const hero = screen
      .getAllByRole('img', { name: '717REC cornhole league logo' })[0]
      .closest('section');
    expect(hero).toHaveClass('md:hidden', 'paper-ink');
    expect(hero).not.toHaveAttribute('style');
  });

  it('keeps one real h1 plus a level-1 heading on the phone, with no gradient', () => {
    const { container } = render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(2);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    for (const heading of headings) {
      expect(heading).toHaveTextContent("717Rec — Lancaster's Premier Cornhole League");
    }
    expect(container.querySelector('[class*="bg-gradient"], [class*="bg-linear"]')).toBeNull();
  });

  it('frames the logo with hidden crop marks on phone and desktop', () => {
    const { container } = render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    const marks = container.querySelectorAll('.paper-crop');
    expect(marks).toHaveLength(2);
    const [phone, desktop] = marks;
    expect(phone.closest('section')).toHaveClass('md:hidden');
    expect(desktop.closest('section')).toHaveClass('hidden', 'md:block');
    for (const mark of marks) {
      expect(mark.closest('[aria-hidden="true"]')).not.toBeNull();
      expect(mark.children).toHaveLength(4);
      // The marks sit in the same frame as the logo they surround.
      expect(mark.closest('div.relative')?.querySelector('img')).not.toBeNull();
    }
  });

  // Doug, 2026-12-14: the tagline stays italic and has no full stop.
  it('shows the italic tagline with no full stop on phone and desktop', () => {
    render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    const taglines = screen.getAllByText('Where Bags Fly and Beers Flow');
    expect(taglines).toHaveLength(2);
    for (const tagline of taglines) expect(tagline).toHaveClass('italic');
  });
});

describe('Poster credits strip', () => {
  // Doug, 2026-12-15: every league night is at Marion Court. No founding year
  // is known, so the strip states none ("Est. 717" is gone).
  it('names the league, the venue and the town on phone and desktop', () => {
    renderHero();

    for (const cell of ['Cornhole league', 'Marion Court', 'Lancaster, PA']) {
      expect(screen.getAllByText(cell)).toHaveLength(2);
    }
    expect(screen.queryByText(/Est\./)).toBeNull();
    expect(screen.queryByText('Central PA')).toBeNull();
  });

  // The printed cells are hidden from screen readers (read one by one they
  // make no sentence), so one visually hidden sentence says the same thing.
  it('gives screen readers the strip as one sentence, with no founding year', () => {
    renderHero();

    const sentences = screen.getAllByText('Cornhole league at Marion Court, Lancaster, PA.');
    expect(sentences).toHaveLength(2);
    for (const sentence of sentences) {
      expect(sentence).toHaveClass('sr-only');
      expect(sentence.closest('[aria-hidden]')).toBeNull();
    }
    expect(screen.getAllByText('Marion Court')[0].closest('[aria-hidden]')).not.toBeNull();
  });

  // The stamp still says it; the strip no longer does.
  it('keeps the Thursday nights stamp and drops it from the strip', () => {
    renderHero();

    expect(screen.getAllByText(/Thursday/)).toHaveLength(2);
    expect(screen.queryByText('Thursday nights')).toBeNull();
  });
});

describe('Paper quick links', () => {
  // The phone bottom nav already links Standings, Schedule and Teams, and the
  // League History bar shows on phones, so the 2x2 grid is gone.
  it('does not render the phone quick links grid', () => {
    render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    expect(screen.queryByRole('navigation', { name: 'Quick links' })).toBeNull();
  });
});

describe('Poster or member masthead', () => {
  it('shows the poster to a signed-out visitor', () => {
    const { container } = renderHero();

    expect(heroKind(container)).toBe('poster');
    expect(screen.getAllByRole('link', { name: 'Join the League' })).toHaveLength(2);
  });

  it('shows the masthead to an approved team member', () => {
    setMember();
    const { container } = renderHero();

    expect(heroKind(container)).toBe('masthead');
    expect(screen.queryByRole('link', { name: 'Join the League' })).toBeNull();
    expect(screen.queryByText('Where Bags Fly and Beers Flow')).toBeNull();
    expect(screen.queryByText(/Thursday/)).toBeNull();
  });

  it('holds the space with a blank band while a signed-in membership loads', () => {
    mockAuth.mockReturnValue({ user: { id: 'u1' }, authInitialized: true });
    mockMembership.mockReturnValue({ activeMembership: null, isFetching: true });
    const { container } = renderHero();

    expect(heroKind(container)).toBe('placeholder');
    expect(container.querySelector('[data-hero]')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(screen.queryByText('Join the League')).toBeNull();
  });

  // The auth check is async. A saved session means a returning member is
  // likely, so the poster must not flash first.
  it('holds the space while auth checks a saved session', () => {
    localStorage.setItem(SESSION_KEY, '{}');
    mockAuth.mockReturnValue({ user: null, authInitialized: false });
    const { container } = renderHero();

    expect(heroKind(container)).toBe('placeholder');
  });

  it('shows the poster at once while auth checks and no session is saved', () => {
    mockAuth.mockReturnValue({ user: null, authInitialized: false });
    const { container } = renderHero();

    expect(heroKind(container)).toBe('poster');
  });

  // A half-finished Google sign-in leaves only the PKCE key.
  it('does not count a PKCE code verifier as a saved session', () => {
    localStorage.setItem(`${SESSION_KEY}-code-verifier`, '"x"');
    mockAuth.mockReturnValue({ user: null, authInitialized: false });
    const { container } = renderHero();

    expect(heroKind(container)).toBe('poster');
  });

  // The saved session was expired: auth answered "signed out".
  it('shows the poster once auth says signed out, even with a saved session', () => {
    localStorage.setItem(SESSION_KEY, '{}');
    const { container } = renderHero();

    expect(heroKind(container)).toBe('poster');
  });

  it('shows the poster to a signed-in user whose request is still pending', () => {
    mockAuth.mockReturnValue({ user: { id: 'u1' }, authInitialized: true });
    mockMembership.mockReturnValue({
      activeMembership: { ...member, is_approved: false },
      isFetching: false,
    });
    const { container } = renderHero();

    expect(heroKind(container)).toBe('poster');
  });

  // A failed or empty membership read leaves activeMembership null.
  it('shows the poster to a signed-in user with no team, or when the read failed', () => {
    mockAuth.mockReturnValue({ user: { id: 'u1' }, authInitialized: true });
    mockMembership.mockReturnValue({ activeMembership: null, isFetching: false });
    const { container } = renderHero();

    expect(heroKind(container)).toBe('poster');
  });
});

describe('Member masthead', () => {
  beforeEach(setMember);

  // The strip is printed twice (phone and desktop) and is decorative.
  const stripCell = (text: string) => screen.getAllByText(text);

  it('says Playoffs while a playoff season is on', () => {
    mockPlayoffSeason.mockReturnValue(loaded({ id: 's1', name: 'Fall 2026' }));
    renderHero();

    expect(stripCell('Playoffs')).toHaveLength(2);
    expect(screen.queryByText(/Week/)).toBeNull();
  });

  it("names the season and the week of the member's next night", () => {
    renderHero();

    expect(stripCell('Fall 2026 · Week 8')).toHaveLength(2);
    expect(stripCell('Marion Court')).toHaveLength(2);
  });

  it('names the season with no week on the last-night fallback', () => {
    mockMyNextMatch.mockReturnValue({ matches: [{ weekNumber: 8 }], isPreviousMatches: true });
    renderHero();

    expect(stripCell('Fall 2026')).toHaveLength(2);
    expect(screen.queryByText(/Week/)).toBeNull();
  });

  it('names the season with no week when the member has no match', () => {
    mockMyNextMatch.mockReturnValue({ matches: [], isPreviousMatches: false });
    renderHero();

    expect(stripCell('Fall 2026')).toHaveLength(2);
  });

  it('says Off-season with no active season', () => {
    mockActiveSeason.mockReturnValue(loaded(null));
    renderHero();

    expect(stripCell('Off-season')).toHaveLength(2);
  });

  it('leaves the cell blank, not "Off-season", while the seasons load', () => {
    mockActiveSeason.mockReturnValue(pending);
    renderHero();

    expect(screen.queryByText('Off-season')).toBeNull();
    expect(stripCell('Marion Court')).toHaveLength(2);
    expect(stripCell('At Marion Court.')[0]).toHaveClass('sr-only');
  });

  // The strip is hidden from screen readers; one hidden sentence says it.
  it('gives screen readers the season and venue as one sentence', () => {
    const { unmount } = renderHero();
    const sentence = stripCell('Fall 2026, Week 8, at Marion Court.');
    expect(sentence).toHaveLength(2);
    expect(sentence[0]).toHaveClass('sr-only');
    expect(sentence[0].closest('[aria-hidden]')).toBeNull();
    unmount();

    mockActiveSeason.mockReturnValue(loaded(null));
    renderHero();
    expect(stripCell('Off-season, at Marion Court.')).toHaveLength(2);
  });

  it('says Playoffs in the hidden sentence too', () => {
    mockPlayoffSeason.mockReturnValue(loaded({ id: 's1', name: 'Fall 2026' }));
    renderHero();

    expect(stripCell('Playoffs, at Marion Court.')).toHaveLength(2);
  });

  it('links standings and schedule on desktop; the title links the team', () => {
    renderHero();

    expect(screen.getByRole('link', { name: 'View standings' })).toHaveAttribute('href', '/stats');
    expect(screen.getByRole('link', { name: 'See schedule' })).toHaveAttribute('href', '/schedule');
    // The bar has two cells: the team cell is gone, the title is that link.
    const bar = screen.getByRole('link', { name: 'View standings' }).parentElement;
    expect(bar?.querySelectorAll('a')).toHaveLength(2);
    // Two bar links plus the title link on phone and on desktop.
    expect(screen.getAllByRole('link')).toHaveLength(4);
  });

  it("makes the member's team the title: one link to its page, on phone and desktop", () => {
    const { container } = renderHero();

    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(2);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    for (const heading of headings) {
      expect(heading).toHaveAccessibleName("Cuzzo's Clinic, your team");
      const links = heading.querySelectorAll('a');
      expect(links).toHaveLength(1);
      expect(links[0]).toHaveAttribute('href', '/teams/cuzzos-clinic');
    }
    expect(screen.getAllByRole('link', { name: "Cuzzo's Clinic, your team" })).toHaveLength(2);
    // The league's name stays in the top nav, not in the masthead.
    expect(screen.queryByText('717Rec')).toBeNull();
  });

  it('says "your team" to screen readers only', () => {
    renderHero();

    // A label, not an sr-only span: Chrome put a space before the comma.
    const links = screen.getAllByRole('link', { name: "Cuzzo's Clinic, your team" });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).not.toHaveTextContent('your team');
    expect(screen.queryByText(/your team/)).toBeNull();
  });

  it('draws the team logo as a hidden 64px square from a small copy, not rushed', () => {
    const logoUrl = 'https://abc.supabase.co/storage/v1/object/public/teams/t7.webp';
    mockMembership.mockReturnValue({
      activeMembership: { ...member, team: { ...member.team, imageUrl: logoUrl } },
      isFetching: false,
    });
    const { container } = renderHero();

    const images = container.querySelectorAll('[data-hero] img');
    expect(images).toHaveLength(2);
    for (const img of images) {
      expect(img.getAttribute('src')).toContain('/render/image/');
      expect(img.getAttribute('src')).toContain('width=128');
      expect(img).toHaveAttribute('width', '64');
      expect(img).not.toHaveAttribute('fetchpriority');
      expect(img.closest('[aria-hidden="true"]')).not.toBeNull();
      expect(img).not.toHaveClass('rounded-full');
    }
  });

  it("shows the team's initials in the square when it has no logo", () => {
    const { container } = renderHero();

    // Cuzzo's Clinic: the first letter of each word.
    const initials = screen.getAllByText('CC');
    expect(initials).toHaveLength(2);
    for (const mark of initials) {
      expect(mark.closest('.size-16')).not.toBeNull();
      expect(mark.closest('[aria-hidden="true"]')).not.toBeNull();
    }
    expect(container.querySelector('[data-hero] img')).toBeNull();
  });

  // jsdom does no layout, so this pins the classes.
  it('prints a long name whole, in a box at least two lines tall', () => {
    const long = 'The Extremely Long Named Cornhole Collective of Lancaster County';
    mockMembership.mockReturnValue({
      activeMembership: { ...member, team: { ...member.team, name: long } },
      isFetching: false,
    });
    renderHero();

    const names = screen.getAllByText(long);
    expect(names).toHaveLength(2);
    for (const name of names) {
      expect(name.className).not.toMatch(/line-clamp|truncate/);
      expect(name.parentElement).toHaveClass('paper-display', 'min-h-[1.8em]');
      // A name that does not fit beside the logo goes under it.
      expect(name.parentElement?.parentElement).toHaveClass('flex-wrap');
    }
  });

  // The name box is two lines tall in every state, so the band does not jump
  // when the name arrives.
  it('keeps the same logo square and two-line name box in the placeholder, empty', () => {
    const boxes = (container: HTMLElement) =>
      [...container.querySelectorAll<HTMLElement>('.paper-display')].map((box) => ({
        className: box.className,
        fontSize: box.style.fontSize,
        lineHeight: box.style.lineHeight,
      }));
    const loadedView = renderHero();
    const loadedBoxes = boxes(loadedView.container);
    expect(loadedBoxes).toHaveLength(2);
    loadedView.unmount();

    mockMembership.mockReturnValue({ activeMembership: null, isFetching: true });
    const { container } = renderHero();

    expect(heroKind(container)).toBe('placeholder');
    expect(boxes(container)).toEqual(loadedBoxes);
    expect(container.querySelectorAll('.size-16')).toHaveLength(2);
    expect(container).not.toHaveTextContent("Cuzzo's Clinic");
    expect(container.querySelector('a[href^="/teams/"]')).toBeNull();
  });

  // Signing out and in as someone else: the new account's membership loads
  // under its own key, so the old team must not show meanwhile.
  it("never shows the previous account's team while the next one loads", () => {
    const { container, rerender } = renderHero();
    expect(screen.getAllByText("Cuzzo's Clinic")).toHaveLength(2);

    mockAuth.mockReturnValue({ user: { id: 'u2' }, authInitialized: true });
    mockMembership.mockReturnValue({ activeMembership: null, isFetching: true });
    rerender(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );

    expect(heroKind(container)).toBe('placeholder');
    expect(container).not.toHaveTextContent("Cuzzo's Clinic");
  });

  // No made-up "My team" title: the blank band stays.
  it('keeps the blank band when the team name is missing', () => {
    mockMembership.mockReturnValue({
      activeMembership: { ...member, team: undefined },
      isFetching: false,
    });
    const { container } = renderHero();

    expect(heroKind(container)).toBe('placeholder');
    expect(container).not.toHaveTextContent('My team');
  });

  // jsdom does no layout, so this pins the classes: same navy print block
  // and the same bleed as the poster.
  it('prints on the same navy block as the poster', () => {
    const { container } = renderHero();

    const [phone, desktop] = container.querySelectorAll('section');
    expect(phone).toHaveClass('md:hidden', 'paper-ink', 'bg-paper-navy', '-mx-1');
    expect(desktop).toHaveClass('hidden', 'md:block', 'paper-ink', 'bg-paper-navy', '-mx-1');
    expect(container.querySelectorAll('.paper-crop')).toHaveLength(2);
  });

  // Below 360px "Summer 1 2026 · Week 10" wraps to two lines. Every state keeps
  // the strip two lines tall there, so the band does not jump when the name
  // arrives. The poster shares the strip and must not change.
  it('keeps the strip two lines tall below 360px in every state, and not on the poster', () => {
    const TWO_LINES = 'max-[360px]:min-h-[41px]';
    const firstCell = (container: HTMLElement) =>
      container.querySelector('section .paper-mono') as HTMLElement;

    const loadedView = renderHero();
    expect(firstCell(loadedView.container)).toHaveTextContent('Fall 2026 · Week 8');
    expect(firstCell(loadedView.container)).toHaveClass(TWO_LINES);
    loadedView.unmount();

    mockActiveSeason.mockReturnValue(pending);
    const blankView = renderHero();
    expect(firstCell(blankView.container)).toHaveClass(TWO_LINES);
    blankView.unmount();

    mockMembership.mockReturnValue({ activeMembership: null, isFetching: true });
    const placeholderView = renderHero();
    expect(heroKind(placeholderView.container)).toBe('placeholder');
    expect(firstCell(placeholderView.container)).toHaveClass(TWO_LINES);
    placeholderView.unmount();

    setVisitor();
    const posterView = renderHero();
    expect(heroKind(posterView.container)).toBe('poster');
    expect(firstCell(posterView.container)).toHaveTextContent('Cornhole league');
    expect(firstCell(posterView.container)).not.toHaveClass(TWO_LINES);
  });
});
