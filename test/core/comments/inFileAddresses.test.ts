import * as assert from "node:assert/strict";
import { test } from "node:test";

import { planNewThread, type NewThread, type SourceRange } from "../../../src/core/comments/inFilePlacement";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { applyTextEdits } from "../../../src/core/edits/textEdit";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { findElements, parseHtml, attribute } from "../render/dom";

const THREAD: NewThread = {
  id: "t_1",
  resolved: false,
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "why?" }],
};

/** The links of the Studio page of a source: the text and the target of each. */
async function links(source: string): Promise<string[]> {
  const { html } = await renderMyst(source);
  return findElements(parseHtml(html), (element) => element.tagName === "a").map((a) => attribute(a, "href") ?? "");
}

function range(source: string, start: string, end: string, endInside = 0): SourceRange {
  const from = source.indexOf(start);
  assert.ok(from >= 0, `${start} in ${source}`);
  const to = source.indexOf(end, from) + end.length - endInside;
  return { kind: "offsets", start: from, end: to };
}

async function place(source: string, selection: SourceRange): Promise<string> {
  const placed = await planNewThread(source, selection, THREAD);
  assert.ok("edits" in placed, `${source}: ${"refused" in placed ? placed.refused : ""}`);
  return applyTextEdits(source, placed.edits);
}

const ADDRESSES: Array<[string, string]> = [
  ["ana@example.com", "mailto:ana@example.com"],
  ["mailto:ana@example.com", "mailto:ana@example.com"],
  ["xmpp:ana@example.com/room", "xmpp:ana@example.com/room"],
];

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S9
test("a comment on the address itself keeps the e-mail, mailto and xmpp link whole", async () => {
  for (const [address, target] of ADDRESSES) {
    const source = `Write to ${address} today.\n`;
    assert.deepEqual(await links(source), [target], source);
    const after = await place(source, range(source, address, address));
    assert.deepEqual(await links(after), [target], after);
    const { threads } = await readThreadSource(after);
    assert.equal(threads.length, 1);
    for (const mark of ["<!-- COMMENT:t_1:start -->", "<!-- COMMENT:t_1:end -->"]) {
      const at = after.indexOf(mark);
      const addressAt = after.indexOf(address);
      assert.ok(at < addressAt || at >= addressAt + address.length, `${mark} lands inside the address of ${after}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S9
test("a comment that starts or ends inside an address moves outside it and the link stays whole", async () => {
  for (const [address, target] of ADDRESSES) {
    const source = `Write to ${address} today.\n`;
    const endsInside = await place(source, range(source, "Write", address, 4));
    assert.deepEqual(await links(endsInside), [target], endsInside);
    const startsInside = await place(source, { kind: "offsets", start: source.indexOf(address) + 3, end: source.indexOf("today") + 5 });
    assert.deepEqual(await links(startsInside), [target], startsInside);
    for (const after of [endsInside, startsInside]) {
      const open = after.indexOf("<!-- COMMENT:t_1:start -->");
      const close = after.indexOf("<!-- COMMENT:t_1:end -->");
      const addressAt = after.indexOf(address);
      for (const at of [open, close]) {
        assert.ok(at <= addressAt || at >= addressAt + address.length, `a marker lands inside the address of ${after}`);
      }
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S9
test("a comment beside an address in a list item and a table cell keeps the link whole", async () => {
  const sources = [
    "- mail ana@example.com now\n",
    "| A |\n| - |\n| chat xmpp:ana@example.com now |\n",
  ];
  for (const source of sources) {
    const before = await links(source);
    assert.equal(before.length, 1, source);
    const word = source.includes("mail") ? "mail" : "chat";
    const after = await place(source, range(source, word, "now"));
    assert.deepEqual(await links(after), before, after);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S9
test("a comment on the words around a version number is placed as around plain text", async () => {
  for (const version of ["react@19.0.0-rc", "pkg@1.x", "mailto:pkg@1.x", "xmpp:pkg@1.x"]) {
    const source = `Install ${version} today.\n`;
    assert.deepEqual(await links(source), [], source);
    const after = await place(source, range(source, "Install", "today"));
    assert.equal(after.indexOf(version) > 0, true, after);
    assert.deepEqual(await links(after), [], after);
    // A selection that ends inside the version number is not moved out of it: it is plain text.
    const inside = await place(source, range(source, "Install", version, 3));
    const open = inside.indexOf("<!-- COMMENT:t_1:start -->");
    const close = inside.indexOf("<!-- COMMENT:t_1:end -->");
    assert.ok(open >= 0 && close > open, inside);
    assert.ok(inside.includes(`${version.slice(0, -3)}<!-- COMMENT:t_1:end -->${version.slice(-3)}`), `the end marker stays inside ${version} in ${inside}`);
  }
});
