import { domAnimation } from 'framer-motion';

/**
 * The animation and gesture features `LazyMotion` loads in App.tsx. A module of
 * its own so they are fetched after the first draw, in a lazy chunk, instead of
 * with the startup code every page waits for. Until they arrive an `m` element
 * draws in its starting state and does not animate yet; motionFeaturesLoaded.ts
 * says whether they are here. Do not import anything else from this file.
 */
export default domAnimation;
