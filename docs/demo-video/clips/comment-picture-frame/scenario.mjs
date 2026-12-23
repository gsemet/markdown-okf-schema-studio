// The scenario of the clip: Studio in reading mode. A frame is drawn on a part of a picture, a message typed and
// saved: the frame stays on the picture.
// The text of every caption, badge and time is in clip.md, not here.
const FILE = "settings.md";

export const stage = { "stage/settings.md": FILE, "stage/settings-panel.svg": "settings-panel.svg" };
export const open = [FILE];

export const settings = {
  "window.zoomLevel": 1.4,
  "workbench.editorAssociations": { [FILE]: "markdown-okf-schema-studio.editor" },
};

export const checks = { editMode: "off", paste: false };

const SECOND = "This button needs a label.";
const NO_SCROLLBAR = "*, *::before, *::after { scrollbar-width: none !important; } ::-webkit-scrollbar { display: none !important; }";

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
  let frame = await frameWith(t, "The export button");
  await t.sleep(1500);
  if ((await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode"))) !== "off") {
    await frame.locator("[data-sphinx-preview-edit-toggle]").first().click();
    await t.sleep(1000);
  }
  await t.sleep(1000);
  frame = await frameWith(t, "The export button");
  const mode = await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode"));
  t.record("readingMode", mode);
  if (mode !== "off") throw new Error(`Studio is not in the expected mode (${mode})`);
  await frame.evaluate((rules) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(rules);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }, NO_SCROLLBAR);
  await until(t, () => frame.locator('img[alt="Settings panel"]').evaluate((image) => image.naturalWidth), (width) => width === 420, 5000, "the picture did not load");
  const rest = await paneAt(frame, 0.82, 0.5);
  await t.moveTo(rest.x, rest.y, 0.1);
  await t.sleep(1000);
}

export async function run(t) {
  const { page } = t;
  const start = Date.now();
  const at = (seconds) => t.sleep(Math.max(0, start + seconds * 1000 - Date.now()));
  let frame = await frameWith(t, "The export button");

  const picture = await t.rectOf(frame.locator('img[alt="Settings panel"]'));
  const point = (x, y) => ({ x: picture.x + (picture.w * x) / 420, y: picture.y + (picture.h * y) / 150 });
  const from = point(332, 88);
  const to = point(408, 136);
  await at(0.4);
  await t.moveTo(from.x, from.y, 0.8);
  await at(1.4);
  t.ev("click", t.pointer);
  await page.mouse.down();
  await t.moveTo(to.x, to.y, 1.0);
  await page.mouse.up();
  const input = frame.locator("[data-okf-comment-compose-input]");
  await input.first().waitFor({ state: "visible", timeout: 2000 });
  await at(2.9);
  await page.keyboard.type(SECOND, { delay: 45 });
  await at(4.6);
  t.keyFrame("framed");
  await moveOn(t, frame.locator("[data-okf-comment-compose-save]"), 0.5);
  await at(5.4);
  await t.click();
  await until(t, async () => {
    frame = await frameWith(t, "The export button");
    return frame.locator("[data-okf-comment-frame]").count();
  }, (count) => count === 1, 5000, "the frame is not on the picture after Save");
  const end = await paneAt(frame, 0.82, 0.6);
  await t.moveTo(end.x, end.y, 0.6);
  await at(7.4);
  t.keyFrame("saved");
  t.record("pasteWidgets", await page.locator(".post-edit-widget").count());
  await at(8.0);
}

export async function verify(t) {
  let text = "";
  for (let i = 0; i < 12; i++) {
    text = t.workspaceFile(FILE);
    if (text.includes("</target>") && text.includes(SECOND)) break;
    await t.sleep(250);
  }
  const names = [...text.matchAll(/name="([^"]*)"/gu)].map((match) => match[1]);
  if (names.length !== 1 || names[0] !== "Reviewer") throw new Error(`the name is not once Reviewer: ${JSON.stringify(names)}`);
  if (!/<target kind="image" image="1" src="settings-panel\.svg">\s*<frame /u.test(text)) throw new Error(`no frame on the picture: ${JSON.stringify(text)}`);
  return { threads: 1 };
}
