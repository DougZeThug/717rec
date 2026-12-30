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
      const letters = [...range.getClientRects()].filter((rect) => rect.width > 0);
      const clips: { by: string; left: number; right: number; top: number; bottom: number }[] = [];
      let isForScreenReaders = false;
      // Past a box that scrolls, a clip hides nothing for good: the reader can scroll to it.
      let [scrollsX, scrollsY] = [false, false];
      for (let box: Element | null = parent; box; box = box.parentElement) {
        const { overflowX, overflowY, position } = getComputedStyle(box);
        const { left, right, top, bottom, width } = box.getBoundingClientRect();
        if (width <= 1 && overflowX === 'hidden') isForScreenReaders = true;
        const isButton = box.tagName === 'BUTTON';
        const cutsX = !scrollsX && (isButton || /hidden|clip/.test(overflowX));
        const cutsY = !scrollsY && (isButton || /hidden|clip/.test(overflowY));
        if (box !== document.body && (cutsX || cutsY)) {
          clips.push({
            by: isButton ? 'button' : (box.getAttribute('class') ?? box.tagName),
            left: cutsX ? left : -Infinity,
            right: cutsX ? right : Infinity,
            top: cutsY ? top : -Infinity,
            bottom: cutsY ? bottom : Infinity,
          });
        }
        scrollsX ||= /auto|scroll/.test(overflowX);
        scrollsY ||= /auto|scroll/.test(overflowY);
        if (position === 'fixed') break;
      }
      if (isForScreenReaders) continue;
      if (!scrollsX) {
        const right = document.documentElement.clientWidth;
        clips.push({ by: 'window', left: 0, right, top: -Infinity, bottom: Infinity });
      }
      for (const clip of clips) {
        const px = Math.max(
          ...letters.flatMap(({ left, right, top, bottom, height }) => {
            // The box of a letter is taller than its ink.
            const air = height * 0.2;
            return [
              clip.left - left,
              right - clip.right,
              clip.top - top - air,
              bottom - air - clip.bottom,
            ];
          })
        );
        // 1.5: the space after the last letter of a spaced label is not ink.
        if (px <= 1.5) continue;
        found.push({ text, by: clip.by.slice(0, 60), px: Math.round(px) });
        break;
      }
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
