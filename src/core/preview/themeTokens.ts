/**
 * The neutral theme tokens of a preview page. The page stylesheet and the page scripts read only
 * `--studio-*` custom properties; this module is the one place that maps them to the variables of
 * the VS Code host (`--vscode-*`, which VS Code sets on the page's root element). Another host maps
 * the same tokens to its own palette instead. The page's own theme modes (dark, white, cream) set
 * the tokens directly (see `previewStyles.ts`). Pure module: no host API, no DOM, no Node built-ins.
 *
 * A token carries the host variable's name after the prefix (`--studio-editor-background` is
 * `--vscode-editor-background`), so the mapping is mechanical and a rule reads the same as before.
 *
 * A host that is not VS Code has no `--vscode-*` variable: its page takes the standalone light or
 * dark token set below ({@link STANDALONE_THEMES}) instead, chosen by a class of `body`.
 */

/** The prefix of the page's neutral theme tokens. */
export const STUDIO_TOKEN_PREFIX = "--studio-";

/** The prefix of the VS Code host's theme variables. */
export const VSCODE_VARIABLE_PREFIX = "--vscode-";

/** The theme tokens the page uses, by the name they share with the VS Code theme variables. */
export const THEME_TOKEN_NAMES = [
  "button-background",
  "button-border",
  "button-foreground",
  "button-hoverBackground",
  "button-secondaryBackground",
  "button-secondaryForeground",
  "charts-blue",
  "charts-green",
  "charts-orange",
  "charts-purple",
  "charts-red",
  "charts-yellow",
  "checkbox-background",
  "descriptionForeground",
  "dropdown-background",
  "dropdown-border",
  "dropdown-foreground",
  "editor-background",
  "editor-findMatchHighlightBackground",
  "editor-font-family",
  "editor-font-size",
  "editor-foreground",
  "editorGutter-addedBackground",
  "editorHoverWidget-background",
  "editorHoverWidget-border",
  "editorHoverWidget-foreground",
  "editorWarning-foreground",
  "editorWidget-background",
  "editorWidget-border",
  "editorWidget-foreground",
  "errorForeground",
  "focusBorder",
  "font-family",
  "foreground",
  "icon-foreground",
  "input-background",
  "input-border",
  "input-foreground",
  "inputValidation-errorBackground",
  "inputValidation-errorBorder",
  "inputValidation-errorForeground",
  "list-activeSelectionBackground",
  "list-activeSelectionForeground",
  "list-hoverBackground",
  "markdown-font-family",
  "markdown-font-size",
  "markdown-line-height",
  "panel-border",
  "scrollbarSlider-background",
  "scrollbarSlider-hoverBackground",
  "textBlockQuote-background",
  "textCodeBlock-background",
  "textLink-foreground",
  "toolbar-activeBackground",
  "toolbar-hoverBackground",
  "widget-border",
  "widget-shadow",
] as const;

/** One theme token name (without prefix). */
export type ThemeTokenName = (typeof THEME_TOKEN_NAMES)[number];

/** The custom property of a theme token, e.g. `--studio-editor-background`. */
export function studioToken(name: ThemeTokenName): string {
  return STUDIO_TOKEN_PREFIX + name;
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-027
// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-030
/**
 * The VS Code mapping of the theme tokens: each token takes the value of its `--vscode-*` variable.
 * It is declared on the root element, where VS Code sets its variables, and again on `body`, so a
 * host (or a test page) that sets the variables on `body` maps the same way. A variable the host
 * does not set leaves its token unset, so the fallback of every `var(--studio-…, fallback)` applies
 * exactly as it did for the variable. The theme modes override the tokens with more specific
 * selectors.
 */
export const VSCODE_THEME_TOKEN_CSS = `
:root,
body {
${THEME_TOKEN_NAMES.map((name) => `  ${STUDIO_TOKEN_PREFIX}${name}: var(${VSCODE_VARIABLE_PREFIX}${name});`).join("\n")}
}
`;

/** The two looks of a standalone page, which the host picks with its theme kind. */
export type StandaloneThemeName = "light" | "dark";

/** A value for every theme token: what a standalone theme holds. */
type TokenSet = Readonly<Record<ThemeTokenName, string>>;

const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif";
const MONOSPACE = "'SF Mono', Menlo, Consolas, monospace";

/** What both looks share: the fonts and the text sizes of the VS Code defaults. */
const SHARED_TOKENS = {
  "font-family": SANS,
  "markdown-font-family": SANS,
  "markdown-font-size": "14px",
  "markdown-line-height": "1.6",
  "editor-font-family": MONOSPACE,
  "editor-font-size": "14px",
} as const;

/** Default Light Modern: the values `test/visual/themes.ts` holds, the others as the theme sets them. */
const LIGHT_TOKENS: TokenSet = {
  ...SHARED_TOKENS,
  "button-background": "#005fb8",
  "button-border": "#0000001a",
  "button-foreground": "#ffffff",
  "button-hoverBackground": "#0060c0",
  "button-secondaryBackground": "#e5e5e5",
  "button-secondaryForeground": "#3b3b3b",
  "charts-blue": "#1a85ff",
  "charts-green": "#388a34",
  "charts-orange": "#d18616",
  "charts-purple": "#652d90",
  "charts-red": "#e51400",
  "charts-yellow": "#bf8803",
  "checkbox-background": "#f8f8f8",
  "descriptionForeground": "#6a6a6a",
  "dropdown-background": "#ffffff",
  "dropdown-border": "#cecece",
  "dropdown-foreground": "#3b3b3b",
  "editor-background": "#ffffff",
  "editor-findMatchHighlightBackground": "#f8e3a1",
  "editor-foreground": "#3b3b3b",
  "editorGutter-addedBackground": "#2ea043",
  "editorHoverWidget-background": "#f8f8f8",
  "editorHoverWidget-border": "#c8c8c8",
  "editorHoverWidget-foreground": "#3b3b3b",
  "editorWarning-foreground": "#855f00",
  "editorWidget-background": "#f8f8f8",
  "editorWidget-border": "#c8c8c8",
  "editorWidget-foreground": "#3b3b3b",
  "errorForeground": "#f85149",
  "focusBorder": "#005fb8",
  "foreground": "#3b3b3b",
  "icon-foreground": "#3b3b3b",
  "input-background": "#ffffff",
  "input-border": "#cecece",
  "input-foreground": "#3b3b3b",
  "inputValidation-errorBackground": "#f2dede",
  "inputValidation-errorBorder": "#be1100",
  "inputValidation-errorForeground": "#3b3b3b",
  "list-activeSelectionBackground": "#e8e8e8",
  "list-activeSelectionForeground": "#000000",
  "list-hoverBackground": "#f2f2f2",
  "panel-border": "#e5e5e5",
  "scrollbarSlider-background": "#64646466",
  "scrollbarSlider-hoverBackground": "#646464b3",
  "textBlockQuote-background": "#f8f8f8",
  "textCodeBlock-background": "#f3f3f3",
  "textLink-foreground": "#005fb8",
  "toolbar-activeBackground": "#a6a6a650",
  "toolbar-hoverBackground": "#b8b8b850",
  "widget-border": "#e5e5e5",
  "widget-shadow": "#00000029",
};

/** Default Dark Modern: the values `test/visual/themes.ts` holds, the others as the theme sets them. */
const DARK_TOKENS: TokenSet = {
  ...SHARED_TOKENS,
  "button-background": "#0078d4",
  "button-border": "#ffffff1a",
  "button-foreground": "#ffffff",
  "button-hoverBackground": "#026ec1",
  "button-secondaryBackground": "#00000000",
  "button-secondaryForeground": "#cccccc",
  "charts-blue": "#3794ff",
  "charts-green": "#89d185",
  "charts-orange": "#d18616",
  "charts-purple": "#b180d7",
  "charts-red": "#f14c4c",
  "charts-yellow": "#cca700",
  "checkbox-background": "#313131",
  "descriptionForeground": "#9d9d9d",
  "dropdown-background": "#313131",
  "dropdown-border": "#3c3c3c",
  "dropdown-foreground": "#cccccc",
  "editor-background": "#1f1f1f",
  "editor-findMatchHighlightBackground": "#9e6a03",
  "editor-foreground": "#cccccc",
  "editorGutter-addedBackground": "#2ea043",
  "editorHoverWidget-background": "#202020",
  "editorHoverWidget-border": "#454545",
  "editorHoverWidget-foreground": "#cccccc",
  "editorWarning-foreground": "#cca700",
  "editorWidget-background": "#202020",
  "editorWidget-border": "#454545",
  "editorWidget-foreground": "#cccccc",
  "errorForeground": "#f85149",
  "focusBorder": "#0078d4",
  "foreground": "#cccccc",
  "icon-foreground": "#cccccc",
  "input-background": "#313131",
  "input-border": "#3c3c3c",
  "input-foreground": "#cccccc",
  "inputValidation-errorBackground": "#5a1d1d",
  "inputValidation-errorBorder": "#be1100",
  "inputValidation-errorForeground": "#cccccc",
  "list-activeSelectionBackground": "#04395e",
  "list-activeSelectionForeground": "#ffffff",
  "list-hoverBackground": "#2a2d2e",
  "panel-border": "#2b2b2b",
  "scrollbarSlider-background": "#79797966",
  "scrollbarSlider-hoverBackground": "#646464b3",
  "textBlockQuote-background": "#292929",
  "textCodeBlock-background": "#0d0d0d",
  "textLink-foreground": "#4daafc",
  "toolbar-activeBackground": "#63666750",
  "toolbar-hoverBackground": "#5a5d5e50",
  "widget-border": "#313131",
  "widget-shadow": "#0000005c",
};

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-033
/** The standalone themes: a value for every theme token, in the look of VS Code's default light and dark themes. */
export const STANDALONE_THEMES: Readonly<Record<StandaloneThemeName, TokenSet>> = {
  light: LIGHT_TOKENS,
  dark: DARK_TOKENS,
};

/** The class of `body` that names a standalone theme: the class VS Code gives the body of its page. */
export const STANDALONE_THEME_CLASSES: Readonly<Record<StandaloneThemeName, string>> = {
  light: "vscode-light",
  dark: "vscode-dark",
};

/**
 * The standalone theme of a host theme kind (`vscode.ColorThemeKind` numbering: 1 light, 2 dark,
 * 3 high contrast, 4 high contrast light). A kind that is not known, or none, is the light theme.
 */
export function standaloneThemeOf(themeKind: number | undefined): StandaloneThemeName {
  return themeKind === 2 || themeKind === 3 ? "dark" : "light";
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-033
/**
 * The rules of the standalone themes: each sets every token under the body class of its theme. A
 * rule on `body` with a class beats the `:root, body` mapping of {@link VSCODE_THEME_TOKEN_CSS},
 * which a host with no `--vscode-*` variable leaves with nothing to map, and loses to the forced
 * Dark, White and Cream modes (`html[data-sphinx-preview-theme-mode] body`), which stay on top. It
 * is written in a page of a host that is not VS Code only: the stylesheet every page shares does not
 * hold it.
 */
export function standaloneThemeCss(): string {
  return (Object.keys(STANDALONE_THEMES) as StandaloneThemeName[]).map((theme) => {
    const tokens = STANDALONE_THEMES[theme];
    const declarations = THEME_TOKEN_NAMES.map((name) => `  ${STUDIO_TOKEN_PREFIX}${name}: ${tokens[name]};`);
    return `body.${STANDALONE_THEME_CLASSES[theme]} {\n  color-scheme: ${theme};\n${declarations.join("\n")}\n}`;
  }).join("\n");
}
