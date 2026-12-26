/**
 * The two large modules a render loads on first use: KaTeX (about 260 KB, only for a document with
 * an equation) and the syntax highlighter (Shiki and its grammars, about 2.3 MB, only for a
 * document with a code block). The extension bundle (`extensionBundleOptions`) points these
 * `require` calls at `lazy/katex.js` and `lazy/highlight.js`; in the unit tests they are the modules
 * themselves. The browser build takes `lazyModules.browser.ts` instead: a page has no `require`.
 */

type Katex = typeof import("katex").default;

export function loadKatex(): Katex {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const loaded = require("katex") as Katex & { default?: Katex };
  return loaded.default ?? loaded;
}

let highlighter: typeof import("./highlight") | undefined;

export function loadHighlighter(): typeof import("./highlight") {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  highlighter ??= require("./highlight") as typeof import("./highlight");
  return highlighter;
}

/** The highlighter when a render already loaded it; this never loads it. */
export function loadedHighlighter(): typeof import("./highlight") | undefined {
  return highlighter;
}
