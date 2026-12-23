// The scenario of the clip: Studio in edit mode. A thread on a whole code block is started from the editor of the
// block with the Thread button, saved, then opened by a click on the outlined block.
// The text of every caption, badge and time is in clip.md, not here.
const FILE = "install.md";

export const stage = { "stage/install.md": FILE };
export const open = [FILE];

export const settings = {
  // Lower than the other clips: the editor with the whole thread block stays above the caption.
  "window.zoomLevel": 1.1,
  "workbench.editorAssociations": { [FILE]: "markdown-okf-schema-studio.editor" },
};

export const checks = { editMode: "on", paste: false };

const FIRST = "Why not npm install?";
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
  let frame = await frameWith(t, "Run these commands");
  await t.sleep(1500);
  if ((await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode"))) !== "on") {
    await frame.locator("[data-sphinx-preview-edit-toggle]").first().click();
    await t.sleep(1000);
  }
  await t.sleep(1000);
  frame = await frameWith(t, "Run these commands");
  const mode = await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode"));
  t.record("readingMode", mode);
  if (mode !== "on") throw new Error(`Studio is not in the expected mode (${mode})`);
  await frame.evaluate((rules) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(rules);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }, NO_SCROLLBAR);
  const rest = await paneAt(frame, 0.82, 0.5);
  await t.moveTo(rest.x, rest.y, 0.1);
  await t.sleep(1000);
}

export async function run(t) {
  const { page } = t;
  const start = Date.now();
  const at = (seconds) => t.sleep(Math.max(0, start + seconds * 1000 - Date.now()));
  let frame = await frameWith(t, "Run these commands");

  // 1. The whole code block.
  await at(0.3);
  await moveOn(t, frame.locator("#sphinx-myst-preview-content pre"), 0.7);
  await at(1.2);
  await t.click();
  const thread = frame.locator("[data-edit-action=thread]");
  await at(1.8);
  await moveOn(t, thread, 0.7);
  await at(2.7);
  t.keyFrame("editor");
  await t.click();
  const area = frame.locator("textarea");
  await until(t, () => area.first().inputValue(), (value) => value.includes(":thread") && value.includes('name="Reviewer"'), 3000, "Thread did not add the block");
  await at(3.4);
  await page.keyboard.type(FIRST, { delay: 45 });
  t.keyFrame("thread-typed");
  await at(5.2);
  await t.press("ControlOrMeta+Enter", "save");
  // The block gets its outline only: Studio shows its badge after a Refresh, not after this save (finding).
  const outline = () => frame.locator("pre[data-okf-comment-thread]");
  await until(t, async () => {
    frame = await frameWith(t, "Run these commands");
    return outline().count();
  }, (count) => count === 1, 5000, "after Save the block has no outline");
  await at(5.9);
  t.keyFrame("outlined");
  t.record("badgesAfterSave", await frame.locator("button[data-okf-comment-badge]").count());
  await moveOn(t, outline(), 0.6);
  await at(6.8);
  await t.click();
  const popover = frame.locator("[data-okf-comment-popover]");
  await popover.first().waitFor({ state: "visible", timeout: 2000 });
  await at(8.2);
  t.keyFrame("opened");
  const rest = await paneAt(frame, 0.82, 0.7);
  await t.moveTo(rest.x, rest.y, 0.5);
  await at(9.6);
  t.record("pasteWidgets", await page.locator(".post-edit-widget").count());
  await at(10.0);
}

export async function verify(t) {
  let text = "";
  for (let i = 0; i < 12; i++) {
    text = t.workspaceFile(FILE);
    if (text.includes(FIRST) && text.includes(":thread")) break;
    await t.sleep(250);
  }
  const names = [...text.matchAll(/name="([^"]*)"/gu)].map((match) => match[1]);
  if (names.length !== 1 || names[0] !== "Reviewer") throw new Error(`the name is not once Reviewer: ${JSON.stringify(names)}`);
  const around = /:start -->\n+```bash\nnpm ci\nnpm run build\n```\n+<!-- COMMENT:t_[0-9a-f]+:end/u.test(text.replaceAll("\r\n", "\n"));
  if (!around) throw new Error(`the markers are not around the code block: ${JSON.stringify(text)}`);
  return { threads: 1 };
}
