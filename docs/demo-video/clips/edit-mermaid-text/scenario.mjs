// The scenario of the clip: Studio alone, in reading mode, at full width, on a page that holds one Mermaid
// flowchart. The user clicks a box, comments on it and saves; a scripted agent (this file writes the Markdown file on
// disk, as an external agent would) splits the box in two and removes the markers and the thread block. Then the user
// double-clicks another box, types its new text in the field that opens over it, and presses Enter.
// The text of every caption, badge and time is in clip.md, not here.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const FILE = "order.md";

/** Clip-relative file to workspace-relative file. */
export const stage = { "stage/order.md": FILE };

/** Opened with the window, in Studio (see the editor association in the settings). */
export const open = [FILE];

export const settings = {
  "workbench.editorAssociations": { [FILE]: "markdown-okf-schema-studio.editor" },
};

/** Reading mode at the start, no paste. */
export const checks = { editMode: "off", paste: false };

const BOX = "Check and pay";
const SPLIT = ["Check stock", "Pay"];
const COMMENT = "Split this into two steps: check stock, then pay.";
const OTHER = "Notify buyer";
const NEW_TEXT = "Email the tracking link";
/** What the agent rewrites: the box, on its line, becomes two boxes. The arrow to it and the id `pay` stay. */
const BEFORE = `pay[${BOX}]`;
const AFTER = `stock[${SPLIT[0]}] --> pay[${SPLIT[1]}]`;

const IMAGE = ".myst-diagram img";
const WIDTH_BUTTON = "[data-sphinx-preview-width-toggle]";
const CREATE = 'button[data-okf-comment-create="element"]';
const FIELD = "[data-okf-diagram-text-field]";
const HIGHLIGHT = "[data-okf-comment-element]";
/** The share of the window's height that stays above the caption. */
const CLEAR = 0.88;
/** Clip only: no scrollbar in the Studio page or in a text box. The product is not changed. */
const NO_SCROLLBAR = "*, *::before, *::after { scrollbar-width: none !important; } ::-webkit-scrollbar { display: none !important; }";

/** The text of the file once the agent has split the box. */
const afterAgent = (stageText) => stageText.replace(BEFORE, AFTER);
/** The text of the file at the end: the box split in two, the other box reworded, nothing else changed. */
export const expectedFinal = (stageText) => afterAgent(stageText).replace(`notify[${OTHER}]`, `notify[${NEW_TEXT}]`);

/** Polls `read` until `ok(value)`; throws with `what` and the last value after `ms`. */
async function until(t, read, ok, ms, what) {
  const deadline = Date.now() + ms;
  let value;
  for (;;) {
    try {
      value = await read();
      if (ok(value)) return value;
    } catch (error) {
      value = String(error?.message ?? error); // the page was replaced under the reading
    }
    if (Date.now() > deadline) throw new Error(`${what}: ${JSON.stringify(value)}`);
    await t.sleep(50);
  }
}

/**
 * What the drawing shows, read from the picture itself: its address, the boxes with their text and their place in the
 * window, and the place of the whole picture. A box is the shape of a node of the SVG, laid out out of sight.
 */
async function drawing(t) {
  const frame = await t.frameOf();
  const offset = await (await frame.frameElement()).boundingBox();
  const read = await frame.evaluate((selector) => {
    const image = document.querySelector(selector);
    if (!image?.complete || !image.naturalWidth) return null;
    const src = image.getAttribute("src") ?? "";
    const comma = src.indexOf(",");
    const body = src.slice(comma + 1);
    const text = /;base64$/u.test(src.slice(0, comma))
      ? new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0))) : decodeURIComponent(body);
    const svg = document.importNode(new DOMParser().parseFromString(text, "image/svg+xml").documentElement, true);
    const host = document.createElement("div");
    for (const [name, value] of [["position", "fixed"], ["left", "0"], ["top", "0"], ["visibility", "hidden"], ["pointer-events", "none"]]) host.style.setProperty(name, value);
    const at = image.getBoundingClientRect();
    svg.style.setProperty("width", `${at.width}px`);
    svg.style.setProperty("height", `${at.height}px`);
    svg.style.setProperty("max-width", "none");
    host.append(svg);
    document.body.append(host);
    const from = svg.getBoundingClientRect();
    const boxes = [...svg.querySelectorAll("g.node")].map((node) => {
      const r = (node.querySelector(".label-container") ?? node).getBoundingClientRect();
      const label = (node.querySelector(".label") ?? node).textContent.replace(/\s+/gu, " ").trim();
      return { label, x: at.x + r.x - from.x, y: at.y + r.y - from.y, w: r.width, h: r.height };
    });
    host.remove();
    return { src: `${src.length}:${src.slice(-40)}`, picture: { x: at.x, y: at.y, w: at.width, h: at.height, natural: image.naturalWidth }, boxes, windowHeight: innerHeight };
  }, IMAGE);
  if (!read) return { labels: [], boxes: [] };
  const inWindow = (r) => ({ ...r, x: r.x + offset.x, y: r.y + offset.y });
  return { ...read, picture: inWindow(read.picture), boxes: read.boxes.map(inWindow), labels: read.boxes.map((box) => box.label) };
}

const squeeze = (label) => label.replaceAll(" ", "");
const holds = (shown, label) => shown.labels.some((one) => squeeze(one) === squeeze(label));

/** The centre of the box that shows `label`, once the drawing holds it. */
async function centreOf(t, label) {
  const shown = await until(t, () => drawing(t), (d) => holds(d, label), 4000, `the drawing shows no box "${label}"`);
  const box = shown.boxes.find((one) => squeeze(one.label) === squeeze(label));
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

const count = async (t, selector) => (await t.frameOf()).locator(selector).count();

/** The whole drawing is in the window and above the caption. */
async function inView(t, name) {
  const shown = await drawing(t);
  const { width, height } = await t.page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  const { x, y, w, h, natural } = shown.picture;
  t.record(`drawing-${name}`, { labels: shown.labels, x, y, w, h, scale: Number((w / natural).toFixed(3)), window: [width, height] });
  if (x < 0 || x + w > width || y + h > height * CLEAR) throw new Error(`the drawing (${name}) is not whole above the caption: ${JSON.stringify(shown.picture)} in ${width}x${height}`);
}

/** The scripted agent: reads the file from disk and writes it back, as an external agent would. */
function agent(t) {
  const path = join(t.workspace, FILE);
  const read = () => readFileSync(path, "utf8");
  return {
    read,
    threadId: () => /<!-- COMMENT:(t_[0-9a-f]{8}):thread/u.exec(read())?.[1],
    /** Splits the commented box in two, and removes the two markers and the thread block. */
    apply(id) {
      const text = read();
      if (!text.includes(BEFORE)) throw new Error(`the agent did not find "${BEFORE}": ${JSON.stringify(text)}`);
      writeFileSync(path, text
        .replace(new RegExp(`<!-- COMMENT:${id}:start -->\\n+`, "u"), "")
        .replace(new RegExp(`\\n+<!-- COMMENT:${id}:end -->`, "u"), "")
        .replace(new RegExp(`\\n*<!-- COMMENT:${id}:thread\\n[\\s\\S]*?\\n-->\\n*`, "u"), "\n")
        .replace(BEFORE, AFTER));
    },
  };
}

/** Off camera: reading mode, full width, the toolbar at rest, the drawing whole, the pointer parked. */
export async function setup(t) {
  await until(t, () => drawing(t), (d) => holds(d, BOX) && holds(d, OTHER), 40000, "the diagram was not drawn");
  const attribute = async (name) => (await t.frameOf()).evaluate((key) => document.documentElement.getAttribute(key), name);
  // The toolbar opens as a hint when the page loads, then rolls up and moves the page.
  await t.sleep(6000);
  if ((await attribute("data-sphinx-preview-edit-mode")) !== "off") {
    await (await t.frameOf()).locator("[data-sphinx-preview-edit-toggle]").first().click();
    await until(t, () => attribute("data-sphinx-preview-edit-mode"), (mode) => mode === "off", 5000, "Studio is not in reading mode");
  }
  t.record("readingMode", await attribute("data-sphinx-preview-edit-mode"));
  t.record("toolbarAtLoad", await attribute("data-sphinx-preview-toolbar-state"));
  // The Width button cycles Margin, Auto, Full width; it is in the open toolbar.
  const collapse = async (state) => {
    if ((await attribute("data-sphinx-preview-toolbar-state")) === state) return;
    await (await t.frameOf()).locator("[data-sphinx-preview-toolbar-collapse]").first().click();
    await until(t, () => attribute("data-sphinx-preview-toolbar-state"), (now) => now === state, 5000, `the toolbar is not ${state}`);
    await t.sleep(400);
  };
  await collapse("expanded");
  for (let clicks = 0; clicks < 3 && (await attribute("data-sphinx-preview-width")) !== "full"; clicks++) {
    const before = await attribute("data-sphinx-preview-width");
    await (await t.frameOf()).locator(WIDTH_BUTTON).first().click();
    await until(t, () => attribute("data-sphinx-preview-width"), (now) => now !== before, 5000, "the Width button changed nothing");
  }
  t.record("width", await attribute("data-sphinx-preview-width"));
  if ((await attribute("data-sphinx-preview-width")) !== "full") throw new Error("Studio is not at full width");
  await collapse("collapsed");
  // A constructed sheet: the webview's content policy refuses an inline style element.
  await (await t.frameOf()).evaluate((rules) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(rules);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }, NO_SCROLLBAR);
  await t.sleep(500);
  t.original = t.workspaceFile(FILE);
  if (t.original.includes("COMMENT:")) throw new Error("the staged file already holds a comment marker");
  if (!t.original.includes(BEFORE) || !t.original.includes(`notify[${OTHER}]`)) throw new Error("the staged file does not hold the two boxes");
  await inView(t, "start");
  // The pointer rests below the drawing, clear of it, where it ends too: the loop has no jump.
  const { width, height } = await t.page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  t.park = { x: width * 0.62, y: height * 0.78 };
  await t.moveTo(t.park.x, t.park.y, 0.1);
  await t.sleep(1000);
}

/** The filmed action. */
export async function run(t) {
  const { page } = t;
  const start = Date.now();
  const at = (seconds) => t.sleep(Math.max(0, start + seconds * 1000 - Date.now()));
  const bot = agent(t);

  // 1. The diagram, no pointer action.
  await at(1.5);
  t.keyFrame("loaded");

  // 2. Click the box, press Comment, type, save.
  const box = await centreOf(t, BOX);
  await at(3.0);
  await t.moveTo(box.x, box.y, 0.8);
  await at(4.1);
  await t.click();
  const button = (await t.frameOf()).locator(CREATE);
  await button.waitFor({ state: "visible", timeout: 2000 });
  const place = await t.rectOf(button);
  await at(4.5);
  await t.moveTo(place.x + place.w / 2, place.y + place.h / 2, 0.6);
  await at(5.3);
  await t.click();
  const input = (await t.frameOf()).locator("[data-okf-comment-compose-input]");
  await input.waitFor({ state: "visible", timeout: 2000 });
  await at(5.6);
  await page.keyboard.type(COMMENT, { delay: 30 });
  const typed = await input.inputValue();
  if (typed !== COMMENT) throw new Error(`the comment box holds "${typed}", expected "${COMMENT}"`);
  t.keyFrame("comment-typed");
  await at(8.0);
  await t.press("ControlOrMeta+Enter", "save");
  await until(t, async () => [await count(t, "[data-okf-comment-compose]"), await count(t, HIGHLIGHT)], ([open, marked]) => open === 0 && marked > 0, 3000, "after Save the box is not highlighted (comment boxes open, highlights)");
  const id = await until(t, async () => bot.threadId(), (found) => found !== undefined && bot.read().includes(COMMENT), 3000, "the thread is not on disk after Save");
  t.record("commented", bot.read());
  t.keyFrame("commented");
  await at(8.5);
  await t.moveTo(t.park.x, t.park.y, 0.6);

  // The scripted agent writes the file: the box is split in two, the thread is gone.
  await at(9.1);
  bot.apply(id);
  t.record("agentWrote", bot.read());
  if (bot.read() !== afterAgent(t.original)) throw new Error(`the agent changed more than the box: ${JSON.stringify(bot.read())}`);
  await until(t, async () => ({ shown: (await drawing(t)).labels, marks: await count(t, HIGHLIGHT) }), ({ shown, marks }) => marks === 0 && !holds({ labels: shown }, BOX) && SPLIT.every((label) => holds({ labels: shown }, label)), 4000, "the drawing does not show the split box");
  t.record("splitShownAt", Number(((Date.now() - start) / 1000).toFixed(2)));
  await t.sleep(300);
  await inView(t, "split");
  t.keyFrame("split");

  // 3. Double-click another box, type its new text, Enter.
  await at(11.2);
  const other = await centreOf(t, OTHER);
  await t.moveTo(other.x, other.y, 0.8);
  await at(12.5);
  t.ev("click", { x: other.x, y: other.y });
  await page.mouse.dblclick(other.x, other.y, { delay: 40 });
  const field = (await t.frameOf()).locator(`${FIELD} input`);
  await field.waitFor({ state: "visible", timeout: 2000 });
  const shown = await field.inputValue();
  if (shown !== OTHER) throw new Error(`the field opened on "${shown}", expected "${OTHER}"`);
  if ((await count(t, CREATE)) !== 0) throw new Error("the Comment button still shows beside the field");
  await at(13.0);
  t.keyFrame("field");
  await at(13.3);
  // The field opens with its text selected: typing replaces it.
  await page.keyboard.type(NEW_TEXT, { delay: 45 });
  const reworded = await field.inputValue();
  if (reworded !== NEW_TEXT) throw new Error(`the field holds "${reworded}", expected "${NEW_TEXT}"`);
  t.keyFrame("reworded");
  await at(15.1);
  await t.press("Enter", "enter");
  await until(t, async () => ({ labels: (await drawing(t)).labels, fields: await count(t, FIELD) }), (now) => now.fields === 0 && holds(now, NEW_TEXT) && !holds(now, OTHER), 4000, "the drawing does not show the new text");
  t.record("rewordedShownAt", Number(((Date.now() - start) / 1000).toFixed(2)));
  await at(15.9);
  await t.moveTo(t.park.x, t.park.y, 0.7);
  await inView(t, "end");
  await at(17.0);
  t.keyFrame("redrawn");
  await at(18.0);
}

/** The file on disk must be the stage with the two changes and nothing else: no marker, no thread block. */
export async function verify(t) {
  const final = expectedFinal(t.original);
  let text = "";
  for (let i = 0; i < 12; i++) {
    text = t.workspaceFile(FILE);
    if (text === final) return { text };
    await t.sleep(250);
  }
  throw new Error(`${FILE} does not hold the expected text. On disk: ${JSON.stringify(text)}`);
}
