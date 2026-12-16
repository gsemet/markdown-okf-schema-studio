/**
 * The theme of a standalone page: a value for every theme token in the light and in the dark look,
 * the colours of VS Code's default light and dark themes, and the page text that carries them
 * (`src/core/preview/themeTokens.ts`, `standaloneTheme.ts`).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  STANDALONE_THEME_ATTRIBUTE,
  STANDALONE_THEME_BODY_CLASSES,
  withStandaloneTheme,
} from "../../../src/core/preview/standaloneTheme";
import {
  STANDALONE_THEME_CLASSES,
  STANDALONE_THEMES,
  STUDIO_TOKEN_PREFIX,
  THEME_TOKEN_NAMES,
  VSCODE_VARIABLE_PREFIX,
  standaloneThemeCss,
  standaloneThemeOf,
} from "../../../src/core/preview/themeTokens";
import { THEMES } from "../../visual/themes";

const PAGE = `<!doctype html><html><head><meta charset="utf-8"></head><body class="a b"><main>Hi</main></body></html>`;

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-033#S1
test("each standalone theme has a non-empty value for every theme token, and no other", () => {
  for (const theme of ["light", "dark"] as const) {
    const tokens: Record<string, string> = { ...STANDALONE_THEMES[theme] };
    assert.deepEqual(Object.keys(tokens).sort(), [...THEME_TOKEN_NAMES].sort(), theme);
    for (const name of THEME_TOKEN_NAMES) assert.ok(tokens[name]!.trim() !== "", `${theme}: the token ${name} has a value`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-033#S1
test("the standalone themes hold the colours of Default Light Modern and Default Dark Modern", () => {
  for (const [id, theme] of [["light", STANDALONE_THEMES.light], ["dark", STANDALONE_THEMES.dark]] as const) {
    const reference = THEMES.find((candidate) => candidate.id === id)!;
    const tokens: Record<string, string> = { ...theme };
    let compared = 0;
    for (const [variable, value] of Object.entries(reference.variables)) {
      const name = variable.slice(VSCODE_VARIABLE_PREFIX.length);
      if (!(name in tokens)) continue; // the reference sets variables the page does not read
      assert.equal(tokens[name]!.toLowerCase(), value.toLowerCase(), `${id}: ${variable}`);
      compared += 1;
    }
    assert.ok(compared >= 10, "the reference holds the editor colours");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-033#S2
test("a theme kind picks a theme: dark and high contrast dark are dark, the others and none are light", () => {
  assert.equal(standaloneThemeOf(1), "light");
  assert.equal(standaloneThemeOf(2), "dark");
  assert.equal(standaloneThemeOf(3), "dark");
  assert.equal(standaloneThemeOf(4), "light");
  assert.equal(standaloneThemeOf(undefined), "light");
  assert.equal(standaloneThemeOf(99), "light");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-033#S2
test("the theme rules set every token under the class of their theme, and no style attribute is needed", () => {
  const css = standaloneThemeCss();
  for (const theme of ["light", "dark"] as const) {
    const block = new RegExp(`body\\.${STANDALONE_THEME_CLASSES[theme]} \\{([^}]*)\\}`, "u").exec(css)?.[1] ?? "";
    assert.match(block, new RegExp(`color-scheme: ${theme};`, "u"));
    for (const name of THEME_TOKEN_NAMES) {
      assert.ok(block.includes(`${STUDIO_TOKEN_PREFIX}${name}: ${STANDALONE_THEMES[theme][name]};`), `${theme}: ${name}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-033#S2
test("the page of a standalone host gets the token sets with its nonce and one theme class on body", () => {
  for (const [kind, themeClass, other] of [[1, "vscode-light", "vscode-dark"], [2, "vscode-dark", "vscode-light"]] as const) {
    const html = withStandaloneTheme(PAGE, kind, "N0nce");
    assert.match(html, /<body class="a b vscode-(light|dark)">/u);
    assert.ok(html.includes(`<body class="a b ${themeClass}">`), `kind ${kind}`);
    assert.ok(!html.includes(other + '"'), "only the class of the theme");
    assert.match(html, new RegExp(`<style nonce="N0nce" ${STANDALONE_THEME_ATTRIBUTE}>[^<]*</style></head>`, "u"));
    assert.doesNotMatch(html, /\sstyle="/u, "no inline style attribute");
  }
  // A body with no class gets one; an earlier theme class is replaced, not added to.
  assert.ok(withStandaloneTheme("<html><head></head><body></body></html>", 2, "n").includes('<body class="vscode-dark">'));
  const again = withStandaloneTheme(withStandaloneTheme(PAGE, 1, "n"), 2, "n");
  assert.ok(again.includes('<body class="a b vscode-dark">'));
  // A page with no body is not touched.
  assert.equal(withStandaloneTheme("<p>fragment</p>", 2, "n"), "<p>fragment</p>");
  assert.deepEqual([...STANDALONE_THEME_BODY_CLASSES].sort(), ["vscode-dark", "vscode-light"]);
});
