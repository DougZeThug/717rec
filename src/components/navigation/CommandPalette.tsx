import { defaultFilter } from 'cmdk';
import {
  BarChart3,
  Calendar,
  Clock,
  GitCompareArrows,
  HelpCircle,
  Home,
  Lightbulb,
  LogIn,
  Mail,
  MessageSquare,
  Radio,
  Search,
  Trophy,
  Users,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { Button } from '@/components/ui/button';
import {
  CommandDialog,
  CommandDialogMenu,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { useAuth } from '@/contexts/auth-context';
import { useTeamsQuery } from '@/hooks/teams';
import { cn } from '@/lib/utils';
import type { Team } from '@/types';
import { toTeamSlug } from '@/utils/teamSlug';
import { confirmDiscardUnsavedWork } from '@/utils/unsavedChanges';

import { searchTeams } from './searchTeams';

interface CommandPaletteProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const quickActions = [
  { name: 'Go to Home', icon: Home, path: '/' },
  { name: 'View Standings', icon: BarChart3, path: '/stats' },
  { name: 'View Schedule', icon: Calendar, path: '/schedule' },
  { name: 'Browse Teams', icon: Users, path: '/teams' },
  { name: 'View Playoffs', icon: Trophy, path: '/playoffs' },
  { name: 'Live Blind Draw', icon: Radio, path: '/live' },
  { name: 'Season History', icon: Clock, path: '/history' },
  { name: 'Message Board', icon: MessageSquare, path: '/message-board' },
  // X-02: /compare was reachable only by typing the URL and /insights only from
  // a button on /stats. The palette is a primary way in, so they belong here.
  { name: 'Compare Teams', icon: GitCompareArrows, path: '/compare' },
  { name: 'League Insights', icon: Lightbulb, path: '/insights' },
  { name: 'Help', icon: HelpCircle, path: '/help' },
  { name: 'Contact', icon: Mail, path: '/contact' },
  { name: 'Join the League', icon: Users, path: '/join' },
];

/** For a guest only. */
const signIn = { name: 'Sign in', icon: LogIn, path: '/auth' };

/** The most teams on the list at one time. The search itself reads every team. */
const TEAMS_SHOWN = 10;

type TeamsQuery = ReturnType<typeof useTeamsQuery>;

/** What there is to say about the teams, or nothing. */
const noteOf = ({ data: teams, isError, isFetching, isPaused }: TeamsQuery, hasRows: boolean) => {
  if (teams?.length === 0) return 'No teams are listed yet.';
  if (teams) return hasRows ? '' : 'No team or page matches this text.';
  if (isError && !isFetching) return 'The teams did not load.';
  if (isPaused) return 'You are offline. The teams load when you are back online.';
  return 'Loading teams...';
};

const PageRows: React.FC<{ pages: typeof quickActions; onGo: (path: string) => void }> = ({
  pages,
  onGo,
}) => {
  if (pages.length === 0) return null;
  return (
    <CommandGroup heading="Quick Actions">
      {pages.map((page) => (
        <CommandItem
          key={page.path}
          value={page.path}
          onSelect={() => onGo(page.path)}
          className="cursor-pointer"
        >
          <page.icon className="mr-2 size-4" />
          <span>{page.name}</span>
        </CommandItem>
      ))}
    </CommandGroup>
  );
};

const TeamRows: React.FC<{
  found: readonly Team[];
  query: TeamsQuery;
  onGo: (path: string) => void;
}> = ({ found, query: { data: teams, isError, isFetching, refetch }, onGo }) => {
  const hasFailed = !teams && isError && !isFetching;
  if (found.length === 0 && !hasFailed) return null;
  return (
    <CommandGroup heading="Teams">
      {found.slice(0, TEAMS_SHOWN).map((team) => (
        <CommandItem
          key={team.id}
          value={team.id}
          onSelect={() => onGo(`/teams/${toTeamSlug(team.name)}`)}
          className="cursor-pointer"
        >
          <TeamLogo
            imageUrl={team.logoUrl || team.imageUrl}
            teamName={team.name}
            size="xs"
            decorative
            className="mr-2"
          />
          <span>{team.name}</span>
          {team.divisionName && (
            <span className="ml-auto text-xs text-muted-foreground in-data-[selected=true]:text-inherit">
              {team.divisionName}
            </span>
          )}
        </CommandItem>
      ))}
      {teams && found.length > TEAMS_SHOWN && (
        <CommandItem
          value="all-teams"
          onSelect={() => onGo('/teams')}
          className="cursor-pointer text-muted-foreground"
        >
          <Users className="mr-2 size-4" />
          <span>View all {teams.length} teams...</span>
        </CommandItem>
      )}
      {hasFailed && (
        <CommandItem value="try-again" onSelect={() => refetch()} className="cursor-pointer">
          Try again
        </CommandItem>
      )}
    </CommandGroup>
  );
};

/** The pages and the teams that match the text, best first. All of them for no text. */
const searchAll = (pages: typeof quickActions, teams: readonly Team[], text: string) => {
  if (!text) return { pages, found: teams, isTeamFirst: false };
  const scored = pages
    .map((page) => ({ page, score: defaultFilter(page.name, text) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);
  const { found, best } = searchTeams(teams, text);
  return {
    pages: scored.map(({ page }) => page),
    found,
    isTeamFirst: best > (scored[0]?.score ?? 0),
  };
};

const MARK_KEYS = ['ArrowUp', 'ArrowDown', 'Home', 'End'];
/** cmdk moves its mark with these letters too, with Ctrl. */
const MARK_LETTERS = ['n', 'j', 'p', 'k'];

interface PaletteListProps {
  teamsQuery: TeamsQuery;
  onGo: (path: string) => void;
}

/**
 * The search field and what it finds. Mounted while the palette is open, so
 * each opening starts with an empty field. It filters the list itself (not
 * cmdk): cmdk can only search the rows that are drawn.
 */
const PaletteList: React.FC<PaletteListProps> = ({ teamsQuery, onGo }) => {
  const [typed, setTyped] = useState('');
  const { user } = useAuth();
  const { data: teams } = teamsQuery;
  const { pages, found, isTeamFirst } = searchAll(
    user ? quickActions : [...quickActions, signIn],
    teams ?? [],
    typed.trim()
  );

  // cmdk keeps its marked row while others arrive above it. When the teams come after the
  // typing, the first row is marked again: Enter then opens the best match, not a page. Not
  // when the reader has moved the mark, with a key or the mouse: that row is their own choice.
  const [marked, setMarked] = useState<string>();
  const [isTypedEarly, setIsTypedEarly] = useState(false);
  if (teams && isTypedEarly) {
    setIsTypedEarly(false);
    setMarked(isTeamFirst ? found[0]?.id : pages[0]?.path);
  }

  const pageRows = <PageRows key="pages" pages={pages} onGo={onGo} />;
  const teamRows = <TeamRows key="teams" found={found} query={teamsQuery} onGo={onGo} />;
  return (
    <CommandDialogMenu shouldFilter={false} value={marked} onValueChange={setMarked}>
      <CommandInput
        placeholder="Search teams, pages, or actions..."
        value={typed}
        onValueChange={(next) => {
          setTyped(next);
          setIsTypedEarly(!teams && next.trim() !== '');
        }}
        onKeyDown={({ key, ctrlKey }) => {
          if (MARK_KEYS.includes(key) || (ctrlKey && MARK_LETTERS.includes(key))) {
            setIsTypedEarly(false);
          }
        }}
      />
      <CommandList onPointerMove={() => setIsTypedEarly(false)}>
        {/* Enter takes the first row, so the group with the best match goes first. */}
        {isTeamFirst ? [teamRows, pageRows] : [pageRows, <CommandSeparator key="line" />, teamRows]}
      </CommandList>
      <p role="status" className="px-4 text-center text-sm not-empty:py-4">
        {noteOf(teamsQuery, pages.length + found.length > 0)}
      </p>
    </CommandDialogMenu>
  );
};

/** Cmd/Ctrl+K command palette for jumping to pages and teams. */
const CommandPalette: React.FC<CommandPaletteProps> = ({ open: controlledOpen, onOpenChange }) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const teamsQuery = useTeamsQuery();

  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;

  // Keyboard shortcut handler
  useEffect(() => {
    /** Toggle the palette on Cmd/Ctrl+K, suppressing the browser's default shortcut. */
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(!open);
      }
    };

    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, [open, setOpen]);

  const handleSelect = useCallback(
    (path: string) => {
      // Asked before the palette closes, not after: a refused jump should leave
      // the palette exactly as it was, not shut it as though something happened.
      if (!confirmDiscardUnsavedWork()) return;
      setOpen(false);
      // As the header's Sign in button does: signing in comes back to this page.
      const returnTo = `${pathname}${search}${hash}`;
      navigate(path, path === signIn.path ? { state: { returnTo } } : undefined);
    },
    [navigate, setOpen, pathname, search, hash]
  );

  return (
    <>
      {/* Search trigger button */}
      {/* Icon-sized at every width. The 15rem expanded form this had from `xl`
          was built for the deleted pill bar, which gave it a whole flex column;
          the header row has about 96px of slack, so a 240px control overflowed
          it at every desktop width and the shell's `overflow-x-hidden` swallowed
          the evidence. The shortcut lives in the tooltip instead. */}
      <Button
        variant="outline"
        onClick={(event) => {
          // Safari does not focus a clicked button, and Escape returns to it.
          event.currentTarget.focus();
          setOpen(true);
        }}
        className={cn(
          'relative size-9 p-0',
          'text-muted-foreground',
          // On paper the top bar paints its buttons' edge in the text colour and
          // their focus outline orange (src/styles/paper.css). This one keeps the
          // paper outline button's ink edge and ink outline (cream in dark mode).
          'border-paper-ink! dark:border-paper-cream! focus-visible:outline-paper-ink! dark:focus-visible:outline-paper-cream!'
        )}
        title="Search (⌘K)"
      >
        <Search className="size-4" aria-hidden="true" />
        {/* The button is the icon alone, so without this it has no accessible
            name — the unnamed header button axe reports under X-01. */}
        <span className="sr-only">Search</span>
      </Button>

      <CommandDialog open={open} onOpenChange={setOpen}>
        <PaletteList teamsQuery={teamsQuery} onGo={handleSelect} />
      </CommandDialog>
    </>
  );
};

export default CommandPalette;
