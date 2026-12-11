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

const TARGET_OPENING = '<target kind="image" image="1" src="screen.svg">';
const THREAD = [
  "# Frames", "", "<!-- COMMENT:t_0a0b0c0d:start -->", "", IMAGE, "", "<!-- COMMENT:t_0a0b0c0d:end -->", "",
  "<!-- COMMENT:t_0a0b0c0d:thread", TARGET_OPENING,
  '<frame x="40" y="20" width="120" height="100"/>', '<frame x="240" y="40" width="120" height="120"/>', "</target>",
  '<comment id="c_1" name="Ada" date="2026-12-11T10:00:00Z">', "Align these.", "</comment>", "-->", "",
].join("\n");

const framesIn = (written: string): number[][] =>
  [...written.matchAll(/<frame x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"\/>/gu)]
    .map((match) => match.slice(1).map(Number));

/**
 * The frames of a saved thread changed with the mouse while its popover is open: one dragged, the
 * other removed, each one step of the editor's undo and the image line unchanged; then, the address
 * changed in the text editor, a frame drawn with the popover open replaces the lost target.
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-255#S5
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-252#S1
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-254#S3
 */
export async function scenarioCommentFramesChange(page: Page): Promise<void> {
  await withDocument("realinput-comment-frames-change", THREAD, async (document) => {
    for (const name of ["screen.svg", "other.svg"]) {
      fs.writeFileSync(path.join(path.dirname(document.uri.fsPath), name), SCREEN);
    }
    const text = (): string => bufferText(document).replace(/\r\n/gu, "\n");
    const count = (selector: string) => withCurrentFrame(page, (frame) => frame.locator(selector).count());
    const loaded = () => waitFor("the image to load", async () => await withCurrentFrame(page, (frame) => frame
      .locator('img[alt="Screen"]').evaluate((image) => (image as HTMLImageElement).naturalWidth === 400)));
    /** The point at these fractions of the image's box. */
    const at = async ([x, y]: [number, number]): Promise<[number, number]> => {
      const box = await withCurrentFrame(page, (frame) => frame.locator('img[alt="Screen"]').boundingBox());
      assert.ok(box, "the image");
      return [box.x + box.width * x, box.y + box.height * y];
    };
    const drag = async (from: [number, number], to: [number, number]): Promise<void> => {
      await page.mouse.move(...await at(from));
      await page.mouse.down();
      await page.mouse.move(...await at(to), { steps: 6 });
      await page.mouse.up();
    };
    await openSidePreview(document);
    await waitForRender(document);
    await loaded();
    await waitFor("the two frames", async () => await count("[data-okf-comment-frame]") === 2);
    await page.mouse.click(...await at([0.25, 0.35]));
    await waitFor("the grips of both frames", async () => await count("[data-okf-frame-handles]") === 2);

    await drag([0.25, 0.35], [0.35, 0.45]);
    await waitFor("the moved frame in the file", () => framesIn(text())[0]?.[0] !== 40);
    const moved = text();
    [80, 40, 120, 100].forEach((value, index) => assert.ok(Math.abs(framesIn(moved)[0]![index]! - value) <= 4, moved));
    await withCurrentFrame(page, (frame) => frame.locator('[data-okf-frame-handles="1"] [data-okf-frame-remove]').click());
    await waitFor("one frame left in the file", () => framesIn(text()).length === 1);
    const removed = text();
    assert.deepEqual(framesIn(removed), [framesIn(moved)[0]], removed);
    assert.ok(removed.includes(`\n${IMAGE}\n`), removed);
    await waitFor("one frame and no remove control", async () => await count("[data-okf-comment-frame]") === 1
      && await count("[data-okf-frame-remove]") === 0);

    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("undo");
    await waitFor("one undo to bring the removed frame back", () => text() === moved);
    await vscode.commands.executeCommand("redo");
    await waitFor("it removed again", () => text() === removed);

    const change = new vscode.WorkspaceEdit();
    const from = document.getText().indexOf("screen.svg)");
    change.replace(document.uri,
      new vscode.Range(document.positionAt(from), document.positionAt(from + "screen.svg".length)), "other.svg");
    assert.equal(await vscode.workspace.applyEdit(change), true);
    await openSidePreview(document);
    await waitForRender(document);
    await loaded();
    await waitFor("the outline of the lost frames", async () => await count("[data-okf-comment-outline]") === 1);
    const mention = async (): Promise<boolean> => await withCurrentFrame(page, async (frame) => (await frame
      .locator("[data-okf-comment-popover]").allTextContents()).join("").includes("Target not found"));
    if (await count("[data-okf-comment-popover]") === 0) {
      await withCurrentFrame(page, (frame) => frame.locator("[data-okf-comment-outline]").click());
    }
    await waitFor("the mention", mention);
    await drag([0.2, 0.2], [0.5, 0.7]);
    await waitFor("the new target in the file", () => text().includes('src="other.svg">'));
    assert.equal(framesIn(text()).length, 1, text());
    await waitFor("the mention gone and the frame shown", async () => !await mention()
      && await count("[data-okf-comment-frame]") === 1 && await count("[data-okf-comment-outline]") === 0);
  });
}
