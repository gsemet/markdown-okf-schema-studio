import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { createMappedBlocks } from "../../src/page/features/mappedBlocks";
import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import { altKey, MOVE_IDENTIFIERS, noop, patchMessage } from "./runtimeTestSupport";

/**
 * The page scans of an action in edit mode (a read of every mapped block of the page) do not grow
 * with the number of blocks: each action runs on a small page and on a page several times larger and
 * reads the page the same number of times on both. No test here reads a clock.
 */

/** The groups a page adds to the default blocks (lines 1, 50 and 100): small, then large. */
const SIZES = [3, 18] as const;

const SELECTED = "data-sphinx-preview-block-selected";
const CELL_FOCUS = "data-sphinx-preview-cell-focus";

function mapped(
  harness: RuntimeHarness, tag: string, line: number, endLine = line, parent?: RuntimeElement,
): RuntimeElement {
  const element = new RuntimeElement({
    "data-sphinx-preview-document": "file:///active.md",
    "data-sphinx-source-end-line": String(endLine),
    "data-sphinx-source-file": "/workspace/active.md",
    "data-sphinx-source-line": String(line),
  }, harness.windowState, line * 10, 40, tag);
  element.siblingsFromParent = parent !== undefined;
  parent?.appendChild(element);
  harness.mappings.push(element);
  return element;
}

function admonition(harness: RuntimeHarness, line: number, endLine: number): RuntimeElement {
  const element = mapped(harness, "aside", line, endLine);
  element.setAttribute("class", "admonition note");
  return element;
}

/** One top-level admonition with two paragraphs, then one top-level paragraph. */
interface Group {
  inner: RuntimeElement[];
  paragraph: RuntimeElement;
}

/** Adds `count` groups from line 200: each one adds two top-level blocks and two inner blocks. */
function addGroups(harness: RuntimeHarness, count: number): Group[] {
  return Array.from({ length: count }, (_, index) => {
    const line = 200 + index * 20;
    const container = admonition(harness, line, line + 6);
    const inner = [2, 4].map((offset) => mapped(harness, "p", line + offset, line + offset, container));
    return { inner, paragraph: mapped(harness, "p", line + 10) };
  });
}

/** The page scans `action` makes. */
function scansOf(harness: RuntimeHarness, action: () => void): number {
  const before = harness.counters.mappedBlockQueries;
  action();
  return harness.counters.mappedBlockQueries - before;
}

/** Runs `run` at both sizes and checks that the action it counts reads the page as often on both. */
function assertSameScans(context: TestContext, run: (groups: number) => number): void {
  const [small, large] = SIZES.map(run);
  const counts = `page scans: ${small} with ${SIZES[0]} groups of blocks, ${large} with ${SIZES[1]}`;
  context.diagnostic(`${context.name}: ${counts}`);
  assert.ok(small >= 1, "the action reads the page: " + counts);
  assert.equal(large, small, "the number of page scans does not grow with the page, " + counts);
}

function openedSince(harness: RuntimeHarness, from: number): unknown[][] {
  return harness.messages.slice(from)
    .filter((message) => message.type === "previewEditOpen")
    .map((message) => [message.line, message.endLine]);
}

function lastTextarea(harness: RuntimeHarness): RuntimeElement {
  const textarea = harness.createdElements.filter((element) => element.tagName === "TEXTAREA").at(-1);
  assert.ok(textarea, "an editor is open");
  return textarea;
}

// ---------------------------------------------------------------------------------------------
// A click on another block while an editor holds changes.

interface ClickCase {
  name: string;
  target: (groups: Group[]) => RuntimeElement;
  /** What the render of the saved block does to the clicked block. */
  render?: (harness: RuntimeHarness, target: RuntimeElement) => void;
  opened: (line: number) => unknown[][];
}

const CLICK_CASES: readonly ClickCase[] = [
  {
    name: "a late top-level block",
    target: (groups) => groups.at(-1)!.paragraph,
    opened: (line) => [[line, line]],
  },
  {
    name: "a block inside a container",
    target: (groups) => groups.at(-1)!.inner[1],
    opened: (line) => [[line, line]],
  },
  {
    name: "a block whose tag the render changed",
    target: (groups) => groups.at(-1)!.paragraph,
    render: (harness, target) => {
      const index = harness.mappings.indexOf(target);
      const heading = mapped(harness, "h2", Number(target.getAttribute("data-sphinx-source-line")));
      harness.mappings.pop();
      harness.mappings.splice(index, 1, heading);
    },
    opened: (line) => [[line, line]],
  },
  {
    name: "a block the render no longer holds",
    target: (groups) => groups.at(-1)!.paragraph,
    render: (harness, target) => { harness.mappings.splice(harness.mappings.indexOf(target), 1); },
    opened: () => [],
  },
];

for (const clickCase of CLICK_CASES) {
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S12
  test(`page scans of the render that follows a click on ${clickCase.name}`, (context) => {
    assertSameScans(context, (count) => {
      const harness = createRuntimeHarness();
      const groups = addGroups(harness, count);
      harness.editModeButton.dispatch("click");
      harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: noop });
      harness.dispatchMessage({
        type: "previewEditSource",
        ...MOVE_IDENTIFIERS,
        editId: harness.messages.at(-1)?.editId,
        originalText: "Current block\n",
      });
      const textarea = lastTextarea(harness);
      textarea.value = "Current block, changed\n";
      textarea.dispatch("input");
      const target = clickCase.target(groups);
      const line = Number(target.getAttribute("data-sphinx-source-line"));
      harness.dispatchDocument("click", { target, preventDefault: noop });
      assert.ok(harness.getWebviewState().pendingBlockNavigation, "the click waits for the render");
      clickCase.render?.(harness, target);
      const before = harness.messages.length;
      const scans = scansOf(harness, () => harness.dispatchMessage(patchMessage()));
      assert.deepEqual(openedSince(harness, before), clickCase.opened(line));
      return scans;
    });
  });
}

// ---------------------------------------------------------------------------------------------
// A key with no editor open.

interface KeyPage {
  harness: RuntimeHarness;
  cells: RuntimeElement[][];
}

/** A 2 x 3 table at line 60, an admonition of two paragraphs at line 70, then the groups. */
function keyPage(count: number): KeyPage {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const table = mapped(harness, "table", 60, 63);
  const rows = [0, 1].map((rowIndex) => {
    const row = new RuntimeElement({}, harness.windowState, 600 + rowIndex * 30, 30, "tr");
    row.rowIndex = rowIndex;
    table.appendChild(row);
    return row;
  });
  const cells = rows.map((row, rowIndex) => [0, 1, 2].map((cellIndex) => {
    const cell = new RuntimeElement({}, harness.windowState, row.top, 30, rowIndex === 0 ? "th" : "td");
    cell.cellIndex = cellIndex;
    row.appendChild(cell);
    return cell;
  }));
  rows.forEach((row, index) => { row.cells = cells[index]; });
  table.rows = rows;
  const container = admonition(harness, 70, 75);
  [71, 73].forEach((line) => mapped(harness, "p", line, line, container));
  addGroups(harness, count);
  return { harness, cells };
}

function press(harness: RuntimeHarness, key: string): void {
  const event: Record<string, unknown> = {
    key,
    preventDefault: noop,
    stopPropagation: noop,
    stopImmediatePropagation: () => { event.immediatePropagationStopped = true; },
  };
  harness.dispatchDocument("keydown", event);
}

function selectedLines(harness: RuntimeHarness): number[] {
  return harness.mappings
    .filter((block) => block.getAttribute(SELECTED) !== null)
    .map((block) => Number(block.getAttribute("data-sphinx-source-line")));
}

function focusedCells(cells: RuntimeElement[][]): string[] {
  return cells.flatMap((row, r) => row.map((cell, c) => ({ cell, name: r + "," + c })))
    .filter(({ cell }) => cell.getAttribute(CELL_FOCUS) !== null)
    .map(({ name }) => name);
}

/** Selects the top-level block of `line` with the Down key. */
function selectBlock(harness: RuntimeHarness, line: number): void {
  for (let step = 0; step < 100 && !selectedLines(harness).includes(line); step += 1) press(harness, "ArrowDown");
  assert.deepEqual(selectedLines(harness), [line]);
}

interface KeyCase {
  name: string;
  /** The keys pressed before the counted one. */
  setup: (harness: RuntimeHarness, groups: number) => void;
  key: string;
  check: (page: KeyPage, groups: number, opened: unknown[][]) => void;
}

const lastGroupLine = (groups: number): number => 200 + (groups - 1) * 20;

const KEY_CASES: readonly KeyCase[] = [
  {
    name: "Right into a container",
    setup: (harness) => selectBlock(harness, 70),
    key: "ArrowRight",
    check: ({ harness }) => assert.deepEqual(selectedLines(harness), [71]),
  },
  {
    name: "Right into a table",
    setup: (harness) => selectBlock(harness, 60),
    key: "ArrowRight",
    check: ({ cells }) => assert.deepEqual(focusedCells(cells), ["0,0"]),
  },
  {
    name: "an arrow from cell to cell",
    setup: (harness) => {
      selectBlock(harness, 60);
      press(harness, "ArrowRight");
    },
    key: "ArrowRight",
    check: ({ cells }) => assert.deepEqual(focusedCells(cells), ["0,1"]),
  },
  {
    name: "Down among inner blocks",
    setup: (harness) => {
      selectBlock(harness, 70);
      press(harness, "ArrowRight");
    },
    key: "ArrowDown",
    check: ({ harness }) => assert.deepEqual(selectedLines(harness), [73]),
  },
  {
    name: "Down between top-level blocks",
    setup: (harness, groups) => selectBlock(harness, lastGroupLine(groups)),
    key: "ArrowDown",
    check: ({ harness }, groups) => assert.deepEqual(selectedLines(harness), [lastGroupLine(groups) + 10]),
  },
  {
    name: "Up among inner blocks",
    setup: (harness) => {
      selectBlock(harness, 70);
      press(harness, "ArrowRight");
      press(harness, "ArrowDown");
    },
    key: "ArrowUp",
    check: ({ harness }) => assert.deepEqual(selectedLines(harness), [71]),
  },
  {
    name: "Escape back up",
    setup: (harness) => {
      selectBlock(harness, 70);
      press(harness, "ArrowRight");
    },
    key: "Escape",
    check: ({ harness }) => assert.deepEqual(selectedLines(harness), [70]),
  },
  {
    name: "Enter on an inner block",
    setup: (harness) => {
      selectBlock(harness, 70);
      press(harness, "ArrowRight");
    },
    key: "Enter",
    check: (_page, _groups, opened) => assert.deepEqual(opened, [[71, 71]]),
  },
];

for (const keyCase of KEY_CASES) {
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S6
  test(`page scans of a key with no editor open: ${keyCase.name}`, (context) => {
    assertSameScans(context, (count) => {
      const page = keyPage(count);
      keyCase.setup(page.harness, count);
      const before = page.harness.messages.length;
      const scans = scansOf(page.harness, () => press(page.harness, keyCase.key));
      keyCase.check(page, count, openedSince(page.harness, before));
      return scans;
    });
  });
}

// ---------------------------------------------------------------------------------------------
// A move of a block inside an admonition, from its editor.

// @tests_req SwRS-MDOKFSTUDIO-EDIT-024#S9
test("page scans of the render that ends a move inside an admonition", (context) => {
  assertSameScans(context, (count) => {
    const harness = createRuntimeHarness();
    const container = admonition(harness, 60, 70);
    const [first, second] = [61, 63, 65].map((line) => mapped(harness, "p", line, line, container));
    addGroups(harness, count);
    harness.editModeButton.dispatch("click");
    harness.dispatchDocument("click", { target: second, preventDefault: noop });
    harness.dispatchMessage({
      type: "previewEditSource",
      ...MOVE_IDENTIFIERS,
      editId: harness.messages.at(-1)?.editId,
      originalText: "Second paragraph\n",
    });
    lastTextarea(harness).dispatch("keydown", altKey("ArrowUp", { ctrlKey: true }));
    assert.equal(harness.messages.at(-1)?.type, "previewBlockMove");
    harness.dispatchMessage({ type: "previewBlockMoveResult", ...MOVE_IDENTIFIERS, ok: true, line: 61 });
    // The lines as the render after the move maps them.
    for (const [block, line] of [[second, 61], [first, 63]] as const) {
      block.setAttribute("data-sphinx-source-line", String(line));
      block.setAttribute("data-sphinx-source-end-line", String(line));
    }
    const before = harness.messages.length;
    const scans = scansOf(harness, () => harness.dispatchMessage(patchMessage()));
    assert.deepEqual(openedSince(harness, before), [[61, 61]], "the moved block's editor opens again");
    return scans;
  });
});

// ---------------------------------------------------------------------------------------------
// The one read of a whole walk agrees with the reads it replaces.

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S12
// @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S6
// @tests_req SwRS-MDOKFSTUDIO-EDIT-024#S9
test("one read of the block tree gives the top-level blocks and children the page helpers give", () => {
  const windowState = { scrollY: 0 };
  const elements: RuntimeElement[] = [];
  const names = new Map<unknown, string>();
  // In document order, which is the order the page query returns.
  const element = (
    name: string, line: number | undefined, parent?: RuntimeElement, attributes: Record<string, string> = {},
  ): RuntimeElement => {
    const created = new RuntimeElement(line === undefined ? {} : {
      "data-sphinx-preview-document": "file:///active.md",
      "data-sphinx-source-file": "/workspace/active.md",
      "data-sphinx-source-line": String(line),
      ...attributes,
    }, windowState, 0);
    parent?.appendChild(created);
    if (line !== undefined) elements.push(created);
    names.set(created, name);
    return created;
  };
  element("properties", 1, undefined, { "data-okf-properties": "" });
  const note = element("note", 10);
  const wrapper = element("wrapper", undefined, note);
  const list = element("list", 12, wrapper);
  const item = element("item", 12, list);
  element("item paragraph", 12, item);
  element("second item", 13, list);
  const tip = element("tip", 15, note);
  element("tip paragraph", 16, tip);
  // Blocks out of line order: the later one in the page starts on the earlier line.
  const card = element("card", 30);
  element("footer", 36, card);
  element("header", 31, card);
  element("late", 40);
  element("early", 20);
  element("same line, first", 50);
  element("same line, second", 50);
  element("folded", 55, undefined, { "data-okf-folded": "" });
  // An element of another document is no block; the blocks inside it belong to the block around it.
  const outer = element("outer", 60);
  const foreign = element("other document", 61, outer, { "data-sphinx-preview-document": "file:///other.md" });
  element("inside the other document", 62, foreign);
  element("alone in another document", 70, undefined, { "data-sphinx-preview-document": "file:///other.md" });

  const document = { querySelectorAll: () => elements };
  const blocks = createMappedBlocks(document as never,
    { activeSourceFile: "/workspace/active.md", documentId: "file:///active.md" } as never);
  const tree = blocks.readBlockTree();
  const named = (list_: readonly unknown[]): (string | undefined)[] => list_.map((entry) => names.get(entry));

  assert.deepEqual(named(tree.topLevelMappedBlocks()), named(blocks.topLevelMappedBlocks()));
  assert.deepEqual(named(tree.topLevelMappedBlocks()),
    ["properties", "note", "early", "card", "late", "same line, first", "same line, second", "folded", "outer"]);
  assert.deepEqual(named(tree.selectableBlocks()), named(blocks.selectableBlocks()));
  for (const block of names.keys()) {
    assert.deepEqual(named(tree.mappedChildren(block as never)), named(blocks.mappedChildren(block as never)),
      "children of " + names.get(block));
  }
  assert.deepEqual(named(tree.mappedChildren(card as never)), ["header", "footer"]);
  assert.deepEqual(named(tree.mappedChildren(outer as never)), ["inside the other document"]);
});
