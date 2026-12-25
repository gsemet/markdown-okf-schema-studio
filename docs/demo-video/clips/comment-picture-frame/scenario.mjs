// The scenario of the clip: the raw Markdown on the left, Studio on the right. A frame is drawn on a part of a
// picture, a message typed and saved: the frame stays on the picture, and the markers and the thread block appear in
// the raw text. The clip ends zoomed on the raw text, on the `<frame>` line: its numbers are pixels of the picture.
// The text of every caption, badge and time is in clip.md, not here.
const FILE = "dashboard.md";
const PICTURE = "dashboard.svg";

export const stage = { "stage/dashboard.md": FILE, "stage/dashboard.svg": PICTURE };
export const open = [FILE];

export const settings = {
  "window.zoomLevel": 1,
  "editor.lineHeight": 17,
  "editor.scrollbar.vertical": "hidden",
  "editor.scrollbar.horizontal": "hidden",
  "editor.overviewRulerBorder": false,
  "editor.hideCursorInOverviewRuler": true,
  // A narrow margin: the `<frame>` line must not wrap in the left pane, also when all four numbers hold decimals.
  "editor.glyphMargin": false,
  "editor.folding": false,
  "editor.lineNumbersMinChars": 2,
};

export const checks = { editMode: "off", paste: false };

const COMMENT = "This chart needs a unit on its axis.";
/** The size of the stage picture, in its own pixels. */
const NATIVE = { width: 960, height: 600 };
/** The corners of the dragged area, in the pixels of the picture: around the chart. */
const FROM = { x: 214, y: 234 };
const TO = { x: 702, y: 586 };
/** How far a stored number may be from the dragged one, in pixels of the picture: a pointer's margin. */
const MARGIN = 6;
/** The kit's camera: the largest zoom, and the share of the height it keeps above the caption (camera.mjs). */
const MAX_ZOOM = 2;
const CLEAR = 0.86;
const NO_SCROLLBAR = "*, *::before, *::after { scrollbar-width: none !important; } ::-webkit-scrollbar { display: none !important; }";

const LEFT_EDITOR = `
  const editors = [...document.querySelectorAll(".monaco-editor")].filter((e) => e.querySelector(".view-lines"));
  const editor = editors.sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)[0];
  const viewLines = editor ? [...editor.querySelectorAll(".view-lines .view-line")].sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y) : [];
`;

const rawText = (page) => page.evaluate(`(() => { ${LEFT_EDITOR} return viewLines.map((l) => l.textContent.replaceAll("\\u00a0", " ")).join(""); })()`);

/** The rectangle of the text of the first visual line of the left editor that holds `needle`. */
const rawLine = (page, needle) => page.evaluate(`(() => {
  ${LEFT_EDITOR}
  const line = viewLines.find((l) => l.textContent.replaceAll("\\u00a0", " ").includes(${JSON.stringify(needle)}));
  if (!line) return null;
  const range = document.createRange();
  range.selectNodeContents(line);
  const r = range.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height, text: line.textContent.replaceAll("\\u00a0", " ") };
})()`);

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
async function frameWith(t, text, ms = 15000) {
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
  }, (frame) => frame !== null, ms, `no shown preview frame holds "${text}"`);
}

const center = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

async function moveOn(t, locator, seconds) {
  await locator.first().waitFor({ state: "visible", timeout: 3000 });
  const c = center(await t.rectOf(locator.first()));
  await t.moveTo(c.x, c.y, seconds);
}

/** A point of the frame's viewport, as fractions of it, in the coordinates of the window. */
async function paneAt(frame, fx, fy) {
  const box = await (await frame.frameElement()).boundingBox();
  return { x: box.x + box.width * fx, y: box.y + box.height * fy };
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
  // The first Studio view of a fresh profile can take longer than a later one.
  await frameWith(t, "Shop dashboard", 40000);
  await t.sleep(1500);

  let frame = await frameWith(t, "Shop dashboard");
  if ((await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode"))) !== "off") {
    await frame.locator("[data-sphinx-preview-edit-toggle]").first().click();
    await t.sleep(800);
  }
  await t.sleep(1500);
  frame = await frameWith(t, "Shop dashboard");
  const mode = await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode"));
  t.record("readingMode", mode);
  if (mode !== "off") throw new Error(`Studio is not in reading mode (${mode})`);
  if (t.workspaceFile(FILE).includes("COMMENT:")) throw new Error("the staged file already holds a comment marker");
  await frame.evaluate((rules) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(rules);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }, NO_SCROLLBAR);
  await until(t, () => frame.locator('img[alt="Shop dashboard"]').evaluate((image) => image.naturalWidth), (width) => width === NATIVE.width, 5000, "the picture did not load");
  const rest = await paneAt(frame, 0.9, 0.82);
  await t.moveTo(rest.x, rest.y, 0.1);
  await t.sleep(800);
}

export async function run(t) {
  const { page } = t;
  const start = Date.now();
  const at = (seconds) => t.sleep(Math.max(0, start + seconds * 1000 - Date.now()));
  let frame = await frameWith(t, "Shop dashboard");

  // 1. Drag a frame around the chart, type the message.
  const picture = await t.rectOf(frame.locator('img[alt="Shop dashboard"]'));
  t.record("pictureShown", picture);
  const point = (p) => ({ x: picture.x + (picture.w * p.x) / NATIVE.width, y: picture.y + (picture.h * p.y) / NATIVE.height });
  const from = point(FROM);
  const to = point(TO);
  await at(0.4);
  await t.moveTo(from.x, from.y, 0.8);
  await at(1.4);
  t.ev("click", t.pointer);
  await page.mouse.down();
  await t.moveTo(to.x, to.y, 1.1);
  await page.mouse.up();
  const input = frame.locator("[data-okf-comment-compose-input]");
  await input.first().waitFor({ state: "visible", timeout: 2000 });
  await at(2.9);
  await page.keyboard.type(COMMENT, { delay: 40 });
  await at(4.6);
  t.keyFrame("framed");

  // 2. Save: the frame stays, the thread is written in the file.
  await moveOn(t, frame.locator("[data-okf-comment-compose-save]"), 0.5);
  await at(5.4);
  await t.click();
  await until(t, async () => {
    frame = await frameWith(t, "Shop dashboard");
    return { frames: await frame.locator("[data-okf-comment-frame]").count(), raw: await rawText(page) };
  }, (v) => v.frames === 1 && v.raw.includes("<frame ") && v.raw.includes(COMMENT), 5000, "after Save the frame is not on the picture and in the raw text");
  const end = await paneAt(frame, 0.9, 0.82);
  await t.moveTo(end.x, end.y, 0.6);
  await at(6.6);
  t.keyFrame("saved");
  await at(7.5);

  // 3. Zoom on the thread block, and point out the frame line.
  const [windowWidth, windowHeight] = await page.evaluate(() => [innerWidth, innerHeight]);
  const left = await page.locator(".editor-group-container").nth(0).boundingBox();
  const first = await rawLine(page, ":start -->");
  const target = await rawLine(page, "<target ");
  const line = await rawLine(page, "<frame ");
  const last = await rawLine(page, "</comment>");
  t.record("rawLines", { first, target, line, last });
  if (!first || !target || !line) throw new Error("the markers, the target line or the frame line are not in the left editor");
  if (!line.text.trimEnd().endsWith("/>")) throw new Error(`the frame line wraps in the raw text: "${line.text}"`);
  if (windowWidth / left.width < 1.95) throw new Error(`the left pane (${left.width} of ${windowWidth}) is wider than half the window`);
  const bandHeight = Math.floor((CLEAR * windowHeight) / MAX_ZOOM) - 1;
  const bandTop = Math.max(0, Math.min(first.y - 6, windowHeight - bandHeight));
  t.zoom("raw", { x: left.x, y: bandTop, w: Math.min(left.width, windowWidth / MAX_ZOOM), h: bandHeight });
  await at(8.9);
  t.mark("frame", { x: line.x - 4, y: line.y - 1, w: line.w + 8, h: line.h + 2 });
  await at(10.6);
  t.keyFrame("pixels");
  t.record("pasteWidgets", await page.locator(".post-edit-widget").count());
  await at(12.8);
  t.unmark("frame");
  await at(13.0);
}

export async function verify(t) {
  let text = "";
  for (let i = 0; i < 12; i++) {
    text = t.workspaceFile(FILE);
    if (text.includes("</target>") && text.includes(COMMENT)) break;
    await t.sleep(250);
  }
  const names = [...text.matchAll(/name="([^"]*)"/gu)].map((match) => match[1]);
  if (names.length !== 1 || names[0] !== "Reviewer") throw new Error(`the name is not once Reviewer: ${JSON.stringify(names)}`);
  const block = /<target kind="image" image="1" src="dashboard\.svg">\n((?:<frame [^\n]*\/>\n)+)<\/target>/u.exec(text);
  if (!block) throw new Error(`no frame on the picture: ${JSON.stringify(text)}`);
  const frames = [...block[1].matchAll(/<frame x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"\/>/gu)];
  if (frames.length !== 1) throw new Error(`expected one frame, got ${frames.length}`);
  const [x, y, width, height] = frames[0].slice(1).map(Number);
  const wanted = { x: FROM.x, y: FROM.y, width: TO.x - FROM.x, height: TO.y - FROM.y };
  const got = { x, y, width, height };
  for (const key of Object.keys(wanted)) {
    if (Math.abs(got[key] - wanted[key]) > MARGIN) throw new Error(`the frame's ${key} is ${got[key]}, dragged ${wanted[key]} (margin ${MARGIN}): ${JSON.stringify(got)}`);
  }
  return { dragged: wanted, stored: got };
}
