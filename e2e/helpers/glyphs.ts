import type { Locator } from '@playwright/test';

/**
 * Is a text really readable? Measured on the drawn letters (a Range over each text
 * node), not on the page width: a cut word often leaves `scrollWidth` as it was.
 */

interface CutText {
  text: string;
  /** What hides it: the class of a clipping box, `button`, or `window`. */
  by: string;
  px: number;
}

/** Every visible text in `root` that a clip, its own button or the window's sides cut. */
export const cutText = (root: Locator): Promise<CutText[]> =>
  root.evaluate((element) => {
    const found: { text: string; by: string; px: number }[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.textContent?.trim() ?? '';
      const parent = node.parentElement;
      if (!text || !parent?.checkVisibility({ visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      // What must be in sight: the letters. The box of a letter is taller than its ink.
      let inSight = [...range.getClientRects()]
        .filter((rect) => rect.width > 0)
        .map(({ left, right, top, bottom, height }) => {
          const air = height * 0.2;
          return { left, right, top: top + air, bottom: bottom - air };
        });
      const cuts: { by: string; px: number }[] = [];
      const cutAt = (by: string, side: { x?: Element; y?: Element }) => {
        const [x, y] = [side.x?.getBoundingClientRect(), side.y?.getBoundingClientRect()];
        const px = Math.max(
          ...inSight.flatMap(({ left, right, top, bottom }) => [
            ...(x ? [x.left - left, right - x.right] : []),
            ...(y ? [y.top - top, bottom - y.bottom] : []),
          ])
        );
        // 1.5: the space after the last letter of a spaced label is not ink.
        if (px > 1.5) cuts.push({ by: by.slice(0, 60), px: Math.round(px) });
      };
      let isForScreenReaders = false;
      for (let box: Element | null = parent; box; box = box.parentElement) {
        const { overflowX, overflowY, position } = getComputedStyle(box);
        const port = box.getBoundingClientRect();
        if (port.width <= 1 && overflowX === 'hidden') isForScreenReaders = true;
        // A box that can scroll hides nothing for good: the reader brings the letters into
        // it. From there on the box itself must be in sight. `auto` with no room to scroll
        // is only a clip.
        const scrollsX = /auto|scroll/.test(overflowX) && box.scrollWidth > box.clientWidth;
        const scrollsY = /auto|scroll/.test(overflowY) && box.scrollHeight > box.clientHeight;
        const isButton = box.tagName === 'BUTTON';
        if (box !== document.body) {
          cutAt(isButton ? 'button' : (box.getAttribute('class') ?? box.tagName), {
            x: !scrollsX && (isButton || overflowX !== 'visible') ? box : undefined,
            y: !scrollsY && (isButton || overflowY !== 'visible') ? box : undefined,
          });
        }
        if (scrollsX)
          inSight = inSight.map((it) => ({ ...it, left: port.left, right: port.right }));
        if (scrollsY)
          inSight = inSight.map((it) => ({ ...it, top: port.top, bottom: port.bottom }));
        if (position === 'fixed') break;
      }
      if (isForScreenReaders) continue;
      cutAt('window', { x: document.documentElement });
      if (cuts[0]) found.push({ text, ...cuts[0] });
    }
    return found;
  });

/** The box around the ink of a short one-line text (a number), without the air of its line. */
export const inkBox = (label: Locator) =>
  label.evaluate((element) => {
    const range = document.createRange();
    const node = [...element.childNodes].find(({ nodeType }) => nodeType === Node.TEXT_NODE);
    range.selectNodeContents(node ?? element);
    const { left, right, top } = range.getBoundingClientRect();
    // Not `font`: it reads empty for a font with a width of its own.
    const { fontWeight, fontSize, fontFamily } = getComputedStyle(element);
    const pen = document.createElement('canvas').getContext('2d');
    if (!pen) throw new Error('no canvas');
    pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
    const ink = pen.measureText(range.toString());
    const baseline = top + ink.fontBoundingBoxAscent;
    return {
      left,
      right,
      top: baseline - ink.actualBoundingBoxAscent,
      bottom: baseline + ink.actualBoundingBoxDescent,
    };
  });

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** The drawn box of an element, turned corners included. */
export const boxOf = (item: Locator): Promise<Box> =>
  item.evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { left, right, top, bottom };
  });
export const overlaps = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
