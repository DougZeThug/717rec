import { afterEach, describe, expect, it, vi } from 'vitest';

const SRC = 'https://progressier.app/zSi8fMHT6esPjglbvDZn/script.js';
const tags = () => document.querySelectorAll<HTMLScriptElement>(`script[src="${SRC}"]`);

/** A fresh copy of the module, as a new page load gets. */
const loadModule = () => {
  vi.resetModules();
  return import('../thirdPartyScripts');
};

afterEach(() => {
  tags().forEach((tag) => tag.remove());
  delete window.__installPrompt;
  window.history.replaceState({}, '', '/');
});

describe('loadInstallScript', () => {
  // Progressier throws when the page holds two of its tags.
  it('adds one async tag, however often it is called', async () => {
    const { loadInstallScript } = await loadModule();
    expect(tags()).toHaveLength(0);

    loadInstallScript();
    loadInstallScript();

    expect(tags()).toHaveLength(1);
    expect(tags()[0].async).toBe(true);
  });

  it('hands the kept install prompt over once, when the script is up', async () => {
    const { loadInstallScript } = await loadModule();
    const prompt = new Event('beforeinstallprompt', { cancelable: true });
    window.__installPrompt = prompt;
    const service = vi.fn();
    window.addEventListener('beforeinstallprompt', service);

    try {
      loadInstallScript();
      expect(service).not.toHaveBeenCalled();

      tags()[0].dispatchEvent(new Event('load'));
      expect(service).toHaveBeenCalledTimes(1);
      expect(service).toHaveBeenCalledWith(prompt);
    } finally {
      window.removeEventListener('beforeinstallprompt', service);
    }
  });

  it('hands over nothing when the browser offered no prompt', async () => {
    const { loadInstallScript } = await loadModule();
    const service = vi.fn();
    window.addEventListener('beforeinstallprompt', service);

    try {
      loadInstallScript();
      tags()[0].dispatchEvent(new Event('load'));
      expect(service).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('beforeinstallprompt', service);
    }
  });
});

describe('loadInstallScriptForSpecialLink', () => {
  it.each(['/?pwaredirect=L3N0YXRz', '/teams?a=1&pswutlzoq=install', '/?push=autoprompt'])(
    'loads the script at once for %s',
    async (address) => {
      window.history.replaceState({}, '', address);
      const { loadInstallScript, loadInstallScriptForSpecialLink } = await loadModule();

      loadInstallScriptForSpecialLink();
      expect(tags()).toHaveLength(1);

      // The normal load comes later and must not add a second tag.
      loadInstallScript();
      expect(tags()).toHaveLength(1);
    }
  );

  it.each(['/', '/schedule?q=push', '/?push=other'])('leaves %s for later', async (address) => {
    window.history.replaceState({}, '', address);
    const { loadInstallScriptForSpecialLink } = await loadModule();

    loadInstallScriptForSpecialLink();
    expect(tags()).toHaveLength(0);
  });
});
