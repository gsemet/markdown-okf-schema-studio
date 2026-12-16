/**
 * The theme contract of the standalone page in a real sandboxed frame (Chromium): the same frame
 * shows the light theme of its host, then the dark one after a `themeChanged`, with no reload; the
 * colours read in pixels and in the page's own tokens are those of the standalone token sets; a
 * forced mode (Cream) keeps painting on top of the host's theme, and the "Current" mode gives the
 * host's theme back. Skipped, with a message, when no Chromium starts (`STUDIO_REQUIRE_CHROMIUM=1`
 * makes that a failure).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { assembleStandalonePage } from "../../src/core/preview/standalonePage";
import { STUDIO_TOKEN_PREFIX, STANDALONE_THEMES, THEME_TOKEN_NAMES } from "../../src/core/preview/themeTokens";
import { launch, TIMEOUT_MS } from "./chromiumPage";
import { colourAt, luminance, readPng, type Colour } from "./pngPixels";
import { builtPage, colourOf, eventually, IDENTITY, lookup, open, unexpected, type Opened, type PageOptions } from "./standaloneFrameHarness";

const CREAM = { background: "#f5f1e8", foreground: "#2b2a27" };
const MARKDOWN = "# Themed heading\n\nA paragraph of text under the heading.\n";

/** The page's `body` as the frame computes it: its colours and the tokens, read in the frame. */
async function bodyLook(opened: Opened): Promise<{ classes: string; kind: string | null; background: string; color: string; tokens: Record<string, string> }> {
  return opened.frame().evaluate((names) => {
    const style = getComputedStyle(document.body);
    const tokens: Record<string, string> = {};
    for (const name of names) tokens[name] = style.getPropertyValue(name).trim();
    return {
      classes: document.body.className,
      kind: document.documentElement.getAttribute("data-sphinx-preview-theme"),
      background: style.backgroundColor,
      color: style.color,
      tokens,
    };
  }, THEME_TOKEN_NAMES.map((name) => `${STUDIO_TOKEN_PREFIX}${name}`));
}

const rgb = (hex: string): string => { const { red, green, blue } = colourOf(hex); return `rgb(${red}, ${green}, ${blue})`; };

/** The colour of the page's background in the screenshot of the frame (below the content), and the one of the heading's text. */
async function pixels(opened: Opened): Promise<{ background: Colour; text: Colour }> {
  const frame = readPng(await opened.page.locator("#frame").screenshot());
  const background = colourAt(frame, frame.width - 6, frame.height - 6);
  const heading = readPng(await opened.frame().locator("h1").first().screenshot());
  let text = background;
  let distance = -1;
  for (let y = 0; y < heading.height; y += 1) {
    for (let x = 0; x < heading.width; x += 1) {
      const colour = colourAt(heading, x, y);
      const difference = Math.abs(luminance(colour) - luminance(background));
      if (difference > distance) { distance = difference; text = colour; }
    }
  }
  return { background, text };
}

const near = (actual: Colour, expected: Colour, what: string, tolerance = 4): void => {
  for (const channel of ["red", "green", "blue"] as const) {
    assert.ok(Math.abs(actual[channel] - expected[channel]) <= tolerance, `${what}: ${JSON.stringify(actual)} is not ${JSON.stringify(expected)}`);
  }
};

async function inFrame(
  t: Parameters<typeof launch>[0], markdown: string, options: PageOptions,
  body: (opened: Opened, navigations: () => number) => Promise<void>,
): Promise<void> {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await builtPage(markdown, options);
    const opened = await open(browser, assembleStandalonePage(page.html, page.nonce, lookup()));
    try {
      let navigations = 0;
      opened.page.on("framenavigated", () => { navigations += 1; });
      await opened.frame().waitForSelector("h1");
      await eventually(async () => (await bodyLook(opened)).kind !== null, "the page records its theme kind");
      await body(opened, () => navigations);
      assert.deepEqual(unexpected(opened.problems), [], "no request by URL, no policy violation, no other console error");
    } finally {
      await opened.close();
    }
  } finally {
    await browser.close();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-033#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-033#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-034#S1
test("the same frame shows the light theme, then the dark one after a themeChanged, with no reload", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  await inFrame(t, MARKDOWN, { themeKind: 1, previewThemeMode: "current" }, async (opened, navigations) => {
    await opened.frame().evaluate(() => { (window as unknown as { loaded: string }).loaded = "the first load"; });
    const before = navigations();

    for (const [theme, kind, className] of [["light", 1, "vscode-light"], ["dark", 2, "vscode-dark"]] as const) {
      if (theme === "dark") await opened.send({ type: "themeChanged", ...IDENTITY, themeKind: kind });
      await eventually(async () => (await bodyLook(opened)).classes.includes(className), `the body is ${className}`);
      const tokens = STANDALONE_THEMES[theme];
      const look = await bodyLook(opened);
      assert.equal(look.classes.split(/\s+/u).filter((name) => name.startsWith("vscode-")).join(" "), className, "the body has the one class of the theme");
      assert.equal(look.kind, String(kind), "the page records the theme kind");
      assert.equal(look.background, rgb(tokens["editor-background"]));
      assert.equal(look.color, rgb(tokens["editor-foreground"]));
      for (const name of THEME_TOKEN_NAMES) {
        assert.equal(look.tokens[`${STUDIO_TOKEN_PREFIX}${name}`]?.toLowerCase(), tokens[name].toLowerCase(), `${theme}: the token ${name}`);
      }
      // What the reader sees: the background below the content and the heading's ink, in pixels.
      await eventually(async () => {
        const seen = await pixels(opened);
        return Math.abs(luminance(seen.background) - luminance(colourOf(tokens["editor-background"]))) < 0.01;
      }, `the pixels of the ${theme} background`);
      const seen = await pixels(opened);
      near(seen.background, colourOf(tokens["editor-background"]), `${theme} background`);
      assert.ok(Math.abs(luminance(seen.text) - luminance(colourOf(tokens["editor-foreground"]))) < 0.08,
        `${theme} text ${JSON.stringify(seen.text)} is the foreground ${tokens["editor-foreground"]}`);
    }

    assert.equal(await opened.frame().evaluate(() => (window as unknown as { loaded: string }).loaded), "the first load", "the page was not loaded again");
    assert.equal(navigations(), before, "the frame did not navigate");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-033#S3
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-034#S3
test("the Cream mode keeps painting on top of the host's theme, and the Current mode shows the host's theme", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  await inFrame(t, MARKDOWN, { themeKind: 1, previewThemeMode: "cream" }, async (opened) => {
    await eventually(async () => (await bodyLook(opened)).background === rgb(CREAM.background), "the page is Cream");
    assert.equal((await bodyLook(opened)).color, rgb(CREAM.foreground));
    near((await pixels(opened)).background, colourOf(CREAM.background), "cream background");

    // A theme change of the host does not take the forced mode off.
    await opened.send({ type: "themeChanged", ...IDENTITY, themeKind: 2 });
    await eventually(async () => (await bodyLook(opened)).classes.includes("vscode-dark"), "the body is dark");
    assert.equal((await bodyLook(opened)).background, rgb(CREAM.background), "still Cream");
    near((await pixels(opened)).background, colourOf(CREAM.background), "cream background after the change");

    // The next click of the theme button gives the host's theme back (Cream, then Current).
    await opened.frame().click("[data-sphinx-preview-toolbar-collapse]");
    await opened.frame().click("[data-sphinx-preview-theme-toggle]");
    await eventually(async () => (await bodyLook(opened)).background === rgb(STANDALONE_THEMES.dark["editor-background"]), "the page shows the host's dark theme");
    near((await pixels(opened)).background, colourOf(STANDALONE_THEMES.dark["editor-background"]), "dark background in the Current mode");
  });
});
