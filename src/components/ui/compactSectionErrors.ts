import { createContext } from 'react';

/**
 * True while one page-level notice already says that several sections did not
 * load (Home's "Some league info couldn't load."). A compact `SectionError`
 * reads it and draws nothing, so an outage shows one notice instead of a stack
 * of identical lines. Default false: every other screen is unaffected.
 */
export const CompactSectionErrorsHiddenContext = createContext(false);
