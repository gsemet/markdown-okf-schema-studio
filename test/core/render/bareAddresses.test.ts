import * as assert from "node:assert/strict";
import { test } from "node:test";

import { bareAddresses } from "../../../src/core/render/bareAddresses";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { attribute, findElements, parseHtml, textContent } from "./dom";

async function summary(source: string): Promise<string[]> {
  const { html } = await renderMyst(source);
  return findElements(parseHtml(html), (element) => element.tagName === "a")
    .map((a) => `${textContent(a)} -> ${attribute(a, "href")}`);
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S8
test("each written form of an address becomes a link with its target", async () => {
  const rows: Array<[string, string[]]> = [
    ["see www.example.com now", ["www.example.com -> http://www.example.com"]],
    ["see https://example.com/a now", ["https://example.com/a -> https://example.com/a"]],
    ["write ana@example.com now", ["ana@example.com -> mailto:ana@example.com"]],
    ["write a.b-c_d+e@sub.example.org now", ["a.b-c_d+e@sub.example.org -> mailto:a.b-c_d+e@sub.example.org"]],
    ["write mailto:ana@example.com now", ["mailto:ana@example.com -> mailto:ana@example.com"]],
    ["chat xmpp:ana@example.com now", ["xmpp:ana@example.com -> xmpp:ana@example.com"]],
    ["chat xmpp:ana@example.com/room now", ["xmpp:ana@example.com/room -> xmpp:ana@example.com/room"]],
    ["chat xmpp:ana@example.com/room/x now", ["xmpp:ana@example.com/room -> xmpp:ana@example.com/room"]],
    ["write ana@example.com.", ["ana@example.com -> mailto:ana@example.com"]],
    ["(ana@example.com)", ["ana@example.com -> mailto:ana@example.com"]],
    ["see https://user@example.com/a now", ["https://user@example.com/a -> https://user@example.com/a"]],
  ];
  for (const [source, expected] of rows) {
    assert.deepEqual(await summary(`${source}\n`), expected, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S8
test("addresses in a list item and a table cell are links", async () => {
  assert.deepEqual(await summary("- ana@example.com\n\n| A |\n| - |\n| xmpp:ana@example.com |\n"), [
    "ana@example.com -> mailto:ana@example.com",
    "xmpp:ana@example.com -> xmpp:ana@example.com",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S4
test("text that is not an address stays plain", async () => {
  for (const source of [
    "lodash@4.17.21",
    "a@b.c-",
    "a@b_",
    "a@b",
    "a@.com",
    "@example.com",
    "a@b..com",
    "xmpp: ana",
    "mailto:",
    "ftp://example.com",
  ]) {
    assert.deepEqual(await summary(`See ${source} now\n`), [], source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S4
test("a version number after the @ keeps an address from being a link, a letter keeps it", async () => {
  const rows: Array<[string, string[]]> = [
    ["ana@example.com", ["ana@example.com -> mailto:ana@example.com"]],
    ["lodash@4.17.21", []],
    ["react@19.0.0-rc", []],
    ["pkg@1.x", []],
    ["ana@163.com", []],
    ["x@1password.com", []],
    ["pkg@v2.x", ["pkg@v2.x -> mailto:pkg@v2.x"]],
    ["mailto:pkg@1.x", []],
    ["xmpp:pkg@1.x", []],
    ["mailto:pkg@v2.x", ["mailto:pkg@v2.x -> mailto:pkg@v2.x"]],
    ["xmpp:ana@example.com/laptop2", ["xmpp:ana@example.com/laptop2 -> xmpp:ana@example.com/laptop2"]],
    ["[x](mailto:pkg@1.x)", ["x -> mailto:pkg@1.x"]],
    ["<mailto:pkg@1.x>", ["mailto:pkg@1.x -> mailto:pkg@1.x"]],
  ];
  for (const [source, expected] of rows) {
    assert.deepEqual(await summary(`Use ${source} now\n`), expected, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S4
test("the scanner refuses an address whose part after the @ starts with a digit", () => {
  const texts = (value: string): string[] => bareAddresses(value).map((address) => address.text);
  assert.deepEqual(texts("react@19.0.0-rc pkg@1.x ana@163.com"), []);
  assert.deepEqual(texts("a@1.x then b@example.com"), ["b@example.com"]);
  assert.deepEqual(texts("xmpp:a@1.x"), []);
  assert.deepEqual(texts("mailto:a@1.x"), []);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S3
test("addresses in code, math, links, images and raw HTML attributes are not linked again", async () => {
  const source = [
    "Code `ana@example.com` and `xmpp:ana@example.com`.",
    "",
    "```text",
    "ana@example.com",
    "```",
    "",
    "Math $ana@example.com$.",
    "",
    "[ana@example.com](mailto:ana@example.com) and ![ana@example.com](a.png).",
    "",
  ].join("\n");
  assert.deepEqual(await summary(source), ["ana@example.com -> mailto:ana@example.com"]);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S7
// The 1 s bound covers the address scan alone, not the whole render.
test("the address scanner reads in linear time", () => {
  for (const unit of ["a", "@", "a@", "a@1", "a@b.", "xmpp:a@", "www."]) {
    const text = unit.repeat(Math.ceil(100_000 / unit.length));
    const started = Date.now();
    bareAddresses(text);
    assert.ok(Date.now() - started < 1000, `${unit} took ${Date.now() - started} ms`);
  }
});
