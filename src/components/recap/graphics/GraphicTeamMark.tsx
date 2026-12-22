import React from 'react';

import { teamInitials } from '@/utils/teamInitials';

import { recapColors, recapFonts } from './recapGraphicTokens';

interface GraphicTeamMarkProps {
  teamName: string;
  /** Already resolved for export — a data URL when captured, a URL on screen. */
  logoSrc: string | null;
  size: number;
}

/**
 * A team's logo, or its initials when there is none.
 *
 * The fallback matters more here than on screen: a logo that fails to inline
 * during export would otherwise leave a hole in a published graphic. Drawing
 * initials means one missing image degrades rather than ruining the pack.
 * The initials are the app's own (teamInitials), which keep an emoji whole.
 */
const GraphicTeamMark: React.FC<GraphicTeamMarkProps> = ({ teamName, logoSrc, size }) => {
  const shared: React.CSSProperties = {
    width: size,
    height: size,
    flexShrink: 0,
    objectFit: 'cover',
  };

  if (logoSrc) {
    return <img src={logoSrc} alt="" style={shared} crossOrigin="anonymous" />;
  }

  return (
    // Decorative, like the logo it stands in for (alt=""): the team's name is
    // written beside it.
    <div
      aria-hidden="true"
      style={{
        ...shared,
        backgroundColor: recapColors.navy,
        color: recapColors.cream,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: recapFonts.display,
        fontSize: size * 0.44,
        letterSpacing: 0,
      }}
    >
      {teamInitials(teamName)}
    </div>
  );
};

export default GraphicTeamMark;
