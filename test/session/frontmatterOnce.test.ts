/**
 * PERF-14: the frontmatter is analysed once per edit of a document (no links), and its links are
 * resolved once per revision, again only when a link-bearing value, a setting or a watched file changed.
 */

import * as assert from "node:assert/strict";
import * as path from "node:path";
import { mock, test, type TestContext } from "node:test";

import * as okfFrontmatter from "../../src/core/frontmatter/okfFrontmatter";
import { watchFixture } from "./watchFixture";

/** Lets the promise chains that follow an event already awaited finish: a fixed number of event-loop turns, no clock. */
async function quiet(): Promise<void> {
  for (let turn = 0; turn < 50; turn++) await new Promise<void>((resolve) => setImmediate(resolve));
}

const SCHEMA = [
  "type: object",
  "properties:",
  "  type: { const: note }",
  "  see: { type: string, x-okf-link: { resolution: filename-stem, syntax: plain, tooltip_shows_fields: [title] } }",
  "required: [type]",
].join("\n");

const textOf = (see: string, body: string): string => `---\ntype: note\nsee: ${see}\n---\n\n# Source\n\n${body}\n`;

/** A session over `notes/source.md`, one filename-stem link to `target.md`, and spies on the two analyses. */
async function once(context: TestContext) {
  const run = watchFixture({
    files: {
      "index.md": "# Bundle\n",
      "_schema/note.schema.yaml": SCHEMA,
      "target.md": "---\ntitle: First title\n---\n\n# Target\n",
      "other.md": "---\ntitle: Other title\n---\n\n# Other\n",
      "notes/source.md": textOf("target", "one"),
    },
    shown: "notes/source.md",
  });
  context.after(run.cleanup);
  context.mock.timers.enable({ apis: ["setTimeout"] });
  run.session.frontmatterConfiguration.bundleRoot = run.root;
  // The analysis without links, counted where it is made: whoever asks for it (the refresh, the render, the enrichment).
  const analyze = mock.method(okfFrontmatter, "analyzeFrontmatter");
  let settled = 0;
  const original = run.manager.frontmatter.analyzeWithLinks.bind(run.manager.frontmatter);
  const resolve = mock.method(run.manager.frontmatter, "analyzeWithLinks", (...args: Parameters<typeof original>) =>
    original(...args).finally(() => { settled++; }));
  /** Waits for the resolutions started so far to finish (they read real files), then lets their follow-up run. */
  const settle = async (): Promise<void> => {
    while (settled < resolve.mock.callCount()) await new Promise<void>((done) => setImmediate(done));
    await quiet();
  };
  /** One edit as the host runs it: the buffer changes, the table refresh fires, the render is shown, the enrichment fires. */
  const edit = async (text: string): Promise<void> => {
    await run.setText(text);
    run.manager.frontmatter.refresh(run.session, run.document);
    context.mock.timers.tick(300);
    await quiet();
    await run.show();
    context.mock.timers.tick(150);
    await settle();
  };
  const counts = () => ({ analyses: analyze.mock.callCount(), resolutions: resolve.mock.callCount() });
  return { ...run, edit, settle, counts, analyze, resolve };
}

// @tests_req SwRS-MDOKFSTUDIO-FM-011#S5
// @tests_req SwRS-MDOKFSTUDIO-FM-015#S12
test("one edit and its refresh analyse the frontmatter once and resolve its links once", async (context) => {
  const run = await once(context);
  await run.edit(textOf("target", "two"));
  assert.deepEqual(run.counts(), { analyses: 1, resolutions: 1 });
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S12
test("an edit that leaves the link-bearing values alone resolves no link again and keeps the table resolved", async (context) => {
  const run = await once(context);
  await run.edit(textOf("target", "two"));
  const before = run.counts();
  await run.edit(textOf("target", "three"));
  assert.deepEqual(run.counts(), { analyses: before.analyses + 1, resolutions: before.resolutions });
  assert.equal(run.session.frontmatter.linkResultsRevision, run.document.revision, "the table is still resolved for this revision");
  assert.equal(run.session.frontmatter.result?.linkResults?.[0]?.status, "valid");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-027#S7
test("a save that names a revision the document has moved past is refused as stale and writes nothing", async (context) => {
  const run = await once(context);
  await run.edit(textOf("target", "two"));
  const save = (revision: number): void => {
    run.manager.handlePageMessage(run.session, {
      type: "previewFrontmatterSave", documentId: run.document.id, revision, requestId: run.session.stage!.requestId,
      editId: "f1", fieldName: "see", fieldValue: "other",
    });
  };
  const answer = (): unknown => run.posted.filter((message) => message.type === "previewFrontmatterResult").at(-1);
  const rendered = run.document.revision;
  await run.setText(textOf("target", "three"));
  save(rendered);
  await quiet();
  assert.equal(run.document.getText(), textOf("target", "three"), "the document is unchanged");
  assert.equal((answer() as { error?: string }).error, "The frontmatter field is stale or its value does not match the schema.");
  // The same save against the shown revision is applied: only the revision refused the first one.
  await run.edit(textOf("target", "four"));
  save(run.document.revision);
  await quiet();
  assert.equal(run.document.getText(), textOf("other", "four"));
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S12
test("an edit of a link-bearing value resolves the links once more", async (context) => {
  const run = await once(context);
  await run.edit(textOf("target", "two"));
  const before = run.counts();
  await run.edit(textOf("other", "two"));
  assert.deepEqual(run.counts(), { analyses: before.analyses + 1, resolutions: before.resolutions + 1 });
  assert.equal(path.basename(run.session.frontmatter.result?.linkResults?.[0]?.resolvedPath ?? ""), "other.md");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S12
test("a linked target that changed is resolved again from its folder watch alone", async (context) => {
  const run = await once(context);
  await run.edit(textOf("target", "two"));
  const target = path.join(run.root, "target.md");
  assert.ok(run.session.dependencyWatch.watches(target), "the folder of the target is watched");
  const before = run.counts();
  run.write("target.md", "---\ntitle: Second title\n---\n\n# Target\n");
  run.emit("changed", target, "*");
  context.mock.timers.tick(150);
  await run.settle();
  assert.deepEqual(run.counts(), { analyses: before.analyses, resolutions: before.resolutions + 1 });
  assert.match(JSON.stringify(run.session.frontmatter.result?.linkResults), /Second title/u);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S12
test("a linked target saved in the editor is resolved again", async (context) => {
  const run = await once(context);
  await run.edit(textOf("target", "two"));
  const target = path.join(run.root, "target.md");
  const saved = run.store.add(`file://${target}`, "---\ntitle: Saved title\n---\n", target);
  const before = run.counts();
  run.write("target.md", "---\ntitle: Saved title\n---\n");
  run.manager.events.onDocumentSaved(saved);
  context.mock.timers.tick(150);
  await run.settle();
  assert.deepEqual(run.counts(), { analyses: before.analyses, resolutions: before.resolutions + 1 });
  assert.match(JSON.stringify(run.session.frontmatter.result?.linkResults), /Saved title/u);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S12
test("a Markdown file that appears changes the stem index: the next edit resolves the links again", async (context) => {
  const run = await once(context);
  run.manager.events.watchStemRoot(run.root);
  await run.edit(textOf("target", "two"));
  const before = run.counts();
  run.write("added.md", "# Added\n");
  const stemWatcher = run.fakeWatchers.live().find((entry) => entry.pattern === "**/*.md");
  assert.ok(stemWatcher, "the stem root is watched");
  for (const handler of [...stemWatcher.created]) handler(path.join(run.root, "added.md"));
  await run.edit(textOf("target", "three"));
  assert.deepEqual(run.counts(), { analyses: before.analyses + 1, resolutions: before.resolutions + 1 });
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S12
test("a changed frontmatter setting resolves the links again", async (context) => {
  const run = await once(context);
  await run.edit(textOf("target", "two"));
  const before = run.counts();
  run.session.frontmatterConfiguration.strictAdditionalProperties = !run.session.frontmatterConfiguration.strictAdditionalProperties;
  await run.edit(textOf("target", "three"));
  assert.deepEqual(run.counts(), { analyses: before.analyses + 1, resolutions: before.resolutions + 1 });
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S12
test("the analysis key differs when a link root or where it comes from differs", async (context) => {
  const run = await once(context);
  const keyOf = (): string => run.manager.frontmatter
    .analysisOf(run.session, run.document.id, run.document.revision, path.join(run.root, "notes/source.md"), textOf("target", "two")).key;
  const base = keyOf();
  const changes: Array<[string, () => void]> = [
    ["bundleRoot", () => { run.session.frontmatterConfiguration.bundleRoot = path.join(run.root, "notes"); }],
    ["projectRoot", () => { run.session.frontmatterConfiguration.projectRoot = path.join(run.root, "notes"); }],
    ["bundleRootSource", () => { run.session.rootSources.bundleRoot = run.session.rootSources.bundleRoot === "user" ? "workspace" : "user"; }],
    ["projectRootSource", () => { run.session.rootSources.projectRoot = run.session.rootSources.projectRoot === "user" ? "workspace" : "user"; }],
  ];
  const seen = new Set([base]);
  for (const [name, change] of changes) {
    change();
    const key = keyOf();
    assert.ok(!seen.has(key), `${name} is part of the analysis key`);
    seen.add(key);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-031#S5
test("a remove of a required field is answered with its refusal and writes nothing", async (context) => {
  const source = "---\ntype: note\ncount: 3\n---\n\n# Source\n";
  const run = watchFixture({
    files: {
      "index.md": "# Bundle\n",
      "_schema/note.schema.yaml": "type: object\nproperties:\n  type: { const: note }\n  count: { type: number }\nrequired: [type, count]\n",
      "notes/source.md": source,
    },
    shown: "notes/source.md",
  });
  context.after(run.cleanup);
  run.session.frontmatterConfiguration.bundleRoot = run.root;
  await run.show();
  run.manager.handlePageMessage(run.session, {
    type: "previewFrontmatterSave", documentId: run.document.id, revision: run.document.revision,
    requestId: run.session.stage!.requestId, editId: "r1", fieldName: "count", frontmatterAction: "remove",
  });
  await quiet();
  const answer = run.posted.filter((message) => message.type === "previewFrontmatterResult").at(-1);
  assert.equal(answer?.error, "Cannot remove required frontmatter field \"count\".");
  assert.equal(run.document.getText(), source, "the document is unchanged");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-017#S2
// @tests_req SwRS-MDOKFSTUDIO-FM-017#S9
test("a click on a filename-stem link resolves it again, and the next analysis resolves every link again", async (context) => {
  const run = await once(context);
  await run.edit(textOf("target", "two"));
  const before = run.counts();
  const clicked = mock.method(run.manager.frontmatter, "analyzeLink");
  const request = `okf-link:${encodeURIComponent(JSON.stringify({ fieldPath: "see" }))}`;
  const followed = await run.manager.links.resolve(run.session, request);
  assert.equal(clicked.mock.callCount(), 1, "the clicked link is resolved at click time");
  assert.deepEqual(followed, { kind: "local", path: path.join(run.root, "target.md"), suffix: "" }, "and then opened");
  await run.edit(textOf("target", "three"));
  assert.deepEqual(run.counts(), { analyses: before.analyses + 1, resolutions: before.resolutions + 1 });
});
