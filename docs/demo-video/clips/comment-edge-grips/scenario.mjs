// The scenario of the clip: the raw Markdown on the left, Studio on the right. It starts on a plain text. Part of a
// sentence is selected, commented and saved; the comment is opened, then the grip of its end and the grip of its start
// are dragged to other characters of the same paragraph. The highlight follows the pointer and, on each release, the
// two markers move in the raw text.
// The text of every caption and time is in clip.md, not here.
const FILE = "release-notes.md";

export const stage = { "stage/release-notes.md": FILE };
export const open = [FILE];

export const settings = {
  "window.zoomLevel": 1.4,
  "editor.lineHeight": 17,
  "editor.scrollbar.vertical": "hidden",
  "editor.scrollbar.horizontal": "hidden",
  "editor.overviewRulerBorder": false,
  "editor.hideCursorInOverviewRuler": true,
};

export const checks = { editMode: "off", paste: false };

const NO_SCROLLBAR = "*, *::before, *::after { scrollbar-width: none !important; } ::-webkit-scrollbar { display: none !important; }";
const BEFORE = "one file per chapter";
const COMMENT = "Say what stays the same.";
const LONGER = "one file per chapter and keeps the heading numbers";
const AFTER = "keeps the heading numbers";

const normalise = (text) => text.replaceAll("\u00a0", " ").replace(/\s+/gu, " ").trim();

const rawText = (page) => page.evaluate(`(() => {
  const editors = [...document.querySelectorAll(".monaco-editor")].filter((e) => e.querySelector(".view-lines"));
  const editor = editors.sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)[0];
  return [...editor.querySelectorAll(".view-lines .view-line")].sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y)
    .map((l) => l.textContent.replaceAll("\\u00a0", " ")).join("");
})()`);

/** The text between the two markers of a source. */
const marked = (source) => /:start -->(.*?)<!-- COMMENT:t_[0-9a-f]+:end/su.exec(source)?.[1];

async function until(t, read, ok, ms, what) {
  const deadline = Date.now() + ms;
  let value;
  for (;;) {
    try {
      value = await read();
      if (ok(value)) return value;
    } catch (error) {
      value = String(error?.message ?? error);
    }
    if (Date.now() > deadline) throw new Error(`${what}: ${JSON.stringify(value)}`);
    await t.sleep(100);
  }
}

/** The preview frame whose content holds `text`, and that is shown. */
async function frameWith(t, text) {
  return until(t, async () => {
    for (const frame of t.page.frames()) {
      try {
        if (frame.isDetached()) continue;
        const content = frame.locator("#sphinx-myst-preview-content");
        if ((await content.count()) && (await content.innerText()).includes(text) && (await (await frame.frameElement()).isVisible())) return frame;
      } catch {
        // detached
      }
    }
    return null;
  }, (frame) => frame !== null, 15000, `no shown preview frame holds "${text}"`);
}

const highlighted = async (frame) => normalise((await frame.locator("mark[data-okf-comment-thread]").allTextContents()).join(""));

export async function setup(t) {
  const { page } = t;
  const editorCount = () => page.locator(".monaco-editor .view-lines").count();
  await page.locator(".monaco-editor").first().click();
  await page.keyboard.press("ControlOrMeta+Backslash");
  await until(t, editorCount, (n) => n >= 2, 10000, "Split Editor Right gave no second editor");
  await t.sleep(400);
  const quick = page.locator(".quick-input-widget");
  const row = (text) => quick.locator(".quick-input-list .monaco-list-row", { hasText: text });
  await page.keyboard.press("F1");
  await until(t, () => quick.isVisible(), Boolean, 10000, "no command palette");
  await page.keyboard.type("Reopen Editor With...", { delay: 30 });
  await until(t, () => row("With...").count(), (n) => n > 0, 10000, "no Reopen Editor With command");
  await row("With...").first().click();
  await until(t, () => row("Markdown OKF-Schema Studio").count(), (n) => n > 0, 10000, "Studio is not in the editor list");
  await page.keyboard.type("Markdown OKF-Schema Studio", { delay: 30 });
  await t.sleep(600);
  await page.keyboard.press("Enter");
  await frameWith(t, "Release notes");
  await t.sleep(1500);

  let frame = await frameWith(t, "Release notes");
  if ((await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode"))) === "on") {
    await frame.locator("[data-sphinx-preview-edit-toggle]").first().click();
    await t.sleep(800);
  }
  await t.sleep(1500);
  frame = await frameWith(t, "Release notes");
  const mode = await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode"));
  t.record("readingMode", mode);
  if (mode !== "off") throw new Error(`Studio is not in reading mode (${mode})`);
  await frame.evaluate((rules) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(rules);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }, NO_SCROLLBAR);

  if (t.workspaceFile(FILE).includes("COMMENT:")) throw new Error("the staged file already holds a comment marker");
  if (await frame.locator("mark[data-okf-comment-thread]").count()) throw new Error("the page holds a comment highlight before the take");
  // Off the heading and the text: a heading under the pointer shows its fold control.
  const offset = await (await frame.frameElement()).boundingBox();
  await t.moveTo(offset.x + offset.width * 0.75, offset.y + offset.height * 0.88, 0.1);
  await t.sleep(800);
}

/** Drags the grip of the end `end` of the highlight to the point of `aim`, over `seconds`. */
async function drag(t, frame, end, aim, seconds) {
  const grip = frame.locator(`[data-okf-comment-text-grip="${end}"]`).first();
  await grip.waitFor({ state: "attached", timeout: 3000 });
  const g = await t.rectOf(grip);
  await t.moveTo(g.x + g.w / 2, g.y + g.h / 2, 0.7);
  await t.sleep(250);
  const target = (await t.textEdges(frame, aim.word, aim.word))[aim.edge];
  t.ev("click", t.pointer);
  await t.page.mouse.down();
  await t.sleep(150);
  await t.moveTo(target.x, target.y, seconds);
  await t.sleep(300);
  t.record(`${end}WhileDragging`, await highlighted(frame));
  await t.page.mouse.up();
}

export async function run(t) {
  const { page } = t;
  const start = Date.now();
  const at = (seconds) => t.sleep(Math.max(0, start + seconds * 1000 - Date.now()));
  let frame = await frameWith(t, "Release notes");
  const shows = (expected) => until(t, async () => {
    frame = await frameWith(t, "Release notes");
    return { marked: await highlighted(frame), raw: marked(await rawText(page)) };
  }, (v) => v.marked === expected && v.raw === expected, 5000, `the page and the raw text do not mark "${expected}"`);
  const park = async (seconds) => {
    const offset = await (await frame.frameElement()).boundingBox();
    await t.moveTo(offset.x + offset.width * 0.75, offset.y + offset.height * 0.88, seconds);
  };

  // 1. A plain text: select part of the sentence, comment, save.
  await at(0.6);
  t.keyFrame("plain");
  await t.selectText(frame, "one file", "chapter");
  const selected = normalise(await frame.evaluate(() => getSelection()?.toString() ?? ""));
  t.record("selection", selected);
  if (selected !== BEFORE) throw new Error(`the page selection is not the passage: "${selected}"`);
  const button = frame.locator("[data-okf-comment-create]");
  await button.first().waitFor({ state: "visible", timeout: 2000 });
  const b = await t.rectOf(button.first());
  await t.moveTo(b.x + b.w / 2, b.y + b.h / 2, 0.5);
  await at(2.8);
  await t.click();
  const input = frame.locator("[data-okf-comment-compose-input]");
  await input.first().waitFor({ state: "visible", timeout: 2000 });
  await at(3.1);
  await page.keyboard.type(COMMENT, { delay: 40 });
  t.keyFrame("typed");
  await at(4.5);
  await t.press("ControlOrMeta+Enter", "save");
  await shows(BEFORE);
  await at(5.6);
  t.keyFrame("commented");

  // 2. Open the comment.
  const mark = await t.rectOf(frame.locator("mark[data-okf-comment-thread]").first());
  await t.moveTo(mark.x + mark.w / 2, mark.y + mark.h / 2, 0.6);
  await at(6.5);
  await t.click();
  await frame.locator("[data-okf-comment-popover]").first().waitFor({ state: "visible", timeout: 3000 });
  await frame.locator('[data-okf-comment-text-grip="end"]').first().waitFor({ state: "attached", timeout: 3000 });
  await at(7.6);
  t.keyFrame("open");

  // 3. The end.
  await drag(t, frame, "end", { word: "numbers", edge: "to" }, 1.4);
  await shows(LONGER);
  await at(11.0);
  t.keyFrame("end-moved");

  // 4. The start.
  await at(11.2);
  await drag(t, frame, "start", { word: "keeps", edge: "from" }, 1.4);
  await shows(AFTER);
  await park(0.6);
  await at(14.8);
  t.keyFrame("start-moved");
  t.record("pasteWidgets", await page.locator(".post-edit-widget").count());
  await at(15.5);
}

export async function verify(t) {
  let text = "";
  for (let i = 0; i < 12; i++) {
    text = t.workspaceFile(FILE);
    if (marked(text) === AFTER) break;
    await t.sleep(250);
  }
  if (marked(text) !== AFTER) throw new Error(`the markers are not around "${AFTER}": ${JSON.stringify(text)}`);
  const names = [...text.matchAll(/name="([^"]*)"/gu)].map((match) => match[1]);
  if (names.length !== 1 || names[0] !== "Reviewer") throw new Error(`the name is not once Reviewer: ${JSON.stringify(names)}`);
  const bodies = [...text.matchAll(/<comment [^>]*>\n([\s\S]*?)\n<\/comment>/gu)].map((match) => match[1]);
  if (bodies.length !== 1 || bodies[0] !== COMMENT) throw new Error(`the message is not unchanged: ${JSON.stringify(bodies)}`);
  return { before: BEFORE, after: marked(text) };
}
