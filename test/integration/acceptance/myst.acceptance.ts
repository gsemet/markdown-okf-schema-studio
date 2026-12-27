/**
 * Acceptance of the myst use cases in a trusted window: one test per use-case path, each from its
 * starting state to its final result, driven through the product itself. The fixtures are those of
 * the walks on the bench (`test/walks/myst.test.ts`). The path of MYST-004 where the `conf.py`
 * changes is accepted by `mystDiagnostics.test.ts`, the tab set of MYST-008 by `scenarioMystBlocks`.
 */
import * as assert from "node:assert/strict";
import { once } from "node:events";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import type { Browser, Frame, Page, Request } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import { isLocalRequest } from "../../shared/localRequest";
import { getActivePreviewForTests } from "../extensionApi";
import { MOD, press, setEditMode, setViewport, typeText, withCurrentFrame } from "../realInput/harness";
import { step } from "../stepWatchdog";
import { waitForFirstClickReady } from "../windowFocus";
import { prepareWorkbench, waitForState, withFixturePreview } from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "myst";
const CONTENT = "#sphinx-myst-preview-content";

/**
 * Reads the page the preview shows now, once it stands still: the load hint of the toolbar moves the
 * content while it plays, so two places read one after the other would not compare.
 */
const read = <T>(page: Page, action: (frame: Frame) => Promise<T>): Promise<T> => withCurrentFrame(page, async (frame) => {
  // The hint starts two frames after the page does.
  await frame.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  await frame.waitForFunction(() =>
    !document.querySelector("[data-sphinx-preview-toolbar-hint], [data-sphinx-preview-toolbar-animating]"));
  return action(frame);
});

/** The lines of the status region's list of warnings. */
const statusLines = (frame: Frame): Promise<string[]> =>
  frame.locator("[data-sphinx-preview-diagnostics] li").allTextContents();

const renderStatus = (frame: Frame): Promise<string | null> =>
  frame.locator("[data-sphinx-preview-status]").getAttribute("data-sphinx-preview-status");

const near = (actual: number, expected: number, what: string, tolerance = 1): void =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected}`);

/** Where the first element of `selector` is, in the page's own coordinates. */
const boxOf = (frame: Frame, selector: string, index = 0) =>
  frame.locator(selector).nth(index).evaluate((element) => {
    const { x, y, width, height, right, bottom } = element.getBoundingClientRect();
    return { x, y, width, height, right, bottom };
  });

/** The computed values of `properties` on the first element of `selector`, or on its pseudo element. */
const styleOf = (frame: Frame, selector: string, properties: readonly string[], pseudo?: string): Promise<string[]> =>
  frame.locator(selector).first().evaluate((element, asked) => {
    const style = getComputedStyle(element, asked.pseudo);
    return asked.properties.map((property) => style.getPropertyValue(property));
  }, { properties, pseudo });

/** The box of the last own text of an element: what the reader reads of it. */
const textRect = (frame: Frame, selector: string, hasText?: string) =>
  frame.locator(selector, hasText === undefined ? {} : { hasText }).first().evaluate((element) => {
    const text = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()).at(-1);
    if (!text) throw new Error(`no text in ${element.outerHTML.slice(0, 100)}`);
    const range = document.createRange();
    range.selectNodeContents(text);
    const { left, top, bottom } = range.getBoundingClientRect();
    return { left, top, bottom };
  });

/** Path "a captioned code listing": file name, caption, start line and emphasized line, as written. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-001#S1
async function readsACaptionedListing(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["code-listing.md"], async () => {
    await read(page, async (frame) => {
      assert.equal(await frame.locator(`${CONTENT} .myst-code-filename`).innerText(), "greet.py");
      assert.equal((await frame.locator(`${CONTENT} figcaption`).innerText()).trim(), "A greeting function");
      const caption = await boxOf(frame, `${CONTENT} figcaption`);
      const block = await boxOf(frame, `${CONTENT} figure > pre`);
      const name = await boxOf(frame, `${CONTENT} .myst-code-filename`);
      near(caption.bottom, block.y, "the caption bar ends where the block starts");
      near(caption.x, block.x, "the bar starts with the block");
      near(caption.width, block.width, "the bar is as wide as the block");

      const lines = await frame.locator(`${CONTENT} .myst-code-line`).evaluateAll((elements) => elements.map((element) => ({
        number: element.getAttribute("data-line-number"),
        numberShown: getComputedStyle(element, "::before").display !== "none"
          && getComputedStyle(element, "::before").content !== "none",
        text: (element.textContent ?? "").replace(/\n$/u, ""),
        background: getComputedStyle(element).backgroundColor,
        top: element.getBoundingClientRect().top,
      })));
      assert.deepEqual(lines.map((line) => line.text),
        ["def greet(name):", "    message = f\"Hello, {name}\"", "    return message"], "the code reads as written");
      assert.ok(name.bottom <= lines[0].top, "the file name is above the code");
      assert.deepEqual(lines.map((line) => line.number), ["10", "11", "12"]);
      assert.ok(lines.every((line) => line.numberShown), "the lines are not numbered");
      // `:emphasize-lines:` of the fixture names the second line.
      assert.equal(lines[0].background, lines[2].background);
      assert.notEqual(lines[1].background, lines[0].background, "the second line is not emphasized");
    });
  });
}

/** Path "a directive only a full build resolves": a muted placeholder, a warning, the rest shown. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-002#S1
async function showsAnUnknownDirectiveAsAPlaceholder(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["unknown-directive.md"], async () => {
    await read(page, async (frame) => {
      const placeholder = `${CONTENT} .myst-unresolved`;
      assert.deepEqual((await frame.locator(placeholder).innerText()).split("\n").map((line) => line.trim()).filter(Boolean),
        ["{autoclass} studio.Greeter", "The body of the directive."]);
      const after = frame.locator(`${CONTENT} > p`, { hasText: "The text after the directive." });
      assert.ok(await after.isVisible(), "the text after the directive is not shown");
      assert.notDeepEqual(await styleOf(frame, placeholder, ["color"]),
        await after.evaluate((element) => [getComputedStyle(element).color]), "the placeholder is not muted");
      const warnings = await statusLines(frame);
      assert.equal(warnings.length, 1, warnings.join(" | "));
      assert.match(warnings[0], /unknown-directive\.md:3: Directive \{autoclass\} /u);
      assert.equal(await renderStatus(frame), "success");
    });
  });
}

/** Path "a fence the parser cannot build": it shows its source and the rest of the document is drawn. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-002#S2
async function showsTheSourceOfAnUnfinishedFence(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["unfinished-tables.md"], async () => {
    await read(page, async (frame) => {
      const blocks = frame.locator(`${CONTENT} > pre`);
      assert.equal(await blocks.count(), 2);
      assert.deepEqual((await blocks.nth(0).textContent())?.trimEnd().split("\n"),
        [":::{table} A caption with no table", "", ":::"], "the directive without a body shows its own lines");
      assert.equal((await blocks.nth(1).textContent())?.trimEnd(), "```{list-table} A list left open",
        "the fence left open shows only its opening line");
      const warnings = await statusLines(frame);
      assert.equal(warnings.length, 1, warnings.join(" | "));
      assert.match(warnings[0], /unfinished-tables\.md:7: Unclosed fence/u);
      assert.ok(await frame.locator(`${CONTENT} > h2`, { hasText: "Next section" }).isVisible(), "no heading after");
      assert.ok(await frame.locator(`${CONTENT} > p`, { hasText: "The text after the heading." }).isVisible(), "no text after");
      assert.equal(await renderStatus(frame), "success");
    });
  });
}

/** Path "formulas": typeset with the extension's fonts, with no request to the outside. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-003#S1
async function typesetsFormulasOffline(browser: Browser, page: Page): Promise<void> {
  const requests: string[] = [];
  const note = (request: Request): void => {
    let from: string;
    try {
      from = request.frame().url();
    } catch {
      return; // a service worker's request has no frame
    }
    // Every frame but the workbench's own: the webviews.
    if (!from.startsWith("vscode-file:")) requests.push(request.url());
  };
  const context = browser.contexts()[0];
  assert.ok(context, "the workbench has no browser context");
  const foreign = http.createServer((_request, response) => { response.end("foreign"); });
  context.on("request", note);
  try {
    foreign.listen(0, "127.0.0.1");
    await once(foreign, "listening");
    await withFixturePreview(GROUP, ["math.md"], async () => {
      const fonts = await read(page, async (frame) => {
        const inline = frame.locator(`${CONTENT} > p`, { hasText: "Euler wrote" });
        const role = frame.locator(`${CONTENT} > p`, { hasText: "The roots are" });
        const display = `${CONTENT} .katex-display`;
        assert.equal(await inline.locator(".katex").count(), 1, "the $...$ formula is not typeset");
        assert.equal(await role.locator(".katex").count(), 1, "the {math} role is not typeset");
        assert.equal(await frame.locator(display).count(), 2, "the $$ block and the {math} directive are not both typeset");
        for (const [selector, index] of [[display, 0], [display, 1], [`${CONTENT} .katex-html`, 0]] as const) {
          const box = await boxOf(frame, selector, index);
          assert.ok(box.width > 0 && box.height > 0, "a formula takes no room");
        }
        assert.doesNotMatch(await frame.locator(CONTENT).innerText(), /\$|\{math\}|\\(?:sum|int|frac|sqrt|pm)/u,
          "the source of a formula shows");
        return frame.evaluate(async () => {
          await document.fonts.ready;
          return [...document.fonts].filter((font) => font.status === "loaded" && font.family.includes("KaTeX"))
            .map((font) => font.family.replace(/"/gu, ""));
        });
      });
      for (const family of ["KaTeX_Main", "KaTeX_Math", "KaTeX_Size2"]) {
        assert.ok(fonts.includes(family), `the font ${family} is not loaded: ${fonts.join(", ")}`);
      }
      assert.ok(requests.some((url) => /\/out\/bundle\/.*KaTeX_Main.*\.woff2/u.test(url)), "no font came from the bundle");
      assert.deepEqual(requests.filter((url) => !isLocalRequest(url)), [], "the page requested a remote address");

      // The recorder is proved by a deliberate request of the page; its policy stops it.
      const address = `http://127.0.0.1:${(foreign.address() as AddressInfo).port}/probe.png`;
      await read(page, (frame) => frame.evaluate((url) => { new Image().src = url; }, address));
      await waitForState("the deliberate request to be recorded",
        () => requests.filter((url) => !isLocalRequest(url)), (outside) => outside.length === 1 && outside[0] === address);
    });
  } finally {
    context.off("request", note);
    foreign.closeAllConnections();
    foreign.close();
  }
}

/** Path "several unenabled extensions": one banner line counts them, with its two buttons. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-004#S2
async function countsTheWarningsInOneBanner(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["banner/banner.md", "banner/conf.py"], async () => {
    const banner = "[data-sphinx-preview-warning-banner]";
    await waitForState("the banner", () => read(page, (frame) => frame.locator(banner).isVisible()), (shown) => shown);
    await read(page, async (frame) => {
      assert.equal(await renderStatus(frame), "success");
      assert.equal(await frame.locator(banner).count(), 1);
      const text = frame.locator(`${banner} [data-sphinx-preview-warning-text]`);
      assert.equal(await text.innerText(), "2 MyST syntax warnings from conf.py");
      const textBox = await boxOf(frame, `${banner} [data-sphinx-preview-warning-text]`);
      const lineHeight = await text.evaluate((element) => Number.parseFloat(getComputedStyle(element).lineHeight) || 24);
      assert.ok(textBox.height < 2 * lineHeight, "the count wraps");
      const middle = textBox.y + textBox.height / 2;
      for (const label of ["Open the Problems view to see the warnings", "Close the warning"]) {
        const button = await boxOf(frame, `${banner} [aria-label="${label}"]`);
        assert.ok(button.width > 0 && middle > button.y && middle < button.bottom, `${label}: not on the banner's line`);
      }
    });
  });
}

/** Path "a label and a reference": a faint anchor icon in the margin, and the reference leads there. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-005#S1
async function followsAReferenceToALabel(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["labels.md"], async () => {
    const labelled = "This labelled paragraph";
    const inView = (): Promise<boolean> => read(page, (frame) =>
      frame.locator(`${CONTENT} > p`, { hasText: labelled }).evaluate((element) => {
        const { top, bottom } = element.getBoundingClientRect();
        return top >= 0 && bottom <= window.innerHeight;
      }));
    await waitForFirstClickReady(page);
    await read(page, async (frame) => {
      const icon = `${CONTENT} > p .okf-anchor`;
      assert.ok(await frame.locator(icon).isVisible(), "no anchor icon");
      assert.ok(Number((await styleOf(frame, icon, ["opacity"]))[0]) < 1, "the icon is not faint");
      const text = await textRect(frame, `${CONTENT} > p`, labelled);
      near(text.left, (await textRect(frame, `${CONTENT} > p`, "This paragraph has no label.")).left,
        "the labelled paragraph starts where an unlabelled one does");
      assert.ok((await boxOf(frame, icon)).right <= text.left + 0.5, "the icon is not in the left margin");
      await frame.getByRole("link", { name: "the install steps" }).scrollIntoViewIfNeeded();
    });
    assert.equal(await inView(), false, "the labelled paragraph is already in view at the reference");
    await read(page, (frame) => frame.getByRole("link", { name: "the install steps" }).click());
    await waitForState("the labelled paragraph to come into view", inView, (shown) => shown);
  });
}

/** Path "rename a label": the anchor icon in edit mode, one change of the source that one undo takes back. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-005#S2
async function renamesALabelFromThePage(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["rename.md"], async (source) => {
    const original = source.getText();
    let changes = 0;
    const watching = vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document === source && event.contentChanges.length > 0) changes += 1;
    });
    try {
      await setEditMode(page, true);
      await read(page, (frame) => frame.locator(`${CONTENT} .okf-anchor`).click());
      const dialog = (frame: Frame) => frame.getByRole("dialog", { name: "Rename label" });
      await waitForState("the field with the name selected", () => read(page, async (frame) =>
        await dialog(frame).locator("input").count() === 0 ? undefined
          : dialog(frame).locator("input").evaluate((input: HTMLInputElement) =>
            [document.activeElement === input, input.value, input.selectionStart, input.selectionEnd])),
      (state) => JSON.stringify(state) === JSON.stringify([true, "old-name", 0, "old-name".length]));
      await typeText(page, "new-name");
      await press(page, "Enter");
      await waitForState("the field to say the label is renamed", () => read(page, (frame) =>
        dialog(frame).locator("[data-okf-label-rename-status]").innerText()),
      (answer) => answer === "Renamed. 1 use of \"old-name\" remain in this document.");
      assert.equal(source.getText(), original.replace("(old-name)=", "(new-name)="), "more than the label line changed");
      assert.equal(changes, 1, "the rename is not one change of the document");

      await vscode.window.showTextDocument(source, vscode.ViewColumn.One);
      await press(page, `${MOD}+z`);
      await waitForState("one undo to bring the old name back", () => source.getText(), (text) => text === original);
    } finally {
      watching.dispose();
    }
  });
}

/** Path "a table of contents": the documents by title, heading or file name, and a click opens one. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-006#S1
async function opensADocumentFromAToctree(page: Page): Promise<void> {
  const files = ["toctree/index.md", "toctree/given.md", "toctree/headed.md", "toctree/plain.md"] as const;
  await withFixturePreview(GROUP, files, async () => {
    const links = `${CONTENT} .myst-toctree a`;
    await waitForFirstClickReady(page);
    assert.deepEqual(await read(page, (frame) => frame.locator(links).allInnerTexts()),
      ["The given title", "The heading of the second document", "plain"]);
    await read(page, (frame) => frame.locator(links).nth(1).click());
    await waitForState("the preview to show the document of the link",
      () => path.basename(vscode.Uri.parse(getActivePreviewForTests()?.documentUri ?? "file:///none").fsPath),
      (name) => name === "headed.md");
    await waitForState("its heading in the page", () => read(page, (frame) =>
      frame.locator(`${CONTENT} h1`).allInnerTexts()),
    (titles) => titles.includes("The heading of the second document"));
  });
}

/** What an admonition panel shows of its kind. */
async function panelOf(frame: Frame, panel: string): Promise<{ title: string; accent: string; titleColour: string; badge: number }> {
  const title = `${panel} > .admonition-title`;
  const [accent, barWidth] = await styleOf(frame, panel, ["border-inline-start-color", "border-inline-start-width"]);
  assert.equal(barWidth, "4px", "the panel has no accent bar");
  const [badge] = await styleOf(frame, title, ["width"], "::before");
  return {
    title: await frame.locator(title).innerText(),
    accent,
    titleColour: (await styleOf(frame, title, ["color"]))[0],
    badge: Number.parseFloat(badge),
  };
}

/** Path "nested admonitions": each is a panel of its kind with title, colour, badge and body. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-007#S1
async function showsNestedAdmonitionPanels(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["admonitions.md"], async () => {
    await read(page, async (frame) => {
      const note = `${CONTENT} > aside`;
      const tip = `${note} > aside`;
      const [outer, inner] = [await panelOf(frame, note), await panelOf(frame, tip)];
      assert.equal(outer.title, "Note");
      assert.equal(inner.title, "Tip");
      for (const panel of [outer, inner]) {
        assert.equal(panel.titleColour, panel.accent, "the title is not in the colour of its panel");
        assert.ok(panel.badge > 0, "the title has no badge");
      }
      assert.notEqual(inner.accent, outer.accent, "the tip has the colour of the note");
      const bold = `${note} > p strong`;
      assert.equal(await frame.locator(bold).innerText(), "bold");
      assert.ok(Number((await styleOf(frame, bold, ["font-weight"]))[0]) >= 600, "bold is not bold");
      assert.match(await frame.locator(tip).innerText(), /The tip is nested in the note\./u);
      const [noteBox, tipBox] = [await boxOf(frame, note), await boxOf(frame, tip)];
      assert.ok(tipBox.x > noteBox.x && tipBox.y > noteBox.y && tipBox.right <= noteBox.right && tipBox.bottom <= noteBox.bottom,
        "the tip is not inside the note");
    });
  });
}

/** Path "a pasted context tag": a panel titled with the tag holds its Markdown. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-007#S2
async function showsAContextTagAsAPanel(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["context-tags.md"], async () => {
    await read(page, async (frame) => {
      const panel = `${CONTENT} > aside`;
      assert.equal(await frame.locator(panel).count(), 1);
      assert.equal(await frame.locator(`${panel} > .admonition-title`).innerText(), "<context>");
      assert.equal(await frame.locator(`${panel} > p strong`).innerText(), "bold");
      assert.deepEqual((await frame.locator(`${panel} > ul > li`).allInnerTexts()).map((text) => text.trim()),
        ["one item", "another item"]);
      assert.match(await frame.locator(panel).innerText(), /The context holds bold words\./u);
      assert.equal((await styleOf(frame, panel, ["border-inline-start-width"]))[0], "4px", "the panel is not drawn");
      assert.ok(await frame.locator(`${CONTENT} > p`, { hasText: "The paragraph after the tag." }).isVisible(), "no text after");
      assert.doesNotMatch(await frame.locator(CONTENT).innerText(), /<\/context>/u, "the closing tag shows");
    });
  });
}

/** Path "a grid of cards": the columns follow the room of the pane, the parts of a card keep their order. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-008#S1
async function laysACardGridOutInTheRoomOfThePane(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["grid.md"], async () => {
    const card = `${CONTENT} .myst-grid-card`;
    const gridWidth = (): Promise<number> => read(page, async (frame) => (await boxOf(frame, `${CONTENT} .myst-grid`)).width);
    const expectColumns = async (columns: 1 | 2): Promise<void> => {
      await read(page, async (frame) => {
        const [first, second] = [await boxOf(frame, card, 0), await boxOf(frame, card, 1)];
        if (columns === 2) {
          near(second.y, first.y, "the second card is on the row of the first");
          assert.ok(second.x >= first.right, "the cards are not side by side");
        } else {
          near(second.x, first.x, "the second card starts under the first");
          assert.ok(second.y >= first.bottom, "the cards are not one above the other");
        }
        assert.equal(await frame.evaluate(() =>
          document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, "the page scrolls sideways");
      });
    };
    // A narrow pane: the side preview of a small window. The breakpoint of two columns is a width of
    // 640 px of the grid.
    await setViewport(page, { width: 1100, height: 900 });
    try {
      await waitForState("the grid in the narrow pane", gridWidth, (width) => width < 640);
      await expectColumns(1);
      assert.equal(await read(page, (frame) => frame.locator(card).count()), 2);
      // A wide pane: the preview alone in the window.
      await setViewport(page, { width: 1400, height: 900 });
      await vscode.commands.executeCommand("workbench.action.toggleMaximizeEditorGroup");
      try {
        await waitForState("the grid in the wide pane", gridWidth, (width) => width >= 640);
        await expectColumns(2);
        await read(page, async (frame) => {
          for (const [index, word] of ["First", "Second"].entries()) {
            const parts = frame.locator(card).nth(index).locator("> div");
            assert.deepEqual((await parts.allInnerTexts()).map((text) => text.trim()),
              [`${word} header`, `${word} card`, `${word} body`, `${word} footer`]);
            const tops = await parts.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().top));
            assert.deepEqual(tops, [...tops].sort((a, b) => a - b), "the parts are not one under the other");
          }
        });
      } finally {
        await vscode.commands.executeCommand("workbench.action.toggleMaximizeEditorGroup");
      }
    } finally {
      await setViewport(page, { width: 1400, height: 900 });
    }
  });
}

/** Path "a figure": its image at its width and alignment, with its caption. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-009#S1
async function showsAFigure(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["figure.md", "figure.svg"], async () => {
    const image = `${CONTENT} figure img[alt="A yellow disc on a blue panel"]`;
    await waitForState("the image to be decoded", () => read(page, (frame) => frame.locator(image).evaluate(
      (element: HTMLImageElement) => element.complete && element.naturalWidth > 0)), (decoded) => decoded);
    await read(page, async (frame) => {
      assert.equal(await frame.locator(`${CONTENT} figure`).getAttribute("id"), "fig-disc");
      assert.match(await frame.locator(`${CONTENT} figure figcaption`).innerText(), /A disc on a panel\./u);
      const column = await frame.locator(`${CONTENT} > p`, { hasText: "The text after the figure." })
        .evaluate((element) => {
          const { x, width } = element.getBoundingClientRect();
          return { x, width };
        });
      const shown = await boxOf(frame, image);
      near(shown.width, column.width / 2, "the image is half as wide as the column", 2);
      near(shown.x + shown.width / 2, column.x + column.width / 2, "the image is centred", 2);
    });
  });
}

/** Path "tables": the table directives and a raw HTML table are drawn in one style. */
// @accepts_req StRS-MDOKFSTUDIO-MYST-009#S2
async function showsTablesInOneStyle(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["tables.md"], async () => {
    await read(page, async (frame) => {
      const tables = frame.locator(`${CONTENT} table`);
      assert.equal(await tables.count(), 4);
      const cells = await tables.evaluateAll((elements) => elements.map((element) =>
        [...(element as HTMLTableElement).rows].map((row) => [...row.cells].map((cell) => (cell.textContent ?? "").trim()))));
      assert.deepEqual(cells, [
        [["Name", "Count"], ["apple", "3"]],
        [["Name", "Count"], ["pear", "4"]],
        [["Name", "Count"], ["plum", "5"]],
        [["Name", "Count"], ["fig", "6"], ["7"]],
      ]);
      const looks = await tables.evaluateAll((elements) => {
        const borders = ["border-top-width", "border-top-style", "border-top-color", "border-left-width",
          "border-left-style", "padding-top", "padding-left"];
        const values = (element: Element, names: readonly string[]): string[] => {
          const style = getComputedStyle(element);
          return names.map((name) => style.getPropertyValue(name));
        };
        return elements.map((element) => ({
          header: values(element.querySelector("th")!, [...borders, "background-color", "font-weight", "color"]),
          cell: values(element.querySelector("tbody td")!, borders),
        }));
      });
      assert.equal(looks[0].cell[1], "solid", "the cells have no border");
      for (const look of looks.slice(1)) assert.deepEqual(look, looks[0]);
      const rows = tables.nth(3).locator("tbody tr");
      const height = (element: Element): number => element.getBoundingClientRect().height;
      near(await tables.nth(3).locator("td[rowspan=\"2\"]").evaluate(height),
        await rows.nth(0).evaluate(height) + await rows.nth(1).evaluate(height), "the merged cell covers two rows", 2);
    });
  });
}

/** Path "definition lists and text roles". */
// @accepts_req StRS-MDOKFSTUDIO-MYST-010#S1
async function typesetsADefinitionListAndRoles(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["roles.md"], async () => {
    await read(page, async (frame) => {
      const [term, definition] = [`${CONTENT} dt`, `${CONTENT} dd`];
      assert.equal(await frame.locator(term).innerText(), "Term");
      assert.equal(await frame.locator(definition).innerText(), "The definition of the term.");
      const [termBox, definitionBox] = [await boxOf(frame, term), await boxOf(frame, definition)];
      assert.ok(definitionBox.y >= termBox.bottom - 1, "the definition is not under its term");
      assert.ok((await textRect(frame, definition)).left > (await textRect(frame, term)).left, "the definition is not indented");

      const line = `${CONTENT} > p`;
      const text = await textRect(frame, line, "Water is");
      assert.equal(await frame.locator(`${line} sub`).innerText(), "2");
      assert.equal(await frame.locator(`${line} sup`).innerText(), "th");
      assert.ok((await boxOf(frame, `${line} sub`)).bottom > text.bottom, "the subscript is not below the line");
      assert.ok((await boxOf(frame, `${line} sup`)).y < text.top, "the superscript is not above the line");

      assert.equal(await frame.locator(`${CONTENT} abbr`).innerText(), "HR");
      assert.equal(await frame.locator(`${CONTENT} abbr`).getAttribute("title"), "Heart Rate");

      const key = `${CONTENT} kbd`;
      assert.equal(await frame.locator(key).innerText(), "Ctrl+S");
      const [style, top, bottom] = await styleOf(frame, key, ["border-top-style", "border-top-width", "border-bottom-width"]);
      assert.equal(style, "solid", "the key has no border");
      assert.ok(Number.parseFloat(bottom) > Number.parseFloat(top), "the key has no key cap edge");
    });
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await step("myst-001-s1-captioned-listing", () => readsACaptionedListing(page));
    await step("myst-002-s1-unknown-directive", () => showsAnUnknownDirectiveAsAPlaceholder(page));
    await step("myst-002-s2-unfinished-fence", () => showsTheSourceOfAnUnfinishedFence(page));
    await step("myst-003-s1-formulas", () => typesetsFormulasOffline(browser, page));
    await step("myst-004-s2-warning-banner", () => countsTheWarningsInOneBanner(page));
    await step("myst-005-s1-label-reference", () => followsAReferenceToALabel(page));
    await step("myst-005-s2-label-rename", () => renamesALabelFromThePage(page));
    await step("myst-006-s1-toctree", () => opensADocumentFromAToctree(page));
    await step("myst-007-s1-nested-admonitions", () => showsNestedAdmonitionPanels(page));
    await step("myst-007-s2-context-tag", () => showsAContextTagAsAPanel(page));
    await step("myst-008-s1-card-grid", () => laysACardGridOutInTheRoomOfThePane(page));
    await step("myst-009-s1-figure", () => showsAFigure(page));
    await step("myst-009-s2-tables", () => showsTablesInOneStyle(page));
    await step("myst-010-s1-definitions-and-roles", () => typesetsADefinitionListAndRoles(page));
  } finally {
    await browser.close();
  }
}
