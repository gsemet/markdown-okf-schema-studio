/**
 * The look of a pending frontmatter link, in Chromium on the real preview. Since CR-581 the pending
 * link is an anchor, so that it can be followed before its resolution ends; it keeps the look it had
 * as plain text: its text, its underline and its spinner take the colour of the cell around it, in
 * every theme mode and in every state of the pointer, and it shows no outline unless it has the
 * keyboard focus. An anchor would otherwise take the link colour of the page and of the host's
 * webview styles (copied below from VS Code's), and the host's outline on a mouse focus.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page } from "playwright-core";

import type { FrontmatterLinkResult } from "../../src/core/frontmatter/fileLinks";
import type { FrontmatterResult } from "../../src/core/frontmatter/okfFrontmatter";
import { PROPERTIES_CSS } from "../../src/core/preview/styles/propertiesStyles";
import { buildPage, drawn, launch, openPage } from "./chromiumPage";

const PENDING: FrontmatterLinkResult = {
  value: "docs/pending.md",
  fieldPath: "reference",
  arrayIndex: undefined,
  syntax: "plain",
  resolution: "document-relative",
  target: "docs/pending.md",
  normalizedTarget: "docs/pending.md",
  resolvedPath: undefined,
  query: undefined,
  fragment: undefined,
  label: undefined,
  status: "pending",
  code: undefined,
  severity: undefined,
  message: "",
};

const PROPERTIES: FrontmatterResult = {
  present: true,
  fields: [{
    name: "reference",
    value: PENDING.value,
    valueKind: "scalar",
    nullable: false,
    fieldType: "text",
    doc: null,
    enums: null,
    issues: [],
    known: true,
    linkResults: [PENDING],
  }],
  orderMode: "yaml",
  schemaFound: false,
  missingRequiredFields: [],
  info: [],
  summary: { errors: 0, warnings: 0, infos: 0 },
};

/** The link rules of the default styles VS Code gives every webview, before the page's own. */
const VSCODE_WEBVIEW_LINK_STYLES = `
a, a code { color: var(--vscode-textLink-foreground); }
a:hover { color: var(--vscode-textLink-activeForeground); }
a:focus, input:focus, select:focus, textarea:focus { outline: 1px solid -webkit-focus-ring-color; outline-offset: -1px; }
`;

/** The theme variables a VS Code host sets: the text and the two link colours all differ. */
const HOSTS = {
  dark: { "editor-foreground": "#cccccc", "textLink-foreground": "#4daafc", "textLink-activeForeground": "#4daafc" },
  light: { "editor-foreground": "#3b3b3b", "textLink-foreground": "#005fb8", "textLink-activeForeground": "#005fb8" },
};

const LINK = "[data-okf-properties] [data-okf-link-status=\"pending\"]";

interface Look {
  cell: string;
  link: string;
  text: string;
  underline: string;
  spinner: string;
  decoration: string;
  outline: string;
  linkToken: string;
  states: string[];
}

/** The computed look of the pending link and the states it is in. */
function look(page: Page): Promise<Look> {
  return page.evaluate((selector) => {
    const link = document.querySelector(selector)!;
    const text = link.querySelector(".okf-link-pending-text")!;
    const spinner = link.querySelector(".okf-link-spinner")!;
    const style = (element: Element) => getComputedStyle(element);
    const probe = document.createElement("span");
    probe.style.color = "var(--studio-textLink-foreground)";
    link.parentElement!.append(probe);
    const linkToken = style(probe).color;
    probe.remove();
    return {
      cell: style(link.parentElement!).color,
      link: style(link).color,
      text: style(text).color,
      underline: style(text).borderBottomColor,
      spinner: style(spinner).borderTopColor,
      decoration: `${style(link).textDecorationLine} ${style(text).textDecorationLine}`,
      outline: style(link).outlineStyle,
      linkToken,
      states: [":hover", ":active", ":focus", ":focus-visible"].filter((state) => link.matches(state)),
    };
  }, LINK);
}

/** Every colour of the link is the cell's, which is not the link colour of the theme. */
function assertTextColour(shown: Look, where: string): void {
  assert.notEqual(shown.linkToken, shown.cell, `${where}: the theme's link colour differs from the text colour`);
  assert.deepEqual(
    { link: shown.link, text: shown.text, underline: shown.underline, spinner: shown.spinner },
    { link: shown.cell, text: shown.cell, underline: shown.cell, spinner: shown.cell },
    `${where}: the pending link takes the colour of its cell`,
  );
  assert.equal(shown.decoration, "none none", `${where}: no text decoration`);
}

/** The look at rest, under the pointer, pressed, then with the keyboard focus. */
async function assertStates(page: Page, where: string): Promise<void> {
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await drawn(page);
  const rest = await look(page);
  assert.deepEqual(rest.states, [], `${where}: at rest`);
  assertTextColour(rest, `${where}, at rest`);
  assert.equal(rest.outline, "none", `${where}, at rest: no outline`);

  const box = (await page.locator(LINK).boundingBox())!;
  await page.mouse.move(box.x + 4, box.y + box.height / 2);
  await drawn(page);
  const hovered = await look(page);
  assert.deepEqual(hovered.states, [":hover"], `${where}: under the pointer`);
  assertTextColour(hovered, `${where}, under the pointer`);
  assert.equal(hovered.outline, "none", `${where}, under the pointer: no outline`);

  await page.mouse.down();
  await drawn(page);
  const pressed = await look(page);
  await page.mouse.move(0, 0);
  await page.mouse.up();
  assert.deepEqual(pressed.states, [":hover", ":active", ":focus"], `${where}: pressed, focused by the pointer`);
  assertTextColour(pressed, `${where}, pressed`);
  assert.equal(pressed.outline, "none", `${where}, pressed: no outline on a pointer focus`);

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Shift");
  await page.locator(LINK).focus();
  await drawn(page);
  const keyboard = await look(page);
  assert.ok(keyboard.states.includes(":focus-visible"), `${where}: focused with the keyboard`);
  assertTextColour(keyboard, `${where}, keyboard focus`);
  assert.equal(keyboard.outline, "solid", `${where}, keyboard focus: the focus ring is shown`);
}

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-063#S5
test("a pending frontmatter link keeps the colour of its cell in every theme and state, with a focus ring only from the keyboard", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage("Intro.\n", PROPERTIES));
    await page.evaluate((css) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets = [sheet, ...document.adoptedStyleSheets];
    }, VSCODE_WEBVIEW_LINK_STYLES);
    assert.equal(await page.locator(LINK).evaluate((element) => element.tagName), "A", "the pending link is an anchor");

    for (const [host, variables] of Object.entries(HOSTS)) {
      await page.evaluate(([host, variables]) => {
        document.documentElement.setAttribute("data-sphinx-preview-theme-mode", "current");
        document.body.classList.remove("vscode-dark", "vscode-light");
        document.body.classList.add(`vscode-${host}`);
        for (const [name, value] of Object.entries(variables)) document.documentElement.style.setProperty(`--vscode-${name}`, value);
      }, [host, variables] as const);
      await assertStates(page, `current mode, ${host} host`);
    }
    for (const mode of ["dark", "white", "cream"]) {
      await page.evaluate((mode) => document.documentElement.setAttribute("data-sphinx-preview-theme-mode", mode), mode);
      await assertStates(page, `${mode} mode`);
    }
  } finally {
    await browser.close();
  }
});

// A visited link's colour is never reported by the browser, so this state is read from the rules.
// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-063#S5
test("a visited pending frontmatter link keeps the colour of its cell", () => {
  const css = PROPERTIES_CSS.replace(/\/\*[\s\S]*?\*\//gu, "");
  const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)]
    .find((match) => match[1]!.split(",").some((selector) => selector.trim().endsWith(".okf-frontmatter-link.okf-link-pending:visited")));
  assert.ok(rule, "a rule sets the look of a visited pending link");
  assert.match(rule[2]!, /(?:^|;)\s*color:\s*inherit\s*(?:;|$)/u);
  assert.match(rule[1]!, /^\s*#sphinx-myst-preview-content \[data-okf-properties\] /u, "under the content id, above any link rule");
});
