import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";

import { BoundedCache } from "./boundedCache";
import { loadKatex } from "./lazyModules";

type HtmlNode = DefaultTreeAdapterTypes.Node;
type HtmlElement = DefaultTreeAdapterTypes.Element;

function attribute(element: HtmlElement, name: string): string | undefined {
  return element.attrs.find((entry) => entry.name === name)?.value;
}

function textContent(node: HtmlNode): string {
  if ("value" in node) return node.value;
  return "childNodes" in node ? node.childNodes.map(textContent).join("") : "";
}

/** Characters that could close a rule, open a tag or start an at-rule inside the nonce stylesheet. */
const UNSAFE_STYLE_CHARACTERS = /[{}<>@\\]|\/\*/u;

/**
 * Keeps only the declarations of a KaTeX `style` value that cannot break out of a CSS rule.
 * Returns an empty string when nothing is left.
 */
export function safeKatexStyle(style: string): string {
  return style
    .split(";")
    .map((declaration) => declaration.trim())
    .filter((declaration) => declaration !== "" && declaration.includes(":")
      && !UNSAFE_STYLE_CHARACTERS.test(declaration))
    .join(";");
}

// KaTeX output depends only on the mode and the formula text; an equation that did not change
// between two renders is served from here (a formula KaTeX rejects is remembered too).
// Bounded: 2000 formulas and about 2 M characters.
const typesetCache = new BoundedCache<string | null>(
  2000,
  2_000_000,
  (key, html) => key.length + (html?.length ?? 0),
);

/** Empties the typesetting cache (the tests count KaTeX runs). */
export function clearMathCache(): void {
  typesetCache.clear();
}

function typeset(source: string, displayMode: boolean): string {
  const key = `${displayMode ? "d" : "i"}\0${source}`;
  let html = typesetCache.get(key);
  if (html === undefined) {
    try {
      html = loadKatex().renderToString(source, {
        displayMode,
        trust: false,
        throwOnError: true,
        maxExpand: 1000,
        maxSize: 100,
      });
    } catch {
      html = null;
    }
    typesetCache.set(key, html);
  }
  if (html === null) throw new Error("KaTeX could not typeset the formula");
  return html;
}

/** What typesetting the formulas of a page left to say: the inline styles KaTeX wrote, as classes. */
export interface MathTypesetting {
  /** The declarations of each distinct KaTeX `style` value, to the class that replaced the attribute. */
  readonly styles: ReadonlyMap<string, string>;
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-024
// @implements_req SwRS-MDOKFSTUDIO-MYST-103
/**
 * Typesets the formulas of `root` (a page, or the tree the sanitizer has just written) in place.
 * The finished page is never parsed for it: the caller walks the tree it already has. Returns what
 * the page's head needs ({@link mathHeadAssets}), or undefined when no formula was typeset.
 */
export function typesetMathInTree(root: HtmlNode): MathTypesetting | undefined {
  const styles = new Map<string, string>();
  let rendered = false;

  const extractStyles = (node: HtmlNode): void => {
    if ("tagName" in node) {
      const rawStyle = attribute(node, "style");
      const style = rawStyle === undefined ? undefined : safeKatexStyle(rawStyle);
      if (rawStyle !== undefined) {
        node.attrs = node.attrs.filter((entry) => entry.name !== "style");
      }
      if (style) {
        let className = styles.get(style);
        if (!className) {
          className = "studio-math-style-" + styles.size;
          styles.set(style, className);
        }
        const existing = node.attrs.find((entry) => entry.name === "class");
        if (existing) existing.value += " " + className;
        else node.attrs.push({ name: "class", value: className });
      }
    }
    if ("childNodes" in node) node.childNodes.forEach(extractStyles);
  };

  const visit = (node: HtmlNode): void => {
    if ("tagName" in node) {
      const classes = (attribute(node, "class") ?? "").split(/\s+/u);
      const isMath = classes.includes("math-inline") || classes.includes("math-display")
        || classes.includes("math");
      if (isMath && !attribute(node, "data-studio-math-rendered")) {
        const displayMode = classes.includes("math-display") || node.tagName === "div";
        const rawSource = textContent(node).trim();
        const source = rawSource.replace(/^\\\[([\s\S]*)\\\]$|^\\\(([\s\S]*)\\\)$/u,
          (_match, display: string | undefined, inline: string | undefined) => display ?? inline ?? "");
        try {
          // A fragment of one formula's output, not the page or its content (see `pageParseCounter.ts`).
          const fragment = parseFragment(typeset(source, displayMode));
          fragment.childNodes.forEach(extractStyles);
          node.childNodes = fragment.childNodes;
          node.childNodes.forEach((child) => { child.parentNode = node; });
          node.attrs.push({ name: "data-studio-math-rendered", value: "true" });
          rendered = true;
        } catch {
          node.attrs.push({ name: "data-studio-math-error", value: "true" });
          node.attrs.push({ name: "title", value: "This equation could not be rendered by KaTeX." });
        }
        return;
      }
    }
    if ("childNodes" in node) node.childNodes.forEach(visit);
  };
  visit(root);
  return rendered ? { styles } : undefined;
}

function escapeAttributeValue(value: string): string {
  return value.replace(/&/gu, "&amp;").replace(/\u00a0/gu, "&nbsp;").replace(/"/gu, "&quot;");
}

/**
 * The elements a page with typeset formulas takes at the end of its head: the KaTeX stylesheet
 * (`stylesheet` is the URL a `<link>` names, or the element a standalone page takes instead) and the
 * styles KaTeX's inline `style` attributes became.
 */
export function mathHeadAssets(
  typesetting: MathTypesetting,
  stylesheet: string | { readonly element: string },
  nonce: string,
): string {
  const link = typeof stylesheet === "string"
    ? `<link rel="stylesheet" data-studio-math-stylesheet="" href="${escapeAttributeValue(stylesheet)}">`
    : stylesheet.element;
  const css = [...typesetting.styles].map(([declarations, className]) => `.${className}{${declarations}}`).join("\n")
    + '\n.math-display{overflow-x:auto;overflow-y:hidden;}[data-studio-math-error]{text-decoration:underline wavy;}';
  return `${link}<style data-studio-math-styles="" nonce="${escapeAttributeValue(nonce)}">${css}</style>`;
}
