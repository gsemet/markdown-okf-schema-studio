import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { type Page } from "playwright-core";
import * as vscode from "vscode";

import { withDocument } from "./common";
import { bufferText, openSidePreview, waitFor, waitForRender, withCurrentFrame } from "./harness";

const chart = (arrow: string, box: string): string =>
  ["# Text", "", "```mermaid", "flowchart LR", `  A[Request] -->|${arrow}| B[${box}]`, "```", ""].join("\n");
const DOCUMENT = chart("sends", "Review");
// Where the boxes and the arrow of the chart stand, across its drawing.
const BOX_A = 0.15;
const ARROW = 0.5;
const BOX_B = 0.85;
const INPUT = "[data-okf-diagram-text-field] textarea";
const EDIT = "button[data-okf-diagram-edit]";

/**
 * The text of an arrow and of a box of a flowchart edited with a real double-click and the keyboard:
 * Escape writes nothing, Enter writes the label, the diagram is redrawn and one undo takes each back.
 * The box on the right is edited through the "Edit" button of its tooltip.
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S1
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S2
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S7
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S10
 */
export async function scenarioDiagramTextEdit(page: Page): Promise<void> {
  await withDocument("realinput-diagram-text-edit", DOCUMENT, async (document) => {
    const text = (): string => bufferText(document).replace(/\r\n/gu, "\n");
    const count = (selector: string) => withCurrentFrame(page, (frame) => frame.locator(selector).count());
    /** The diagram is drawn from a source that holds `label`. */
    const drawn = async (label: string): Promise<void> => {
      await waitForRender(document);
      await waitFor(`the drawing of ${label}`, () => withCurrentFrame(page, (frame) => frame.evaluate((wanted) => {
        const diagram = window.document.querySelector(".myst-diagram[data-render-state=\"rendered\"]");
        const image = diagram?.querySelector("img");
        return !!image && image.complete && image.naturalWidth > 0
          && !!window.document.querySelector(".myst-diagram-source code")?.textContent?.includes(wanted);
      }, label)));
      await page.waitForTimeout(500);
    };
    /** A real double-click across the drawing, or a click and then "Edit"; returns the text the field opens with. */
    const open = async (across: number, through: "doubleClick" | "edit" = "doubleClick"): Promise<string> => {
      const box = await withCurrentFrame(page, (frame) => frame.locator(".myst-diagram img").first().boundingBox());
      assert.ok(box, "the drawing has a box");
      const [x, y] = [box.x + box.width * across, box.y + box.height / 2];
      if (through === "doubleClick") {
        await page.mouse.dblclick(x, y);
      } else {
        await page.mouse.click(x, y);
        await waitFor("the Edit button", async () => await count(EDIT) === 1);
        const button = await withCurrentFrame(page, (frame) => frame.locator(EDIT).boundingBox());
        assert.ok(button, "the Edit button has a box");
        await page.mouse.click(button.x + button.width / 2, button.y + button.height / 2);
      }
      await waitFor("the field with the focus", () => withCurrentFrame(page, (frame) => frame.evaluate((selector) =>
        window.document.activeElement?.matches(selector) === true, INPUT)));
      return withCurrentFrame(page, (frame) => frame.locator(INPUT).inputValue());
    };
    const undo = async (expected: string): Promise<void> => {
      await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
      await vscode.commands.executeCommand("undo");
      await waitFor("one undo", () => text() === expected);
    };

    await openSidePreview(document);
    await drawn("sends");

    assert.equal(await open(BOX_A), "Request");
    await page.keyboard.type("Never written");
    await page.keyboard.press("Escape");
    await waitFor("no field", async () => await count(INPUT) === 0);
    assert.equal(text(), DOCUMENT, "Escape writes nothing");

    assert.equal(await open(ARROW), "sends");
    await page.keyboard.type("replies");
    await page.keyboard.press("Enter");
    await waitFor("the new text of the arrow", () => text() === chart("replies", "Review"));
    await waitFor("the field to close", async () => await count(INPUT) === 0);
    await drawn("replies");

    assert.equal(await open(BOX_B, "edit"), "Review");
    await page.keyboard.type("Second review");
    await page.keyboard.press("Enter");
    await waitFor("the new text of the box", () => text() === chart("replies", "Second review"));
    await waitFor("the field to close", async () => await count(INPUT) === 0);
    await drawn("Second review");

    await undo(chart("replies", "Review"));
    await undo(DOCUMENT);
  });
  await diagramFileTextEdit(page);
}

const FILED = ["# Text", "", "```{mermaid} flow.mmd", "```", ""].join("\n");
const flow = (box: string): string => `flowchart LR\n  A[${box}] -->|sends| B[Review]\n`;

/**
 * The text of a box of a diagram kept in `flow.mmd`, edited with a real double-click: the file is
 * written and saved, the preview draws it, and one undo in the file takes it back. Once with the file
 * in no editor, then with it open in one.
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S1
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S2
 */
async function diagramFileTextEdit(page: Page): Promise<void> {
  await withDocument("realinput-diagram-file-text-edit", FILED, async (document) => {
    const file = vscode.Uri.file(path.join(path.dirname(document.uri.fsPath), "flow.mmd"));
    const saved = (): string => fs.readFileSync(file.fsPath, "utf8").replace(/\r\n/gu, "\n");
    const count = (selector: string) => withCurrentFrame(page, (frame) => frame.locator(selector).count());
    const shown = (): boolean => vscode.window.tabGroups.all
      .some((group) => group.tabs.some((tab) => tab.label === "flow.mmd"));
    const drawn = async (label: string): Promise<void> => {
      await waitFor(`the drawing of ${label}`, () => withCurrentFrame(page, (frame) => frame.evaluate((wanted) => {
        const image = window.document.querySelector<HTMLImageElement>(".myst-diagram[data-render-state=\"rendered\"] img");
        return !!image && image.complete && image.naturalWidth > 0
          && !!window.document.querySelector(".myst-diagram-source code")?.textContent?.includes(`A[${wanted}]`);
      }, label)));
      await page.waitForTimeout(500);
    };
    /** Writes `label` on the first box, which reads `before`, and waits for the file and the drawing. */
    const write = async (before: string, label: string): Promise<void> => {
      const box = await withCurrentFrame(page, (frame) => frame.locator(".myst-diagram img").first().boundingBox());
      assert.ok(box, "the drawing has a box");
      await page.mouse.dblclick(box.x + box.width * BOX_A, box.y + box.height / 2);
      await waitFor("the field with the focus", () => withCurrentFrame(page, (frame) => frame.evaluate((selector) =>
        window.document.activeElement?.matches(selector) === true, INPUT)));
      assert.equal(await withCurrentFrame(page, (frame) => frame.locator(INPUT).inputValue()), before);
      await page.keyboard.type(label);
      await page.keyboard.press("Enter");
      await waitFor("the new text saved in the file", () => saved() === flow(label));
      await waitFor("the field to close", async () => await count(INPUT) === 0);
      await drawn(label);
    };
    const undoInFile = async (): Promise<void> => {
      const opened = await vscode.workspace.openTextDocument(file);
      await vscode.window.showTextDocument(opened, vscode.ViewColumn.One);
      await vscode.commands.executeCommand("undo");
      await waitFor("one undo in the file", () => opened.getText().replace(/\r\n/gu, "\n") === flow("Request"));
      await opened.save();
      await drawn("Request");
    };

    await openSidePreview(document);
    await waitForRender(document);
    await drawn("Request");
    assert.ok(!shown(), "the file is in no editor");
    await write("Request", "Ask");
    assert.ok(!shown(), "the double-click opened no editor");
    await undoInFile();

    assert.ok(shown(), "the file is in an editor");
    await write("Request", "Again");
    await undoInFile();
    assert.equal(bufferText(document).replace(/\r\n/gu, "\n"), FILED, "the document is as it was");
    assert.ok(!document.isDirty);
  }, undefined, { "flow.mmd": flow("Request") });
}
