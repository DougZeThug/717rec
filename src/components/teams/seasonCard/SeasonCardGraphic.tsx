import React from 'react';

import GraphicTeamMark from '@/components/recap/graphics/GraphicTeamMark';
import RecapGraphicFrame from '@/components/recap/graphics/RecapGraphicFrame';
import { recapColors, recapFonts } from '@/components/recap/graphics/recapGraphicTokens';
import type { NamedMatch, SeasonCard, SeasonCardOption } from '@/utils/seasonCard/buildSeasonCard';
import { recordParts } from '@/utils/seasonCard/cardText';

interface SeasonCardGraphicProps {
  card: SeasonCard;
  option: SeasonCardOption;
  /** The team's art, already a data URL. Null draws the initials. */
  logoSrc: string | null;
  /** "December 28, 2026": a saved picture cannot follow a correction. */
  asOf: string;
}

/** The size for a line of this length: the longest first. */
const fit = (text: string, sizes: ReadonlyArray<[number, number]>, smallest: number): number =>
  sizes.find(([length]) => text.length <= length)?.[1] ?? smallest;

const mono: React.CSSProperties = {
  fontFamily: recapFonts.numeric,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
};

const Mark: React.FC<{ match: NamedMatch; isMarked: boolean; size: number }> = ({
  match: { result },
  isMarked,
  size,
}) => {
  const winFill = isMarked ? recapColors.orange : recapColors.ink;
  return (
    <span
      style={{
        ...mono,
        width: size,
        height: size,
        boxSizing: 'border-box',
        borderRadius: '50%',
        border: `3px solid ${recapColors.ink}`,
        outline: isMarked ? `5px solid ${recapColors.orange}` : undefined,
        outlineOffset: 5,
        backgroundColor: result === 'W' ? winFill : recapColors.ground,
        color: result === 'W' && !isMarked ? recapColors.cream : recapColors.ink,
        display: 'grid',
        placeItems: 'center',
        fontSize: size * 0.44,
        letterSpacing: 0,
      }}
    >
      {result}
    </span>
  );
};

const Strip: React.FC<{ card: SeasonCard; marked: string[] }> = ({ card, marked }) => {
  const parts = [
    { label: 'Regular season', matches: card.matches.filter((match) => !match.playoff) },
    { label: 'Playoffs', matches: card.matches.filter((match) => match.playoff) },
  ].filter(({ matches }) => matches.length > 0);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {parts.map(({ label, matches }) => (
        <div key={label}>
          <div style={{ ...mono, fontSize: 22, color: recapColors.muted }}>{label}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, marginTop: 12 }}>
            {matches.map((match) => (
              <Mark key={match.id} match={match} isMarked={marked.includes(match.id)} size={52} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

/** More rows than this would run off the picture. */
const MAX_ROWS = 5;

const Ledger: React.FC<{ matches: NamedMatch[]; color: string }> = ({ matches, color }) => (
  <div>
    {matches.slice(0, matches.length > MAX_ROWS ? MAX_ROWS - 1 : MAX_ROWS).map((match) => (
      <div
        key={match.id}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 32,
          borderTop: `2px solid ${color}`,
          padding: '9px 0',
        }}
      >
        <span style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.15, minWidth: 0 }}>
          {match.opponentName ?? 'Another team'}
        </span>
        <span style={{ fontFamily: recapFonts.display, fontSize: 46, lineHeight: 1 }}>
          {match.games ? `${match.games[0]}–${match.games[1]}` : match.result}
        </span>
      </div>
    ))}
    {matches.length > MAX_ROWS && (
      <div style={{ fontSize: 26, borderTop: `2px solid ${color}`, paddingTop: 9 }}>
        and {matches.length - MAX_ROWS + 1} more
      </div>
    )}
  </div>
);

/**
 * The season card as a picture, on the same 1080x1350 surface as the weekly
 * recap pictures. A title is drawn on a navy block, scores as a ledger, and the
 * rest as the season's results in order.
 */
const SeasonCardGraphic: React.FC<SeasonCardGraphicProps> = ({ card, option, logoSrc, asOf }) => {
  const isTitle = option.treatment === 'title';
  const told = card.matches.filter((match) => option.matchIds.includes(match.id));
  const color = isTitle ? recapColors.cream : recapColors.ink;
  return (
    <RecapGraphicFrame
      seasonName={card.seasonName}
      kicker={[card.divisionName, card.finish].filter(Boolean).join(' · ') || 'Season record'}
      weekLabel={card.teamName}
      titleSize={fit(
        card.teamName,
        [
          [14, 110],
          [28, 84],
        ],
        60
      )}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 40 }}>
        <GraphicTeamMark teamName={card.teamName} logoSrc={logoSrc} size={180} />
        <div style={{ display: 'flex', gap: 44 }}>
          {recordParts(card).map(([label, value]) => (
            <div key={label}>
              <div style={{ ...mono, fontSize: 22, color: recapColors.muted }}>{label}</div>
              <div style={{ fontFamily: recapFonts.display, fontSize: 76, lineHeight: 1.1 }}>
                {value}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
          borderTop: `4px solid ${recapColors.ink}`,
          paddingTop: 28,
          color,
          ...(isTitle && { backgroundColor: recapColors.navy, padding: 36 }),
        }}
      >
        <div
          style={{
            fontFamily: recapFonts.display,
            fontSize: fit(
              option.headline,
              [
                [28, 84],
                [44, 68],
              ],
              54
            ),
            lineHeight: 1,
            textTransform: 'uppercase',
            overflowWrap: 'anywhere',
          }}
        >
          {option.headline}
        </div>
        <div style={{ fontSize: fit(option.text, [[150, 32]], 27), lineHeight: 1.4 }}>
          {option.text}
        </div>
        {option.treatment === 'strip' ? (
          <Strip card={card} marked={option.matchIds} />
        ) : (
          <Ledger matches={told} color={color} />
        )}
      </div>
      <div style={{ ...mono, fontSize: 20, fontWeight: 400, color: recapColors.muted }}>
        Results as of {asOf}
      </div>
    </RecapGraphicFrame>
  );
};

export default SeasonCardGraphic;
