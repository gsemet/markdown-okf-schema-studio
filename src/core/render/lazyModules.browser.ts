/** `lazyModules.ts` for the browser build: KaTeX and the highlighter are part of the bundle. */

import katex from "katex";

import * as highlighter from "./highlight";

export function loadKatex(): typeof katex {
  return katex;
}

export function loadHighlighter(): typeof highlighter {
  return highlighter;
}

export function loadedHighlighter(): typeof highlighter {
  return highlighter;
}
