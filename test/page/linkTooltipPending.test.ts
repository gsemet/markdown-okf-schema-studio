/**
 * The tooltip of a frontmatter link which has the keyboard while its file is still being resolved:
 * the page has no tooltip to show yet, and shows it on the resolved link unless the reader turned
 * away in between. The module runs over a few fake elements: a walk cannot hold a link pending.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { installLinkTooltip } from "../../src/page/features/linkTooltip";
import { RuntimeElement } from "./runtimeHarness";

type Listener = (event: { target?: unknown; key?: string }) => void;

/** A tooltip module over one field row, whose link `render` replaces as a new table does. */
function setup() {
  const windowState = { scrollY: 0 };
  const listeners = new Map<string, Listener[]>();
  const frames: Array<() => void> = [];
  const open = new Set<unknown>();
  const listen = (type: string, listener: Listener): void => {
    listeners.set(type, [...listeners.get(type) ?? [], listener]);
  };
  const dispatch = (type: string, event: Parameters<Listener>[0] = {}): void => {
    for (const listener of listeners.get(type) ?? []) listener(event);
  };
  let link: RuntimeElement | undefined;
  const row = new RuntimeElement({ "data-okf-field": "implemented" }, windowState, 90, 20, "tr");
  const document = {
    activeElement: undefined as RuntimeElement | undefined,
    addEventListener: listen,
    querySelectorAll: () => [row],
    createElement: () => {
      const tooltip = new RuntimeElement({}, windowState, 0, 20, "div");
      tooltip.remove = () => { open.delete(tooltip); };
      return tooltip;
    },
    body: { appendChild: (element: unknown) => { open.add(element); } },
  };
  const window = {
    innerWidth: 900,
    innerHeight: 600,
    addEventListener: listen,
    requestAnimationFrame: (callback: () => void) => frames.push(callback),
  };
  const linkTooltip = installLinkTooltip(document as unknown as Document, window as unknown as Window & typeof globalThis);

  /** The row gets a new link, `pending` or resolved. */
  const render = (status: "pending" | "valid"): RuntimeElement => {
    const next = new RuntimeElement({
      class: "okf-frontmatter-link", "data-okf-link-status": status, title: status + " fields",
    }, windowState, 90, 20, "a");
    Object.assign(next, { classList: { contains: (name: string) => name === "okf-frontmatter-link" } });
    next.parentElement = row;
    next.focus = () => {
      if (document.activeElement === next) return;
      document.activeElement = next;
      dispatch("focusin", { target: next });
    };
    link = next;
    row.querySelectorAll = () => [next];
    return next;
  };
  return {
    dispatch,
    render,
    tooltips: () => open.size,
    nextFrame: () => { for (const frame of frames.splice(0)) frame(); },
    /** The table is replaced, as the two callers of `keepFocus` do it. */
    swap: (status: "pending" | "valid") => {
      const restore = linkTooltip.keepFocus();
      linkTooltip.close();
      render(status);
      restore?.();
      assert.equal(document.activeElement, link, "the new link has the focus");
    },
  };
}

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S7
test("a link focused while its file is resolved shows its tooltip once resolved", () => {
  const page = setup();
  page.render("pending").focus();
  page.dispatch("scroll"); // The focus's own, which brings the link into view.
  page.nextFrame();
  assert.equal(page.tooltips(), 0, "no tooltip while pending");
  page.swap("pending");
  page.swap("valid");
  assert.equal(page.tooltips(), 1, "the resolved link has its tooltip");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S8
test("a pending link the reader turned away from gets no tooltip once resolved", () => {
  for (const [name, type, event] of [["Escape", "keydown", { key: "Escape" }], ["scroll", "scroll", {}]] as const) {
    const page = setup();
    page.render("pending").focus();
    page.nextFrame();
    page.dispatch(type, event);
    page.swap("valid");
    assert.equal(page.tooltips(), 0, name);
  }
});
