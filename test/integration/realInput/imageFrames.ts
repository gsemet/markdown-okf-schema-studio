import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { type Page } from "playwright-core";
import * as vscode from "vscode";

import { withDocument } from "./common";
import { bufferText, openSidePreview, waitFor, waitForRender, withCurrentFrame } from "./harness";

const IMAGE = "![Screen](screen.svg)";
const DOCUMENT = ["# Frames", "", IMAGE, ""].join("\n");
const SCREEN = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#456"/></svg>\n';

/**
 * Two frames drawn on an image with the mouse and saved: the file takes the markers around the image
 * and the target in the pixels of the picture, the image line unchanged, in one step of the editor's
 * undo; an image address changed afterwards shows the frames as not found.
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-249#S6
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-251#S4
 */
export async function scenarioCommentFrames(page: Page): Promise<void> {
  await withDocument("realinput-comment-frames", DOCUMENT, async (document) => {
    fs.writeFileSync(path.join(path.dirname(document.uri.fsPath), "screen.svg"), SCREEN);
    const text = (): string => bufferText(document).replace(/\r\n/gu, "\n");
    const count = (selector: string) => withCurrentFrame(page, (frame) => frame.locator(selector).count());
    await openSidePreview(document);
    await waitForRender(document);
    await waitFor("the image to load", async () => await withCurrentFrame(page, (frame) => frame
      .locator('img[alt="Screen"]').evaluate((image) => (image as HTMLImageElement).naturalWidth === 400)));

    /** Drags between two points of the image, given as fractions of its box. */
    const drag = async (from: [number, number], to: [number, number]): Promise<void> => {
      const box = await withCurrentFrame(page, (frame) => frame.locator('img[alt="Screen"]').boundingBox());
      assert.ok(box, "the image");
      await page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * to[0], box.y + box.height * to[1], { steps: 6 });
      await page.mouse.up();
    };
    await drag([0.1, 0.1], [0.4, 0.6]);
    await waitFor("the Comment box", async () => await count("[data-okf-comment-compose]") === 1);
    await drag([0.6, 0.2], [0.9, 0.8]);
    await waitFor("two drawn frames", async () => await count("[data-okf-comment-draft]") === 2);
    await withCurrentFrame(page, (frame) => frame.locator("[data-okf-comment-compose-input]").fill("Align these."));
    await withCurrentFrame(page, (frame) => frame.locator("[data-okf-comment-compose-save]").click());
    await waitFor("the thread in the file", () => text().includes("</target>"));

    const written = text();
    const id = /<!-- COMMENT:(t_\w+):start -->/u.exec(written)?.[1];
    assert.ok(id, written);
    // The start marker of a passage that opens a block ends the line before it (REVIEW-226).
    assert.equal(written.split(`<!-- COMMENT:${id}:start -->`)[1]!.split(`<!-- COMMENT:${id}:end -->`)[0]!.trim(), IMAGE, written);
    const target = /<target kind="image" image="1" src="screen\.svg">\n((?:<frame [^\n]*\/>\n){2})<\/target>/u.exec(written);
    assert.ok(target, written);
    const frames = [...target[1]!.matchAll(/<frame x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"\/>/gu)]
      .map((match) => match.slice(1).map(Number));
    for (const [index, wanted] of [[40, 20, 120, 100], [240, 40, 120, 120]].entries()) {
      wanted.forEach((value, at) => assert.ok(Math.abs(frames[index]![at]! - value) <= 4, written));
    }

    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("undo");
    await waitFor("one undo to remove the thread", () => text() === DOCUMENT);
    await vscode.commands.executeCommand("redo");
    await waitFor("the thread again", () => text() === written);

    const change = new vscode.WorkspaceEdit();
    const from = document.getText().indexOf("screen.svg)");
    change.replace(document.uri,
      new vscode.Range(document.positionAt(from), document.positionAt(from + "screen.svg".length)), "other.svg");
    assert.equal(await vscode.workspace.applyEdit(change), true);
    await openSidePreview(document);
    await waitForRender(document);
    await waitFor("the outline of the lost frames", async () => await count("[data-okf-comment-outline]") === 1
      && await count("[data-okf-comment-frame]") === 0);
    await withCurrentFrame(page, (frame) => frame.locator("[data-okf-comment-outline]").click());
    await waitFor("the mention", async () => await withCurrentFrame(page, async (frame) => (await frame
      .locator("[data-okf-comment-popover]").textContent())?.includes("Target not found: the framed image is no longer here.") === true));
  });
}
