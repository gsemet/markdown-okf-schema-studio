/**
 * Requirement tests of the wiki link searches the host keeps: a link check (the page's link
 * discovery) takes the paths of an earlier search, a click does not. A real `PreviewManager` runs
 * over files in a temporary folder, with a fake host watcher and a file search that counts.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { createLinkState, MAX_KEPT_SEARCHES } from "../../src/session/features/links";
import { revisionOfStage } from "../../src/session/sessionDocuments";
import { watchFixture } from "./watchFixture";

/** A watched session over `doc.md` with two notes; `searches` lists the names the host searched for. */
async function linkFixture(options: { watched?: boolean } = {}) {
  const run = watchFixture({
    files: { "doc.md": "# Doc\n\n[[Note]] [[Missing]] [[data.txt]]\n", "notes/Note.md": "# Note\n", "data.txt": "x\n" },
    shown: "doc.md",
  });
  await run.show();
  const searches: string[] = [];
  const below = (folder: string): string[] => fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    return entry.isDirectory() ? below(full) : [full];
  });
  const find = (search: { base?: string; pattern: string }): Promise<string[]> => {
    const name = search.pattern.slice("**/".length);
    searches.push(name);
    return Promise.resolve(below(search.base!).filter((file) => path.basename(file) === name));
  };
  run.manager.host.workspace.findFiles = find as never;
  if (options.watched !== false) run.manager.events.watchStemRoot(run.root);
  /** What the page's link discovery does for one link. */
  const check = (request: string) => run.manager.links.resolve(run.session, request, true);
  /** A click on the link. */
  const click = (request: string) => run.manager.links.resolve(run.session, request);
  /** Fires a file event on the watcher of the Markdown files of the folder. */
  const fileEvent = (kind: "changed" | "created" | "deleted", relative: string): void => {
    for (const watcher of run.fakeWatchers.live().filter((entry) => entry.pattern === "**/*.md")) {
      for (const handler of [...watcher[kind]]) handler(path.join(run.root, relative));
    }
  };
  /** The names searched since the last call. */
  const searched = (): string[] => searches.splice(0).sort();
  return { ...run, find, check, click, fileEvent, searched };
}

const NAMES = ["wiki:Note", "wiki:Missing"];

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-058#S7
test("a link check searches a name again only after a Markdown file appears or disappears", async () => {
  const f = await linkFixture();
  try {
    const checkAll = () => Promise.all(NAMES.map(f.check));
    const first = await checkAll();
    assert.deepEqual(first.map((navigation) => navigation.kind), ["local", "blocked"]);
    assert.deepEqual(f.searched(), ["Missing.md", "Note.md"]);
    assert.deepEqual(await checkAll(), first);
    assert.deepEqual(f.searched(), [], "both results are kept, the empty one too");

    f.fileEvent("changed", "notes/Note.md");
    await checkAll();
    assert.deepEqual(f.searched(), [], "saving a file drops nothing");

    f.write("Missing.md", "# Missing\n");
    f.fileEvent("created", "Missing.md");
    assert.equal((await f.check("wiki:Missing")).kind, "local");
    await f.check("wiki:Note");
    await checkAll();
    assert.deepEqual(f.searched(), ["Missing.md", "Note.md"], "each name once");

    fs.rmSync(path.join(f.root, "Missing.md"));
    f.fileEvent("deleted", "Missing.md");
    await checkAll();
    await checkAll();
    assert.deepEqual(f.searched(), ["Missing.md", "Note.md"]);

    f.manager.events.onFoldersChanged([], []);
    await checkAll();
    assert.deepEqual(f.searched(), ["Missing.md", "Note.md"], "a change of workspace folders drops them");

    f.manager.events.onFilesRenamed([{ oldPath: path.join(f.root, "a"), newPath: path.join(f.root, "b"), local: true }]);
    await checkAll();
    assert.deepEqual(f.searched(), ["Missing.md", "Note.md"], "a renamed folder reports no file");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-058#S7
test("the link discovery of the page takes a kept result", async () => {
  const f = await linkFixture();
  try {
    const discover = async (): Promise<void> => {
      const answers = () => f.posted.filter((message) => message.type === "previewLinkTargets").length;
      const before = answers();
      await f.manager.handlePageMessage(f.session, {
        type: "previewLinkDiscover",
        requests: NAMES,
        documentId: f.session.stage!.activeDocumentIdentity,
        revision: revisionOfStage(f.session.stage!),
        requestId: f.session.stage!.requestId,
      });
      for (let attempt = 0; attempt < 400 && answers() === before; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      assert.equal(answers(), before + 1, "an answer");
    };
    await discover();
    assert.deepEqual(f.searched(), ["Missing.md", "Note.md"]);
    await discover();
    assert.deepEqual(f.searched(), []);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-058#S7
test("a click always searches, and its result replaces the kept one", async () => {
  const f = await linkFixture();
  try {
    await f.check("wiki:Note");
    f.searched();
    // A second note of the same name that no file event reported.
    f.write("other/Note.md", "# Other note\n");
    assert.equal((await f.check("wiki:Note")).kind, "local");
    assert.deepEqual(f.searched(), []);
    assert.equal((await f.click("wiki:Note")).kind, "blocked", "the click sees both notes");
    assert.deepEqual(f.searched(), ["Note.md"]);
    assert.equal((await f.check("wiki:Note")).kind, "blocked");
    assert.deepEqual(f.searched(), []);
    await f.click("wiki:Note");
    assert.deepEqual(f.searched(), ["Note.md"]);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-058#S7
test("a link check that ends after a click in another preview does not replace what the click found", async () => {
  const f = await linkFixture();
  try {
    let release: (() => void) | undefined;
    f.manager.host.workspace.findFiles = ((search: { base?: string; pattern: string }) => {
      const found = f.find(search);
      return new Promise<string[]>((resolve) => { release = () => resolve(found); });
    }) as never;
    const check = f.check("wiki:Note");
    for (let attempt = 0; attempt < 400 && !release; attempt += 1) await new Promise((resolve) => setTimeout(resolve, 5));
    assert.ok(release, "the search of the link check runs");
    // A second note of the same name that no file event reported, then a click in another preview.
    f.write("other/Note.md", "# Other note\n");
    f.manager.host.workspace.findFiles = f.find as never;
    const other = Object.create(f.session, { links: { value: createLinkState() } }) as typeof f.session;
    assert.equal((await f.manager.links.resolve(other, "wiki:Note")).kind, "blocked", "the click sees both notes");
    release();
    assert.equal((await check).kind, "local", "the check answers from its own, older search");
    f.searched();
    assert.equal((await f.check("wiki:Note")).kind, "blocked", "the click's result is the kept one");
    assert.deepEqual(f.searched(), []);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-058#S7
test("a name whose file can change unnoticed is searched at each link check", async () => {
  const twice = async (f: Awaited<ReturnType<typeof linkFixture>>, request: string, name: string): Promise<void> => {
    await f.check(request);
    await f.check(request);
    assert.deepEqual(f.searched(), [name, name]);
  };
  const watched = await linkFixture();
  try {
    await twice(watched, "wiki:data.txt", "data.txt");
    (watched.session as { restrictedReads: boolean }).restrictedReads = true;
    await twice(watched, "wiki:Note", "Note.md");
  } finally {
    watched.cleanup();
  }
  const unwatched = await linkFixture({ watched: false });
  try {
    await twice(unwatched, "wiki:Note", "Note.md");
  } finally {
    unwatched.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-058#S7
test("a kept path that no longer exists, an overtaken search and a failed one are searched again", async () => {
  const f = await linkFixture();
  try {
    await f.check("wiki:Note");
    f.searched();
    // Moved with no file event.
    fs.renameSync(path.join(f.root, "notes"), path.join(f.root, "moved"));
    assert.equal((await f.check("wiki:Note")).kind, "local");
    assert.deepEqual(f.searched(), ["Note.md"]);
    await f.check("wiki:Note");
    assert.deepEqual(f.searched(), [], "the new result is kept");

    // An event while a search runs: it answers, a later request does not join it, neither is kept early.
    f.fileEvent("created", "x.md");
    const releases: Array<() => void> = [];
    f.manager.host.workspace.findFiles = ((search: { base?: string; pattern: string }) => {
      const found = f.find(search);
      return new Promise<string[]>((resolve) => { releases.push(() => resolve(found)); });
    }) as never;
    const running = async (count: number): Promise<void> => {
      for (let attempt = 0; attempt < 400 && releases.length < count; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      assert.equal(releases.length, count, "searches running");
    };
    const overtaken = f.check("wiki:Note");
    await running(1);
    f.fileEvent("created", "y.md");
    const later = f.check("wiki:Note");
    await running(2);
    releases[1]!();
    assert.equal((await later).kind, "local");
    f.fileEvent("created", "z.md");
    releases[0]!();
    assert.equal((await overtaken).kind, "local");
    f.searched();

    f.manager.host.workspace.findFiles = (() => Promise.reject(new Error("search failed"))) as never;
    await assert.rejects(f.check("wiki:Note"), /search failed/u);
    f.manager.host.workspace.findFiles = f.find as never;
    await f.check("wiki:Note");
    assert.deepEqual(f.searched(), ["Note.md"], "neither the overtaken result nor the failed one is kept");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-058#S7
test("the number of kept names is limited, and the oldest goes first", async () => {
  const f = await linkFixture();
  try {
    await f.check("wiki:Note");
    for (let index = 0; index < MAX_KEPT_SEARCHES - 1; index += 1) await f.check(`wiki:n${index}`);
    f.searched();
    await f.check("wiki:Note");
    assert.deepEqual(f.searched(), [], "as many names as the limit are kept");
    await f.check("wiki:one-more");
    await f.check("wiki:Note");
    assert.deepEqual(f.searched(), ["Note.md", "one-more.md"]);
  } finally {
    f.cleanup();
  }
});
