/**
 * PERF-16: a preview watches the folders of the files its render reads (non-recursive, shared between
 * previews), never the whole resource root, and an event of a file nothing depends on costs nothing.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { mock, test } from "node:test";

import { diagramTargetOf } from "../../src/core/comments/diagramTarget";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { readDiagram } from "../../src/core/comments/readDiagram";
import { watchFixture } from "./watchFixture";

/** Lets the promise chains that follow an event already awaited finish: a fixed number of event-loop turns, no clock. */
async function quiet(): Promise<void> {
  for (let turn = 0; turn < 20; turn++) await new Promise<void>((resolve) => setImmediate(resolve));
}

/** A session over `notes/source.md` that includes `parts/inc.md`, with a sibling nothing depends on. */
function includes(options: { watch?: boolean } = {}) {
  const run = watchFixture({
    files: {
      "notes/source.md": "# Source\n\n```{include} ../parts/inc.md\n```\n",
      "notes/unrelated.md": "# Unrelated\n",
      "parts/inc.md": "Included.\n",
      "parts/unrelated.md": "# Unrelated too\n",
      "deep/down/below.md": "# Below\n",
      "diagrams/part.puml": "@startuml\n@enduml\n",
    },
    shown: "notes/source.md",
    ...options,
  });
  const part = (relative: string): string => path.join(run.root, relative);
  const spies = {
    refresh: mock.method(run.manager.events, "refreshReferencedPath"),
    canonical: mock.method(run.manager, "canonicalPath"),
    invalidate: mock.method(run.manager.sharedRenders, "invalidate"),
    render: mock.method(run.manager.rendering, "refreshOpenDocument", () => undefined),
    missing: mock.method(run.manager.rendering, "setMissingSource", () => undefined),
  };
  return { ...run, part, spies };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-055#S1
test("a preview watches the folders of what its render reads, each with a non-recursive pattern", () => {
  const run = includes();
  try {
    run.setDependencies([run.part("parts/inc.md")]);
    const live = run.fakeWatchers.live();
    assert.deepEqual(
      live.map((entry) => entry.base).sort(),
      [run.part("notes"), run.part("parts")].sort(),
      "the folder of the document and the folder of its include, no other",
    );
    for (const entry of live) {
      assert.equal(entry.pattern, "*", "the direct children of the folder only");
    }
    assert.ok(run.fakeWatchers.watchers.every((entry) => !entry.pattern.includes("**")), "no watcher of a whole tree was ever opened");
    assert.deepEqual([...run.session.dependencyWatch.folders].sort(), [run.part("notes"), run.part("parts")].sort());
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-055#S2
test("the folders follow the render: a dependency that leaves the render leaves the watch", () => {
  const run = includes();
  try {
    run.setDependencies([run.part("parts/inc.md")]);
    run.setDependencies([]);
    assert.deepEqual(run.session.dependencyWatch.folders, [run.part("notes")]);
    assert.equal(run.fakeWatchers.live().length, 1);
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-055#S3
test("a host that cannot watch files watches nothing", () => {
  const run = includes({ watch: false });
  try {
    run.setDependencies([run.part("parts/inc.md")]);
    assert.deepEqual(run.session.dependencyWatch.folders, []);
    assert.equal(run.fakeWatchers.watchers.length, 0);
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-055#S4
// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S2
test("an event of a file nothing depends on refreshes nothing and resolves no real path", () => {
  const run = includes();
  try {
    run.setDependencies([run.part("parts/inc.md")]);
    run.spies.canonical.mock.resetCalls();
    for (const [folder, name] of [["notes", "unrelated.md"], ["parts", "unrelated.md"], ["parts", "new.md"]] as const) {
      const file = run.part(`${folder}/${name}`);
      run.emit("changed", file);
      run.emit("created", file);
      run.emit("deleted", file);
    }
    assert.equal(run.spies.refresh.mock.callCount(), 0, "no refresh");
    assert.equal(run.spies.canonical.mock.callCount(), 0, "no realpath");
    assert.equal(run.spies.invalidate.mock.callCount(), 0, "the shared renders stay");
    assert.equal(run.spies.render.mock.callCount(), 0);
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S1
test("a changed include renders the document again and drops the shared renders", () => {
  const run = includes();
  try {
    run.setDependencies([run.part("parts/inc.md")]);
    run.manager.edits.deferWhileEditing = ((_session: unknown, _kind: unknown, work: () => void) => { work(); }) as never;
    run.emit("changed", run.part("parts/inc.md"));
    assert.equal(run.spies.invalidate.mock.callCount(), 1, "a render of the same revision is stale now");
    assert.equal(run.spies.render.mock.callCount(), 1);
    assert.deepEqual(run.spies.render.mock.calls[0]?.arguments, [run.session, true]);
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S6
test("a file of the render that is deleted or created renders the document again", () => {
  const run = includes();
  try {
    run.setDependencies([run.part("parts/inc.md")]);
    run.manager.edits.deferWhileEditing = ((_session: unknown, _kind: unknown, work: () => void) => { work(); }) as never;
    run.emit("deleted", run.part("parts/inc.md"));
    run.emit("created", run.part("parts/inc.md"));
    assert.equal(run.spies.render.mock.callCount(), 2);
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S7
test("a deleted active document shows the missing source and a recreated one recovers it", () => {
  const run = includes();
  try {
    const recover = mock.method(run.manager.events, "recoverMissingSource", () => undefined);
    run.emit("deleted", run.shownPath);
    assert.equal(run.spies.missing.mock.callCount(), 1);
    assert.equal(run.spies.missing.mock.calls[0]?.arguments[1], "The active Markdown source was deleted.");
    run.session.status = "missing-source";
    run.emit("created", run.shownPath);
    assert.equal(recover.mock.callCount(), 1);
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S4
test("a changed PlantUML include tells the page to draw its built-in diagrams again", async () => {
  const run = includes();
  try {
    run.manager.edits.deferWhileEditing = ((_session: unknown, _kind: unknown, work: () => void) => { work(); }) as never;
    const include = run.part("diagrams/part.puml");
    run.session.plantUml.includeWatch.remember(run.manager.canonicalPath(include));
    run.sync();
    assert.ok(run.session.dependencyWatch.folders.includes(run.part("diagrams")), "the folder of the include is watched");
    run.emit("changed", include);
    await quiet();
    const told = run.posted.filter((message) => message.type === "previewPlantUmlIncludesChanged");
    assert.equal(told.length, 1);
    assert.equal(run.spies.render.mock.callCount(), 0, "the render itself does not read the include");
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S5
test("an include that changes while a block editor is open is told to the page once the editor closes", async () => {
  const run = includes();
  try {
    const told = () => run.posted.filter((message) => message.type === "previewPlantUmlIncludesChanged").length;
    const include = run.part("diagrams/part.puml");
    run.session.plantUml.includeWatch.remember(run.manager.canonicalPath(include));
    run.sync();
    run.session.edits.lock.openPageEditor("e1");
    run.emit("changed", include);
    await quiet();
    assert.equal(told(), 0, "the open editor keeps the message back");
    run.manager.edits.closePageEditor(run.session, "e1");
    await quiet();
    assert.equal(told(), 1);
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S6
test("CR 734 C9: a changed include next to a .puml file, in another folder than the document, is told to the page and nothing is written", async () => {
  const flow = "@startuml\nclass Foo\n!include inc.puml\nFoo --> Bar\n@enduml\n";
  const foo = readDiagram(flow, "plantuml")!.elements.find((one) => one.text === "Foo")!;
  const thread = serializeThreadBlock("t_00000091", false,
    [{ id: "c_00000091", author: "Ada", createdAt: "2026-12-29T10:00:00.000Z", body: "About Foo" }], "\n", diagramTargetOf(foo, 1));
  const source = ["# Source", "", markerText("t_00000091", "start"), "", "```{uml} ../diagrams/flow.puml", "```", "",
    markerText("t_00000091", "end"), "", thread, ""].join("\n");
  const run = watchFixture({
    files: {
      "notes/source.md": source,
      "notes/inc.puml": "class Decoy\n",
      "diagrams/flow.puml": flow,
      "diagrams/inc.puml": "class First\n",
    },
    shown: "notes/source.md",
  });
  try {
    run.manager.edits.deferWhileEditing = ((_session: unknown, _kind: unknown, work: () => void) => { work(); }) as never;
    const written = mock.method(run.store, "applyEdits");
    const rendered = await run.show();
    const base = path.join(run.root, "diagrams", "flow.puml");
    assert.deepEqual(rendered.stage.plantUmlBases, [base]);
    // The page asks for the include as it draws the file.
    await run.manager.handlePageMessage(run.session, {
      type: "previewPlantUmlInclude", documentId: run.session.documentUri, revision: run.document.revision,
      requestId: rendered.stage.requestId, path: "inc.puml", from: base, editId: "plantuml-1",
    });
    const answer = run.posted.find((message) => message.editId === "plantuml-1");
    assert.deepEqual([answer?.ok, answer?.text], [true, "class First\n"], "the file next to the .puml file is served");

    const told = () => run.posted.filter((message) => message.type === "previewPlantUmlIncludesChanged");
    run.emit("changed", path.join(run.root, "notes", "inc.puml"));
    await quiet();
    assert.equal(told().length, 0, "the file of the same name next to the document is not the include");

    const include = run.write("diagrams/inc.puml", "' shapes\nclass Foo\n");
    run.emit("changed", include);
    await quiet();
    assert.deepEqual(told(), [{ type: "previewPlantUmlIncludesChanged", documentId: run.session.documentUri }]);
    assert.equal(written.mock.callCount(), 0, "no edit of a document");
    assert.equal(run.document.getText(), source);
    assert.equal(fs.readFileSync(run.shownPath, "utf8"), source, "the document is not written");
    assert.equal(fs.readFileSync(base, "utf8"), flow, "the .puml file is not written");
    rendered.stage.dispose();
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-055#S5
// @tests_req SwRS-MDOKFSTUDIO-WORK-023#S3
test("two previews of one folder share one host watcher of it", () => {
  const run = includes();
  try {
    const other = run.manager.createSession(
      { ...(run.session.panel as object) } as never,
      run.store.add(`file://${run.part("notes/unrelated.md")}`, "# Unrelated\n", run.part("notes/unrelated.md")),
      { path: run.root } as never,
    );
    const before = run.fakeWatchers.live().filter((entry) => entry.base === run.part("notes"));
    assert.equal(before.length, 1, "one host watcher for the two previews of the folder");
    other.dependencyWatch.dispose();
    assert.equal(run.fakeWatchers.live().filter((entry) => entry.base === run.part("notes")).length, 1, "it stays while one preview uses it");
  } finally {
    run.cleanup();
  }
});
