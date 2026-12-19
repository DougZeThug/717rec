import React from 'react';

import AdminView from '@/components/playoffs/views/AdminView';
import PlayoffView from '@/components/playoffs/views/PlayoffView';

import { PlayoffPageData } from '../hooks/usePlayoffPageData';
import { ViewType } from '../hooks/useViewSelection';
import { PlayoffLoadingView } from './PlayoffLoadingView';

interface Props {
  view: ViewType;
  bracketDialogOpen: boolean;
  setBracketDialogOpen: (open: boolean) => void;
  onCreateBracket: () => void;
  onDeleteBracket: (bracketId: string, bracketName: string) => void;
  data: PlayoffPageData;
  /** The page's realtime channel is open for the open bracket. */
  liveUpdates?: boolean;
}

export const PlayoffViewSelector: React.FC<Props> = ({
  view,
  bracketDialogOpen,
  setBracketDialogOpen,
  onCreateBracket,
  onDeleteBracket,
  data,
  liveUpdates = false,
}) => {
  switch (view) {
    case 'loading':
      return <PlayoffLoadingView />;
    case 'admin':
      return (
        <AdminView
          bracketDialogOpen={bracketDialogOpen}
          setBracketDialogOpen={setBracketDialogOpen}
          onCreateBracket={onCreateBracket}
          onDeleteBracket={onDeleteBracket}
          data={data}
          liveUpdates={liveUpdates}
        />
      );
    case 'public':
      return (
        <PlayoffView
          bracketDialogOpen={bracketDialogOpen}
          setBracketDialogOpen={setBracketDialogOpen}
          onCreateBracket={onCreateBracket}
          onDeleteBracket={onDeleteBracket}
          data={data}
          liveUpdates={liveUpdates}
        />
      );
    default:
      // Fallback to public view to ensure Challonge brackets are always shown
      return (
        <PlayoffView
          bracketDialogOpen={bracketDialogOpen}
          setBracketDialogOpen={setBracketDialogOpen}
          onCreateBracket={onCreateBracket}
          onDeleteBracket={onDeleteBracket}
          data={data}
          liveUpdates={liveUpdates}
        />
      );
  }
};
