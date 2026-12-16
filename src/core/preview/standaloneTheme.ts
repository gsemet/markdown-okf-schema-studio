/**
 * The theme of a standalone page (see `standalonePage.ts`): a host that is not VS Code sets no
 * `--vscode-*` variable, so the page builder writes the light or the dark token set of
 * `themeTokens.ts` itself, and the body class that names it. The page keeps both sets and follows
 * the class (`src/page/features/themeMode.ts`): a theme change is one class change, with no reload.
 * Pure module: no host API, no DOM.
 */

import {
  STANDALONE_THEME_CLASSES,
  standaloneThemeCss,
  standaloneThemeOf,
} from "./themeTokens";

/** The attribute of the element that holds the standalone token sets. */
export const STANDALONE_THEME_ATTRIBUTE = "data-studio-theme-tokens";

/** The classes of `body` that name a standalone theme. */
export const STANDALONE_THEME_BODY_CLASSES: readonly string[] = Object.values(STANDALONE_THEME_CLASSES);

const BODY_OPENING = /<body(\s[^>]*)?>/iu;

/** The attributes of a `body` opening tag, with `themeClass` as its one standalone theme class. */
function bodyClass(attributes: string, themeClass: string): string {
  const existing = /(\sclass=")([^"]*)"/iu.exec(attributes);
  if (!existing) return `${attributes} class="${themeClass}"`;
  const kept = existing[2]!.split(/\s+/u).filter((name) => name !== "" && !STANDALONE_THEME_BODY_CLASSES.includes(name));
  return attributes.replace(existing[0], () => `${existing[1]}${[...kept, themeClass].join(" ")}"`);
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-033
/**
 * The page of a standalone host in the look of its theme: the token sets in a `<style>` element with
 * the nonce, and the class of the theme kind's look on `body`. The runtime switches the class when
 * the host sends `themeChanged`. A page with no `body` opening tag is returned as it is.
 */
export function withStandaloneTheme(html: string, themeKind: number | undefined, nonce: string): string {
  if (!BODY_OPENING.test(html)) return html;
  const themeClass = STANDALONE_THEME_CLASSES[standaloneThemeOf(themeKind)];
  const style = `<style nonce="${nonce}" ${STANDALONE_THEME_ATTRIBUTE}>${standaloneThemeCss()}</style>`;
  const withClass = html.replace(BODY_OPENING, (_opening, attributes: string | undefined) => `<body${bodyClass(attributes ?? "", themeClass)}>`);
  return /<\/head>/iu.test(withClass)
    ? withClass.replace(/<\/head>/iu, () => `${style}</head>`)
    : withClass.replace(BODY_OPENING, (opening) => `${style}${opening}`);
}
