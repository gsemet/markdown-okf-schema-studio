import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { type Page } from "playwright-core";
import * as vscode from "vscode";

import { withDocument } from "./common";
import { bufferText, openSidePreview, waitFor, waitForRender, withCurrentFrame } from "./harness";

const CHART = ["```mermaid", "flowchart LR", "  A[Request] --> B[Review]", "```"].join("\n");
const DOCUMENT = ["# Pick", "", CHART, ""].join("\n");
// Where the two boxes of the chart stand, across its drawing.
const BOX_A = 0.15;
const BOX_B = 0.85;

const CREATE = 'button[data-okf-comment-create="element"]';
const SET_TARGET = '[data-okf-comment-retarget="element"] button';
const HIGHLIGHT = "[data-okf-comment-element]";
const BADGE = "[data-okf-comment-badge]";
const POPOVER = "[data-okf-comment-popover]";

/**
 * A box of a flowchart picked and commented with the mouse: the markers go around the diagram, its
 * source is untouched and one undo removes all of it. A renamed label keeps the highlight; a deleted
 * box leaves a badge that says so, and "Set target" on another box ends it.
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S3
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S1
 */
export async function scenarioCommentDiagramPick(page: Page): Promise<void> {
  await withDocument("realinput-comment-diagram-pick", DOCUMENT, async (document) => {
    const text = (): string => bufferText(document).replace(/\r\n/gu, "\n");
    const count = (selector: string) => withCurrentFrame(page, (frame) => frame.locator(selector).count());
    const boxOf = (selector: string) => withCurrentFrame(page, async (frame) => {
      const box = await frame.locator(selector).first().boundingBox();
      assert.ok(box, selector);
      return box;
    });
    const clickOn = async (selector: string): Promise<void> => {
      await waitFor(selector, async () => await count(selector) === 1);
      const box = await boxOf(selector);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };
    const drawn = () => waitFor("the drawing", () => withCurrentFrame(page, (frame) => frame.evaluate(() => {
      const image = window.document.querySelector<HTMLImageElement>(".myst-diagram img");
      return !!image && image.complete && image.naturalWidth > 0;
    })));
    const pick = async (across: number): Promise<void> => {
      const box = await boxOf(".myst-diagram img");
      await page.mouse.click(box.x + box.width * across, box.y + box.height / 2);
      await waitFor("the Comment button of the element", async () => await count(CREATE) === 1);
    };
    const edit = async (from: string, to: string): Promise<void> => {
      const change = new vscode.WorkspaceEdit();
      const at = document.getText().indexOf(from);
      assert.ok(at >= 0, from);
      change.replace(document.uri,
        new vscode.Range(document.positionAt(at), document.positionAt(at + from.length)), to);
      assert.equal(await vscode.workspace.applyEdit(change), true);
      await waitForRender(document);
      await drawn();
    };

    await openSidePreview(document);
    await waitForRender(document);
    await drawn();

    await pick(BOX_B);
    await clickOn(CREATE);
    await waitFor("the comment box with the focus", () => withCurrentFrame(page, (frame) => frame.evaluate(() =>
      window.document.activeElement?.matches("[data-okf-comment-compose-input]") === true)));
    await page.keyboard.type("Who reviews?");
    await clickOn("[data-okf-comment-compose-save]");
    await waitFor("the thread in the document", () => text().includes('element="box" id="B"'));
    const written = text();
    assert.ok(written.includes(CHART), "the source of the diagram is unchanged");
    assert.match(written, /<!-- COMMENT:([^:]+):start -->\n+```mermaid[\s\S]*```\n+<!-- COMMENT:\1:end -->/u);
    await waitFor("the highlight of the box", async () => await count(HIGHLIGHT) > 0);

    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("undo");
    await waitFor("one undo to remove the whole thread", () => text() === DOCUMENT);
    await vscode.commands.executeCommand("redo");
    await waitFor("the thread again", () => text() === written);
    await waitForRender(document);
    await drawn();

    // A renamed label: the box keeps its id, so the highlight stays.
    await edit("B[Review]", "B[Second review]");
    await waitFor("the highlight of the renamed box", async () => await count(HIGHLIGHT) > 0 && await count(BADGE) === 0);

    // The box is gone: a badge below the diagram, and its popover says why.
    await edit("--> B[Second review]", "--> C[Merge]");
    await waitFor("the badge of the lost box", async () => await count(BADGE) === 1 && await count(HIGHLIGHT) === 0);
    await clickOn(BADGE);
    await waitFor("the line of the lost element", () => withCurrentFrame(page, async (frame) =>
      (await frame.locator(POPOVER).allTextContents()).join("").includes("no longer in this diagram")));

    await pick(BOX_A);
    await clickOn(SET_TARGET);
    await waitFor("the thread to take the other box", () => text().includes('element="box" id="A"'));
    await waitForRender(document);
    await waitFor("the highlight of the new target and no badge", async () => await count(HIGHLIGHT) > 0
      && await count(BADGE) === 0);
  });
}

const SEQUENCE = ["```mermaid", "sequenceDiagram", "  A->>B: Hello", "```"].join("\n");
const MESSAGE = ["# Message", "", SEQUENCE, ""].join("\n");
const ARROW_OUTLINE = '[data-okf-comment-pick-outline="arrow"]';

/**
 * A message of a sequence diagram picked and commented with the mouse: its target names the message,
 * its arrow is highlighted, the diagram is untouched and one undo removes all of it.
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S3
 */
export async function scenarioCommentSequenceMessage(page: Page): Promise<void> {
  await withDocument("realinput-comment-sequence-message", MESSAGE, async (document) => {
    const text = (): string => bufferText(document).replace(/\r\n/gu, "\n");
    const count = (selector: string) => withCurrentFrame(page, (frame) => frame.locator(selector).count());
    const boxOf = (selector: string) => withCurrentFrame(page, async (frame) => {
      const box = await frame.locator(selector).first().boundingBox();
      assert.ok(box, selector);
      return box;
    });
    const clickOn = async (selector: string): Promise<void> => {
      await waitFor(selector, async () => await count(selector) === 1);
      const box = await boxOf(selector);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };

    await openSidePreview(document);
    await waitForRender(document);
    await waitFor("the drawing", () => withCurrentFrame(page, (frame) => frame.evaluate(() => {
      const image = window.document.querySelector<HTMLImageElement>(".myst-diagram img");
      return !!image && image.complete && image.naturalWidth > 0;
    })));

    // The message runs between the two lifelines: down the middle of the drawing until its line is met.
    const image = await boxOf(".myst-diagram img");
    let met = false;
    for (let step = 20; step <= 80 && !met; step += 2) {
      await page.mouse.move(image.x + image.width / 2, image.y + (image.height * step) / 100);
      await page.waitForTimeout(100);
      met = await count(ARROW_OUTLINE) === 1;
    }
    assert.ok(met, "the message is outlined under the pointer");
    await page.mouse.down();
    await page.mouse.up();
    await clickOn(CREATE);
    await waitFor("the comment box with the focus", () => withCurrentFrame(page, (frame) => frame.evaluate(() =>
      window.document.activeElement?.matches("[data-okf-comment-compose-input]") === true)));
    await page.keyboard.type("Why hello?");
    await clickOn("[data-okf-comment-compose-save]");
    await waitFor("the thread in the document", () => text().includes('element="arrow" from="A" to="B"'));
    assert.ok(text().includes(SEQUENCE), "the source of the diagram is unchanged");
    await waitFor("the highlight of the message", async () => await count(HIGHLIGHT) === 1);

    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("undo");
    await waitFor("one undo to remove the whole thread", () => text() === MESSAGE);
  });
}

const FILED = ["# Filed", "", "```{mermaid} flow.mmd", "```", ""].join("\n");
const FLOW_FILE = "flowchart LR\n  A[Request] --> B[Review]\n";

/**
 * A box of a flowchart kept in a `.mmd` file commented with the mouse: the file is not opened and
 * keeps its bytes, the document takes the target and one undo removes the thread. The highlight
 * follows the box when the file moves it, and a box removed from the file leaves a badge.
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S3
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S8
 */
export async function scenarioCommentDiagramFile(page: Page): Promise<void> {
  await withDocument("realinput-comment-diagram-file", FILED, async (document) => {
    const text = (): string => bufferText(document).replace(/\r\n/gu, "\n");
    const source = path.join(path.dirname(document.uri.fsPath), "flow.mmd");
    const opened = (): boolean => vscode.window.tabGroups.all
      .some((group) => group.tabs.some((tab) => tab.label === "flow.mmd"));
    const count = (selector: string) => withCurrentFrame(page, (frame) => frame.locator(selector).count());
    const boxOf = (selector: string) => withCurrentFrame(page, async (frame) => {
      const box = await frame.locator(selector).first().boundingBox();
      assert.ok(box, selector);
      return box;
    });
    const clickOn = async (selector: string): Promise<void> => {
      await waitFor(selector, async () => await count(selector) === 1);
      const box = await boxOf(selector);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };
    const highlightAcross = async (): Promise<number> => {
      const [mark, image] = [await boxOf(HIGHLIGHT), await boxOf(".myst-diagram img")];
      return (mark.x + mark.width / 2 - image.x) / image.width;
    };

    await openSidePreview(document);
    await waitForRender(document);
    await waitFor("the drawing", () => withCurrentFrame(page, (frame) => frame.evaluate(() => {
      const image = window.document.querySelector<HTMLImageElement>(".myst-diagram img");
      return !!image && image.complete && image.naturalWidth > 0;
    })));

    const image = await boxOf(".myst-diagram img");
    await page.mouse.click(image.x + image.width * BOX_B, image.y + image.height / 2);
    await clickOn(CREATE);
    await waitFor("the comment box with the focus", () => withCurrentFrame(page, (frame) => frame.evaluate(() =>
      window.document.activeElement?.matches("[data-okf-comment-compose-input]") === true)));
    await page.keyboard.type("Who reviews?");
    await clickOn("[data-okf-comment-compose-save]");
    await waitFor("the thread in the document", () => text().includes('element="box" id="B"'));
    const written = text();
    assert.match(written, /<!-- COMMENT:([^:]+):start -->\n+```\{mermaid\} flow\.mmd\n```\n+<!-- COMMENT:\1:end -->/u);
    assert.equal(fs.readFileSync(source, "utf8"), FLOW_FILE, "the diagram file is unchanged");
    assert.ok(!opened(), "a click on an element opened the diagram file");
    await waitFor("the highlight of the box", async () => await count(HIGHLIGHT) > 0);
    assert.ok(await highlightAcross() > 0.5, "the highlight is on the right box");

    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("undo");
    await waitFor("one undo to remove the whole thread", () => text() === FILED);
    await vscode.commands.executeCommand("redo");
    await waitFor("the thread again", () => text() === written);
    await waitFor("its highlight again", async () => await count(HIGHLIGHT) > 0);

    fs.writeFileSync(source, "flowchart LR\n  B[Review] --> A[Request]\n");
    await waitFor("the highlight to follow the box", async () => await count(HIGHLIGHT) > 0
      && await highlightAcross() < 0.5);

    fs.writeFileSync(source, "flowchart LR\n  A[Request] --> C[Merge]\n");
    await waitFor("the badge of the lost box", async () => await count(BADGE) === 1 && await count(HIGHLIGHT) === 0);
    assert.equal(text(), written, "a change of the file wrote in the document");
  }, undefined, { "flow.mmd": FLOW_FILE });
}

const MESSAGES = ["```plantuml", "@startuml", "Alice -> Bob : Hello", "@enduml", "```"].join("\n");
const COMPONENTS = ["```plantuml", "@startuml", "[Preview] --> [Renderer]", "@enduml", "```"].join("\n");
const PLANTUML = ["# PlantUML", "", MESSAGES, "", COMPONENTS, ""].join("\n");
const DRAWING = ".myst-plantuml-diagram img";

/**
 * A message of a PlantUML sequence and a box of a PlantUML component diagram, both written in the
 * document, picked and commented with the mouse by the built-in engine: the document holds each
 * target, the diagrams are untouched and one undo removes each thread.
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S3
 */
export async function scenarioCommentPlantUml(page: Page): Promise<void> {
  await withDocument("realinput-comment-plantuml", PLANTUML, async (document) => {
    const text = (): string => bufferText(document).replace(/\r\n/gu, "\n");
    const count = (selector: string) => withCurrentFrame(page, (frame) => frame.locator(selector).count());
    const boxOf = (selector: string, at = 0) => withCurrentFrame(page, async (frame) => {
      const box = await frame.locator(selector).nth(at).boundingBox();
      assert.ok(box, selector);
      return box;
    });
    const clickOn = async (selector: string): Promise<void> => {
      await waitFor(selector, async () => await count(selector) === 1);
      const box = await boxOf(selector);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };
    const drawn = () => waitFor("the two drawings", () => withCurrentFrame(page, (frame) => frame.evaluate((selector) => {
      const images = Array.from(window.document.querySelectorAll<HTMLImageElement>(selector));
      return images.length === 2 && images.every((image) => image.complete && image.naturalWidth > 0);
    }, DRAWING)));
    const shown = async (at: number) => {
      await withCurrentFrame(page, (frame) => frame.locator(DRAWING).nth(at).scrollIntoViewIfNeeded());
      return boxOf(DRAWING, at);
    };
    const save = async (body: string, target: string): Promise<void> => {
      await clickOn(CREATE);
      await waitFor("the comment box with the focus", () => withCurrentFrame(page, (frame) => frame.evaluate(() =>
        window.document.activeElement?.matches("[data-okf-comment-compose-input]") === true)));
      await page.keyboard.type(body);
      await clickOn("[data-okf-comment-compose-save]");
      await waitFor(`the thread on ${target}`, () => text().includes(target));
      await waitForRender(document);
      await drawn();
    };

    await openSidePreview(document);
    await waitForRender(document);
    await drawn();

    // The message runs between the two lifelines: down the middle of the drawing until its line is met.
    const sequence = await shown(0);
    let met = false;
    for (let step = 20; step <= 80 && !met; step += 2) {
      await page.mouse.move(sequence.x + sequence.width / 2, sequence.y + (sequence.height * step) / 100);
      await page.waitForTimeout(100);
      met = await count(ARROW_OUTLINE) === 1;
    }
    assert.ok(met, "the message is outlined under the pointer");
    await page.mouse.down();
    await page.mouse.up();
    await save("Why hello?", 'element="arrow" from="Alice" to="Bob" start="2:14" end="2:20"');
    const first = text();
    assert.ok(first.includes(MESSAGES), "the source of the sequence diagram is unchanged");
    await waitFor("the highlight of the message", async () => await count(HIGHLIGHT) === 1);

    // The first component of the two stands at the top of its drawing.
    const components = await shown(1);
    await page.mouse.click(components.x + components.width / 2, components.y + components.height * 0.15);
    await save("Which preview?", 'element="box" id="Preview"');
    const second = text();
    assert.ok(second.includes(COMPONENTS), "the source of the component diagram is unchanged");
    await waitFor("both highlights", async () => await count(HIGHLIGHT) === 2);

    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("undo");
    await waitFor("one undo to remove the second thread", () => text() === first);
    await vscode.commands.executeCommand("undo");
    await waitFor("one undo to remove the first thread", () => text() === PLANTUML);
  });
}

const PUML_FILED = ["# Filed", "", "```{uml} parts.puml", "```", ""].join("\n");
const parts = (arrow: string): string => ["@startuml", arrow, "@enduml", ""].join("\n");
const PARTS_FILE = parts("[Preview] --> [Renderer]");

/**
 * A component of a PlantUML diagram kept in a `.puml` file commented with the mouse: the file is not
 * opened and keeps its bytes, the document takes the target and one undo removes the thread. The
 * highlight follows the component when the file moves it.
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S3
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S8
 */
export async function scenarioCommentPlantUmlFile(page: Page): Promise<void> {
  await withDocument("realinput-comment-plantuml-file", PUML_FILED, async (document) => {
    const text = (): string => bufferText(document).replace(/\r\n/gu, "\n");
    const source = path.join(path.dirname(document.uri.fsPath), "parts.puml");
    const opened = (): boolean => vscode.window.tabGroups.all
      .some((group) => group.tabs.some((tab) => tab.label === "parts.puml"));
    const count = (selector: string) => withCurrentFrame(page, (frame) => frame.locator(selector).count());
    const boxOf = (selector: string) => withCurrentFrame(page, async (frame) => {
      const box = await frame.locator(selector).first().boundingBox();
      assert.ok(box, selector);
      return box;
    });
    const clickOn = async (selector: string): Promise<void> => {
      await waitFor(selector, async () => await count(selector) === 1);
      const box = await boxOf(selector);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };
    const highlightDown = async (): Promise<number> => {
      const [mark, image] = [await boxOf(HIGHLIGHT), await boxOf(DRAWING)];
      return (mark.y + mark.height / 2 - image.y) / image.height;
    };

    await openSidePreview(document);
    await waitForRender(document);
    await waitFor("the drawing", () => withCurrentFrame(page, (frame) => frame.evaluate((selector) => {
      const image = window.document.querySelector<HTMLImageElement>(selector);
      return !!image && image.complete && image.naturalWidth > 0;
    }, DRAWING)));

    // The first component of the two stands at the top of its drawing.
    const image = await boxOf(DRAWING);
    await page.mouse.click(image.x + image.width / 2, image.y + image.height * 0.15);
    await clickOn(CREATE);
    await waitFor("the comment box with the focus", () => withCurrentFrame(page, (frame) => frame.evaluate(() =>
      window.document.activeElement?.matches("[data-okf-comment-compose-input]") === true)));
    await page.keyboard.type("Which preview?");
    await clickOn("[data-okf-comment-compose-save]");
    await waitFor("the thread in the document", () => text().includes('element="box" id="Preview"'));
    const written = text();
    assert.match(written, /<!-- COMMENT:([^:]+):start -->\n+```\{uml\} parts\.puml\n```\n+<!-- COMMENT:\1:end -->/u);
    assert.equal(fs.readFileSync(source, "utf8"), PARTS_FILE, "the diagram file is unchanged");
    assert.ok(!opened(), "a click on an element opened the diagram file");
    await waitFor("the highlight of the component", async () => await count(HIGHLIGHT) > 0);
    assert.ok(await highlightDown() < 0.5, "the highlight is on the right component");

    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("undo");
    await waitFor("one undo to remove the whole thread", () => text() === PUML_FILED);
    await vscode.commands.executeCommand("redo");
    await waitFor("the thread again", () => text() === written);
    await waitFor("its highlight again", async () => await count(HIGHLIGHT) > 0);

    fs.writeFileSync(source, parts("[Renderer] --> [Preview]"));
    await waitFor("the highlight to follow the component", async () => await count(HIGHLIGHT) > 0
      && await highlightDown() > 0.5);
    assert.equal(text(), written, "a change of the file wrote in the document");
  }, undefined, { "parts.puml": PARTS_FILE });
}
