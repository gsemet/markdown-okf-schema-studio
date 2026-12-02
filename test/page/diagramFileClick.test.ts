import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";

/**
 * A click on the diagram of a file form (`a.myst-diagram-file` around the diagram element) is a
 * click on a link in a mapped block: reading mode follows the file, edit mode edits the block on a
 * plain click and follows on Cmd/Ctrl+click. The page runs in the fake DOM of `runtimeHarness.ts`.
 */

/** The link to the diagram's file: answers `a` for `closest` like a real anchor. */
class FileLink extends RuntimeElement {
  public constructor(harness: RuntimeHarness) {
    super({ "data-sphinx-preview-navigation": "diagrams/flow.sketch", class: "myst-diagram-file" }, harness.windowState, 0, 20, "a");
  }

  public override closest(selector: string): RuntimeElement | null {
    return selector === "a" ? this : super.closest(selector);
  }
}

/** A part of the drawn diagram inside the link: its `closest("a")` is the link around it. */
class DiagramPart extends RuntimeElement {
  public override closest(selector: string): RuntimeElement | null {
    if (selector !== "a") return super.closest(selector);
    for (let current: RuntimeElement | undefined = this; current; current = current.parentElement) {
      if (current.tagName === "A") return current;
    }
    return null;
  }
}

const posts = (harness: RuntimeHarness, type: string): Array<Record<string, unknown>> =>
  harness.messages.filter((message) => message.type === type);

/** The page with a diagram figure of a file form in mapped block `index`: the diagram holds an image once drawn. */
function withDiagram(editMode: boolean, drawn: boolean, kind = "sketch", picture = "img") {
  const harness = createRuntimeHarness();
  if (editMode) harness.editModeButton.dispatch("click");
  const link = new FileLink(harness);
  const diagram = new DiagramPart({ class: `myst-diagram myst-${kind}-diagram`, "data-diagram-kind": kind }, harness.windowState, 0, 20);
  const image = new DiagramPart({ class: "myst-diagram-image" }, harness.windowState, 0, 20, picture);
  link.appendChild(diagram);
  if (drawn) diagram.appendChild(image);
  harness.mappings[1].appendChild(link);
  return { harness, target: drawn ? image : diagram };
}

function click(harness: RuntimeHarness, target: RuntimeElement, extra: Record<string, unknown> = {}): void {
  harness.dispatchDocument("click", {
    target, preventDefault: () => undefined, stopPropagation: () => undefined, ...extra,
  });
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-137#S1
test("reading mode: a click on a diagram of a file form follows the link to its file", () => {
  for (const drawn of [false, true]) {
    const { harness, target } = withDiagram(false, drawn);
    click(harness, target);
    assert.deepEqual(posts(harness, "previewEditOpen"), [], "no editor opens");
    assert.deepEqual(posts(harness, "previewLink").map((message) => message.request), ["diagrams/flow.sketch"]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-137#S2
test("edit mode: a plain click on a diagram of a file form edits its block and follows nothing", () => {
  for (const drawn of [false, true]) {
    const { harness, target } = withDiagram(true, drawn);
    click(harness, target);
    assert.equal(posts(harness, "previewEditOpen").length, 1, `the block editor opens (drawn: ${drawn})`);
    assert.deepEqual(posts(harness, "previewLink"), [], "the file is not opened");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-137#S2
test("edit mode: Cmd click and Ctrl click on a diagram of a file form follow the link and open no editor", () => {
  for (const modifier of [{ metaKey: true }, { ctrlKey: true }]) {
    for (const drawn of [false, true]) {
      const { harness, target } = withDiagram(true, drawn);
      click(harness, target, modifier);
      assert.deepEqual(posts(harness, "previewEditOpen"), [], "no editor opens");
      assert.deepEqual(posts(harness, "previewLink").map((message) => message.request), ["diagrams/flow.sketch"]);
    }
  }
});

// The four kinds of CR 528 draw an `img` (Mermaid, PlantUML) or an inline `svg` (chart) inside the same link.
const SHIPPED_KINDS: Array<[string, string]> = [["mermaid", "img"], ["plantuml", "img"], ["vega", "svg"]];

// @tests_req SwRS-MDOKFSTUDIO-DIAG-137#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-137#S2
test("the Mermaid, PlantUML and chart diagrams of a file follow the link on a reading click and edit their block on a plain click", () => {
  for (const [kind, picture] of SHIPPED_KINDS) {
    for (const drawn of [false, true]) {
      const reading = withDiagram(false, drawn, kind, picture);
      click(reading.harness, reading.target);
      assert.deepEqual(posts(reading.harness, "previewLink").map((message) => message.request), ["diagrams/flow.sketch"], `${kind} reads (drawn: ${drawn})`);
      assert.deepEqual(posts(reading.harness, "previewEditOpen"), [], `${kind}: no editor in reading mode`);

      const editing = withDiagram(true, drawn, kind, picture);
      click(editing.harness, editing.target);
      assert.equal(posts(editing.harness, "previewEditOpen").length, 1, `${kind}: the block editor opens (drawn: ${drawn})`);
      assert.deepEqual(posts(editing.harness, "previewLink"), [], `${kind}: the file stays closed`);

      const modified = withDiagram(true, drawn, kind, picture);
      click(modified.harness, modified.target, { ctrlKey: true });
      assert.deepEqual(posts(modified.harness, "previewLink").map((message) => message.request), ["diagrams/flow.sketch"], `${kind}: Ctrl click follows`);
    }
  }
});
