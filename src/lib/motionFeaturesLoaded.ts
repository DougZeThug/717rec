/**
 * Whether the animation features (src/lib/motionFeatures.ts) have arrived.
 * App.tsx's loader sets it when its dynamic import resolves. A module of its
 * own on purpose: importing anything from motionFeatures.ts would pull the
 * features back into the startup code.
 *
 * Until they arrive an `m` element draws its `initial` style and does not
 * animate, so one that starts hidden (opacity 0, no height) stays hidden. An
 * element that opens on a tap reads this when it mounts and starts at its
 * `animate` style instead (`initial={false}`): it shows at once, with no
 * animation. Not reactive: read it in the render that mounts the element.
 */
let loaded = false;

export const motionFeaturesLoaded = (): boolean => loaded;

export const markMotionFeaturesLoaded = (): void => {
  loaded = true;
};
