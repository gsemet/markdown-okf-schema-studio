/**
 * Host test of CR-742: the render worker is the first thing the first preview starts, on each way
 * into a preview, and a Markdown file alone never starts it.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

// The harness first: it installs the fake `vscode` module the production imports below need.
import {
  captured, COMMAND_ID, fake, FakeTextDocument, newPanel, restore, startStudio, type Studio, Uri, writeFile,
} from "./lifeReqHarness";

const PANEL_TYPE = "markdownOkfSchemaStudio";
const SOURCE = "# Title\n\nText.\n";

/** Starts an activation whose renderer records, in order, its warm-up and its renders among the panels. */
function startRecorded(t: TestContext): { studio: Studio; events: string[] } {
  const events: string[] = [];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const workerModule = require("../../src/node-services/renderWorker") as typeof import("../../src/node-services/renderWorker");
  const create = workerModule.createWorkerRenderer;
  t.mock.method(workerModule, "createWorkerRenderer", () => {
    const renderer = create();
    return {
      ...renderer,
      warm: () => { events.push("warm"); renderer.warm(); },
      render: (...args: Parameters<typeof renderer.render>) => { events.push("render"); return renderer.render(...args); },
    };
  });
  const window = fake.vscode.window as unknown as { createWebviewPanel: (...args: unknown[]) => unknown };
  const createPanel = window.createWebviewPanel;
  window.createWebviewPanel = (...args: unknown[]) => { events.push("panel"); return createPanel(...args); };
  const studio = startStudio(t.mock.timers);
  t.after(() => {
    studio.close();
    window.createWebviewPanel = createPanel;
  });
  return { studio, events };
}

const warmUps = (events: string[]): number => events.filter((event) => event === "warm").length;

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S1
test("each way into a preview starts the worker first, once: the side preview", async (t) => {
  const { studio, events } = startRecorded(t);
  await studio.openSide(writeFile(SOURCE));
  assert.equal(warmUps(events), 1);
  assert.deepEqual(events.slice(0, 2), ["warm", "panel"], "before the panel is created");
  assert.ok(events.indexOf("render") > 0, "and before the first render request");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S1
test("each way into a preview starts the worker first, once: an Open With tab", async (t) => {
  const { studio, events } = startRecorded(t);
  const document = await studio.show(writeFile(SOURCE));
  const panel = newPanel(PANEL_TYPE);
  events.length = 0;
  const done = Promise.resolve(captured.provider!.resolveCustomTextEditor(document, panel));
  await studio.renderDone(panel);
  await done;
  assert.equal(warmUps(events), 1);
  assert.equal(events[0], "warm", "before the first render request");
  assert.ok(events.includes("render"));
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S1
test("each way into a preview starts the worker first, once: a restored panel", async (t) => {
  const { studio, events } = startRecorded(t);
  const filePath = writeFile(SOURCE);
  await studio.show(filePath);
  const panel = newPanel(PANEL_TYPE);
  events.length = 0;
  await restore(studio, panel, { documentId: Uri.file(filePath).toString(), sourceFile: filePath });
  await studio.renderDone(panel);
  assert.equal(warmUps(events), 1);
  assert.equal(events[0], "warm", "before the first render request");
  assert.ok(events.includes("render"));
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S1
test("a Markdown file alone never starts the worker", async (t) => {
  const { studio, events } = startRecorded(t);
  const document = await studio.show(writeFile(SOURCE));
  fake.controls.changeDocument(document, "# Changed\n");
  await studio.advance(300);
  assert.deepEqual(events, []);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-003#S9
test("a Markdown document that is not a file gets no preview, and the message that says why", async (t) => {
  const { studio, events } = startRecorded(t);
  const document = new FakeTextDocument(new Uri("memfs", "/virtual/doc.md"), SOURCE);
  (fake.vscode.window as unknown as { activeTextEditor: unknown }).activeTextEditor = { document };
  const messages = fake.controls.shownMessages.length;
  await studio.runCommand(COMMAND_ID);
  assert.deepEqual(fake.controls.shownMessages.slice(messages), [
    { kind: "information", text: "Open a Markdown file to use Markdown OKF-Schema Studio." },
  ]);
  assert.deepEqual(events, [], "no panel and no worker");
});
