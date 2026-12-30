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
  User,
  Users,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { Button } from '@/components/ui/button';
import {
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { useAuth } from '@/contexts/auth-context';
import { useTeamsQuery } from '@/hooks/teams';
import { cn } from '@/lib/utils';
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

interface PaletteListProps {
  teamsQuery: ReturnType<typeof useTeamsQuery>;
  onGo: (path: string) => void;
  /** Marks the row that Enter opens. Undefined leaves it to cmdk. */
  onMark: (row: string | undefined) => void;
}

/**
 * The search field and what it finds. Mounted while the palette is open, so
 * each opening starts with an empty field. It filters the list itself (not
 * cmdk): cmdk can only search the rows that are drawn.
 */
const PaletteList: React.FC<PaletteListProps> = ({ teamsQuery, onGo, onMark }) => {
  const [typed, setTyped] = useState('');
  const text = typed.trim();
  const { data: teams, isError, isFetching, isPaused, refetch } = teamsQuery;
  const { user } = useAuth();

  const pages = (user ? quickActions : [...quickActions, signIn])
    .map((action) => ({ action, score: defaultFilter(action.name, text) }))
    .filter(({ score }) => !text || score > 0);
  if (text) pages.sort((a, b) => b.score - a.score);
  const { found, best } = text ? searchTeams(teams ?? [], text) : { found: teams ?? [], best: 0 };
  const hasFailed = !teams && isError && !isFetching;

  let note = '';
  if (hasFailed) note = 'The teams did not load.';
  else if (!teams && isPaused) note = 'You are offline. The teams load when you are back online.';
  else if (!teams) note = 'Loading teams...';
  else if (teams.length === 0) note = 'No teams are listed yet.';
  else if (pages.length + found.length === 0) note = 'No team or page matches this text.';

  const isTeamFirst = best > (pages[0]?.score ?? 0);
  const firstRow = isTeamFirst ? found[0]?.id : pages[0]?.action.path;
  // cmdk keeps its marked row while others arrive above it. When the teams come after the
  // typing, the first row is marked again: Enter then opens the best match, not a page. Not
  // when the reader has moved the mark with the arrow keys: that row is their own choice.
  const isTypedEarly = useRef(false);
  useEffect(() => {
    if (!teams) isTypedEarly.current = text !== '';
    else if (isTypedEarly.current) {
      isTypedEarly.current = false;
      onMark(firstRow);
    }
  }, [teams, text, firstRow, onMark]);
  useEffect(() => () => onMark(undefined), [onMark]);

  const pageGroup = pages.length > 0 && (
    <CommandGroup key="pages" heading="Quick Actions">
      {pages.map(({ action }) => (
        <CommandItem
          key={action.path}
          value={action.path}
          onSelect={() => onGo(action.path)}
          className="cursor-pointer"
        >
          <action.icon className="mr-2 size-4" />
          <span>{action.name}</span>
        </CommandItem>
      ))}
    </CommandGroup>
  );
  const teamGroup = (found.length > 0 || hasFailed) && (
    <CommandGroup key="teams" heading="Teams">
      {found.slice(0, TEAMS_SHOWN).map((team) => (
        <CommandItem
          key={team.id}
          value={team.id}
          onSelect={() => onGo(`/teams/${toTeamSlug(team.name)}`)}
          className="cursor-pointer"
        >
          <User className="mr-2 size-4" />
          <span>{team.name}</span>
          {team.divisionName && (
            <span className="ml-auto text-xs text-muted-foreground">{team.divisionName}</span>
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

  return (
    <>
      <CommandInput
        placeholder="Search teams, pages, or actions..."
        value={typed}
        onValueChange={setTyped}
        onKeyDown={({ key }) => {
          if (key.startsWith('Arrow')) isTypedEarly.current = false;
        }}
      />
      <CommandList>
        {/* Enter takes the first row, so the group with the best match goes first. */}
        {isTeamFirst
          ? [teamGroup, pageGroup]
          : [pageGroup, <CommandSeparator key="line" />, teamGroup]}
      </CommandList>
      <p role="status" className="px-4 text-center text-sm not-empty:py-4">
        {note}
      </p>
    </>
  );
};

/** Cmd/Ctrl+K command palette for jumping to pages and teams. */
const CommandPalette: React.FC<CommandPaletteProps> = ({ open: controlledOpen, onOpenChange }) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const [marked, setMarked] = useState<string>();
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

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        shouldFilter={false}
        value={marked}
        onValueChange={setMarked}
      >
        <PaletteList teamsQuery={teamsQuery} onGo={handleSelect} onMark={setMarked} />
      </CommandDialog>
    </>
  );
};

export default CommandPalette;
