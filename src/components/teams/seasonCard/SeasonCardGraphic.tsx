import React from 'react';

import GraphicTeamMark from '@/components/recap/graphics/GraphicTeamMark';
import RecapGraphicFrame from '@/components/recap/graphics/RecapGraphicFrame';
import { recapColors, recapFonts } from '@/components/recap/graphics/recapGraphicTokens';
import type { NamedMatch } from '@/utils/seasonCard/buildSeasonCard';
import type { CardPresentation, ResultRow } from '@/utils/seasonCard/presentCard';

import HeadlineText from './HeadlineText';
import ScoreText from './ScoreText';

interface SeasonCardGraphicProps {
  shown: CardPresentation;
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

const Strip: React.FC<{
  strip: NonNullable<CardPresentation['strip']>;
  number: string | null;
}> = ({ strip: { regular, playoffs, marked }, number }) => {
  const parts = [
    // "Match 5 of 10 · regular season": a line of its own would crowd the picture.
    { label: number ?? 'Regular season', matches: regular },
    { label: 'Playoffs', matches: playoffs },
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

/** The first rows and always the last one: a run without its final has no point. */
const fitRows = (rows: ResultRow[]) => {
  const left = rows.length - (MAX_ROWS - 1);
  return rows.length > MAX_ROWS
    ? { first: rows.slice(0, MAX_ROWS - 2), left, last: rows.slice(-1) }
    : { first: rows, left: 0, last: [] };
};

const LedgerRow: React.FC<{ row: ResultRow; color: string; isFull: boolean }> = ({
  row,
  color,
  isFull,
}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 32,
      borderTop: `2px solid ${color}`,
      padding: isFull ? '6px 0' : '9px 0',
    }}
  >
    <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      {row.round && (
        <span style={{ ...mono, display: 'block', fontSize: isFull ? 18 : 20, lineHeight: 1.25 }}>
          {row.round}
        </span>
      )}
      <span style={{ display: 'block', fontSize: 28, fontWeight: 600, lineHeight: 1.15 }}>
        {row.seed && <span style={{ fontWeight: 400 }}>{row.seed} </span>}
        {row.opponentName}
      </span>
    </span>
    {/* The side of the card's own team: what it did, never the opponent. */}
    <span style={{ flexShrink: 0, textAlign: 'right' }}>
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 14 }}>
        <span style={{ fontSize: 26 }}>{row.verb}</span>
        {row.score && (
          <span
            style={{
              fontFamily: recapFonts.display,
              fontSize: 46,
              lineHeight: 1,
              ...(row.isDecider && {
                backgroundColor: recapColors.orange,
                color: recapColors.ink,
                padding: '4px 14px',
              }),
            }}
          >
            {row.score}
          </span>
        )}
      </span>
      {row.prize && (
        <span style={{ display: 'block', fontSize: 22, lineHeight: 1.2 }}>{row.prize}</span>
      )}
    </span>
  </div>
);

const Ledger: React.FC<{ rows: ResultRow[]; color: string; isFull: boolean }> = ({
  rows,
  color,
  isFull,
}) => {
  const { first, left, last } = fitRows(rows);
  const draw = (row: ResultRow) => (
    <LedgerRow key={row.id} row={row} color={color} isFull={isFull} />
  );
  return (
    <div>
      {first.map(draw)}
      {left > 0 && (
        <div style={{ fontSize: 26, borderTop: `2px solid ${color}`, padding: '6px 0' }}>
          and {left} more
        </div>
      )}
      {last.map(draw)}
    </div>
  );
};

/** The logo beside the season record. */
const TeamLine: React.FC<
  Pick<SeasonCardGraphicProps, 'shown' | 'logoSrc'> & { isFull: boolean }
> = ({ shown, logoSrc, isFull }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 40 }}>
    <GraphicTeamMark teamName={shown.teamName} logoSrc={logoSrc} size={isFull ? 120 : 180} />
    <div style={{ display: 'flex', gap: 44 }}>
      {shown.record.map(([label, value]) => (
        <div key={label}>
          <div style={{ ...mono, fontSize: 22, color: recapColors.muted }}>{label}</div>
          <div
            style={{
              fontFamily: recapFonts.display,
              fontSize: isFull ? 60 : 76,
              lineHeight: 1.1,
            }}
          >
            {value}
          </div>
        </div>
      ))}
    </div>
  </div>
);

/**
 * The season card as a picture, on the same 1080x1350 surface as the weekly
 * recap pictures. A title is drawn on a navy block, scores as a ledger, and the
 * rest as the season's results in order.
 */
const SeasonCardGraphic: React.FC<SeasonCardGraphicProps> = ({ shown, logoSrc, asOf }) => {
  // Four rounds, or less under long words, need room from the art and the record.
  const { rows, strip } = shown;
  const isLong = shown.teamName.length > 26 || shown.headline.length + shown.text.length > 165;
  const isFull =
    rows.filter(({ round }) => round).length > 3 ||
    (isLong && (rows.length > 2 || Boolean(strip?.playoffs.length)));
  const color = shown.isTitle ? recapColors.cream : recapColors.ink;
  return (
    <RecapGraphicFrame
      seasonName={shown.seasonName}
      kicker={[shown.divisionName, shown.finish].filter(Boolean).join(' · ') || 'Season record'}
      weekLabel={shown.teamName}
      titleSize={fit(
        shown.teamName,
        [
          [14, 110],
          [28, 84],
        ],
        60
      )}
    >
      <TeamLine shown={shown} logoSrc={logoSrc} isFull={isFull} />
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: isFull ? 14 : 20,
          borderTop: `4px solid ${recapColors.ink}`,
          paddingTop: isFull ? 18 : 28,
          color,
          ...(shown.isTitle && { backgroundColor: recapColors.navy, padding: isFull ? 28 : 36 }),
        }}
      >
        <div
          style={{
            fontFamily: recapFonts.display,
            fontSize: fit(
              shown.headline,
              [
                [28, 84],
                [44, 68],
              ],
              54
            ),
            lineHeight: 1,
            textTransform: 'uppercase',
            textWrap: 'balance',
            overflowWrap: 'anywhere',
          }}
        >
          <HeadlineText>{shown.headline}</HeadlineText>
        </div>
        <div style={{ fontSize: fit(shown.text, [[150, 32]], isFull ? 25 : 27), lineHeight: 1.4 }}>
          <ScoreText>{shown.text}</ScoreText>
        </div>
        {shown.notice && (
          <div
            style={{
              fontSize: 28,
              lineHeight: 1.4,
              borderLeft: `8px solid ${recapColors.orange}`,
              paddingLeft: 20,
            }}
          >
            {shown.notice}
          </div>
        )}
        {shown.strip && <Strip strip={shown.strip} number={shown.number} />}
        {shown.rows.length > 0 && <Ledger rows={shown.rows} color={color} isFull={isFull} />}
      </div>
      <div style={{ ...mono, fontSize: 20, fontWeight: 400, color: recapColors.muted }}>
        Results as of {asOf}
      </div>
    </RecapGraphicFrame>
  );
};

export default SeasonCardGraphic;
