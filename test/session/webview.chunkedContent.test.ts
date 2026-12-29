/**
 * The page of a document rendered in chunks, built without a second copy of its HTML (CR-726): the
 * resource requests found chunk by chunk are those of the whole text, a file that changes on disk is
 * seen, and the parts that read the whole HTML give the page they gave before.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { planContentPatchDelta } from "../../src/core/preview/contentPatchDelta";
import { pageText } from "../../src/core/preview/pageParts";
import { joinedRenderCount, wholeRenderedHtml } from "../../src/core/render/chunkedContent";
import { loadEngine } from "../../src/core/render/mystEngine";
import { renderSinglePass } from "../../src/core/render/mystRenderer";
import { blankRunsMarker, renderPreviewDocument, renderPreviewSource } from "../../src/core/render/renderPipeline";
import { likelyChunkResourceRequests, likelyResourceRequests } from "../../src/core/security/likelyResourceRequests";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { SharedRenders } from "../../src/session/sharedRenders";
import { buildPreviewWebviewHtml } from "../../src/session/webview";
import {
  CHUNK_POSITIONS,
  documentOf,
  embed,
  injectIntoChunk,
  readRepositoryFile,
  REAL_SPLITTABLE_FILES,
  sections,
} from "../core/render/incrementalCorpus";
import { exited, fakeRunner } from "../core/render/plantUmlFakes";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { createPlatformMemoryFileSystem } from "../shared/memoryHostPaths";
import { watchFixture } from "./watchFixture";

const repositoryRoot = path.resolve(__dirname, "../../..");
const workspace = path.resolve("/workspace/chunked");
const assets = fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (file) => `webview://${file}` });

/** Images of the Markdown of a document, one with an ampersand in its path. */
const PICTURES = "![picture](images/a.png)\n\n![ampersand](e&f.png)";

/** Elements that ask for a file in each way the scan reads, put into a rendered chunk as they are. */
const ELEMENTS = '<img src="b.png" srcset="c.png 1x, d.png 2x"><video poster="p.jpg"><source src="v.mp4"></video>'
  + '<object data="o.svg"></object><link href="extra.css"><img src="g&amp;h.png"><img src="images/a.png">';

function sourceRender(text: string, documentPath = path.join(workspace, "doc.md")) {
  return renderPreviewSource(
    { text, documentPath, workspaceRoot: path.dirname(documentPath), restrictedReads: false },
    createPlatformMemoryFileSystem(),
  );
}

const asked = (requests: ReadonlyArray<{ readonly request: string }>): string[] =>
  requests.map((entry) => entry.request).sort();

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S21
test("CR-726 C3: the requests found chunk by chunk are those found in the whole HTML", async () => {
  const documents = [
    ...CHUNK_POSITIONS.map((position) => ({ name: `pictures in the ${position} chunk`, text: embed(PICTURES, position, "pictures"), file: undefined })),
    ...REAL_SPLITTABLE_FILES.map((file) => ({ name: file, text: readRepositoryFile(file), file: path.join(repositoryRoot, file) })),
  ];
  for (const { name, text, file } of documents) {
    const output = await sourceRender(text, file);
    assert.ok(output.htmlChunks && output.htmlChunks.length >= 2, `${name}: rendered in chunks`);
    // As rendered, then with elements the Markdown above cannot write, in the first and the last chunk.
    const last = output.htmlChunks.length - 1;
    const added = injectIntoChunk(injectIntoChunk(output.htmlChunks, 0, ELEMENTS), last, '<img src="end.png">');
    for (const chunks of [output.htmlChunks, added]) {
      const whole = asked(likelyResourceRequests(wholeRenderedHtml({ htmlChunks: chunks, blankRunsHtml: output.blankRunsHtml }), workspace));
      assert.deepEqual(asked(likelyChunkResourceRequests(chunks, workspace)), whole, name);
      // Read again, the kept lists give the same union.
      assert.deepEqual(asked(likelyChunkResourceRequests(chunks, workspace)), whole, `${name}, kept`);
    }
    const found = asked(likelyChunkResourceRequests(added, workspace));
    for (const request of ["b.png", "c.png", "d.png", "p.jpg", "v.mp4", "o.svg", "extra.css", "g&h.png", "end.png"]) {
      assert.ok(found.includes(request), `${name}: ${request} is asked for`);
    }
    const elsewhere = likelyChunkResourceRequests(added, repositoryRoot);
    assert.ok(elsewhere.every((entry) => entry.baseDirectory === repositoryRoot), `${name}: another base directory`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S21
// @tests_req SwRS-MDOKFSTUDIO-TRUST-022#S2
test("CR-726 C4: a file added or removed on disk is seen at the next render, its chunk unchanged", async () => {
  const files = createPlatformMemoryFileSystem();
  files.addDirectory(workspace);
  const output = await sourceRender(embed("![picture](pic.png)", "middle", "picture"));
  const chunks = { chunks: output.htmlChunks!, blankRunsHtml: output.blankRunsHtml ?? "" };
  const picture = path.join(workspace, "pic.png");
  const shown = async (): Promise<boolean> => {
    const built = await buildPreviewWebviewHtml(files, undefined, workspace, assets, undefined, workspace, undefined,
      undefined, [], "host", false, chunks);
    return pageText(built).includes(`src="webview://${picture}"`);
  };

  assert.equal(await shown(), false, "no file yet");
  files.addFile(picture, "image");
  assert.equal(await shown(), true, "the file was added");
  await files.delete(picture);
  assert.equal(await shown(), false, "the file was removed");
  files.addFile(picture, "image");
  assert.equal(await shown(), true, "the file is back");
});

/** A chunked document with a picture in its middle, and the page built from its chunks at each call. */
async function pictureDocument() {
  const files = createPlatformMemoryFileSystem();
  files.addDirectory(workspace);
  const output = await sourceRender(embed("![picture](pic.png)", "middle", "picture"));
  const chunks = output.htmlChunks!;
  const blankRunsHtml = output.blankRunsHtml ?? "";
  const build = (rendered = chunks) => buildPreviewWebviewHtml(files, undefined, workspace, assets, undefined, workspace,
    undefined, undefined, [], "host", false, { chunks: rendered, blankRunsHtml });
  return { files, chunks, blankRunsHtml, build, picture: path.join(workspace, "pic.png") };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
test("CR-726: the delta carries a chunk whose text is unchanged when its file is added or removed", async () => {
  const { files, build, picture } = await pictureDocument();
  const shown = `src="webview://${picture}"`;
  const without = await build();
  files.addFile(picture, "image");
  const withFile = await build();
  assert.ok(planContentPatchDelta(without, withFile)?.replaceHtml.includes(shown), "the added picture is in the patch");
  assert.equal(planContentPatchDelta(withFile, await build())?.replaceHtml, "", "nothing changed, nothing is sent");
  await files.delete(picture);
  const removed = planContentPatchDelta(withFile, await build());
  assert.ok(removed && removed.replaceHtml !== "", "the block of the removed picture is in the patch");
  assert.ok(!removed.replaceHtml.includes(shown), "without the picture");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-022#S2
test("CR-726: a refusal is reported once by a page built from chunks, as by the whole page", async () => {
  const { files, chunks, blankRunsHtml, build, picture } = await pictureDocument();
  const reported = (built: { readonly diagnostics: ReadonlyArray<{ readonly code: string }> }): string[] =>
    built.diagnostics.map((entry) => entry.code).sort();
  const whole = async (rendered = chunks) => reported(await buildPreviewWebviewHtml(files,
    wholeRenderedHtml({ htmlChunks: rendered, blankRunsHtml }), workspace, assets, undefined, workspace));

  files.addFile(picture, "image");
  await build();
  await files.delete(picture);
  assert.ok((await whole()).includes("missing-resource"));
  assert.deepEqual(reported(await build()), await whole(), "the file of a kept chunk was removed");
  assert.deepEqual(reported(await build()), await whole(), "and at the render after");

  // A later chunk that is not self-contained sends the page to the whole-page sanitizer midway.
  const open = injectIntoChunk(chunks, chunks.length - 1, "<div>");
  const fallback = await build(open);
  assert.equal(fallback.sanitizedChunks, undefined, "the page was not built from the chunks");
  assert.deepEqual(reported(fallback), await whole(open), "a page that gave up on its chunks");
});

/** A page without what differs at each build. */
const stable = (page: string): string => page.replace(/nonce-[A-Za-z0-9+/=_-]+|nonce="[^"]*"/gu, "nonce");

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S21
test("CR-726 C6: a chunk that needs the whole-page sanitizer gets the page the whole HTML gives", async () => {
  const output = await sourceRender(documentOf(sections(120)));
  const middle = Math.floor(output.htmlChunks!.length / 2);
  const chunks = injectIntoChunk(output.htmlChunks!, middle, "<style>.authored { color: red; }</style>");
  const blankRunsHtml = output.blankRunsHtml ?? "";
  const files = createPlatformMemoryFileSystem();
  const build = (html: string | undefined, chunked: boolean) =>
    buildPreviewWebviewHtml(files, html, workspace, assets, undefined, workspace, undefined, undefined, [], "host", false,
      chunked ? { chunks, blankRunsHtml } : undefined);

  const joins = joinedRenderCount();
  const fromChunks = await build(undefined, true);
  assert.equal(joinedRenderCount(), joins + 1, "the whole HTML is put together, once");
  const fromWhole = await build(wholeRenderedHtml({ htmlChunks: chunks, blankRunsHtml }), false);
  assert.equal(fromChunks.sanitizedChunks, undefined, "the page was not built from the chunks");
  assert.equal(stable(pageText(fromChunks)), stable(pageText(fromWhole)));
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S21
test("CR-726 C6: the PlantUML JAR gets every diagram of a chunked document, and the HTML is that of a whole render", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "chunked-plantuml-"));
  try {
    const diagram = (body: string): string => `\`\`\`{uml}\n@startuml\n${body}\n@enduml\n\`\`\`\n`;
    const text = documentOf([diagram("A -> B"), ...sections(120), diagram("C -> D")]);
    const runner = fakeRunner(() => exited());
    const result = await renderPreviewDocument({
      files: createNodeFileSystem(),
      document: { uri: { scheme: "file", fsPath: path.join(root, "doc.md") }, languageId: "markdown", version: 1, getText: () => text },
      workspaceRoot: root,
      requestId: 1,
      isWorkspaceTrusted: () => true,
      plantUmlEngine: "jar",
      plantUmlProcesses: runner,
    });
    assert.ok(result.htmlChunks && result.htmlChunks.length >= 2, "rendered in chunks");
    const joins = joinedRenderCount();
    const resolved = await result.resolvePlantUml();
    assert.deepEqual(resolved.diagrams.map((entry) => entry.status), ["rendered", "rendered"]);
    assert.deepEqual(runner.calls.map((call) => /A -> B|C -> D/u.exec(call.options.input ?? "")?.[0]), ["A -> B", "C -> D"]);
    assert.equal(result.html, (await renderSinglePass(text, undefined, await loadEngine())).html + blankRunsMarker(text));
    assert.equal(joinedRenderCount(), joins + 1, "the diagrams and the html share one joined text");
    result.stage.dispose();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S21
test("CR-726 C5: the consumers of a shared chunked render do not put its HTML together", async () => {
  const text = documentOf(sections(120));
  const shared = new SharedRenders();
  const run = () => renderPreviewDocument({
    files: createPlatformMemoryFileSystem(),
    document: { uri: { scheme: "file", fsPath: path.join(workspace, "doc.md") }, languageId: "markdown", version: 1, getText: () => text },
    workspaceRoot: workspace,
    requestId: 0,
    isWorkspaceTrusted: () => true,
    plantUmlEngine: "builtin",
  });
  const key = {
    documentId: "file:///w/a.md", revision: 1, workspaceRoot: workspace, restrictedReads: false, trusted: true,
    plantUmlJarPath: undefined, plantUmlEngine: "builtin" as const, hiddenComments: [],
  };
  const signal = new AbortController().signal;
  const joins = joinedRenderCount();
  const [first, second] = await Promise.all([shared.acquire(key, 1, signal, run), shared.acquire(key, 2, signal, run)]);
  assert.equal(joinedRenderCount(), joins, "sharing the render reads no html");
  assert.deepEqual([first.stage.requestId, second.stage.requestId], [1, 2]);
  assert.equal(second.html, wholeRenderedHtml({ htmlChunks: second.htmlChunks, blankRunsHtml: second.blankRunsHtml }),
    "a consumer that asks for the html still gets it");
  first.stage.dispose();
  second.stage.dispose();
  shared.invalidate();
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S21
test("CR-726 C5: a session shows the edits of a chunked document without putting its HTML together", async () => {
  const run = watchFixture({ files: { "doc.md": documentOf(sections(120)) }, shown: "doc.md" });
  try {
    const joins = joinedRenderCount();
    await run.show();
    await run.setText(documentOf(sections(120)).replace("Body paragraph 60 ", "Body sentence 60 "));
    const result = await run.show();
    assert.ok(result.htmlChunks && result.htmlChunks.length >= 2, "rendered in chunks");
    assert.match(pageText(run.session.webview), /Body sentence 60 /u, "the page holds the edit");
    assert.equal(joinedRenderCount(), joins);
  } finally {
    run.cleanup();
  }
});
