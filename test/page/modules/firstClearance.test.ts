import * as assert from "node:assert/strict";
import { test } from "node:test";

import { installFirstClearance } from "../../../src/page/modules/firstClearance";

function rect(top: number, left: number, width: number, height: number) {
  return { top, left, right: left + width, bottom: top + height, width, height };
}

type Rect = ReturnType<typeof rect>;
type Kind = "frame" | "start" | "properties" | "none";

/** A fake page: one column, one toolbar, and the first element of the given kind (its rectangles). */
function setup(
  column: Rect,
  toolbar: Rect,
  options: { scrollY?: number; kind?: Kind; box?: Rect; toggles?: Rect[]; others?: Rect[]; firstClear?: string; floatDisplay?: string } = {},
) {
  const published = new Map<string, string>();
  // The column's first block, with the computed clear the page's CSS gives it.
  const firstBlock = { clear: options.firstClear ?? "none", nextElementSibling: null, getBoundingClientRect: () => rect(40, 16, 361, 30) };
  // An empty label anchor row before it is skipped.
  const anchorRow = { nextElementSibling: firstBlock, getBoundingClientRect: () => rect(40, 16, 361, 0) };
  const content = { getBoundingClientRect: () => column, firstElementChild: anchorRow };
  const bar = { getBoundingClientRect: () => toolbar };
  const kind = options.kind ?? "none";
  const box = options.box ?? column;
  const element = { getBoundingClientRect: () => box };
  // The section starts at the 40px gap, over the column's width.
  const section = {
    getBoundingClientRect: () => rect(40, column.left, column.width, 300),
    querySelectorAll: (selector: string) =>
      (selector.includes(":not(") ? options.others ?? [] : options.toggles ?? [])
        .map((control) => ({ getBoundingClientRect: () => control })),
  };
  const document = {
    getElementById: (id: string) => (id === "sphinx-myst-preview-content" ? content : null),
    querySelector: (selector: string) => {
      if (selector === "[data-sphinx-preview-toolbar]") return bar;
      if (selector.endsWith(".sphinx-preview-block-editor--first")) return kind === "frame" ? element : null;
      if (selector.endsWith(".sphinx-preview-insert-point--first button")) return kind === "start" ? element : null;
      if (selector.endsWith("> [data-okf-properties]")) return kind === "properties" ? section : null;
      return null;
    },
    documentElement: { style: { setProperty: (name: string, value: string) => published.set(name, value) } },
  };
  const window = {
    scrollY: options.scrollY ?? 0,
    addEventListener: () => undefined,
    getComputedStyle: (element: unknown, pseudo?: string) => {
      if (element === firstBlock) return { clear: firstBlock.clear };
      if (pseudo === "::before") return { display: options.floatDisplay ?? "block" };
      return { paddingLeft: "16px", paddingRight: "16px" };
    },
  };
  const clearance = installFirstClearance(document as never, window as never);
  return { clearance, published };
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-019#S1
test("nothing is pushed when the toolbar is beside the column", () => {
  const { clearance, published } = setup(rect(0, 100, 600, 2000), rect(12, 800, 150, 72), { kind: "frame" });
  assert.equal(clearance.value(), 0);
  assert.equal(clearance.inset(), 0);
  assert.equal(published.get("--sphinx-preview-first-clearance"), "0px");
  assert.equal(published.get("--sphinx-preview-first-inset"), "0px");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-019#S3
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-072#S1
test("P3: an open first-block editor keeps its 40px gap and gives up the width the toolbar covers", () => {
  // Column 0..900 (content box 16..884), toolbar 600..850 down to 84: the editor loses 884 - 600 + 8.
  const { clearance, published } = setup(rect(0, 0, 900, 2000), rect(12, 600, 250, 72), { kind: "frame" });
  assert.equal(clearance.value(), 0);
  assert.equal(clearance.inset(), 292);
  assert.equal(published.get("--sphinx-preview-first-clearance"), "0px");
  assert.equal(published.get("--sphinx-preview-first-inset"), "292px");
  // The narrowed frame's palette is not under the toolbar: it keeps its place, not the toolbar's edge.
  assert.equal(published.get("--sphinx-preview-first-bar-bottom"), "0px");
  assert.equal(published.get("--sphinx-preview-toolbar-bottom"), "92px");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-072#S1
test("P3: a first-block editor in a pane too narrow to be narrowed is pushed below the toolbar", () => {
  const { clearance, published } = setup(rect(0, 0, 460, 2000), rect(12, 200, 250, 72), { kind: "frame" });
  // Toolbar bottom 84 + 8 margin - 0 content top - 40 gap.
  assert.equal(clearance.value(), 52);
  assert.equal(clearance.inset(), 0);
  assert.equal(published.get("--sphinx-preview-first-bar-bottom"), "92px");
});

test("P3: the Start writing button is pushed only when the button itself is under the toolbar", () => {
  const beside = setup(rect(0, 0, 900, 2000), rect(12, 600, 250, 72), { kind: "start", box: rect(40, 16, 105, 24) });
  assert.equal(beside.clearance.value(), 0);
  const under = setup(rect(0, 0, 460, 2000), rect(12, 200, 250, 72), { kind: "start", box: rect(40, 16, 300, 24) });
  assert.equal(under.clearance.value(), 52);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-019#S3
test("P3: a hidden Start writing button (the editor replaced it) counts as an open first-block editor", () => {
  const { clearance } = setup(rect(0, 0, 900, 2000), rect(12, 600, 250, 72), { kind: "start", box: rect(0, 0, 0, 0) });
  assert.equal(clearance.value(), 0);
  assert.equal(clearance.inset(), 292);
});

test("P3: a properties table with no control under the toolbar keeps its 40px gap", () => {
  const { clearance } = setup(rect(0, 0, 900, 2000), rect(12, 600, 250, 72), {
    kind: "properties",
    toggles: [rect(123, 700, 24, 24)],
    others: [rect(40, 16, 80, 24)],
  });
  assert.equal(clearance.value(), 0);
  assert.equal(clearance.inset(), 0);
});

test("P3: a Description toggle under the toolbar makes the table give up the toolbar's width", () => {
  const { clearance } = setup(rect(0, 0, 900, 2000), rect(12, 600, 250, 72), {
    kind: "properties",
    toggles: [rect(60, 800, 24, 24)],
  });
  assert.equal(clearance.value(), 0);
  assert.equal(clearance.inset(), 292);
});

test("P3: a left-aligned badge under the toolbar in a narrow pane is pushed below it", () => {
  const { clearance } = setup(rect(0, 0, 460, 2000), rect(12, 200, 250, 72), {
    kind: "properties",
    others: [rect(45, 250, 60, 24)],
  });
  // Badge top 45, toolbar bottom 84 + 8 margin.
  assert.equal(clearance.value(), 47);
});

test("a toolbar that ends above the 40px gap needs no clearance and no inset", () => {
  const { clearance } = setup(rect(0, 0, 460, 2000), rect(0, 200, 250, 20), { kind: "frame" });
  assert.equal(clearance.value(), 0);
  assert.equal(clearance.inset(), 0);
});

test("the content top is measured in document coordinates", () => {
  const { clearance } = setup(rect(-300, 0, 460, 2000), rect(12, 200, 250, 72), { kind: "frame", scrollY: 300 });
  assert.equal(clearance.value(), 52);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-072#S2
test("P4: the toolbar's bottom edge is published for the sticky palette only where it overlaps the column", () => {
  const overlap = setup(rect(0, 0, 460, 2000), rect(12, 200, 250, 72));
  // Toolbar bottom 84 + 8 margin.
  assert.equal(overlap.published.get("--sphinx-preview-toolbar-bottom"), "92px");
  const beside = setup(rect(0, 100, 600, 2000), rect(12, 800, 150, 72));
  assert.equal(beside.published.get("--sphinx-preview-toolbar-bottom"), "0px");
});

/** A page whose leading properties table can change after the install, with every observer captured. */
function dynamicPage() {
  const published = new Map<string, string>();
  const column = rect(0, 0, 900, 2000);
  const toolbar = rect(12, 700, 188, 102);
  const state = { toggles: [] as Rect[], section: { id: 1 } as object, now: 1_000 };
  const section = (identity: object) => ({
    identity,
    getBoundingClientRect: () => rect(40, 0, 900, 300),
    querySelectorAll: (selector: string) => (selector.includes(":not(") ? [] : state.toggles)
      .map((control) => ({ getBoundingClientRect: () => control })),
  });
  const sections = new Map<object, ReturnType<typeof section>>();
  const currentSection = () => {
    if (!sections.has(state.section)) sections.set(state.section, section(state.section));
    return sections.get(state.section);
  };
  const document = {
    getElementById: () => ({ getBoundingClientRect: () => column }),
    querySelector: (selector: string) => {
      if (selector === "[data-sphinx-preview-toolbar]") return { getBoundingClientRect: () => toolbar };
      if (selector.endsWith(".sphinx-preview-insert-point--first button")) return null;
      if (selector.endsWith("> [data-okf-properties]")) return currentSection();
      return null;
    },
    documentElement: { style: { setProperty: (name: string, value: string) => published.set(name, value) } },
  };
  const listeners = new Map<string, () => void>();
  const timers: Array<{ at: number; run: () => void }> = [];
  const window = {
    scrollY: 0,
    addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
    getComputedStyle: () => ({ paddingLeft: "16px", paddingRight: "16px" }),
    setTimeout: (run: () => void, delay: number) => { timers.push({ at: state.now + delay, run }); return timers.length; },
  };
  const observers: Array<{ callback: () => void; targets: unknown[] }> = [];
  const globals = globalThis as Record<string, unknown>;
  const saved = { ro: globals.ResizeObserver, mo: globals.MutationObserver, now: Date.now };
  globals.ResizeObserver = class {
    entry = { callback: undefined as unknown as () => void, targets: [] as unknown[] };
    constructor(callback: () => void) { this.entry.callback = callback; observers.push(this.entry); }
    observe(target: unknown) { this.entry.targets.push(target); }
    disconnect() { this.entry.targets = []; }
  };
  globals.MutationObserver = class { constructor() {} observe() {} };
  Date.now = () => state.now;
  const restore = (): void => {
    globals.ResizeObserver = saved.ro;
    globals.MutationObserver = saved.mo;
    Date.now = saved.now;
  };
  const clearance = installFirstClearance(document as never, window as never);
  return { clearance, published, state, listeners, timers, observers, currentSection, restore };
}

test("a change inside a burst of skipped updates is measured by one trailing update", (context) => {
  const page = dynamicPage();
  context.after(page.restore);
  assert.equal(page.clearance.inset(), 0);
  // A busy first second: more than 200 updates, then the Description toggle appears under the toolbar.
  for (let index = 0; index < 205; index += 1) page.listeners.get("resize")?.();
  page.state.toggles = [rect(79, 851, 24, 24)];
  page.listeners.get("resize")?.();
  page.listeners.get("resize")?.();
  assert.equal(page.clearance.inset(), 0, "the update was skipped by the limiter");
  assert.equal(page.timers.length, 1, "one trailing update is scheduled, not one per skipped update");
  page.state.now += 1_001;
  page.timers[0]?.run();
  // Column content box 16..884, toolbar from 700: the table gives up 884 - 700 + 8.
  assert.equal(page.clearance.inset(), 192);
  assert.equal(page.published.get("--sphinx-preview-first-inset"), "192px");
});

test("the leading properties table is observed itself, also after it is replaced", (context) => {
  const page = dynamicPage();
  context.after(page.restore);
  const sectionObserver = page.observers[0];
  assert.ok(sectionObserver, "a section observer exists");
  assert.deepEqual(sectionObserver.targets, [page.currentSection()], "the section is observed");
  // The table grows a visible toggle without resizing the column: only the section observer sees it.
  page.state.toggles = [rect(79, 851, 24, 24)];
  assert.equal(page.clearance.inset(), 0);
  sectionObserver.callback();
  assert.equal(page.clearance.inset(), 192);
  // The section is replaced (a properties patch): the next update observes the new one.
  const previous = page.currentSection();
  page.state.section = { id: 2 };
  page.listeners.get("resize")?.();
  assert.notEqual(page.currentSection(), previous);
  assert.deepEqual(sectionObserver.targets, [page.currentSection()]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-019#S7
test("a late load or font settlement measures again", (context) => {
  const page = dynamicPage();
  context.after(page.restore);
  page.state.toggles = [rect(79, 851, 24, 24)];
  assert.equal(page.clearance.inset(), 0);
  page.listeners.get("load")?.();
  assert.equal(page.clearance.inset(), 192);
});

test("a toolbar that reaches its final place without any observed event is measured on a later frame", () => {
  // CI run 39916805010: the toolbar grew to its final width after the last measurement and no
  // observer fired, so a Description toggle stayed under it with no inset published.
  const published = new Map<string, string>();
  const column = rect(0, 0, 900, 2000);
  const state = { toolbar: rect(12, 840, 46, 102) };
  const toggle = rect(79, 795, 24, 24);
  const section = {
    getBoundingClientRect: () => rect(40, 0, 900, 300),
    querySelectorAll: (selector: string) => (selector.includes(":not(") ? [] : [toggle])
      .map((control) => ({ getBoundingClientRect: () => control })),
  };
  const document = {
    getElementById: () => ({ getBoundingClientRect: () => column }),
    querySelector: (selector: string) => {
      if (selector === "[data-sphinx-preview-toolbar]") return { getBoundingClientRect: () => state.toolbar };
      if (selector.endsWith("> [data-okf-properties]")) return section;
      return null;
    },
    documentElement: { style: { setProperty: (name: string, value: string) => published.set(name, value) } },
  };
  const frames: Array<() => void> = [];
  const window = {
    scrollY: 0,
    addEventListener: () => undefined,
    getComputedStyle: () => ({ paddingLeft: "16px", paddingRight: "16px" }),
    requestAnimationFrame: (run: () => void) => frames.push(run),
  };
  const clearance = installFirstClearance(document as never, window as never);
  assert.equal(clearance.inset(), 0, "the narrow toolbar is not over the toggle");
  state.toolbar = rect(12, 752, 134, 102); // the final layout, with no event
  frames.shift()?.();
  assert.equal(clearance.inset(), 140, "the next frame measures the final toolbar");
  assert.equal(published.get("--sphinx-preview-first-inset"), "140px");
  let guard = 0;
  while (frames.length > 0 && guard < 1_000) { frames.shift()?.(); guard += 1; }
  assert.ok(guard < 1_000, "the frame loop stops once the layout is quiet");
});

test("CR 041: describe() tells a stale published clearance from the layout it measures now", () => {
  // The diagnostics a visual failure prints: published values, a fresh measurement and the event
  // that measured last. A layout change that no observed event reported shows as a difference.
  const column = rect(0, 0, 900, 2000);
  const state = { toolbar: rect(12, 840, 46, 102) };
  const toggle = rect(79, 795, 24, 24);
  const section = {
    getBoundingClientRect: () => rect(40, 0, 900, 300),
    querySelectorAll: (selector: string) => (selector.includes(":not(") ? [] : [toggle])
      .map((control) => ({ getBoundingClientRect: () => control })),
  };
  const document = {
    getElementById: () => ({ getBoundingClientRect: () => column }),
    querySelector: (selector: string) => {
      if (selector === "[data-sphinx-preview-toolbar]") return { getBoundingClientRect: () => state.toolbar };
      if (selector.endsWith("> [data-okf-properties]")) return section;
      return null;
    },
    documentElement: { style: { setProperty: () => undefined } },
  };
  const listeners = new Map<string, () => void>();
  const window = {
    scrollY: 0,
    addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
    getComputedStyle: () => ({ paddingLeft: "16px", paddingRight: "16px" }),
  };
  const clearance = installFirstClearance(document as never, window as never);
  const before = clearance.describe();
  assert.equal(before.lastTrigger, "install");
  assert.equal(before.published.inset, 0);
  assert.deepEqual(before.measuredNow, { clearance: 0, inset: 0, bottom: 122 });
  state.toolbar = rect(12, 752, 134, 102); // moved, and nothing reported it
  const stale = clearance.describe();
  assert.equal(stale.published.inset, 0, "describe() never publishes");
  assert.equal(stale.measuredNow.inset, 140, "the fresh measurement shows the missed change");
  listeners.get("resize")?.();
  const after = clearance.describe();
  assert.equal(after.published.inset, 140);
  assert.equal(after.lastTrigger, "window resize");
  assert.equal(after.lastChangeTrigger, "window resize");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-024#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-024#S3
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-024#S4
test("CR 226: the part of the toolbar inside a narrow column is published as the size of the text float", () => {
  // A 393 px pane: column 0..393 (content box 16..377), expanded toolbar 277..379 from 12 to 178.
  const narrow = setup(rect(0, 0, 393, 2000), rect(12, 277, 102, 166));
  // Width 377 - 277 + 8; height 178 + 8 from the content top.
  assert.equal(narrow.published.get("--sphinx-preview-toolbar-float-width"), "108px");
  assert.equal(narrow.published.get("--sphinx-preview-toolbar-float-height"), "186px");
  // Scrolled by 300 px (the column top at -300): the same float, measured in document coordinates.
  const scrolled = setup(rect(-300, 0, 393, 2000), rect(12, 277, 102, 166), { scrollY: 300 });
  assert.equal(scrolled.published.get("--sphinx-preview-toolbar-float-width"), "108px");
  assert.equal(scrolled.published.get("--sphinx-preview-toolbar-float-height"), "186px");
  // A collapsed toolbar (one row) reserves its own, smaller rectangle.
  const collapsed = setup(rect(0, 0, 393, 2000), rect(12, 337, 42, 42));
  assert.equal(collapsed.published.get("--sphinx-preview-toolbar-float-width"), "48px");
  assert.equal(collapsed.published.get("--sphinx-preview-toolbar-float-height"), "62px");
});

test("CR 226: a toolbar beside the column reserves no float", () => {
  const beside = setup(rect(0, 100, 600, 2000), rect(12, 800, 150, 166));
  assert.equal(beside.published.get("--sphinx-preview-toolbar-float-width"), "0px");
  assert.equal(beside.published.get("--sphinx-preview-toolbar-float-height"), "0px");
});

test("CR 226: an interactive first element keeps its own remedy and the float is 0", () => {
  const toolbar = rect(12, 277, 102, 166);
  const cases: Array<[Kind, Rect | undefined]> = [
    ["frame", undefined],
    ["start", rect(40, 16, 300, 24)],
    ["start", rect(0, 0, 0, 0)],
    ["properties", undefined],
  ];
  for (const [kind, box] of cases) {
    const { published } = setup(rect(0, 0, 393, 2000), toolbar, { kind, box });
    assert.equal(published.get("--sphinx-preview-toolbar-float-width"), "0px", kind);
    assert.equal(published.get("--sphinx-preview-toolbar-float-height"), "0px", kind);
  }
});

test("CR 226: a toolbar nearer the column's left edge reserves no float on the physical right", () => {
  // A right-to-left root would put the toolbar at the left: the right float would cover the wrong side.
  const left = setup(rect(0, 0, 393, 2000), rect(12, 14, 102, 166));
  assert.equal(left.published.get("--sphinx-preview-toolbar-float-width"), "0px");
  assert.equal(left.published.get("--sphinx-preview-toolbar-float-height"), "0px");
});

test("CR 226: a first block that is a box (it clears the float) keeps its 40px gap and the float is 0", () => {
  const toolbar = rect(12, 277, 102, 166);
  const box = setup(rect(0, 0, 393, 2000), toolbar, { firstClear: "right" });
  assert.equal(box.published.get("--sphinx-preview-toolbar-float-width"), "0px");
  assert.equal(box.published.get("--sphinx-preview-toolbar-float-height"), "0px");
  // A heading or a paragraph first (no clear): the float is published.
  const text = setup(rect(0, 0, 393, 2000), toolbar, { firstClear: "none" });
  assert.equal(text.published.get("--sphinx-preview-toolbar-float-width"), "108px");
});

test("CR 226: no float is published when the page's CSS hides it (a document with an aligned float)", () => {
  const hidden = setup(rect(0, 0, 393, 2000), rect(12, 277, 102, 166), { floatDisplay: "none" });
  assert.equal(hidden.published.get("--sphinx-preview-toolbar-float-width"), "0px");
  assert.equal(hidden.published.get("--sphinx-preview-toolbar-float-height"), "0px");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-019#S4
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-019#S5
test("a leading properties table too narrow to be shortened is pushed down instead (inset 0)", () => {
  // 460 px column, toolbar from 200 px reaching down to 84 px, a right-aligned toggle under it:
  // narrowing the table would leave less than 320 px, so the clearance moves it down.
  const { clearance, published } = setup(rect(0, 0, 460, 2000), rect(12, 200, 250, 72), {
    kind: "properties",
    toggles: [rect(45, 410, 24, 24)],
  });
  assert.equal(clearance.inset(), 0, "the table is not shortened");
  assert.ok(clearance.value() > 0, "it is pushed down below the toolbar");
  assert.equal(published.get("--sphinx-preview-first-inset"), "0px");
});
