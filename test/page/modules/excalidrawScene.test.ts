/**
 * Requirement test of the pure part of the Excalidraw drawer: the scene text is read as JSON and
 * refused with a reason that says what is wrong, only the pictures the drawer accepts are kept, and
 * the font rules are built for the families a scene uses and no others.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  acceptedSceneFiles, EXCALIDRAW_FONT_FAMILIES, fontFaceRules, isVisibleElement, parseExcalidrawScene, usedFontFamilies,
} from "../../../src/page/modules/excalidrawScene";

const scene = (extra: Record<string, unknown> = {}): string => JSON.stringify({ type: "excalidraw", version: 2, elements: [], ...extra });

// @tests_req SwRS-MDOKFSTUDIO-DIAG-133#S1
test("a scene text that is not a scene is refused with the reason, whatever the text", () => {
  const refused: ReadonlyArray<readonly [text: string, reason: RegExp]> = [
    ["", /^Not an Excalidraw scene: the text is not valid JSON \(/u],
    ["{not json", /^Not an Excalidraw scene: the text is not valid JSON \(/u],
    ["[1, 2]", /^Not an Excalidraw scene: the JSON is not an object\.$/u],
    ["null", /^Not an Excalidraw scene: the JSON is not an object\.$/u],
    ['"text"', /^Not an Excalidraw scene: the JSON is not an object\.$/u],
    [JSON.stringify({ type: "mermaid", elements: [] }), /^Not an Excalidraw scene: "type" is "mermaid", not "excalidraw"\.$/u],
    [JSON.stringify({ type: 3, elements: [] }), /^Not an Excalidraw scene: "type" is 3, not "excalidraw"\.$/u],
    [JSON.stringify({ type: "excalidraw" }), /^Not an Excalidraw scene: there is no "elements" list\.$/u],
    [JSON.stringify({ type: "excalidraw", elements: {} }), /^Not an Excalidraw scene: there is no "elements" list\.$/u],
  ];
  for (const [text, reason] of refused) assert.throws(() => parseExcalidrawScene(text), { message: reason }, JSON.stringify(text));
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-131#S2
test("a scene is read as data: its text is never evaluated, and a scene without a type is read", () => {
  const parsed = parseExcalidrawScene(JSON.stringify({ elements: [{ id: "a" }], appState: { viewBackgroundColor: "#fff" }, files: { f: {} }, extra: "(() => { throw 1 })()" }));
  assert.deepEqual(parsed.elements, [{ id: "a" }]);
  assert.deepEqual(parsed.appState, { viewBackgroundColor: "#fff" });
  assert.deepEqual(parsed.files, { f: {} });
  assert.equal(parseExcalidrawScene(scene({ appState: [1], files: "x" })).appState, undefined, "an appState that is not an object is ignored");
  assert.equal(parseExcalidrawScene(scene({ appState: [1], files: "x" })).files, undefined, "files that are not an object are ignored");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-131#S2
test("only the pictures of a scene that are data: PNG, JPEG, GIF, WebP or SVG images are kept", () => {
  const kept = acceptedSceneFiles({
    png: { dataURL: "data:image/png;base64,AAAA" },
    jpeg: { dataURL: "data:image/jpeg;base64,AAAA" },
    gif: { dataURL: "data:image/gif;base64,AAAA" },
    webp: { dataURL: "data:image/webp;base64,AAAA" },
    svg: { dataURL: "data:image/svg+xml;base64,AAAA" },
    svgText: { dataURL: "data:image/svg+xml,%3Csvg%3E" },
    upper: { dataURL: "DATA:IMAGE/PNG;base64,AAAA" },
    web: { dataURL: "https://example.org/a.png" },
    file: { dataURL: "file:///etc/passwd" },
    text: { dataURL: "data:text/html;base64,AAAA" },
    script: { dataURL: "javascript:alert(1)" },
    bmp: { dataURL: "data:image/bmp;base64,AAAA" },
    none: {},
    notObject: "data:image/png;base64,AAAA",
    number: { dataURL: 3 },
  });
  assert.deepEqual(Object.keys(kept), ["png", "jpeg", "gif", "webp", "svg", "svgText", "upper"]);
  assert.deepEqual(acceptedSceneFiles(undefined), {});
});

test("an element is visible unless it is marked deleted, and a value that is not an object never is", () => {
  assert.equal(isVisibleElement({ type: "rectangle" }), true);
  assert.equal(isVisibleElement({ type: "rectangle", isDeleted: false }), true);
  assert.equal(isVisibleElement({ type: "rectangle", isDeleted: true }), false);
  for (const value of [null, undefined, 3, "x", [1]]) assert.equal(isVisibleElement(value), false);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-131#S1
test("the families a scene uses are those of its visible text, in first-use order, with Excalifont for a text with none", () => {
  const text = (fontFamily: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ type: "text", fontFamily, ...extra });
  assert.deepEqual(usedFontFamilies([text(3), { type: "rectangle", fontFamily: 8 }, text(1), text(3), text(undefined)]), ["Cascadia", "Virgil", "Excalifont"]);
  assert.deepEqual(usedFontFamilies([text(8, { isDeleted: true }), text(9)]), ["Liberation Sans"], "a deleted text asks for no font");
  assert.deepEqual(usedFontFamilies([text(2), text(10), text(99), null, "x"]), [], "a family that is not bundled adds no rule: the viewer's font is used");
  assert.deepEqual(usedFontFamilies([]), []);
  assert.deepEqual(Object.values(EXCALIDRAW_FONT_FAMILIES).sort(), ["Cascadia", "Comic Shanns", "Excalifont", "Liberation Sans", "Lilita One", "Nunito", "Virgil"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-131#S1
test("the font rules hold one data: rule per file of each used family and nothing for the others", () => {
  const files = [
    { family: "Excalifont", data: "AAA1" },
    { family: "Excalifont", data: "AAA2", unicodeRange: "U+0000-00FF", weight: "400" },
    { family: "Cascadia", data: "BBB1" },
    { family: "Nunito", data: "CCC1" },
  ];
  const rules = fontFaceRules(["Excalifont", "Cascadia"], files).split("\n");
  assert.equal(rules.length, 3);
  assert.equal(rules[0], '@font-face{font-family:"Excalifont";font-display:swap;src:url(data:font/woff2;base64,AAA1) format("woff2");}');
  assert.match(rules[1]!, /font-weight:400;unicode-range:U\+0000-00FF;\}$/u);
  assert.match(rules[2]!, /^@font-face\{font-family:"Cascadia";/u);
  assert.doesNotMatch(rules.join("\n"), /Nunito|CCC1/u);
  assert.equal(fontFaceRules([], files), "");
  for (const rule of rules) assert.doesNotMatch(rule, /url\((?!data:)/u, "every source is a data: URL");
});
