/**
 * CR-728: the whole-document parses of the comment actions leave the host thread. A large document
 * with threads in its Markdown is listed, then a comment is created on it, with the render worker and
 * without it.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { createWorkerRenderer } from "../../src/node-services/renderWorker";
import { DATE, fixture, root } from "./threadChangeFixture";

/** A document of `sections` sections with a thread in every eighth one. */
function documentWithThreads(sections: number, title: string): string {
  const lines: string[] = [`# ${title}`, ""];
  const blocks: string[] = [];
  for (let index = 0; index < sections; index += 1) {
    const word = index % 8 === 0 ? `${markerText(`t_${index}`, "start")}word${markerText(`t_${index}`, "end")}` : "word";
    lines.push(`## Section ${index}`, "", `Paragraph ${index} holds a ${word} with *emphasis* and \`code\`.`, "");
    lines.push(":::{note}", `Note ${index} with a [link](https://example.com/${index}).`, ":::", "");
    if (index % 8 === 0) {
      blocks.push(serializeThreadBlock(`t_${index}`, false, [{ id: `c_${index}`, author: "Ada", createdAt: DATE, body: "first" }], "\n"), "");
    }
  }
  return [...lines, ...blocks].join("\n");
}

/** The words "Paragraph N holds" of section `index`, as the page posts a selection. */
function selectionOf(text: string, index: number) {
  const line = text.split("\n").findIndex((value) => value.startsWith(`Paragraph ${index} holds`)) + 1;
  const shown = `Paragraph ${index} holds a word with emphasis and code.`;
  const edge = (offset: number) => ({ line, endLine: line, text: shown, offset });
  return { kind: "range", start: edge(0), end: edge(shown.indexOf(" a word")) };
}

/** Runs `act`: its time, and the longest gap between ticks of a 5 ms interval (the host thread blocked). */
async function measured(act: () => Promise<void>): Promise<{ ms: number; blocked: number }> {
  const start = performance.now();
  let last = start;
  let blocked = 0;
  const tick = (): void => {
    const now = performance.now();
    blocked = Math.max(blocked, now - last);
    last = now;
  };
  const timer = setInterval(tick, 5);
  try {
    await act();
    tick();
    return { ms: performance.now() - start, blocked };
  } finally {
    clearInterval(timer);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("the host thread stays free while a worker lists threads and plans a comment", async (context) => {
  const renderer = createWorkerRenderer();
  context.after(() => renderer.dispose());
  // Start the thread and load its engine, so the measure covers the comment work alone.
  await renderer.render({ text: "# Warm\n", documentPath: `${root}/a.md`, workspaceRoot: root, restrictedReads: false });
  for (const previewRenderer of [renderer, undefined]) {
    const where = previewRenderer ? "with the worker" : "in the host";
    // A busy machine can suspend this thread long enough to spoil one ratio, so a measure that is off
    // is taken again, on a new text. Work that does block the host blocks it at every try.
    for (let attempt = 1; ; attempt += 1) {
      const text = documentWithThreads(900, `Large document ${where}, try ${attempt}`);
      const host = fixture({ text, previewRenderer });
      const listing = await measured(async () => {
        host.manager.comments.schedule(host.preview, 0);
        while (!host.posted.some((message) => message.type === "previewComments")) {
          await new Promise((resolve) => setTimeout(resolve, 2));
        }
      });
      assert.equal(host.posted.find((message) => message.type === "previewComments")!.threads.length, 113);
      const creation = await measured(async () => {
        await host.request("previewCommentCreate", { selection: selectionOf(text, 450), body: "why?" });
      });
      assert.equal(host.changes().length, 1, `${where}: the comment is written and posted`);
      const off: string[] = [];
      for (const [action, { ms, blocked }] of [["listing", listing], ["creation", creation]] as const) {
        const said = `${action} ${where}: the host was blocked ${Math.round(blocked)} ms of ${Math.round(ms)} ms`;
        context.diagnostic(said);
        if (previewRenderer ? blocked >= ms / 2 : blocked <= ms / 2) off.push(said);
      }
      if (off.length === 0) break;
      assert.ok(attempt < 3, off.join("; "));
    }
  }
});
