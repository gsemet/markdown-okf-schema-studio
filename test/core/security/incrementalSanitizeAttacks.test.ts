/**
 * Hostile rendered HTML handed straight to the incremental sanitizer. The renderer already drops most
 * raw HTML before the sanitizer sees it, so these tests write the rendered HTML themselves: a known
 * attack placed in the first, a middle or the last chunk of a document of over 16384 characters must come
 * out of the per-chunk path as it comes out of the full path, on a cold cache, on a warm one and after
 * the chunk moved; and every construct the per-chunk path cannot take must send the page to the full path.
 */

import * as assert from "node:assert/strict";
import { before, test } from "node:test";

import {
  CHUNK_POSITIONS,
  chunkSlot,
  documentOf,
  injectIntoChunk,
  moveChunks,
  sections,
} from "../render/incrementalCorpus";
import { clearIncrementalRenderCache, type RenderedHtmlChunk } from "../../../src/core/render/incrementalRender";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { clearIncrementalSanitizeCache } from "../../../src/core/security/incrementalSanitize";
import { assertSamePage, image, type RunOptions, sanitizeBothWays } from "./incrementalSanitizeSupport";

const IMAGES = new Map([image("pic.png")]);
const OPTIONS: RunOptions = { images: IMAGES };

let baseChunks: readonly RenderedHtmlChunk[] = [];

before(async () => {
  clearIncrementalRenderCache();
  const rendered = await renderMyst(documentOf(sections(120)));
  assert.ok(rendered.htmlChunks && rendered.htmlChunks.length >= 8, "the base document is split into chunks");
  baseChunks = rendered.htmlChunks;
});

interface Attack {
  readonly name: string;
  /** Rendered HTML; `@LINE@` is the source line of the chunk it is appended to. */
  readonly html: string;
}

const ATTACKS: readonly Attack[] = [
  { name: "event handler on an image", html: '<p data-line="@LINE@"><img src="pic.png" onerror="alert(1)" alt="a"></p>' },
  { name: "event handler with entities", html: '<p data-line="@LINE@" onclick="&#97;lert(1)" onmouseover=alert(1)>text</p>' },
  { name: "javascript link", html: '<p data-line="@LINE@"><a href="javascript:alert(1)">x</a></p>' },
  { name: "javascript link with spaces and case", html: '<p data-line="@LINE@"><a href="  JaVa\tScRiPt:alert(1)">x</a></p>' },
  { name: "javascript link with entities", html: '<p data-line="@LINE@"><a href="&#106;avascript&colon;alert(1)">x</a></p>' },
  { name: "data link", html: '<p data-line="@LINE@"><a href="data:text/html,&lt;script&gt;alert(1)&lt;/script&gt;">x</a></p>' },
  { name: "vbscript and file links", html: '<p data-line="@LINE@"><a href="vbscript:x">x</a><a href="file:///etc/passwd">y</a></p>' },
  { name: "relative, wiki, anchor and external links", html: '<p data-line="@LINE@"><a href="other.md#h">r</a><a href="#top">a</a><a href="https://example.com/">e</a><a href="mailto:a@b.c">m</a></p>' },
  { name: "refused image", html: '<p data-line="@LINE@"><img src="secret.png" alt="s"></p>' },
  { name: "refused image by remote URL", html: '<p data-line="@LINE@"><img src="https://evil.example/track.png" alt="s"></p>' },
  { name: "srcset with a refused candidate", html: '<p data-line="@LINE@"><img src="pic.png" srcset="pic.png 1x, secret.png 2x"></p>' },
  { name: "srcset with no allowed candidate", html: '<p data-line="@LINE@"><img src="pic.png" srcset="secret.png 1x"></p>' },
  { name: "iframe, object, embed and form", html: '<div data-line="@LINE@"><iframe src="https://evil.example"></iframe><object data="x"></object><embed src="x"><form action="https://evil.example"><input name="a"></form></div>' },
  { name: "srcdoc and style attributes", html: '<div data-line="@LINE@"><iframe srcdoc="&lt;script&gt;alert(1)&lt;/script&gt;"></iframe><p style="background:url(javascript:alert(1))">x</p></div>' },
  { name: "safe style attribute", html: '<p data-line="@LINE@" style="color: red; background-color: #fff">x</p>' },
  { name: "unknown element and attribute", html: '<foo-bar data-line="@LINE@" bar="1">x</foo-bar><p data-line="@LINE@" ping="https://evil.example" xlink:href="x">y</p>' },
  { name: "svg with handlers and a foreign object", html: '<svg data-line="@LINE@" onload="alert(1)" viewBox="0 0 10 10"><foreignObject><div onclick="alert(1)">x</div></foreignObject><a xlink:href="javascript:alert(1)"><text>t</text></a><use href="https://evil.example/x.svg#a"/><set attributeName="href" to="javascript:alert(1)"/></svg>' },
  { name: "svg with a style attribute and a url value", html: '<svg data-line="@LINE@"><rect fill="url(https://evil.example/x)" style="fill:red" width="1" height="1"/></svg>' },
  { name: "math with an annotation", html: '<math data-line="@LINE@"><annotation-xml encoding="text/html"><img src="x" onerror="alert(1)"></annotation-xml></math>' },
  { name: "mutation XSS through math and table", html: '<math data-line="@LINE@"><mtext><table><mglyph><img src="x" onerror="alert(1)"></mglyph></table></mtext></math>' },
  { name: "noscript with a hostile attribute", html: '<noscript data-line="@LINE@"><p title="</noscript><img src=x onerror=alert(1)>">x</p></noscript>' },
  { name: "template with a hostile child", html: '<template data-line="@LINE@"><img src="x" onerror="alert(1)"></template>' },
  { name: "button with a form action", html: '<button data-line="@LINE@" formaction="javascript:alert(1)" type="submit">go</button>' },
  { name: "anchor with a target and a rel", html: '<p data-line="@LINE@"><a href="https://example.com/" target="_blank" rel="opener">x</a></p>' },
  { name: "details and summary", html: '<details data-line="@LINE@" open><summary>s</summary><p>x</p></details>' },
  { name: "audio and video sources", html: '<video data-line="@LINE@" src="pic.png" poster="secret.png"><source src="secret.png"></video><audio src="https://evil.example/a.mp3"></audio>' },
  { name: "comment and processing instruction", html: '<!-- a comment --><?php echo 1 ?><p data-line="@LINE@">x</p>' },
  { name: "checkbox input", html: '<p data-line="@LINE@"><input type="checkbox" disabled checked data-myst-checkbox-line="@LINE@"></p>' },
  { name: "empty and nested wrappers", html: '<div data-line="@LINE@"><div><div><span></span></div></div></div>' },
];

/** The HTML without source lines: the blank runs marker carries none, so it is not a mapped block. */
function unmapped(html: string): string {
  return html.replaceAll(' data-line="@LINE@"', "").replaceAll(' data-myst-checkbox-line="@LINE@"', "");
}

function placed(position: (typeof CHUNK_POSITIONS)[number], html: string, moved = 0): RenderedHtmlChunk[] {
  const injected = injectIntoChunk(baseChunks, chunkSlot(position, baseChunks.length), html);
  return moved === 0 ? injected : moveChunks(injected, moved);
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-104#S1
for (const attack of ATTACKS) {
  test(`attack through the incremental sanitizer: ${attack.name}`, () => {
    for (const position of CHUNK_POSITIONS) {
      const label = `${attack.name} (${position})`;
      clearIncrementalSanitizeCache();
      assertSamePage(sanitizeBothWays(placed(position, attack.html), "", OPTIONS), `${label}, cold`);
      assertSamePage(sanitizeBothWays(placed(position, attack.html), "", OPTIONS), `${label}, warm`);
      // The chunk moved: the cache keeps the sanitized text and shifts its lines.
      assertSamePage(sanitizeBothWays(placed(position, attack.html, 9), "", OPTIONS), `${label}, moved down`);
      assertSamePage(sanitizeBothWays(placed(position, attack.html, 31), "", OPTIONS), `${label}, moved further down`);
      assertSamePage(sanitizeBothWays(placed(position, attack.html), "", OPTIONS), `${label}, back`);
      // The same attack in the text that follows the chunks (blank runs; the page builder gives it no source line).
      assertSamePage(sanitizeBothWays(baseChunks, unmapped(attack.html), OPTIONS), `${label}, as blank runs`);
    }
  });
}

/** The tags that need a whole-document parse, with the spellings a browser still takes for them. */
const GUARDED_TAGS = ["script", "style", "link", "meta", "title", "body", "html", "head", "main"];
const SPELLINGS: ReadonlyArray<(tag: string) => string> = [
  (tag) => `<${tag}>`,
  (tag) => `<${tag.toUpperCase()}>`,
  (tag) => `<${tag[0]!.toUpperCase()}${tag.slice(1)}>`,
  (tag) => `<${tag.split("").map((letter, at) => at % 2 === 0 ? letter : letter.toUpperCase()).join("")} >`,
  (tag) => `<${tag}\t>`,
  (tag) => `<${tag}\n>`,
  (tag) => `<${tag}\f>`,
  (tag) => `<${tag}/>`,
  (tag) => `<${tag}/ x>`,
  (tag) => `<${tag} class="a">`,
  (tag) => `<${tag}\n class="a">`,
];

// @tests_req SwRS-MDOKFSTUDIO-TRUST-104#S1
test("a document-level tag in any spelling sends the page to the full sanitizer", () => {
  for (const tag of GUARDED_TAGS) {
    for (const spelling of SPELLINGS) {
      const html = `<p data-line="@LINE@">before</p>${spelling(tag)}<p data-line="@LINE@">after</p>`;
      for (const position of CHUNK_POSITIONS) {
        clearIncrementalSanitizeCache();
        const label = `${spelling(tag).replaceAll("\n", "\\n").replaceAll("\t", "\\t")} (${position})`;
        assert.equal(sanitizeBothWays(placed(position, html), "", OPTIONS).chunked, undefined, `${label} in a chunk`);
        assert.equal(sanitizeBothWays(baseChunks, unmapped(html), OPTIONS).chunked, undefined, `${label} in the blank runs`);
      }
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-104#S1
test("a doctype in any spelling sends the page to the full sanitizer", () => {
  for (const doctype of ["<!doctype html>", "<!DOCTYPE html>", "<!DocType html>", "<!doctype\thtml>", "<!doctype\nhtml>"]) {
    for (const position of CHUNK_POSITIONS) {
      clearIncrementalSanitizeCache();
      const html = `<p data-line="@LINE@">x</p>${doctype}`;
      assert.equal(sanitizeBothWays(placed(position, html), "", OPTIONS).chunked, undefined, `${JSON.stringify(doctype)} (${position})`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-104#S1
test("a table style sends the page to the full sanitizer, warm or not", () => {
  const html = '<table data-line="@LINE@"><tbody><tr><td data-myst-table-style="width: 40%; color: red">x</td></tr></tbody></table>';
  for (const position of CHUNK_POSITIONS) {
    clearIncrementalSanitizeCache();
    for (const phase of ["cold", "warm", "moved"]) {
      const chunks = placed(position, html, phase === "moved" ? 5 : 0);
      const outcome = sanitizeBothWays(chunks, "", OPTIONS);
      assert.equal(outcome.chunked, undefined, `a table style in the ${position} chunk (${phase})`);
      assert.match(outcome.full.html, /myst-inline-table-style-1/u, `the full path writes the stylesheet (${position}, ${phase})`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-104#S1
test("an unsupported table style is refused the same way on both paths", () => {
  const html = '<table data-line="@LINE@"><tbody><tr><td data-myst-table-style="position: fixed; width: 40px">x</td></tr></tbody></table>';
  for (const position of CHUNK_POSITIONS) {
    clearIncrementalSanitizeCache();
    assertSamePage(sanitizeBothWays(placed(position, html), "", OPTIONS), `an unsupported table style (${position}), cold`);
    assertSamePage(sanitizeBothWays(placed(position, html), "", OPTIONS), `an unsupported table style (${position}), warm`);
  }
});
