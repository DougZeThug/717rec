import { type ComponentType, lazy } from 'react';

/** The code of one form that is downloaded the first time it is needed. */
export interface FormLoader<P extends object> {
  /**
   * Start the download now, for example when a finger touches the button that
   * opens the form. A failure here is ignored: opening the form tries again.
   */
  preload: () => void;
  /**
   * The component to draw. The form itself once its code is here; until then a
   * fresh `React.lazy` wrapper. Fresh, because `React.lazy` keeps a failed
   * download for the life of the page, so a retry needs a new wrapper.
   */
  resolve: () => ComponentType<P>;
  /** Whether the form's code has arrived. */
  isLoaded: () => boolean;
}

/**
 * Keep a form's code out of the page that opens it.
 *
 * One download is shared by every caller. A failed download is forgotten, so
 * the next attempt asks the network again (the brackets viewer does the same:
 * `useBracketsViewerScript.ts`). Draw the form with `DeferredForm`, which shows
 * a notice while the code arrives and a retry when it does not.
 */
export const createFormLoader = <P extends object>(
  importForm: () => Promise<ComponentType<P>>
): FormLoader<P> => {
  let loaded: ComponentType<P> | null = null;
  let pending: Promise<ComponentType<P>> | null = null;

  const download = (): Promise<ComponentType<P>> => {
    pending ??= importForm().then(
      (form) => {
        loaded = form;
        return form;
      },
      (error: unknown) => {
        pending = null;
        throw error;
      }
    );
    return pending;
  };

  return {
    preload: () => {
      // Only a head start. The form shows its own error when it opens.
      download().catch(() => undefined);
    },
    resolve: () => loaded ?? lazy(() => download().then((form) => ({ default: form }))),
    isLoaded: () => loaded !== null,
  };
};
