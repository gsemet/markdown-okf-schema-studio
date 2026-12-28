/**
 * The preview's colours on several hosts, on the real built page in Chromium: the forced modes paint
 * the same on the default dark and light VS Code themes and on a host with its own palette, and a
 * theme variable the host does not set leaves the fallback of the rule.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { THEMES } from "../visual/themes";
import { buildPage, closePages, fileBrowser, openPage, TIMEOUT_MS } from "./chromiumPage";

const EXPECTED = {
  dark: ["rgb(30, 30, 30)", "rgb(212, 212, 212)"],
  white: ["rgb(255, 255, 255)", "rgb(31, 31, 31)"],
  cream: ["rgb(245, 241, 232)", "rgb(43, 42, 39)"],
} as const;

const variablesOf = (id: string): Record<string, string> => ({ ...THEMES.find((theme) => theme.id === id)!.variables });

/** A host that maps the tokens to its own palette, as an embedding application does. */
const OWN_PALETTE: Record<string, string> = {
  "--studio-editor-background": "#123456",
  "--studio-editor-foreground": "#abcdef",
  "--studio-editorWidget-background": "#654321",
  "--studio-textLink-foreground": "#fedcba",
};

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-028#S7
test("a forced mode paints the page and the toolbar the same on a dark host, a light host and a host with its own palette", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await fileBrowser(t);
  if (!browser) return;
  const pagePath = await buildPage("# Title\n\nText with a [link](https://example.com).\n");
  const hosts = { dark: variablesOf("dark"), light: variablesOf("light"), own: OWN_PALETTE };
  const toolbars = new Map<string, string>();
  try {
    for (const [host, variables] of Object.entries(hosts)) {
      const page = await openPage(browser, pagePath);
      // VS Code sets its variables as inline styles; a host with its own palette maps the tokens in a
      // style sheet of its own, after the page's (the page's content policy lets a script adopt one).
      await page.evaluate(([name, entries]) => {
        if (name !== "own") {
          for (const [variable, value] of Object.entries(entries)) document.body.style.setProperty(variable, value);
          return;
        }
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(`:root, body { ${Object.entries(entries).map(([variable, value]) => `${variable}: ${value};`).join(" ")} }`);
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      }, [host, variables] as const);
      for (const [mode, [background, foreground]] of Object.entries(EXPECTED)) {
        const colours = await page.evaluate((value) => {
          document.documentElement.setAttribute("data-sphinx-preview-theme-mode", value);
          const body = getComputedStyle(document.body);
          const toolbar = getComputedStyle(document.querySelector("[data-sphinx-preview-toolbar] button")!);
          return { page: [body.backgroundColor, body.color], toolbar: `${toolbar.backgroundColor} ${toolbar.color}` };
        }, mode);
        assert.deepEqual(colours.page, [background, foreground], `${mode} on the ${host} host`);
        const first = toolbars.get(mode);
        if (first === undefined) toolbars.set(mode, colours.toolbar);
        else assert.equal(colours.toolbar, first, `${mode} toolbar on the ${host} host`);
      }
    }
  } finally {
    await closePages(browser);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-030#S2
test("a theme variable the host does not set leaves the fallback written in the rule", { timeout: 2 * TIMEOUT_MS }, async (t) => {
  const browser = await fileBrowser(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage("# Title\n"));
    const read = (): Promise<string> => page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement("span"));
      probe.style.color = "var(--studio-editor-foreground, rgb(1, 2, 3))";
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    });
    assert.equal(await read(), "rgb(1, 2, 3)", "unset on the host: the token is unset");
    await page.evaluate(() => { document.body.style.setProperty("--vscode-editor-foreground", "rgb(4, 5, 6)"); });
    assert.equal(await read(), "rgb(4, 5, 6)", "set on the host: the token takes it");
  } finally {
    await closePages(browser);
  }
});
