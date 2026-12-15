import React from 'react';
import { createPortal } from 'react-dom';

/**
 * Renders its children straight into `document.body`.
 *
 * Use it for anything that must stay pinned to the screen with `fixed`.
 *
 * Inside a page, any ancestor with `contain: layout` (`.animate-fade-in` has it,
 * styles/utilities.css), a `transform` or a `filter` becomes the containing
 * block for `fixed` descendants, so `fixed bottom-0` pins to the bottom of that
 * box, not the screen: the bar scrolls with the content. Routes used to all sit
 * in such a box (the old page fade-in wrapper). Rendering through here keeps a
 * bar pinned whatever wraps it later.
 *
 * Pair it with `bottom-(--bottom-nav-h)` so a bar clears the phone tab bar.
 */
const ViewportPortal: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
};

export default ViewportPortal;
