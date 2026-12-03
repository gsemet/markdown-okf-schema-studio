// The scenario of the clip: one Markdown document open twice, side by side, each half the width of the window: Studio on
// the left, in reading mode and in Cream, with a Mermaid Sankey, a PlantUML sequence and a Vega-Lite chart drawn from
// their own files; the built-in text editor on the right, with the three directive lines. Mark 1 outlines the three
// directive blocks (at 1x); then one zoom (scale about 1.75) on the Sankey in Studio; mark 2 outlines it; Studio then
// scrolls under the held zoom to the PlantUML and Vega-Lite drawings, which mark 3 outlines; the camera then pans, at the
// same zoom, to the directive lines in the text editor, which mark 4 outlines, and the clip ends there. No file is
// written. The text of every caption is in clip.md; the times of the action are in AT below and equal clip.md's.
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

/** Clip-relative file to workspace-relative file. */
export const stage = {
  "stage/energy-note.md": "energy-note.md",
  "stage/diagrams": "diagrams",
  "stage/charts": "charts",
};

/** Opened with the window as the built-in text editor (Studio has priority "option"); setup puts Studio on its left. */
export const open = ["energy-note.md"];

/**
 * No Studio setting (every Studio setting at its default, Cream is the default theme), no editor association. One VS Code
 * window setting: the editor actions of the tab bar are hidden, so the logo the kit pins at the top right of the frame
 * sits over a bare tab bar, not over the icons of the right editor group.
 */
export const settings = { "workbench.editor.editorActionsLocation": "hidden" };

/**
 * The times of the action, in seconds from the start of run: the same as clip.md's Zoom, Pan and Mark rows, the Text
 * rows' beats and Length. Mark 1 plays at 1x, before the zoom; the page scrolls at `scroll` (SCROLL_SECONDS long) under
 * the held zoom; the camera pans over `pan` to the text editor and rests there to the end, the zoom still held; every
 * mark ends at or before the zoom's hold end, which is the end of the clip.
 */
export const AT = { mark1: [0.3, 1.7], zoom: 1.7, mark2: [2.4, 3.9], scroll: 4.0, mark3: [4.9, 6.4], pan: [6.5, 7.4], mark4: [7.4, 9.0], end: 9.0 };

/** How long the scroll takes, in seconds. */
const SCROLL_SECONDS = 0.7;
/** The clip's size (clip.md `Size`) and the kit's zoom rules (camera.mjs: CLEAR, MAX_ZOOM). */
const OUTPUT = { w: 1280, h: 720 };
/** The logo the kit draws at the top right (Clip.tsx: 56 px wide, 24 px from the edges, of a 1920 px wide frame). */
const LOGO = { x: OUTPUT.w - (80 * OUTPUT.w) / 1920, y: (24 * OUTPUT.w) / 1920, w: (56 * OUTPUT.w) / 1920, h: (56 * OUTPUT.w) / 1920 };
const CLEAR = 0.86;
const MAX_ZOOM = 2;
/** The scale of the one zoom. */
const ZOOM_TARGET = 1.75;
/** How far inside the visible part of the zoomed view a mark must lie, in CSS pixels. */
const VIEW_MARGIN = 4;
/** The air of a mark around what it outlines, in CSS pixels (Clip.tsx insets the border by 2 px on each side). */
const AIR = { x: 8, y: 5 };
/** The most the two editor groups may differ from half the editor area's width, in pixels. */
const HALF_TOLERANCE = 4;

/** A reading mode clip with no paste: check.json holds no paste-options line and wants reading mode at the start. */
export const checks = { editMode: "off", paste: false };

// The stage files, character for character: each constant is its stage/ file (a test compares them). verify reads the
// workspace files on disk against the same constants.

/** stage/energy-note.md */
export const STAGE = [
  "# Energy note",
  "",
  "Each drawing comes from its own file.",
  "",
  "```{mermaid} diagrams/energy.mmd",
  ":caption: Energy flows, a Mermaid Sankey",
  ":alt: Three sources feed the grid and its uses",
  "```",
  "",
  "```{uml} diagrams/supply.puml",
  ":caption: Supply, a PlantUML sequence",
  ":alt: Solar feeds the grid, the grid feeds homes",
  "```",
  "",
  "```{vega-lite} charts/output.vl.json",
  ":caption: Output by source, a Vega-Lite chart",
  ":alt: Output of solar, wind and hydro",
  "```",
  "",
].join("\n");

/** stage/diagrams/energy.mmd */
export const MMD = [
  "---",
  "config:",
  "  sankey:",
  "    width: 430",
  "    height: 240",
  "---",
  "sankey-beta",
  "",
  "Solar,Grid,40",
  "Wind,Grid,35",
  "Hydro,Grid,25",
  "Grid,Homes,45",
  "Grid,Industry,35",
  "Grid,Transport,20",
  "",
].join("\n");

/** stage/diagrams/supply.puml */
export const PUML = [
  "@startuml",
  "hide footbox",
  "participant Solar",
  "participant Grid",
  "participant Homes",
  "Solar -> Grid : 40 units",
  "Grid -> Homes : 45 units",
  "@enduml",
  "",
].join("\n");

/** stage/charts/output.vl.json */
export const VEGA_LITE = [
  "{",
  '  "width": 360,',
  '  "height": 66,',
  '  "data": {',
  '    "values": [',
  '      { "source": "Solar", "output": 40 },',
  '      { "source": "Wind", "output": 35 },',
  '      { "source": "Hydro", "output": 25 }',
  "    ]",
  "  },",
  '  "mark": "bar",',
  '  "encoding": {',
  '    "x": { "field": "source", "type": "nominal", "sort": null, "title": null, "axis": { "labelAngle": 0 } },',
  '    "y": { "field": "output", "type": "quantitative", "title": "Output" }',
  "  }",
  "}",
  "",
].join("\n");

/** The workspace files and what each holds: the stage, and nothing else. */
const FILES = {
  "charts/output.vl.json": VEGA_LITE,
  "diagrams/energy.mmd": MMD,
  "diagrams/supply.puml": PUML,
  "energy-note.md": STAGE,
};

const CONTENT = "#sphinx-myst-preview-content";
const EDIT_TOGGLE = "[data-sphinx-preview-edit-toggle]";
const THEME_TOGGLE = "[data-sphinx-preview-theme-toggle]";
const ANCHOR_BUTTON = "[data-sphinx-preview-anchor]";
const TOOLBAR_TOGGLE = "[data-sphinx-preview-toolbar-collapse]";
const DIRECTIVES = STAGE.split("\n").filter((line) => /^```\{(mermaid|uml|vega-lite)\} /u.test(line));
const SENTENCE = STAGE.split("\n")[2];
const CAPTIONS = STAGE.split("\n").filter((line) => line.startsWith(":caption: ")).map((line) => line.slice(":caption: ".length));

/** The three drawings: their block, the drawn element in it, the file they name. */
const DRAWINGS = {
  mermaid: { block: ".myst-mermaid-diagram", drawn: "img.myst-mermaid-image", file: "diagrams/energy.mmd", caption: CAPTIONS[0] },
  plantuml: { block: ".myst-plantuml-diagram", drawn: "img.myst-plantuml-image", file: "diagrams/supply.puml", caption: CAPTIONS[1] },
  vegaLite: { block: '.myst-vega-diagram[data-myst-chart-kind="vega-lite"]', drawn: ".myst-vega-view > svg", file: "charts/output.vl.json", caption: CAPTIONS[2] },
};

/** d3's Tableau10, the colours Mermaid's Sankey draws with when nothing recolours it (test/page/chartCsp.test.ts). */
const TABLEAU10 = ["#4e79a7", "#f28e2c", "#e15759", "#76b7b2", "#59a14f", "#edc949", "#af7aa1", "#ff9da7", "#9c755f", "#bab0ab"];

const air = (r, x = AIR.x, y = AIR.y) => ({ x: r.x - x, y: r.y - y, w: r.w + 2 * x, h: r.h + 2 * y });
const union = (rects) => {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return { x, y, w: Math.max(...rects.map((r) => r.x + r.w)) - x, h: Math.max(...rects.map((r) => r.y + r.h)) - y };
};
const inside = (inner, outer) => inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5 && inner.x + inner.w <= outer.x + outer.w + 0.5 && inner.y + inner.h <= outer.y + outer.h + 0.5;
const rectText = (r) => `{x ${r.x.toFixed(1)}, y ${r.y.toFixed(1)}, w ${r.w.toFixed(1)}, h ${r.h.toFixed(1)}}`;
const round1 = (r) => Object.fromEntries(Object.entries(r).map(([key, value]) => [key, Math.round(value * 10) / 10]));
const mid = ([from, to]) => Math.round(((from + to) / 2) * 100) / 100;
const round2 = (value) => Math.round(value * 100) / 100;
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/**
 * The zoom as the kit draws it, for a window of cw x ch CSS pixels: the scale, the part of the window (CSS pixels) that
 * shows above the caption band (the bottom 14%) once the zoom is held or panned there, and the part the logo covers.
 * Same formulas as camera.mjs.
 */
function zoomView(zoom, cw, ch) {
  const k = OUTPUT.w / cw;
  const scale = Math.min(MAX_ZOOM, cw / zoom.w, (CLEAR * ch) / zoom.h);
  const fx = Math.min(0, Math.max(OUTPUT.w - OUTPUT.w * scale, OUTPUT.w / 2 - (zoom.x + zoom.w / 2) * k * scale));
  const fy = Math.min(0, Math.max(OUTPUT.h - OUTPUT.h * scale, (OUTPUT.h * CLEAR) / 2 - (zoom.y + zoom.h / 2) * k * scale));
  const unit = k * scale;
  const visible = { x: -fx / unit, y: -fy / unit, w: OUTPUT.w / unit, h: (OUTPUT.h * CLEAR) / unit };
  return { scale, visible, logo: { x: visible.x + LOGO.x / unit, y: visible.y + LOGO.y / unit, w: LOGO.w / unit, h: LOGO.h / unit } };
}

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The lines of the three directive blocks, from the first opening fence to the last closing fence, blank ones left out. */
function directiveLines(lines) {
  const texts = lines.map((line) => line.text.trimEnd());
  const first = texts.indexOf(DIRECTIVES[0]);
  const last = texts.indexOf("```", texts.indexOf(DIRECTIVES.at(-1)));
  if (first < 0 || last < 0 || !DIRECTIVES.every((line) => texts.includes(line))) throw new Error(`the text editor shows no directive line: ${JSON.stringify(texts)}`);
  return { before: lines[first - 1], blocks: lines.slice(first, last + 1).filter((line) => line.text.trim() !== "") };
}

/** Why a line or a mark does not read in the view the clip ends on, or an empty list. */
function endViewProblems(view, named) {
  const safe = air(view.visible, -VIEW_MARGIN, -VIEW_MARGIN);
  return named.flatMap(([name, rect]) => [
    ...(inside(rect, safe) ? [] : [`${name} is not wholly in the visible part of the panned view: ${rectText(rect)}, visible ${rectText(view.visible)} (above the caption band)`]),
    ...(overlaps(rect, view.logo) ? [`${name} is under the logo: ${rectText(rect)}, logo ${rectText(view.logo)}`] : []),
  ]);
}

/** The view the clip ends on, set by run and read again by verify. */
let endView = null;

/** The zoom rect of the scale ZOOM_TARGET centred on `rect`, moved (never resized) to lie inside the window. */
function zoomRectFor(rect, cw, ch) {
  const w = cw / ZOOM_TARGET;
  const h = (CLEAR * ch) / ZOOM_TARGET;
  return { x: clamp(rect.x + rect.w / 2 - w / 2, 0, cw - w), y: clamp(rect.y + rect.h / 2 - h / 2, 0, ch - h), w, h };
}

/** The editor groups, left to right: { x, w, text, tabs, active } each, and the editor area's width. */
async function groups(page) {
  return page.evaluate(() => {
    const found = [...document.querySelectorAll(".editor-group-container")]
      .map((group) => {
        const rect = group.getBoundingClientRect();
        return {
          x: Math.round(rect.x * 10) / 10,
          w: Math.round(rect.width * 10) / 10,
          text: group.querySelectorAll(".monaco-editor .view-lines").length,
          tabs: group.querySelectorAll(".tab").length,
          active: group.classList.contains("active"),
        };
      })
      .sort((a, b) => a.x - b.x);
    const area = document.querySelector(".part.editor")?.getBoundingClientRect();
    return { area: area ? Math.round(area.width * 10) / 10 : 0, groups: found };
  });
}

const evenProblem = (found) => {
  if (found.groups.length !== 2) return `${found.groups.length} editor groups, expected 2`;
  const off = found.groups.map((group) => Math.abs(group.w - found.area / 2));
  return off.every((value) => value <= HALF_TOLERANCE) ? null : `the groups are ${found.groups.map((group) => group.w).join(" and ")} px wide in an editor area of ${found.area} px`;
};

/** The viewport of the text editor and every line of it, top to bottom: the text and the rectangle of its characters. */
async function editorLines(page) {
  return page.evaluate(() => {
    const editor = [...document.querySelectorAll(".monaco-editor")].find((candidate) => candidate.querySelector(".view-lines"));
    if (!editor) return { viewport: null, lines: [] };
    const guard = editor.querySelector(".overflow-guard").getBoundingClientRect();
    const lines = [...editor.querySelectorAll(".view-lines .view-line")]
      .sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y)
      .map((line) => {
        const range = document.createRange();
        range.selectNodeContents(line);
        const text = line.textContent.replaceAll("\u00a0", " ");
        const rect = text.trim() ? range.getBoundingClientRect() : line.getBoundingClientRect();
        return { text, x: rect.x, y: rect.y, w: text.trim() ? rect.width : 0, h: rect.height };
      });
    return { viewport: { x: guard.x, y: guard.y, w: guard.width, h: guard.height }, lines };
  });
}

/** A step of the layout: its result is checked, else it throws, naming the step. */
async function step(t, name, action, done) {
  await action();
  for (let attempt = 0; attempt < 40; attempt++) {
    if (await done()) return;
    await t.sleep(250);
  }
  const quickText = await t.page.locator(".quick-input-widget").innerText().catch(() => "(no quick input)");
  throw new Error(`layout step "${name}" did not give its result (quick input: ${JSON.stringify(quickText)})`);
}

/** Runs a command of the Command Palette by the text of its row. */
async function paletteCommand(t, typed, rowText) {
  const quick = t.page.locator(".quick-input-widget");
  const row = quick.locator(".quick-input-list .monaco-list-row", { hasText: rowText });
  await step(t, `Command Palette (${rowText})`, () => t.page.keyboard.press("F1"), async () => (await quick.isVisible()) && (await quick.locator(".quick-input-list .monaco-list-row").count()) > 0);
  await t.page.keyboard.type(typed, { delay: 30 });
  await step(t, `${rowText} (command)`, () => t.sleep(500), async () => (await row.count()) > 0);
  await row.first().click();
  return quick;
}

/** The state of the three drawings in a fresh preview frame (the webview reloads while the layout changes), or null. */
async function readDrawings(t) {
  try {
    const frame = await t.frameOf();
    return await frame.evaluate(
      ([drawings, tableau]) => {
        const one = (spec) => {
          const block = document.querySelector(spec.block);
          if (!block) return null;
          const drawn = block.querySelector(spec.drawn);
          const caption = block.closest("figure")?.querySelector("figcaption")?.textContent?.replace(/\s+/gu, " ").trim() ?? "";
          return {
            state: block.getAttribute("data-render-state"),
            file: block.getAttribute("data-diagram-file"),
            drawn: drawn !== null && (drawn.tagName.toLowerCase() !== "img" || (drawn.complete && drawn.naturalWidth > 0)),
            caption,
          };
        };
        const src = document.querySelector(`${drawings.mermaid.block} ${drawings.mermaid.drawn}`)?.getAttribute("src") ?? "";
        const svg = src.startsWith("data:image/svg+xml") ? decodeURIComponent(src.slice(src.indexOf(",") + 1)) : "";
        return {
          ...Object.fromEntries(Object.entries(drawings).map(([key, spec]) => [key, one(spec)])),
          sankey: /<svg\b[^>]*aria-roledescription="sankey"/u.test(svg),
          tableau: tableau.filter((colour) => svg.toLowerCase().includes(colour)),
          errors: [...document.querySelectorAll(".myst-plantuml-error, .myst-mermaid-error, .myst-vega-error, .myst-diagram-file-error")]
            .map((element) => element.textContent?.trim()),
        };
      },
      [DRAWINGS, TABLEAU10],
    );
  } catch {
    return null;
  }
}

/** Why the drawings are not the expected result, or an empty list. */
function drawingProblems(found) {
  if (found === null) return ["the preview frame could not be read"];
  const problems = [];
  for (const [key, spec] of Object.entries(DRAWINGS)) {
    const one = found[key];
    if (!one) problems.push(`no ${key} block`);
    else {
      if (one.state !== "rendered" || !one.drawn) problems.push(`${key} is not drawn (state ${one.state}, drawn ${one.drawn})`);
      if (one.file !== spec.file) problems.push(`${key} names ${one.file}, expected ${spec.file}`);
      if (!one.caption.includes(spec.caption)) problems.push(`${key} shows the caption ${JSON.stringify(one.caption)}, expected ${JSON.stringify(spec.caption)}`);
    }
  }
  if (!found.sankey) problems.push("the Mermaid picture is not a Sankey");
  if (found.tableau.length > 0) problems.push(`the Sankey holds Tableau10 colours: ${found.tableau.join(", ")}`);
  if (found.errors.length > 0) problems.push(`the page shows errors: ${JSON.stringify(found.errors)}`);
  return problems;
}

async function assertDrawn(t, label) {
  const problems = drawingProblems(await readDrawings(t));
  if (problems.length > 0) throw new Error(`${label}: ${problems.join("; ")} (a finding against the feature)`);
}

/**
 * The rectangles, in page coordinates, of each drawing (its picture and the text of its caption, with their union),
 * and the scroll of the preview.
 */
async function drawingRects(t) {
  const frame = await t.frameOf();
  const offset = await (await frame.frameElement()).boundingBox();
  const found = await frame.evaluate(
    ([drawings, content, sentence]) => {
      const rectOf = (r) => ({ x: r.left, y: r.top, w: r.width, h: r.height });
      const one = (spec) => {
        const block = document.querySelector(spec.block);
        const drawn = block?.querySelector(spec.drawn);
        const caption = block?.closest("figure")?.querySelector("figcaption");
        if (!drawn || !caption) return null;
        const range = document.createRange();
        range.selectNodeContents(caption);
        return { picture: rectOf(drawn.getBoundingClientRect()), caption: rectOf(range.getBoundingClientRect()) };
      };
      let scroller = document.querySelector(content);
      while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 1 && /auto|scroll/u.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
      const element = scroller ?? document.scrollingElement;
      return {
        drawings: Object.fromEntries(Object.entries(drawings).map(([key, spec]) => [key, one(spec)])),
        content: rectOf(document.querySelector(content).getBoundingClientRect()),
        sentence: rectOf([...document.querySelectorAll(`${content} p`)].find((p) => p.textContent.trim() === sentence).getBoundingClientRect()),
        scroll: { top: element.scrollTop, max: element.scrollHeight - element.clientHeight },
      };
    },
    [DRAWINGS, CONTENT, SENTENCE],
  );
  const move = (r) => ({ x: r.x + offset.x, y: r.y + offset.y, w: r.w, h: r.h });
  const drawings = {};
  for (const [key, drawing] of Object.entries(found.drawings)) {
    if (!drawing) throw new Error(`the page lacks the ${key} drawing or its caption`);
    const picture = move(drawing.picture);
    const caption = move(drawing.caption);
    drawings[key] = { picture, caption, all: union([picture, caption]) };
  }
  return { drawings, sentence: move(found.sentence), content: move(found.content), frame: { x: offset.x, y: offset.y, w: offset.width, h: offset.height }, scroll: found.scroll };
}

/**
 * Scrolls the preview to `top` with an eased animation of `seconds`, one step per painted frame, in the page itself.
 * Does not wait for the end of the animation.
 */
async function startScroll(t, top, seconds) {
  const frame = await t.frameOf();
  await frame.evaluate(
    ([content, target, duration]) => {
      let scroller = document.querySelector(content);
      while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 1 && /auto|scroll/u.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
      const element = scroller ?? document.scrollingElement;
      const from = element.scrollTop;
      const start = performance.now();
      const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
      const stepOnce = (now) => {
        const k = Math.min(1, Math.max(0, (now - start) / duration));
        element.scrollTo({ top: from + (target - from) * ease(k), behavior: "instant" });
        if (k < 1) requestAnimationFrame(stepOnce);
      };
      requestAnimationFrame(stepOnce);
    },
    [CONTENT, top, seconds * 1000],
  );
}

/** The edit-mode attribute and the theme, read from a fresh preview frame; null while the webview reloads. */
async function pageState(t) {
  try {
    const frame = await t.frameOf();
    return {
      frame,
      mode: await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-edit-mode")),
      theme: await frame.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-theme-mode")),
    };
  } catch {
    return null;
  }
}

/** Puts the preview back at the top, whatever element scrolls it. */
async function toTop(frame) {
  await frame.evaluate((content) => {
    let element = document.querySelector(content);
    while (element) {
      element.scrollTop = 0;
      element = element.parentElement;
    }
    document.scrollingElement.scrollTop = 0;
  }, CONTENT);
}

/**
 * Off camera: Studio on the left, the document as text on the right (Split Editor Right, then the left group reopened
 * with Studio), the two groups equal halves, Studio in reading mode and in Cream, the three drawings drawn, both panes
 * at the top, no dirty tab, the pointer parked off the window.
 */
export async function setup(t) {
  const { page } = t;
  const editorCount = () => page.locator(".monaco-editor .view-lines").count();

  // 1. The document is open in the text editor: split it to the right, work in the left group.
  await page.locator(".monaco-editor").first().click();
  // The cursor on the heading line, so the current line highlight stays clear of the directive blocks.
  await page.keyboard.press("ControlOrMeta+Home");
  await step(t, "Split Editor Right", () => page.keyboard.press("ControlOrMeta+Backslash"), async () => (await editorCount()) >= 2);
  await step(t, "Focus the left group", () => page.keyboard.press("ControlOrMeta+1"), async () => (await groups(page)).groups[0]?.active === true);
  await t.sleep(400);

  // 2. The left group reopened with Studio ("Reopen Editor With..." then the editor's name).
  const quick = await paletteCommand(t, "Reopen Editor With...", "With...");
  await step(t, "Reopen Editor With (editor list)", () => t.sleep(500), async () => (await quick.locator(".quick-input-list .monaco-list-row", { hasText: "Markdown OKF-Schema Studio" }).count()) > 0);
  await page.keyboard.type("Markdown OKF-Schema Studio", { delay: 30 });
  await t.sleep(600);
  await page.keyboard.press("Enter");
  try {
    await t.frameOf();
  } catch (error) {
    throw new Error(`layout step "Reopen Editor With Studio" gave no preview frame: ${error.message}`);
  }
  await t.sleep(1500);
  if ((await editorCount()) !== 1) throw new Error(`layout: expected one text editor beside Studio, found ${await editorCount()}`);
  const sides = (await groups(page)).groups;
  if (sides.length !== 2 || sides[0].text !== 0 || sides[1].text !== 1) {
    throw new Error(`layout: Studio must be in the left group and the text editor in the right one: ${JSON.stringify(sides)}`);
  }

  // 3. The two groups each half the editor area. "View: Reset Editor Group Sizes" runs once even when they are already
  // even, and the widths are measured again.
  const before = await groups(page);
  t.record("groupWidthsBefore", before);
  await paletteCommand(t, "Reset Editor Group Sizes", "Reset Editor Group Sizes");
  await step(t, "Reset Editor Group Sizes (palette closed)", () => t.sleep(500), async () => !(await page.locator(".quick-input-widget").isVisible()));
  await t.sleep(800);
  const after = await groups(page);
  t.record("groupWidthsAfter", after);
  console.log("groups", JSON.stringify({ before, after }));
  const uneven = evenProblem(after);
  if (uneven) throw new Error(`layout: after "Reset Editor Group Sizes", ${uneven} (before it: ${JSON.stringify(before)})`);

  // 4. Studio in reading mode and in Cream.
  let state = null;
  for (let attempt = 0; attempt < 40 && state === null; attempt++) {
    state = await pageState(t);
    if (state === null) await t.sleep(250);
  }
  if (state === null) throw new Error("the preview frame never settled");
  if (state.mode === "on") {
    await state.frame.locator(EDIT_TOGGLE).first().click();
    for (let attempt = 0; attempt < 40 && state?.mode !== "off"; attempt++) {
      await t.sleep(250);
      state = (await pageState(t)) ?? state;
    }
  }
  t.record("readingMode", state.mode);
  if (state.mode !== "off") throw new Error(`Studio is not in reading mode (data-sphinx-preview-edit-mode is ${state.mode})`);
  for (let clicks = 0; clicks < 4 && state.theme !== "cream"; clicks++) {
    await state.frame.locator(THEME_TOGGLE).first().click();
    await t.sleep(1200);
    state = (await pageState(t)) ?? state;
  }
  if (state.theme !== "cream") throw new Error(`the page is not in the Cream theme (data-sphinx-preview-theme-mode is ${state.theme})`);

  // The preview unanchored from the text editor with the toolbar's anchor button: by default the editor follows a scroll
  // of Studio, and in this clip the text editor does not scroll. No setting changes.
  const anchor = () => state.frame.locator(ANCHOR_BUTTON).first().getAttribute("data-anchor-mode");
  // The button is in the folded rows of the toolbar: unfold them, click it, fold them again.
  t.record("anchorBefore", await anchor());
  if ((await anchor()) === "on") {
    const toggle = state.frame.locator(TOOLBAR_TOGGLE).first();
    const folded = async () => (await toggle.getAttribute("aria-expanded")) === "false";
    await t.sleep(1200);
    if (await folded()) await toggle.click();
    await t.sleep(500);
    await state.frame.locator(ANCHOR_BUTTON).first().click();
    for (let attempt = 0; attempt < 20 && (await anchor()) !== "off"; attempt++) await t.sleep(250);
    if (!(await folded())) await toggle.click();
    await t.sleep(500);
    if (!(await folded())) throw new Error("the toolbar did not fold again");
    // The pointer moved to the empty left margin of the page and the focus dropped, so the toolbar keeps no hover and
    // shows no tooltip.
    await state.frame.evaluate(() => document.activeElement?.blur());
    await t.moveTo(24, 420, 0.2);
    await t.sleep(600);
  }
  const anchorMode = await anchor();
  t.record("anchorMode", anchorMode);
  if (anchorMode !== "off") throw new Error(`the preview stays anchored to the text editor (data-anchor-mode is ${anchorMode})`);

  // 5. The three drawings drawn.
  const limit = Date.now() + 30000;
  let found = await readDrawings(t);
  while (drawingProblems(found).length > 0 && Date.now() < limit) {
    await t.sleep(250);
    found = await readDrawings(t);
  }
  console.log("drawings", JSON.stringify(found));
  const problems = drawingProblems(found);
  if (problems.length > 0) throw new Error(`after 30 s: ${problems.join("; ")} (a finding against the feature)`);
  t.record("drawings", found);

  // 6. The pointer parked off the window, 40 px past its right edge at mid height: no hover, and no pointer in the frame.
  const [windowWidth, windowHeight] = await page.evaluate(() => [innerWidth, innerHeight]);
  await t.moveTo(windowWidth + 40, windowHeight / 2, 0.1);
  await toTop(await t.frameOf());
  await t.sleep(1200);
  const touched = await (await t.frameOf()).evaluate(
    (toolbar) => [...document.querySelectorAll(`${toolbar} button`)]
      .filter((button) => button.matches(":hover, :focus"))
      .map((button) => button.getAttribute("aria-label")),
    "[data-sphinx-preview-toolbar]",
  );
  if (touched.length > 0) throw new Error(`the toolbar keeps a hover or the focus (a tooltip would be filmed): ${JSON.stringify(touched)}`);

  // 7. The text editor shows the whole document, unwrapped, at the top; Studio at the top; no dirty tab.
  const { viewport, lines } = await editorLines(page);
  if (!viewport) throw new Error("the text editor has no viewport");
  const expected = STAGE.split("\n");
  const shown = lines.map((line) => line.text.trimEnd());
  if (JSON.stringify(shown) !== JSON.stringify(expected)) throw new Error(`the text editor does not show the document line for line (scrolled, wrapped or cut): ${JSON.stringify(shown)}`);
  const clipped = lines.filter((line) => line.y < viewport.y - 0.5 || line.y + line.h > viewport.y + viewport.h + 0.5 || line.x + line.w > viewport.x + viewport.w + 0.5);
  if (clipped.length > 0) throw new Error(`the text editor is scrolled or too small: ${clipped.length} lines are out of its viewport ${rectText(viewport)}`);
  const rects = await drawingRects(t);
  console.log("geometry", JSON.stringify({ window: [windowWidth, windowHeight], frame: rects.frame, content: rects.content, scroll: rects.scroll, drawings: rects.drawings }));
  if (rects.scroll.top !== 0) throw new Error(`Studio is not at the top: scrollTop ${rects.scroll.top}`);
  const dirty = await page.locator(".tabs-container .tab.dirty").count();
  if (dirty !== 0) throw new Error(`${dirty} dirty tab(s) in the window`);
}

/** The filmed action, at the times of AT (clip.md). */
export async function run(t) {
  const { page } = t;
  const start = Date.now();
  const seconds = () => round2((Date.now() - start) / 1000);
  const until = (target) => t.sleep(Math.max(0, start + target * 1000 - Date.now()));
  t.keyFrame("start");

  const [cw, ch] = await page.evaluate(() => [innerWidth, innerHeight]);
  const windowRect = { x: 0, y: 0, w: cw, h: ch };

  // Mark 1: the three directive blocks whole, from the first opening fence to the last closing fence, each line measured
  // by a Range over its text, so the right edge follows the longest line.
  const { lines } = await editorLines(page);
  const { before, blocks } = directiveLines(lines);
  const mark1 = air(union(blocks));
  if (!inside(mark1, windowRect)) throw new Error(`mark 1 is outside the window: ${rectText(mark1)}`);
  await until(AT.mark1[0]);
  t.mark("1", mark1);
  t.record("mark1At", seconds());

  // The rest of the measures, while mark 1 plays: the zoom on the Sankey, mark 2 and the scroll.
  await assertDrawn(t, "before mark 2");
  const top = await drawingRects(t);
  const sankey = top.drawings.mermaid.all;
  const mark2 = air(sankey);
  // Across: centred on the Sankey, inside the window. Down: the visible part starts halfway between the sentence above
  // the Sankey and mark 2, so the view cuts no line of text at its top.
  const zoomRect = zoomRectFor(sankey, cw, ch);
  const wantedTop = (top.sentence.y + top.sentence.h + mark2.y) / 2;
  zoomRect.y = clamp(wantedTop - (zoomRect.h - zoomView(zoomRect, cw, ch).visible.h) / 2, 0, ch - zoomRect.h);
  const view = zoomView(zoomRect, cw, ch);
  t.record("sentenceBottom", Math.round((top.sentence.y + top.sentence.h) * 10) / 10);
  if (Math.abs(view.scale - ZOOM_TARGET) > 0.01) throw new Error(`the zoom scale is ${view.scale.toFixed(3)}, not ${ZOOM_TARGET}`);
  const safe = air(view.visible, -VIEW_MARGIN, -VIEW_MARGIN);
  const inView = (name, rect) => {
    if (!inside(rect, safe)) throw new Error(`mark ${name} is not in the visible part of the zoomed view: mark ${rectText(rect)}, visible ${rectText(view.visible)} (above the caption band)`);
  };
  inView("2", mark2);
  // The scroll that puts the PlantUML and Vega-Lite drawings, with their captions, in the middle of the zoomed view.
  const others = union([top.drawings.plantuml.all, top.drawings.vegaLite.all]);
  const wanted = others.y + others.h / 2 - (view.visible.y + view.visible.h / 2);
  const scrollTo = Math.round(clamp(wanted, 0, top.scroll.max));
  inView("3 (as predicted)", air({ ...others, y: others.y - scrollTo }));
  t.record("zoom", { rect: round1(zoomRect), scale: round2(view.scale), window: { w: round2(cw), h: round2(ch) }, visible: round1(view.visible) });
  t.record("scroll", { wanted: Math.round(wanted), to: scrollTo, max: top.scroll.max });

  await until(mid(AT.mark1));
  t.keyFrame("directives");
  await until(AT.mark1[1]);
  t.unmark("1");
  await until(AT.zoom);
  t.zoom("drawings", zoomRect);
  t.record("zoomAt", seconds());

  await until(AT.mark2[0]);
  t.mark("2", mark2);
  t.record("mark2At", seconds());
  await until(mid(AT.mark2));
  t.keyFrame("sankey");
  await until(AT.mark2[1]);
  t.unmark("2");

  // The scroll under the held zoom.
  await until(AT.scroll);
  await startScroll(t, scrollTo, SCROLL_SECONDS);
  t.record("scrollAt", seconds());
  await until(AT.scroll + SCROLL_SECONDS + 0.05);
  await assertDrawn(t, "before mark 3");
  const scrolled = await drawingRects(t);
  if (Math.abs(scrolled.scroll.top - scrollTo) > 1) throw new Error(`Studio scrolled to ${scrolled.scroll.top}, expected ${scrollTo}`);
  t.record("scrolledTop", scrolled.scroll.top);
  const mark3 = air(union([scrolled.drawings.plantuml.all, scrolled.drawings.vegaLite.all]));
  inView("3", mark3);
  const editorAfter = (await editorLines(page)).lines;
  if (Math.abs(editorAfter[0].y - lines[0].y) > 0.5 || editorAfter[0].text !== lines[0].text) throw new Error("the text editor scrolled with Studio");
  await until(AT.mark3[0]);
  t.mark("3", mark3);
  t.record("mark3At", seconds());
  await until(mid(AT.mark3));
  t.keyFrame("others");
  await until(AT.mark3[1]);
  t.unmark("3");

  // The pan, at the zoom's scale, to the directive lines in the text editor. The rectangle is the zoom's size, against
  // the right edge of the window; the visible part starts at the top of the blank line above the first fence, so the view
  // cuts no line of the editor at its top.
  const panRect = { x: cw - zoomRect.w, y: 0, w: zoomRect.w, h: zoomRect.h };
  panRect.y = clamp(before.y - (zoomRect.h - view.visible.h) / 2, 0, ch - zoomRect.h);
  endView = zoomView(panRect, cw, ch);
  const mark4 = mark1;
  const named = [...blocks.map((line) => [`the line ${JSON.stringify(line.text.trimEnd())}`, line]), ["mark 4", mark4]];
  const unread = endViewProblems(endView, named);
  if (unread.length > 0) throw new Error(unread.join("; "));
  t.record("pan", { rect: round1(panRect), visible: round1(endView.visible), logo: round1(endView.logo), lines: round1(union(blocks)) });
  await until(AT.pan[0]);
  t.pan("raw", panRect);
  t.record("panAt", seconds());
  await until(mid(AT.pan));
  t.keyFrame("panning");

  // The camera at rest on the three directive blocks, to the end of the clip.
  await until(AT.mark4[0]);
  t.mark("4", mark4);
  t.record("mark4At", seconds());
  await until(mid(AT.mark4));
  t.keyFrame("raw");
  const editorEnd = (await editorLines(page)).lines;
  if (Math.abs(editorEnd[0].y - lines[0].y) > 0.5 || editorEnd[0].text !== lines[0].text) throw new Error("the text editor is not at the top at the end");
  await until(AT.end);
  t.unmark("4");
  t.record("marks", { 1: round1(mark1), 2: round1(mark2), 3: round1(mark3), 4: round1(mark4) });
  t.record("rects", Object.fromEntries(Object.entries(top.drawings).map(([key, drawing]) => [key, round1(drawing.all)])));
}

/** Every file of a folder, as paths relative to it with forward slashes, sorted. */
const filesOf = (root, folder = root) =>
  readdirSync(folder, { withFileTypes: true })
    .flatMap((entry) => (entry.isDirectory() ? filesOf(root, join(folder, entry.name)) : [relative(root, join(folder, entry.name)).replaceAll("\\", "/")]))
    .sort();

/**
 * The workspace holds the stage files and nothing else, each byte for byte its stage copy; the three drawings are drawn
 * with their captions; one text editor beside Studio shows the three directive lines, every line of the three blocks
 * where the view the clip ends on reads it. A result that differs is a finding against the feature, never fixed here.
 */
export async function verify(t) {
  const problems = [];
  const files = filesOf(t.workspace);
  if (JSON.stringify(files) !== JSON.stringify(Object.keys(FILES).sort())) problems.push(`the workspace holds ${JSON.stringify(files)} instead of the stage files alone`);
  for (const [name, expected] of Object.entries(FILES)) {
    if (!readFileSync(join(t.workspace, name)).equals(Buffer.from(expected, "utf8"))) problems.push(`${name} on disk is not its stage copy`);
  }
  problems.push(...drawingProblems(await readDrawings(t)));
  const editors = await t.page.locator(".monaco-editor .view-lines").count();
  if (editors !== 1) problems.push(`${editors} text editors beside Studio, expected 1`);
  const { lines } = await editorLines(t.page);
  const shown = lines.map((line) => line.text.trimEnd());
  for (const line of DIRECTIVES) if (!shown.includes(line)) problems.push(`the text editor does not show ${JSON.stringify(line)}`);
  if (endView === null) problems.push("the run set no end view");
  else problems.push(...endViewProblems(endView, directiveLines(lines).blocks.map((line) => [`the line ${JSON.stringify(line.text.trimEnd())}`, line])));
  const dirty = await t.page.locator(".tabs-container .tab.dirty").count();
  if (dirty !== 0) problems.push(`${dirty} dirty tab(s) in the window`);
  if (problems.length > 0) throw new Error(problems.join("; "));
  return { unchanged: files, directives: DIRECTIVES };
}
