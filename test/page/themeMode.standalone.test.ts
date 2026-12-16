/**
 * The theme switch of a standalone page (`src/page/features/themeMode.ts`): `themeChanged` swaps the
 * class of `body` when the page holds the standalone token sets, and only records the theme kind on
 * a page of VS Code, which has no such element.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { PreviewRuntimeContext } from "../../src/core/protocol/bootContext";
import { installThemeMode } from "../../src/page/features/themeMode";

type Listener = (message: unknown) => void;

function page(standalone: boolean, bodyClasses: string[]) {
  const attributes = new Map<string, string>();
  const classes = new Set(bodyClasses);
  const listeners = new Map<string, Listener>();
  const root = { setAttribute: (name: string, value: string) => attributes.set(name, value) };
  const body = {
    ...root,
    classList: {
      contains: (name: string) => classes.has(name),
      add: (...names: string[]) => names.forEach((name) => classes.add(name)),
      remove: (...names: string[]) => names.forEach((name) => classes.delete(name)),
    },
  };
  const document = {
    querySelector: (selector: string) => (standalone && selector.startsWith("style[data-studio-theme-tokens") ? {} : null),
    documentElement: root,
    body,
  };
  const router = { on: (type: string, listener: Listener) => { listeners.set(type, listener); } };
  const theme = installThemeMode(document as never, {} as never, router as never, {
    host: { postMessage: () => undefined },
    context: {} as PreviewRuntimeContext,
    savedState: undefined,
    themeSwitch: () => undefined,
  } as never);
  return { theme, attributes, classes };
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-034#S1
test("a theme change swaps the theme class of the body of a standalone page, and records the kind", () => {
  const { theme, attributes, classes } = page(true, ["keep", "vscode-light"]);
  theme.applyTheme(2);
  assert.deepEqual([...classes].sort(), ["keep", "vscode-dark"]);
  assert.equal(attributes.get("data-sphinx-preview-theme"), "2");
  theme.applyTheme(1);
  assert.deepEqual([...classes].sort(), ["keep", "vscode-light"]);
  theme.applyTheme(3);
  assert.ok(classes.has("vscode-dark") && !classes.has("vscode-light"), "high contrast dark is dark");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-034#S4
test("a page of VS Code only records the theme kind: its body classes are not touched", () => {
  const { theme, attributes, classes } = page(false, ["vscode-light", "keep"]);
  theme.applyTheme(2);
  assert.deepEqual([...classes].sort(), ["keep", "vscode-light"]);
  assert.equal(attributes.get("data-sphinx-preview-theme"), "2");
});
