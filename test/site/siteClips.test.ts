import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import test from "node:test";

import { renderMyst } from "../../src/core/render/mystRenderer";
import { EXTENSION_ROOT } from "../reportPaths";
import { renderedMarkdownFiles } from "./buildSite";
import { clipVideos, copyClipMedia, isClipSource, isPerformanceReport } from "./siteClips";

const CLIP = "docs/demo-video/clips/x";
const IMG = '<p><img src="../demo-video/clips/x/x.gif" alt="A &quot;clip&quot;"></p>';

const exists = (...paths: string[]) => (candidate: string) => paths.includes(candidate);

test("a clip's GIF with its WebM and poster becomes a looping video that falls back to the GIF", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S2
  const html = clipVideos(IMG, "docs/user/settings.md", exists(`${CLIP}/x.webm`, `${CLIP}/poster.png`));
  assert.equal(
    html,
    '<p><video src="../demo-video/clips/x/x.webm" poster="../demo-video/clips/x/poster.png" autoplay="" loop="" muted="" playsinline="" controls="" aria-label="A &quot;clip&quot;"><img src="../demo-video/clips/x/x.gif" alt="A &quot;clip&quot;"></video></p>',
  );
});

test("a clip without poster.png has no poster attribute", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S2
  const html = clipVideos(IMG, "docs/user/settings.md", exists(`${CLIP}/x.webm`));
  assert.ok(html.includes("<video "));
  assert.ok(!html.includes("poster="));
});

test("a clip GIF with no WebM beside it stays an image", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S3
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S4
  assert.equal(clipVideos(IMG, "docs/user/settings.md", exists(`${CLIP}/poster.png`)), IMG);
});

test("a GIF outside the clips folder, or not named like its folder, is unchanged", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S3
  const everything = (): boolean => true;
  for (const [html, page] of [
    ['<p><img src="../../images/x.gif" alt="a"></p>', "docs/user/settings.md"],
    ['<p><img src="../demo-video/clips/x/other.gif" alt="a"></p>', "docs/user/settings.md"],
    ['<p><img src="https://example.com/docs/demo-video/clips/x/x.gif" alt="a"></p>', "docs/user/settings.md"],
    ['<p><img src="../demo-video/clips/x/x.png" alt="a"></p>', "docs/user/settings.md"],
  ]) {
    assert.equal(clipVideos(html, page, everything), html);
  }
});

test("copyClipMedia copies the WebM, GIF and poster of each clip and nothing else", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S2
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "clip-media-"));
  try {
    const clip = path.join(root, "repo", "docs", "demo-video", "clips", "x");
    fs.mkdirSync(path.join(clip, "stage"), { recursive: true });
    for (const name of ["x.webm", "x.gif", "poster.png", "x.mp4", "scenario.mjs", "contact-sheet.png", "stage/runbook.md"]) fs.writeFileSync(path.join(clip, name), name);
    const site = path.join(root, "site");
    copyClipMedia(path.join(root, "repo"), site);
    const published = path.join(site, "docs", "demo-video", "clips", "x");
    assert.deepEqual(fs.readdirSync(published).sort(), ["poster.png", "x.gif", "x.webm"]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("copyClipMedia with no clips folder does nothing", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S3
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S4
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "clip-media-"));
  try {
    copyClipMedia(path.join(root, "repo"), path.join(root, "site"));
    assert.equal(fs.existsSync(path.join(root, "site")), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the shipped settings page plays the raw copy clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/raw-copy-balance-edges";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "settings.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/settings.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/raw-copy-balance-edges/raw-copy-balance-edges.webm"`), "the page holds the clip's video");
  for (const file of ["raw-copy-balance-edges.webm", "raw-copy-balance-edges.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped Mermaid page plays the diagram files clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/diagram-files-mermaid-plantuml-vega";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "mermaid.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/mermaid.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(
    html.includes(`<video src="../demo-video/clips/diagram-files-mermaid-plantuml-vega/diagram-files-mermaid-plantuml-vega.webm" poster="../demo-video/clips/diagram-files-mermaid-plantuml-vega/poster.png"`),
    "the page holds the clip's video with its poster",
  );
  assert.ok(html.includes(`<img src="../demo-video/clips/diagram-files-mermaid-plantuml-vega/diagram-files-mermaid-plantuml-vega.gif"`), "the video falls back to the GIF");
  for (const file of ["diagram-files-mermaid-plantuml-vega.webm", "diagram-files-mermaid-plantuml-vega.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped charts page plays the diagram files clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/diagram-files-mermaid-plantuml-vega";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "charts.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/charts.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(
    html.includes(`<video src="../demo-video/clips/diagram-files-mermaid-plantuml-vega/diagram-files-mermaid-plantuml-vega.webm" poster="../demo-video/clips/diagram-files-mermaid-plantuml-vega/poster.png"`),
    "the page holds the clip's video with its poster",
  );
  assert.ok(html.includes(`<img src="../demo-video/clips/diagram-files-mermaid-plantuml-vega/diagram-files-mermaid-plantuml-vega.gif"`), "the video falls back to the GIF");
  for (const file of ["diagram-files-mermaid-plantuml-vega.webm", "diagram-files-mermaid-plantuml-vega.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped editing page plays the list drag clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/drag-list-item";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "editing.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/editing.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/drag-list-item/drag-list-item.webm"`), "the page holds the clip's video");
  for (const file of ["drag-list-item.webm", "drag-list-item.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped editing page plays the renderings tour clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/advanced-renderings-tour";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "editing.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/editing.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/advanced-renderings-tour/advanced-renderings-tour.webm"`), "the page holds the clip's video");
  for (const file of ["advanced-renderings-tour.webm", "advanced-renderings-tour.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped editing page plays the radio clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/radio-buttons";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "editing.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/editing.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/radio-buttons/radio-buttons.webm"`), "the page holds the clip's video");
  for (const file of ["radio-buttons.webm", "radio-buttons.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped editing page plays the block editor modes clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/block-editor-modes";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "editing.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/editing.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/block-editor-modes/block-editor-modes.webm"`), "the page holds the clip's video");
  for (const file of ["block-editor-modes.webm", "block-editor-modes.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped editing page plays the keyboard navigation clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/keyboard-navigation";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "editing.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/editing.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/keyboard-navigation/keyboard-navigation.webm"`), "the page holds the clip's video");
  for (const file of ["keyboard-navigation.webm", "keyboard-navigation.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped toolbar page plays the export clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/export-html";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "toolbar.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/toolbar.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/export-html/export-html.webm"`), "the page holds the clip's video");
  for (const file of ["export-html.webm", "export-html.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped toolbar page plays the diff clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/diff-side-by-side";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "toolbar.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/toolbar.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/diff-side-by-side/diff-side-by-side.webm"`), "the page holds the clip's video");
  for (const file of ["diff-side-by-side.webm", "diff-side-by-side.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped editing page plays the spreadsheet paste clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/paste-spreadsheet-cells";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "editing.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/editing.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/paste-spreadsheet-cells/paste-spreadsheet-cells.webm"`), "the page holds the clip's video");
  for (const file of ["paste-spreadsheet-cells.webm", "paste-spreadsheet-cells.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped editing page plays the table handles clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/table-anchors";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "editing.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/editing.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/table-anchors/table-anchors.webm"`), "the page holds the clip's video");
  for (const file of ["table-anchors.webm", "table-anchors.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped editing page plays the figure editor clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/figure-editor";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "editing.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/editing.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/figure-editor/figure-editor.webm"`), "the page holds the clip's video");
  assert.ok(html.includes(`<video src="../demo-video/clips/paste-spreadsheet-cells/paste-spreadsheet-cells.webm"`), "the paste clip's video is still there");
  for (const file of ["figure-editor.webm", "figure-editor.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped slash menu page plays the grid clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/slash-menu-grid";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "slash-menu.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/slash-menu.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/slash-menu-grid/slash-menu-grid.webm"`), "the page holds the clip's video");
  for (const file of ["slash-menu-grid.webm", "slash-menu-grid.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped themes page plays the theme switch clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/theme-switch";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "themes-and-motion.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/themes-and-motion.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/theme-switch/theme-switch.webm"`), "the page holds the clip's video");
  for (const file of ["theme-switch.webm", "theme-switch.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped OKF page plays the frontmatter clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/okf-frontmatter";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "okf.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/okf.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/okf-frontmatter/okf-frontmatter.webm"`), "the page holds the clip's video");
  for (const file of ["okf-frontmatter.webm", "okf-frontmatter.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped wide tables page plays the wide table clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/wide-table-auto-width";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "wide-tables.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/wide-tables.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/wide-table-auto-width/wide-table-auto-width.webm"`), "the page holds the clip's video");
  for (const file of ["wide-table-auto-width.webm", "wide-table-auto-width.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped OKF page plays the schema bundle frontmatter clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/okf-schema-bundle-frontmatter";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "okf.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/okf.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(
    html.includes(`<video src="../demo-video/clips/okf-schema-bundle-frontmatter/okf-schema-bundle-frontmatter.webm"`),
    "the page holds the clip's video",
  );
  for (const file of ["okf-schema-bundle-frontmatter.webm", "okf-schema-bundle-frontmatter.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped draw.io page plays the drawio and Excalidraw clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/drawio-excalidraw-files";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "drawio.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/drawio.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/drawio-excalidraw-files/drawio-excalidraw-files.webm"`), "the page holds the clip's video");
  for (const file of ["drawio-excalidraw-files.webm", "drawio-excalidraw-files.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped Excalidraw page plays the drawio and Excalidraw clip as video", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const clip = "docs/demo-video/clips/drawio-excalidraw-files";
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "excalidraw.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/excalidraw.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  assert.ok(html.includes(`<video src="../demo-video/clips/drawio-excalidraw-files/drawio-excalidraw-files.webm"`), "the page holds the clip's video");
  for (const file of ["drawio-excalidraw-files.webm", "drawio-excalidraw-files.gif", "poster.png"]) {
    assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, clip, file)), file);
  }
});

test("the shipped review comments page plays the comment clips as video, and no longer the comment thread clip", async () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, "docs", "user", "review-comments.md"), "utf8");
  const rendered = await renderMyst(source);
  const html = clipVideos(rendered.html, "docs/user/review-comments.md", (repoPath) => fs.existsSync(path.join(EXTENSION_ROOT, repoPath)));
  for (const name of ["discussions-in-markdown", "comment-edge-grips", "comment-picture-frame", "comment-whole-code-block"]) {
    assert.ok(html.includes(`<video src="../demo-video/clips/${name}/${name}.webm"`), `the page holds the video of ${name}`);
    for (const file of [`${name}.webm`, `${name}.gif`, "poster.png"]) {
      assert.ok(fs.existsSync(path.join(EXTENSION_ROOT, "docs/demo-video/clips", name, file)), `${name}/${file}`);
    }
  }
  assert.ok(!html.includes("comment-thread.gif"), "the page no longer shows comment-thread.gif");
  assert.ok(!fs.existsSync(path.join(EXTENSION_ROOT, "docs/demo-video/clips/comment-thread")), "the comment-thread clip folder is gone");
});

test("a clip's storyboard and stage documents are not site pages", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-020#S1
  assert.equal(isClipSource("docs/demo-video/clips/x/clip.md"), true);
  assert.equal(isClipSource("docs/demo-video/clips/x/stage/runbook.md"), true);
  assert.equal(isClipSource("docs/user/settings.md"), false);
  assert.equal(isClipSource("docs/demo-video/guidelines/x.md"), false);
  const rendered = renderedMarkdownFiles().map((file) => path.relative(EXTENSION_ROOT, file).split(path.sep).join("/"));
  assert.ok(rendered.includes("docs/user/settings.md"));
  assert.deepEqual(rendered.filter((file) => file.startsWith("docs/demo-video/clips/")), []);
});

test("a performance report under docs/performance is not a site page; the other docs pages are", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-026#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-026#S2
  assert.equal(isPerformanceReport("docs\\performance\\2027-01-01-performance-analysis.md"), true);
  assert.equal(isPerformanceReport("docs/user/settings.md"), false);
  const rendered = renderedMarkdownFiles().map((file) => path.relative(EXTENSION_ROOT, file).split(path.sep).join("/"));
  assert.deepEqual(rendered.filter((file) => file.startsWith("docs/performance/")), []);
  assert.ok(rendered.includes("docs/user/settings.md") && rendered.includes("docs/how-we-test.md"));
});
