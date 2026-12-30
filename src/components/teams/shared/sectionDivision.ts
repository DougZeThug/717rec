import { createContext } from 'react';

/** The division a card's section heading names (By Division). Null in All Teams. */
export const SectionDivisionContext = createContext<string | null>(null);
