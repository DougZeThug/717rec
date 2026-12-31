import React from 'react';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { PlayoffBracket } from '@/types/playoffTypes';

import BracketDetail from '../BracketDetail';
import BracketList from '../BracketList';
import { PlayoffPageData } from '../hooks/usePlayoffPageData';
import TeamDivisionTable from '../TeamDivisionTable';
import BackToBracketsButton from './BackToBracketsButton';
import PlayoffErrorBanners from './PlayoffErrorBanners';

interface AdminViewProps {
  bracketDialogOpen: boolean;
  setBracketDialogOpen: (open: boolean) => void;
  onCreateBracket: () => void;
  onDeleteBracket: (bracketId: string, bracketName: string) => void;
  data: PlayoffPageData;
  /** The page's realtime channel is open for the open bracket. */
  liveUpdates?: boolean;
}

const PLAYOFF_VIEW_TAB_KEY = 'playoffViewActiveTab';

const AdminView: React.FC<AdminViewProps> = ({
  bracketDialogOpen: _bracketDialogOpen,
  setBracketDialogOpen: _setBracketDialogOpen,
  onCreateBracket,
  onDeleteBracket,
  data,
  liveUpdates = false,
}) => {
  const [activeTab, setActiveTab] = React.useState(() => {
    return sessionStorage.getItem(PLAYOFF_VIEW_TAB_KEY) || 'brackets';
  });

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    sessionStorage.setItem(PLAYOFF_VIEW_TAB_KEY, tabId);
  };

  const handleCreateBracketClick = () => {
    onCreateBracket();
  };

  return (
    <Tabs
      value={activeTab}
      onValueChange={handleTabChange}
      defaultValue="brackets"
      className="space-y-4"
    >
      <TabsList>
        <TabsTrigger value="brackets">Brackets</TabsTrigger>
        <TabsTrigger value="teams">Teams</TabsTrigger>
      </TabsList>

      {/*
       * Outside TabsContent on purpose: the Teams tab renders TeamDivisionTable
       * from the same divisions query, so a divisions failure has to be visible
       * there too. Inside the brackets tab it would be hidden on the very tab
       * the error affects most.
       */}
      <PlayoffErrorBanners data={data} />

      <TabsContent value="brackets" className="space-y-6">
        <div className={!data.selectedBracketId || !data.bracket ? 'block' : 'hidden'}>
          <BracketList
            divisions={data.availableDivisions}
            bracketsByDivision={data.typesafeBracketsByDivision}
            onCreateBracket={handleCreateBracketClick}
            onViewBracket={data.setSelectedBracketId}
            onDeleteBracket={onDeleteBracket}
            isLoading={data.isLoading}
            seasonInPlay={data.seasonInPlay}
            // Same test the wrapper's `hidden` class uses: while a bracket is
            // open the list is still mounted, and no season means the projected
            // seeds behind it stay unfetched.
            seasonId={!data.selectedBracketId || !data.bracket ? data.selectedSeasonId : null}
          />
        </div>

        {/* Shown whenever the list above is hidden: the opposite of its test. Not while
            the "Loading bracket" error banner (data.selectedBracketError) shows, because
            only that banner has its own "Back to brackets"; the other banners do not. */}
        {data.selectedBracketId && data.bracket && !data.selectedBracketError && (
          <BackToBracketsButton onBack={() => data.closeBracket()} />
        )}

        {data.ready &&
          data.selectedBracketId &&
          data.bracket &&
          data.bracket.id === data.selectedBracketId && (
            <BracketDetail
              bracketId={data.selectedBracketId}
              bracket={data.bracket as unknown as PlayoffBracket}
              teams={data.teams}
              bracketLoading={data.isLoading}
              seasonInPlay={data.seasonInPlay}
              liveUpdates={liveUpdates}
              teamPath={data.teamPath}
              championPath={data.championPath}
              isInReview={data.isInReview}
              teamPaths={data.teamPaths}
              onShowTeam={data.showTeam}
              onDeleteBracket={async (bracketId: string, bracketName: string) => {
                await onDeleteBracket(bracketId, bracketName);
                data.setSelectedBracketId(null);
              }}
            />
          )}
      </TabsContent>

      <TabsContent value="teams">
        <TeamDivisionTable
          divisions={data.availableDivisions}
          teams={data.teams}
          // data.isLoading covers brackets, divisions and the admin check, but
          // not the teams query that fills this table. Using it here means an
          // empty `teams` reads as "no teams exist" while they are still on the
          // way. This is the one place the teams query's own flag belongs.
          isLoading={data.teamsLoading}
        />
      </TabsContent>
    </Tabs>
  );
};

export default AdminView;
