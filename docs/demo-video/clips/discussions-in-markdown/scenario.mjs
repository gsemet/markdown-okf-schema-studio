// The scenario of the clip: the raw Markdown on the left, Studio on the right. The reader comments on a sentence; a
// scripted agent (this file writes the Markdown file on disk, as an external agent would) answers in the thread; the
// reader answers with a request: change the text and add a picture below it. The agent changes the sentence, keeps the
// two markers around it, leaves the thread block as it is and adds the picture. The reader opens the thread again and
// clicks Resolve. No model runs: every message and change of the agent is written here.
// The text of every caption, badge and time is in clip.md, not here.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const FILE = "release-plan.md";
const PICTURE = "release-timeline.svg";
/** The picture the agent adds: not part of the stage, written to the workspace when the agent answers. */
const PICTURE_SOURCE = fileURLToPath(new URL(`./stage/${PICTURE}`, import.meta.url));

export const stage = { "stage/release-plan.md": FILE };
export const open = [FILE];

export const settings = {
  "window.zoomLevel": 1,
  "editor.lineHeight": 17,
  "editor.scrollbar.vertical": "hidden",
  "editor.scrollbar.horizontal": "hidden",
  "editor.overviewRulerBorder": false,
  "editor.hideCursorInOverviewRuler": true,
};

export const checks = { editMode: "off", paste: false };

const SENTENCE = "The export ships in week 3, after the review.";
const NEW_SENTENCE = "The export ships in week 4, after the review.";
const COMMENT = "Is week 3 realistic?";
const AGENT_REPLY = "The help pages need time: week 4 is safer.";
const REQUEST = "Yes: say week 4, and add a timeline below.";
/** The id of the agent's comment: `c_` and 8 hex, as the format wants. */
const AGENT_COMMENT_ID = "c_a9e1b2c3";
const NO_SCROLLBAR = "*, *::before, *::after { scrollbar-width: none !important; } ::-webkit-scrollbar { display: none !important; }";

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
const normalise = (text) => text.replaceAll("\u00a0", " ").replace(/\s+/gu, " ").trim();

const LEFT_EDITOR = `
  const editors = [...document.querySelectorAll(".monaco-editor")].filter((e) => e.querySelector(".view-lines"));
  const editor = editors.sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)[0];
  const viewLines = editor ? [...editor.querySelectorAll(".view-lines .view-line")].sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y) : [];
`;

const rawText = (page) => page.evaluate(`(() => { ${LEFT_EDITOR} return viewLines.map((l) => l.textContent.replaceAll("\\u00a0", " ")).join(""); })()`);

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

const hideScrollbars = (frame) => frame.evaluate((rules) => {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(rules);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}, NO_SCROLLBAR);

const center = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

async function readingOff(t, text) {
  const frame = await frameWith(t, text);
  if ((await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode"))) === "on") {
    await frame.locator("[data-sphinx-preview-edit-toggle]").first().click();
    await t.sleep(800);
  }
  const now = await frameWith(t, text);
  return { frame: now, mode: await now.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode")) };
}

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
  await frameWith(t, "Release plan");
  await t.sleep(1500);

  const { frame, mode } = await readingOff(t, "Release plan");
  await t.sleep(1500);
  t.record("readingMode", mode);
  if (mode !== "off") throw new Error(`Studio is not in reading mode (${mode})`);
  await hideScrollbars(frame);
  if (t.workspaceFile(FILE).includes("COMMENT:")) throw new Error("the staged file already holds a comment marker");
  const offset = await (await frame.frameElement()).boundingBox();
  // Below the text and off the heading: a heading under the pointer shows its fold control.
  t.park = { x: offset.x + offset.width * 0.92, y: offset.y + offset.height * 0.82 };
  await t.moveTo(t.park.x, t.park.y, 0.1);
  await t.sleep(500);
}

/** The scripted agent: reads the file from disk and writes it back, as an external program would. */
function agent(t) {
  const path = join(t.workspace, FILE);
  const read = () => readFileSync(path, "utf8");
  return {
    read,
    /** The thread id of the one thread of the file. */
    threadId() {
      return /<!-- COMMENT:(t_[0-9a-f]{8}):thread/u.exec(read())?.[1];
    },
    /** Appends a comment of the agent to the thread block, before its closing `-->`. */
    reply(id, body) {
      const text = read();
      const block = new RegExp(`(<!-- COMMENT:${id}:thread\\n[\\s\\S]*?</comment>)(\\n-->)`, "u");
      if (!block.test(text)) throw new Error(`the agent found no thread block ${id} in the file: ${JSON.stringify(text)}`);
      const date = new Date().toISOString();
      writeFileSync(path, text.replace(block, `$1\n<comment id="${AGENT_COMMENT_ID}" name="Agent" date="${date}">\n${body}\n</comment>$2`));
    },
    /** Makes the change asked for: the sentence between the markers, then the picture below it. The thread is left. */
    change(id) {
      const text = read();
      // Studio writes the start marker on a line of its own when the passage is the whole paragraph.
      const marked = new RegExp(`<!-- COMMENT:${id}:start -->\\n?${escape(SENTENCE)}<!-- COMMENT:${id}:end -->`, "u").exec(text)?.[0];
      if (!marked) throw new Error(`the agent did not find the markers right around the sentence: ${JSON.stringify(text)}`);
      copyFileSync(PICTURE_SOURCE, join(t.workspace, PICTURE));
      writeFileSync(path, text.replace(marked, `${marked.replace(SENTENCE, NEW_SENTENCE)}\n\n![Release timeline](${PICTURE})`));
    },
  };
}

/** The filmed action. */
export async function run(t) {
  const { page } = t;
  const start = Date.now();
  const at = (seconds) => t.sleep(Math.max(0, start + seconds * 1000 - Date.now()));
  const bot = agent(t);
  let frame = await frameWith(t, "Release plan");
  const highlight = () => frame.locator("mark[data-okf-comment-thread]");
  const popover = () => frame.locator("[data-okf-comment-popover]");
  const bodies = () => popover().locator("[data-okf-comment-body]").allTextContents().then((list) => list.map(normalise));
  const openThread = async (seconds) => {
    const m = center(await t.rectOf(highlight().first()));
    await t.moveTo(m.x, m.y, 0.7);
    await at(seconds);
    await t.click();
    await popover().first().waitFor({ state: "visible", timeout: 2000 });
  };

  // 1. The reader selects the sentence, comments, saves.
  await at(0.3);
  await t.selectText(frame, "The export", "review.");
  const selected = normalise(await frame.evaluate(() => getSelection()?.toString() ?? ""));
  t.record("selection", selected);
  if (selected !== SENTENCE) throw new Error(`the page selection is not the sentence: "${selected}"`);
  const button = frame.locator("[data-okf-comment-create]");
  await button.first().waitFor({ state: "visible", timeout: 2000 });
  const b = center(await t.rectOf(button.first()));
  await t.moveTo(b.x, b.y, 0.5);
  await at(2.4);
  await t.click();
  const input = frame.locator("[data-okf-comment-compose-input]");
  await input.first().waitFor({ state: "visible", timeout: 2000 });
  await at(2.6);
  await page.keyboard.type(COMMENT, { delay: 40 });
  t.keyFrame("typed");
  await at(3.9);
  await t.press("ControlOrMeta+Enter", "save");
  await until(t, async () => {
    frame = await frameWith(t, "Release plan");
    return { marked: normalise((await highlight().allTextContents()).join(" ")), raw: await rawText(page) };
  }, (v) => v.marked === SENTENCE && v.raw.includes(COMMENT), 4000, "after Save the page and the raw text do not show the thread");

  // 2. The agent answers in the file, once the saved text is on disk; the reader opens the thread.
  const id = await until(t, async () => (bot.read().includes(COMMENT) ? bot.threadId() : undefined), (v) => v !== undefined, 4000, "the thread is not on disk after Save");
  await at(5.0);
  bot.reply(id, AGENT_REPLY);
  await until(t, () => rawText(page), (raw) => raw.includes(AGENT_REPLY), 4000, "the raw text does not show the agent's reply");
  await at(5.4);
  frame = await frameWith(t, "Release plan");
  await openThread(6.4);
  await until(t, bodies, (list) => list.length === 2 && list[1] === AGENT_REPLY, 3000, "the popover does not show the two comments");
  await at(7.6);
  t.keyFrame("agent-replied");

  // 3. The reader asks for the change.
  const replyInput = frame.locator("[data-okf-comment-reply-input]");
  const r = await t.rectOf(replyInput.first());
  await t.moveTo(r.x + 40, r.y + r.h / 2, 0.6);
  await at(8.6);
  await t.click();
  await at(8.8);
  await page.keyboard.type(REQUEST, { delay: 40 });
  await at(10.9);
  await t.press("ControlOrMeta+Enter", "reply");
  await until(t, () => rawText(page), (raw) => raw.includes(REQUEST), 4000, "the raw text does not show the request");
  await until(t, bodies, (list) => list.length === 3 && list[2] === REQUEST, 3000, "the popover does not show the request");
  await at(11.9);
  t.keyFrame("requested");

  // 4. The popover is closed, then the agent changes the text and adds the picture.
  await t.moveTo(t.park.x, t.park.y, 0.6);
  await at(12.7);
  await t.click(); // on the empty page: a click there closes the popover
  await popover().first().waitFor({ state: "hidden", timeout: 2000 });
  await until(t, async () => bot.read(), (text) => text.includes(REQUEST), 4000, "the request is not on disk");
  await at(13.4);
  bot.change(id);
  await until(t, async () => {
    frame = await frameWith(t, "week 4");
    const picture = await frame.locator('img[alt="Release timeline"]').evaluate((image) => image.naturalWidth).catch(() => 0);
    return { picture, marked: normalise((await highlight().allTextContents()).join(" ")), raw: await rawText(page), popovers: await popover().count() };
  }, (v) => v.picture === 640 && v.marked === NEW_SENTENCE && v.raw.includes(NEW_SENTENCE) && v.raw.includes(`![Release timeline](${PICTURE})`) && v.popovers === 0, 5000, "the change does not show in Studio and in the raw text");
  await at(16.0);
  t.keyFrame("changed");
  const afterChange = bot.read();
  if (/:thread[ \t]+resolved/u.test(afterChange) || !afterChange.includes(`<!-- COMMENT:${id}:thread\n`)) {
    throw new Error(`the thread is not open after the agent's change: ${JSON.stringify(afterChange)}`);
  }
  t.record("openAfterChange", true);

  // 5. The reader opens the thread again and resolves it.
  await at(17.2);
  await openThread(18.3);
  const resolve = frame.locator("[data-okf-comment-resolve]");
  await resolve.first().waitFor({ state: "visible", timeout: 3000 });
  const v = center(await t.rectOf(resolve.first()));
  await at(18.8);
  await t.moveTo(v.x, v.y, 0.7);
  await at(20.0);
  await t.click();
  await until(t, async () => ({ raw: await rawText(page), state: await popover().locator("[data-okf-comment-state]").allTextContents() }),
    (s) => s.raw.includes(":thread resolved") && s.state.join("") === "Resolved", 4000, "the thread is not shown as resolved");
  await at(20.8);
  const offset = await (await frame.frameElement()).boundingBox();
  await t.moveTo(offset.x + offset.width * 0.92, offset.y + offset.height * 0.6, 0.6);
  await at(22.0);
  t.keyFrame("resolved");
  t.record("pasteWidgets", await page.locator(".post-edit-widget").count());
  await at(23.0);
}

export async function verify(t) {
  let text = "";
  for (let i = 0; i < 12; i++) {
    text = t.workspaceFile(FILE);
    if (text.includes("thread resolved") && text.includes(REQUEST)) break;
    await t.sleep(250);
  }
  const comments = [...text.matchAll(/<comment id="[^"]*" name="([^"]*)" date="[^"]*">\n([\s\S]*?)\n<\/comment>/gu)].map((match) => [match[1], match[2]]);
  const wanted = [["Reviewer", COMMENT], ["Agent", AGENT_REPLY], ["Reviewer", REQUEST]];
  if (JSON.stringify(comments) !== JSON.stringify(wanted)) throw new Error(`the three comments are not as expected: ${JSON.stringify(comments)}`);
  const id = /<!-- COMMENT:(t_[0-9a-f]{8}):thread/u.exec(text)?.[1];
  const changed = new RegExp(`<!-- COMMENT:${id}:start -->\\n?${escape(NEW_SENTENCE)}<!-- COMMENT:${id}:end -->\\n\\n!\\[Release timeline\\]\\(${escape(PICTURE)}\\)\\n`, "u");
  if (!changed.test(text)) throw new Error(`the markers are not around the changed text with the picture below: ${JSON.stringify(text)}`);
  if (!text.includes(`<!-- COMMENT:${id}:thread resolved\n`)) throw new Error(`the thread header does not say resolved: ${JSON.stringify(text)}`);
  return { comments };
}
