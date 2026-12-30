import * as assert from "node:assert/strict";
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
const INPUT = "[data-okf-diagram-text-field] input";

/**
 * The text of an arrow and of a box of a flowchart edited with a real double-click and the keyboard:
 * Escape writes nothing, Enter writes the label, the diagram is redrawn and one undo takes each back.
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S1
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S2
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S7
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
    /** A real double-click across the drawing; returns the text the field opens with. */
    const open = async (across: number): Promise<string> => {
      const box = await withCurrentFrame(page, (frame) => frame.locator(".myst-diagram img").first().boundingBox());
      assert.ok(box, "the drawing has a box");
      await page.mouse.dblclick(box.x + box.width * across, box.y + box.height / 2);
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

    assert.equal(await open(BOX_B), "Review");
    await page.keyboard.type("Second review");
    await page.keyboard.press("Enter");
    await waitFor("the new text of the box", () => text() === chart("replies", "Second review"));
    await waitFor("the field to close", async () => await count(INPUT) === 0);
    await drawn("Second review");

    await undo(chart("replies", "Review"));
    await undo(DOCUMENT);
  });
}
