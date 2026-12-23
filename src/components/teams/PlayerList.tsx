import { Users } from 'lucide-react';

import { PlayerChip } from './shared/PlayerChip';

interface PlayerListProps {
  players: string[];
}

const PlayerList = ({ players }: PlayerListProps) => {
  return (
    <section aria-labelledby="roster-heading" className="paper-panel p-3 md:p-4">
      {/* Always in view: a roster is short, so it has no open and close toggle. */}
      <h2
        id="roster-heading"
        className="paper-title flex items-center gap-2 mb-3 font-bebas text-lg md:text-xl tracking-wide uppercase text-foreground"
      >
        <Users className="paper-icon size-4 md:size-5" aria-hidden="true" />
        Roster
      </h2>
      {!players?.length ? (
        <div className="text-center py-6">
          <Users className="size-8 mx-auto text-muted-foreground/50 mb-2" />
          <p className="text-sm text-muted-foreground">No players registered</p>
          <p className="text-xs text-muted-foreground/70 mt-1">
            Player information will appear once added
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {players.map((player, index) => {
            // Use the player name when unique, otherwise disambiguate by occurrence
            // index against earlier identical names so React keys stay stable when
            // unrelated entries change.
            const occurrence = players.slice(0, index).filter((p) => p === player).length;
            const key = occurrence === 0 ? player : `${player}#${occurrence}`;
            // The chip cuts a name at 80px. A roster has room for 160px, so most names show in full.
            return <PlayerChip key={key} playerName={player} className="[&>span]:max-w-40" />;
          })}
        </div>
      )}
    </section>
  );
};

export default PlayerList;
