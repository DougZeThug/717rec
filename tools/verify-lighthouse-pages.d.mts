/** Types for verify-lighthouse-pages.mjs, so the TypeScript test can import it. */
export declare const WRONG_PAGE_TEXT: string[];

export declare function checkLighthouseReport(text: string): {
  url: string;
  problems: string[];
};
