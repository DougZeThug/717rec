import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * index.html no longer loads the install service (Progressier): the app loads it
 * after the first page has its data. The browser can offer its install prompt
 * before that, and only once, so a small script in index.html keeps it.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = new DOMParser().parseFromString(
  readFileSync(path.join(ROOT, 'index.html'), 'utf8'),
  'text/html'
);
const scripts = Array.from(INDEX.querySelectorAll('script'));

describe('the install service in index.html', () => {
  const listener = scripts.find((script) => script.textContent.includes('beforeinstallprompt'));

  it('has no script tag from another site, and no early connection to the service', () => {
    const addresses = scripts.map((script) => script.getAttribute('src')).filter(Boolean);
    expect(addresses).toEqual(['/src/main.tsx']);
    expect(INDEX.querySelector('link[rel="preconnect"][href*="progressier"]')).toBeNull();
  });

  it('still names the web app manifest', () => {
    expect(INDEX.querySelector('link[rel="manifest"]')?.getAttribute('href')).toMatch(
      /^https:\/\/progressier\.app\/.+\/progressier\.json$/
    );
  });

  it('keeps the browser’s install prompt, and stops the browser’s own banner', () => {
    // Adding the tag runs its text, the way the page does.
    const tag = document.createElement('script');
    tag.textContent = listener?.textContent ?? '';
    document.head.append(tag);
    tag.remove();

    // Vitest's `window` is a copy, and an added script writes to the real one,
    // which the event names.
    let page: object = window;
    window.addEventListener(
      'beforeinstallprompt',
      (event) => {
        page = event.currentTarget ?? window;
      },
      { once: true }
    );
    const prompt = new Event('beforeinstallprompt', { cancelable: true });
    window.dispatchEvent(prompt);

    expect(prompt.defaultPrevented).toBe(true);
    expect(Reflect.get(page, '__installPrompt')).toBe(prompt);
  });
});
