/**
 * The install and push service (Progressier). Its script is not in index.html:
 * App loads it once the first page has its data, so it does not compete with
 * the page on a slow phone.
 */

const INSTALL_SCRIPT_SRC = 'https://progressier.app/zSi8fMHT6esPjglbvDZn/script.js';

declare global {
  interface Window {
    /** The browser's install prompt, kept by the small script in index.html. */
    __installPrompt?: Event;
  }
}

let installScriptRequested = false;

/** Adds the script once. Progressier throws when it finds a second tag. */
export const loadInstallScript = (): void => {
  if (installScriptRequested) return;
  installScriptRequested = true;

  const script = document.createElement('script');
  script.async = true;
  script.src = INSTALL_SCRIPT_SRC;
  // The browser offers its install prompt once, often before this script is up.
  // Hand the kept one over, or the Install buttons stay greyed out.
  script.addEventListener('load', () => {
    if (window.__installPrompt) window.dispatchEvent(window.__installPrompt);
  });
  document.head.appendChild(script);
};

/**
 * Some links are for the service itself: a push message that opens the app, and
 * a shared install or subscribe link. It must act on them at once.
 */
export const loadInstallScriptForSpecialLink = (): void => {
  const params = new URLSearchParams(window.location.search);
  if (params.has('pwaredirect') || params.has('pswutlzoq') || params.get('push') === 'autoprompt') {
    loadInstallScript();
  }
};
