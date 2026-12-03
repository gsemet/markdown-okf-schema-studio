// The scenario of the clip: one Markdown document open twice, side by side, each half the width of the window: the
// built-in text editor on the left (its two directives, {drawio} and {excalidraw}, each naming a file), Studio on the
// right, in reading mode and in Cream, with the two drawings drawn from those files as saved. The whole window for a
// moment; a zoom of 2 onto the text editor, where mark 1 outlines the two directive blocks; the camera pans, at the same
// zoom, to Studio; the scenario writes the saved version of the draw.io file into the workspace (a step "Review" is added
// in the flow), as a save from draw.io would, Studio draws the file again, and mark 2 outlines the redrawn flow. The clip
// ends zoomed on it. The text of every caption is in clip.md; the times of the action are in AT below.
import { writeFileSync } from "node:fs";
import { join } from "node:path";

/** Clip-relative file to workspace-relative file. The saved version of the draw.io file (stage/changed/) is not here: run writes it. */
export const stage = {
  "stage/design-notes.md": "design-notes.md",
  "stage/diagrams": "diagrams",
};

/** Opened with the window as the built-in text editor (Studio has priority "option"); setup puts Studio on its right. */
export const open = ["design-notes.md"];

/**
 * No Studio setting (every Studio setting at its default, Cream is the default theme), no editor association. VS Code
 * settings of the throwaway profile only: the editor actions of the tab bar are hidden, so the logo the kit pins at the
 * top right of the frame sits over a bare tab bar; the text editor's vertical scrollbar is hidden, with the cursor mark
 * and the border of the overview ruler that are drawn in the same strip. The font stays at the kit's 14: at 16 the
 * sentence of the document wraps in half the window.
 */
export const settings = {
  "workbench.editor.editorActionsLocation": "hidden",
  "editor.scrollbar.vertical": "hidden",
  "editor.hideCursorInOverviewRuler": true,
  "editor.overviewRulerBorder": false,
};

/**
 * The times of the action, in seconds from the start of run. The take's clock, which the render follows, starts with
 * the first screencast frame, about LEAD s before run: `zoom`, `write`, `redrawLimit` and `end` are the clip's times
 * (0.3, 3.4, 4.6, 6.8 s) less LEAD. The marks and the pan are drawn at clip.md's times. `zoom` onto the text editor
 * (the kit takes 0.6 s); mark 1; the pan to Studio; the file written at `write`; the new flow must be drawn by
 * `redrawLimit`, else the take fails; mark 2 from `mark2Lead` after the redraw to `mark2End`; the zoom held to the end.
 */
const LEAD = 0.1;
export const AT = { zoom: 0.3 - LEAD, mark1: [1.0, 2.2], pan: [2.4, 3.2], write: 3.4 - LEAD, redrawLimit: 4.6 - LEAD, mark2Lead: 0.1, mark2End: 6.0, end: 6.8 - LEAD };

/** The clip's size (clip.md `Size`) and the kit's zoom rules (camera.mjs: CLEAR, MAX_ZOOM). */
const OUTPUT = { w: 1280, h: 720 };
const CLEAR = 0.86;
const MAX_ZOOM = 2;
/** The scale of the one zoom. */
const ZOOM_TARGET = 2;
/** The logo the kit draws at the top right (Clip.tsx: 56 px wide, 24 px from the edges, of a 1920 px wide frame). */
const LOGO = { x: OUTPUT.w - (80 * OUTPUT.w) / 1920, y: (24 * OUTPUT.w) / 1920, w: (56 * OUTPUT.w) / 1920, h: (56 * OUTPUT.w) / 1920 };
/** How far inside the visible part of the zoomed view a mark must lie, in CSS pixels (its border is drawn outside its rect). */
const VIEW_MARGIN = 4;

/** A reading mode clip with no paste: check.json holds no paste-options line and wants reading mode at the start. */
export const checks = { editMode: "off", paste: false };

/** The stage files, character for character (a test compares each with its file): the Markdown document. */
export const STAGE = [
  "# Design notes",
  "",
  "Each drawing is kept in its own file and drawn here from it.",
  "",
  "```{drawio} diagrams/flow.drawio",
  ":caption: The release flow, from a draw.io file",
  ":width: 100%",
  "```",
  "",
  "```{excalidraw} diagrams/flow.excalidraw",
  ":caption: A sketch, from an Excalidraw file",
  ":width: 60%",
  "```",
  "",
].join("\n");

/** stage/diagrams/flow.drawio: the flow the take starts with. */
export const DRAWIO = `<mxfile>
  <diagram id="flow" name="Flow">
    <mxGraphModel dx="800" dy="400" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="827" pageHeight="1169" math="0" shadow="0">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="notes" value="Notes" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d0ebff;strokeColor=#1971c2;strokeWidth=2;fontSize=16;fontColor=#1e1e1e;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="100" height="56" as="geometry"/>
        </mxCell>
        <mxCell id="draft" value="Draft" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d0ebff;strokeColor=#1971c2;strokeWidth=2;fontSize=16;fontColor=#1e1e1e;" vertex="1" parent="1">
          <mxGeometry x="190" y="40" width="100" height="56" as="geometry"/>
        </mxCell>
        <mxCell id="publish" value="Publish" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#b2f2bb;strokeColor=#2f9e44;strokeWidth=2;fontSize=16;fontColor=#1e1e1e;" vertex="1" parent="1">
          <mxGeometry x="490" y="40" width="100" height="56" as="geometry"/>
        </mxCell>
        <mxCell id="e1" style="endArrow=classic;html=1;strokeWidth=2;strokeColor=#495057;" edge="1" parent="1" source="notes" target="draft">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
        <mxCell id="e2" style="endArrow=classic;html=1;strokeWidth=2;strokeColor=#495057;" edge="1" parent="1" source="draft" target="publish">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
`;

/** stage/diagrams/flow.excalidraw: the hand-drawn sketch. */
export const EXCALIDRAW = `{
  "type": "excalidraw",
  "version": 2,
  "source": "https://excalidraw.com",
  "elements": [
    {
      "id": "idea",
      "type": "rectangle",
      "x": 10,
      "y": 30,
      "width": 150,
      "height": 90,
      "angle": 0,
      "strokeColor": "#1e1e1e",
      "backgroundColor": "#ffec99",
      "fillStyle": "solid",
      "strokeWidth": 2,
      "strokeStyle": "solid",
      "roughness": 2,
      "opacity": 100,
      "groupIds": [],
      "frameId": null,
      "roundness": { "type": 3 },
      "seed": 1101,
      "version": 1,
      "versionNonce": 2101,
      "isDeleted": false,
      "boundElements": [{ "id": "link", "type": "arrow" }],
      "updated": 1700000000000,
      "link": null,
      "locked": false
    },
    {
      "id": "idea-label",
      "type": "text",
      "x": 10,
      "y": 58,
      "width": 150,
      "height": 35,
      "angle": 0,
      "strokeColor": "#1e1e1e",
      "backgroundColor": "transparent",
      "fillStyle": "solid",
      "strokeWidth": 2,
      "strokeStyle": "solid",
      "roughness": 1,
      "opacity": 100,
      "groupIds": [],
      "frameId": null,
      "roundness": null,
      "seed": 1102,
      "version": 1,
      "versionNonce": 2102,
      "isDeleted": false,
      "boundElements": null,
      "updated": 1700000000000,
      "link": null,
      "locked": false,
      "text": "Sketch",
      "originalText": "Sketch",
      "fontSize": 28,
      "fontFamily": 5,
      "textAlign": "center",
      "verticalAlign": "top",
      "containerId": null,
      "lineHeight": 1.25,
      "autoResize": false
    },
    {
      "id": "link",
      "type": "arrow",
      "x": 168,
      "y": 75,
      "width": 94,
      "height": 0,
      "angle": 0,
      "strokeColor": "#1e1e1e",
      "backgroundColor": "transparent",
      "fillStyle": "solid",
      "strokeWidth": 2,
      "strokeStyle": "solid",
      "roughness": 1,
      "opacity": 100,
      "groupIds": [],
      "frameId": null,
      "roundness": { "type": 2 },
      "seed": 1103,
      "version": 1,
      "versionNonce": 2103,
      "isDeleted": false,
      "boundElements": null,
      "updated": 1700000000000,
      "link": null,
      "locked": false,
      "points": [[0, 0], [94, 0]],
      "lastCommittedPoint": null,
      "startBinding": { "elementId": "idea", "focus": 0, "gap": 8 },
      "endBinding": { "elementId": "share", "focus": 0, "gap": 8 },
      "startArrowhead": null,
      "endArrowhead": "arrow",
      "elbowed": false
    },
    {
      "id": "share",
      "type": "ellipse",
      "x": 270,
      "y": 20,
      "width": 160,
      "height": 110,
      "angle": 0,
      "strokeColor": "#1e1e1e",
      "backgroundColor": "#b2f2bb",
      "fillStyle": "solid",
      "strokeWidth": 2,
      "strokeStyle": "solid",
      "roughness": 2,
      "opacity": 100,
      "groupIds": [],
      "frameId": null,
      "roundness": { "type": 2 },
      "seed": 1104,
      "version": 1,
      "versionNonce": 2104,
      "isDeleted": false,
      "boundElements": [{ "id": "link", "type": "arrow" }],
      "updated": 1700000000000,
      "link": null,
      "locked": false
    },
    {
      "id": "share-label",
      "type": "text",
      "x": 270,
      "y": 58,
      "width": 160,
      "height": 35,
      "angle": 0,
      "strokeColor": "#1e1e1e",
      "backgroundColor": "transparent",
      "fillStyle": "solid",
      "strokeWidth": 2,
      "strokeStyle": "solid",
      "roughness": 1,
      "opacity": 100,
      "groupIds": [],
      "frameId": null,
      "roundness": null,
      "seed": 1105,
      "version": 1,
      "versionNonce": 2105,
      "isDeleted": false,
      "boundElements": null,
      "updated": 1700000000000,
      "link": null,
      "locked": false,
      "text": "Share",
      "originalText": "Share",
      "fontSize": 28,
      "fontFamily": 5,
      "textAlign": "center",
      "verticalAlign": "top",
      "containerId": null,
      "lineHeight": 1.25,
      "autoResize": false
    },
    {
      "id": "note",
      "type": "text",
      "x": 100,
      "y": 150,
      "width": 240,
      "height": 25,
      "angle": 0,
      "strokeColor": "#495057",
      "backgroundColor": "transparent",
      "fillStyle": "solid",
      "strokeWidth": 2,
      "strokeStyle": "solid",
      "roughness": 1,
      "opacity": 100,
      "groupIds": [],
      "frameId": null,
      "roundness": null,
      "seed": 1106,
      "version": 1,
      "versionNonce": 2106,
      "isDeleted": false,
      "boundElements": null,
      "updated": 1700000000000,
      "link": null,
      "locked": false,
      "text": "drawn by hand",
      "originalText": "drawn by hand",
      "fontSize": 20,
      "fontFamily": 5,
      "textAlign": "center",
      "verticalAlign": "top",
      "containerId": null,
      "lineHeight": 1.25,
      "autoResize": false
    }
  ],
  "appState": {
    "gridSize": null,
    "viewBackgroundColor": "#ffffff"
  },
  "files": {}
}
`;

/** stage/changed/flow.drawio: the draw.io file as saved again, with one more step, Review, between Draft and Publish. */
export const CHANGED = `<mxfile>
  <diagram id="flow" name="Flow">
    <mxGraphModel dx="800" dy="400" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="827" pageHeight="1169" math="0" shadow="0">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="notes" value="Notes" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d0ebff;strokeColor=#1971c2;strokeWidth=2;fontSize=16;fontColor=#1e1e1e;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="100" height="56" as="geometry"/>
        </mxCell>
        <mxCell id="draft" value="Draft" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d0ebff;strokeColor=#1971c2;strokeWidth=2;fontSize=16;fontColor=#1e1e1e;" vertex="1" parent="1">
          <mxGeometry x="190" y="40" width="100" height="56" as="geometry"/>
        </mxCell>
        <mxCell id="review" value="Review" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#e5dbff;strokeColor=#7048e8;strokeWidth=3;fontSize=16;fontStyle=1;fontColor=#1e1e1e;" vertex="1" parent="1">
          <mxGeometry x="340" y="40" width="100" height="56" as="geometry"/>
        </mxCell>
        <mxCell id="publish" value="Publish" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#b2f2bb;strokeColor=#2f9e44;strokeWidth=2;fontSize=16;fontColor=#1e1e1e;" vertex="1" parent="1">
          <mxGeometry x="490" y="40" width="100" height="56" as="geometry"/>
        </mxCell>
        <mxCell id="e1" style="endArrow=classic;html=1;strokeWidth=2;strokeColor=#495057;" edge="1" parent="1" source="notes" target="draft">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
        <mxCell id="e2" style="endArrow=classic;html=1;strokeWidth=2;strokeColor=#495057;" edge="1" parent="1" source="draft" target="review">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
        <mxCell id="e3" style="endArrow=classic;html=1;strokeWidth=2;strokeColor=#495057;" edge="1" parent="1" source="review" target="publish">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
`;

const DRAWIO_REQUEST = "diagrams/flow.drawio";
const EXCALIDRAW_REQUEST = "diagrams/flow.excalidraw";
const EDIT_TOGGLE = "[data-sphinx-preview-edit-toggle]";
const CONTENT = "#sphinx-myst-preview-content";
/** The most the two editor groups may differ from half the editor area's width, in pixels. */
const HALF_TOLERANCE = 4;

const norm = (text) => text.replaceAll(" ", " ").replace(/\s+/gu, " ").trim();
const air = (r, x = 8, y = 6) => ({ x: r.x - x, y: r.y - y, w: r.w + 2 * x, h: r.h + 2 * y });
const union = (rects) => {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return { x, y, w: Math.max(...rects.map((r) => r.x + r.w)) - x, h: Math.max(...rects.map((r) => r.y + r.h)) - y };
};
const inside = (inner, outer) => inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5 && inner.x + inner.w <= outer.x + outer.w + 0.5 && inner.y + inner.h <= outer.y + outer.h + 0.5;
const rectText = (r) => `{x ${r.x.toFixed(1)}, y ${r.y.toFixed(1)}, w ${r.w.toFixed(1)}, h ${r.h.toFixed(1)}}`;
const mid = ([from, to]) => Math.round(((from + to) / 2) * 100) / 100;
const round2 = (value) => Math.round(value * 100) / 100;

/**
 * The camera as the kit draws it (camera.mjs), for a window of cw x ch CSS pixels and a zoom or pan rectangle: the
 * scale, the whole part of the window on screen (CSS pixels), the part of it above the caption band (the bottom 14%),
 * and the part the logo covers.
 */
function zoomView(zoom, cw, ch) {
  const k = OUTPUT.w / cw;
  const scale = Math.min(MAX_ZOOM, cw / zoom.w, (CLEAR * ch) / zoom.h);
  const fx = Math.min(0, Math.max(OUTPUT.w - OUTPUT.w * scale, OUTPUT.w / 2 - (zoom.x + zoom.w / 2) * k * scale));
  const fy = Math.min(0, Math.max(OUTPUT.h - OUTPUT.h * scale, (OUTPUT.h * CLEAR) / 2 - (zoom.y + zoom.h / 2) * k * scale));
  const unit = k * scale;
  const x = -fx / unit, y = -fy / unit;
  return {
    scale,
    screen: { x, y, w: OUTPUT.w / unit, h: OUTPUT.h / unit },
    visible: { x, y, w: OUTPUT.w / unit, h: (OUTPUT.h * CLEAR) / unit },
    logo: { x: x + LOGO.x / unit, y: y + LOGO.y / unit, w: LOGO.w / unit, h: LOGO.h / unit },
  };
}

/** The rectangle of scale ZOOM_TARGET whose view starts at `x` across and at `top` down (kept inside the window). */
function rectAt(x, top, cw, ch) {
  const rect = { x, y: top, w: cw / ZOOM_TARGET, h: (CLEAR * ch) / ZOOM_TARGET };
  const clamp = (value, max) => Math.min(Math.max(value, 0), max);
  rect.x = clamp(x, cw - rect.w);
  rect.y = clamp(top + (top - zoomView(rect, cw, ch).visible.y), ch - rect.h);
  return rect;
}

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const round1 = (r) => Object.fromEntries(Object.entries(r).map(([key, value]) => [key, Math.round(value * 10) / 10]));

/** Why a named rectangle does not read in a view: not wholly above the caption band, or under the logo. */
function viewProblems(view, named) {
  const safe = { x: view.visible.x + VIEW_MARGIN, y: view.visible.y, w: view.visible.w - 2 * VIEW_MARGIN, h: view.visible.h - VIEW_MARGIN };
  return named.flatMap(([name, rect]) => [
    ...(inside(rect, safe) ? [] : [`${name} is not wholly in the visible part of the view: ${rectText(rect)}, visible ${rectText(view.visible)}`]),
    ...(overlaps(rect, view.logo) ? [`${name} is under the logo: ${rectText(rect)}, logo ${rectText(view.logo)}`] : []),
  ]);
}

/**
 * The text editor is the leftmost of the editors that show lines (the workbench page itself, not the Studio webview).
 * Page coordinates, non-breaking spaces turned into spaces.
 */
const TEXT_EDITOR = `
  const editors = [...document.querySelectorAll(".monaco-editor")].filter((e) => e.querySelector(".view-lines"));
  const editor = editors.sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)[0];
  const viewLines = editor ? [...editor.querySelectorAll(".view-lines .view-line")].sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y) : [];
`;

/** The viewport of the text editor and the texts and rectangles of its non-empty lines, top to bottom. */
async function editorLines(page) {
  return page.evaluate(`(() => {
    ${TEXT_EDITOR}
    const guard = editor ? editor.querySelector(".overflow-guard")?.getBoundingClientRect() : undefined;
    const lines = viewLines.filter((line) => line.textContent?.trim()).map((line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      const rect = range.getBoundingClientRect();
      return { text: line.textContent.replaceAll("\\u00a0", " "), x: rect.x, y: rect.y, w: rect.width, h: rect.height };
    });
    return { viewport: guard ? { x: guard.x, y: guard.y, w: guard.width, h: guard.height } : null, lines };
  })()`);
}

/** The editor groups' widths and the editor area's: { area, groups: [{ x, w }] }, groups left to right. */
async function groupWidths(page) {
  return page.evaluate(() => {
    const groups = [...document.querySelectorAll(".editor-group-container")]
      .map((group) => group.getBoundingClientRect())
      .sort((a, b) => a.x - b.x)
      .map((rect) => ({ x: Math.round(rect.x * 10) / 10, w: Math.round(rect.width * 10) / 10 }));
    const area = document.querySelector(".part.editor")?.getBoundingClientRect();
    return { area: area ? Math.round(area.width * 10) / 10 : 0, groups };
  });
}

const evenProblem = (widths) => {
  if (widths.groups.length !== 2) return `${widths.groups.length} editor groups, expected 2`;
  const off = widths.groups.map((group) => Math.abs(group.w - widths.area / 2));
  return off.every((value) => value <= HALF_TOLERANCE) ? null : `the groups are ${widths.groups.map((group) => group.w).join(" and ")} px wide in an editor area of ${widths.area} px`;
};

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

/** Runs a command of the Command Palette by the text of its row; waits for the palette to close. */
async function paletteCommand(t, typed, rowText) {
  const quick = t.page.locator(".quick-input-widget");
  const row = quick.locator(".quick-input-list .monaco-list-row", { hasText: rowText });
  await step(t, `Command Palette (${rowText})`, () => t.page.keyboard.press("F1"), async () => (await quick.isVisible()) && (await quick.locator(".quick-input-list .monaco-list-row").count()) > 0);
  await t.page.keyboard.type(typed, { delay: 30 });
  await step(t, `${rowText} (command)`, () => t.sleep(500), async () => (await row.count()) > 0);
  await row.first().click();
  return quick;
}

/** The two drawings' state in a fresh preview frame (the webview reloads while the layout changes), or null. */
async function readDrawings(t) {
  try {
    const frame = await t.frameOf();
    return await frame.evaluate(() => {
      const sig = (image) => {
        const text = image?.getAttribute("src") ?? "";
        let hash = 5381;
        for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
        return `${text.length}:${hash}`;
      };
      const one = (kind) => {
        const diagram = document.querySelector(`.myst-diagram[data-diagram-kind="${kind}"]`);
        if (!diagram) return null;
        const image = diagram.querySelector("img.myst-diagram-image");
        return {
          state: diagram.getAttribute("data-render-state"),
          file: diagram.getAttribute("data-diagram-file"),
          loaded: image !== null && image.complete && image.naturalWidth > 0,
          sig: image ? sig(image) : "",
        };
      };
      return { drawio: one("drawio"), excalidraw: one("excalidraw") };
    });
  } catch {
    return null;
  }
}

const drawn = (found) =>
  found !== null && found.drawio?.state === "rendered" && found.drawio.loaded && found.drawio.file === DRAWIO_REQUEST
  && found.excalidraw?.state === "rendered" && found.excalidraw.loaded && found.excalidraw.file === EXCALIDRAW_REQUEST;

/**
 * The boxes of the two drawings in page coordinates: for each of draw.io and Excalidraw, its picture and the text of
 * its caption; plus the first block of the page (its heading).
 */
async function drawingRects(t) {
  const frame = await t.frameOf();
  const offset = await (await frame.frameElement()).boundingBox();
  const found = await frame.evaluate((content) => {
    const rectOf = (r) => ({ x: r.left, y: r.top, w: r.width, h: r.height });
    const one = (kind) => {
      const diagram = document.querySelector(`.myst-diagram[data-diagram-kind="${kind}"]`);
      const image = diagram?.querySelector("img.myst-diagram-image");
      const caption = diagram?.closest("figure")?.querySelector("figcaption");
      let text = null;
      if (caption) {
        const range = document.createRange();
        range.selectNodeContents(caption);
        text = rectOf(range.getBoundingClientRect());
      }
      return image ? { image: rectOf(image.getBoundingClientRect()), caption: text } : null;
    };
    const first = document.querySelector(`${content} > :first-child`);
    const paragraph = document.querySelector(`${content} p`);
    const toolbar = document.querySelector("[data-sphinx-preview-toolbar]");
    return {
      drawio: one("drawio"), excalidraw: one("excalidraw"), heading: first ? rectOf(first.getBoundingClientRect()) : null,
      sentence: paragraph ? rectOf(paragraph.getBoundingClientRect()) : null,
      toolbar: toolbar ? rectOf(toolbar.getBoundingClientRect()) : null,
    };
  }, CONTENT);
  const move = (r) => (r === null ? null : { x: r.x + offset.x, y: r.y + offset.y, w: r.w, h: r.h });
  const place = (drawing) => (drawing === null ? null : { image: move(drawing.image), caption: move(drawing.caption) });
  const result = { drawio: place(found.drawio), excalidraw: place(found.excalidraw), heading: move(found.heading), sentence: move(found.sentence), toolbar: move(found.toolbar) };
  if (!result.drawio || !result.excalidraw || !result.heading || !result.sentence) throw new Error(`the page lacks a drawing or its heading: ${JSON.stringify(found)}`);
  return result;
}

/**
 * Polls the preview after the write until the draw.io drawing is rendered with a new picture, for at most 5 s. Returns
 * { after (the drawings then, null when the new picture never came), redrawMs, redrawnAt }, both times taken when the poll
 * saw it, not when the caller awaits the result: it runs beside the timeline.
 */
async function waitForRedraw(t, oldSig, writtenAt, seconds) {
  const deadline = writtenAt + 5000;
  let after = null;
  for (;;) {
    const found = await readDrawings(t);
    if (found?.drawio?.state === "rendered" && found.drawio.loaded && found.drawio.sig !== oldSig) {
      after = found;
      break;
    }
    if (Date.now() > deadline) break;
    await t.sleep(40);
  }
  return { after, redrawMs: Date.now() - writtenAt, redrawnAt: seconds() };
}

/** The pieces a mark or a pad is made of, for one drawing. */
const partsOf = (drawing) => [drawing.image, ...(drawing.caption ? [drawing.caption] : [])];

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

/** Studio's page scrollbar for the take: the thumb and the arrows transparent, the track the page's colour, as before. */
const HIDDEN_SCROLLBAR = "transparent var(--studio-editor-background, Canvas)";

/**
 * Every element of the preview frame that shows a vertical scrollbar: its tag, the width of its gutter, its client width
 * and the computed scrollbar color. With `paint`, that color is first set on each of them (CSSOM, so the page's CSP
 * does not block it): paint only, the gutter keeps its width and nothing reflows.
 */
async function scrollbars(frame, paint = null) {
  return frame.evaluate((color) => {
    const root = document.scrollingElement;
    const gutter = (element) => {
      if (element === root) return innerWidth - root.clientWidth;
      const style = getComputedStyle(element);
      if (!/auto|scroll/u.test(style.overflowY)) return 0;
      return element.offsetWidth - element.clientWidth - Number.parseFloat(style.borderLeftWidth) - Number.parseFloat(style.borderRightWidth);
    };
    return [...new Set([root, ...document.querySelectorAll("*")])].filter((element) => gutter(element) >= 1).map((element) => {
      if (color !== null) element.style.scrollbarColor = color;
      return { tag: element.tagName.toLowerCase(), gutter: gutter(element), clientWidth: element.clientWidth, color: getComputedStyle(element).scrollbarColor };
    });
  }, paint);
}

/** Why the scrollbars of `found` still paint a thumb, or null: there is one at least, each with a transparent thumb. */
const thumbProblem = (found) => {
  if (found.length === 0) return "the preview shows no scrollbar to hide";
  return found.every((bar) => bar.color.startsWith("rgba(0, 0, 0, 0) ")) ? null : `a scrollbar thumb of the preview is not transparent: ${JSON.stringify(found)}`;
};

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
 * Off camera: the document in the text editor on the left (Split Editor Right, then the right group reopened with
 * Studio), the two groups even, Studio in reading mode and in Cream, both drawings drawn, the page and the text at the
 * top, the pointer parked off the content.
 */
export async function setup(t) {
  const { page } = t;
  const editorCount = () => page.locator(".monaco-editor .view-lines").count();

  // 1. The document is open in the text editor: split it to the right, work in the right group.
  await page.locator(".monaco-editor").first().click();
  await page.keyboard.press("ControlOrMeta+Home");
  await step(t, "Split Editor Right", () => page.keyboard.press("ControlOrMeta+Backslash"), async () => (await editorCount()) >= 2);
  const activeGroup = () =>
    page.evaluate(() => {
      const groups = [...document.querySelectorAll(".editor-group-container")].sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x);
      return groups.findIndex((group) => group.classList.contains("active"));
    });
  await step(t, "Focus the right group", () => page.keyboard.press("ControlOrMeta+2"), async () => (await activeGroup()) === 1);
  await t.sleep(400);

  // 2. The right group reopened with Studio ("Reopen Editor With..." then the editor's name).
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
  const { lines: first } = await editorLines(page);
  if (first.length === 0) throw new Error("layout: the text editor shows no line");
  const rightmost = await page.evaluate(() => {
    const groups = [...document.querySelectorAll(".editor-group-container")].sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x);
    return groups.map((group) => ({ text: group.querySelectorAll(".monaco-editor .view-lines").length, tabs: group.querySelectorAll(".tab").length }));
  });
  if (rightmost.length !== 2 || rightmost[0].text !== 1 || rightmost[1].text !== 0) {
    throw new Error(`layout: the text editor must be in the left group and Studio in the right one: ${JSON.stringify(rightmost)}`);
  }

  // 3. The two groups each half the editor area, within a few pixels. "View: Reset Editor Group Sizes" runs once even
  // when they are already even, and the widths are measured again.
  const before = await groupWidths(page);
  t.record("groupWidthsBefore", before);
  await paletteCommand(t, "Reset Editor Group Sizes", "Reset Editor Group Sizes");
  await step(t, "Reset Editor Group Sizes (palette closed)", () => t.sleep(500), async () => !(await page.locator(".quick-input-widget").isVisible()));
  await t.sleep(800);
  const after = await groupWidths(page);
  t.record("groupWidthsAfter", after);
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
  if (state.theme !== "cream") throw new Error(`the page is not in the Cream theme (data-sphinx-preview-theme-mode is ${state.theme})`);

  // 5. Both drawings drawn, as saved: rendered, with a decoded picture, naming their files.
  const limit = Date.now() + 30000;
  let found = await readDrawings(t);
  while (!drawn(found) && Date.now() < limit) {
    await t.sleep(250);
    found = await readDrawings(t);
  }
  if (!drawn(found)) throw new Error(`the two drawings are not both drawn after 30 s: ${JSON.stringify(found)}`);

  // 6. The text editor at the top with every line of the document in view; the page at the top; no dirty tab.
  await toTop(await t.frameOf());
  await t.sleep(500);
  const { viewport, lines } = await editorLines(page);
  if (!viewport) throw new Error("the text editor has no viewport");
  const shown = norm(lines.map((line) => line.text).join(" "));
  if (shown !== norm(STAGE)) throw new Error(`the text editor does not show the whole document: it shows ${JSON.stringify(shown)}`);
  const clipped = lines.filter((line) => line.y < viewport.y - 0.5 || line.y + line.h > viewport.y + viewport.h + 0.5);
  if (clipped.length > 0) throw new Error(`the text editor is scrolled or too short: ${clipped.length} lines are out of its viewport ${rectText(viewport)}`);
  if (lines[0].text.trim() !== "# Design notes") throw new Error(`the text editor does not start at the top: its first line is ${JSON.stringify(lines[0].text)}`);
  const dirty = await page.locator(".tabs-container .tab.dirty").count();
  if (dirty !== 0) throw new Error(`${dirty} dirty tab(s) in the window`);
  const expected = STAGE.split("\n").filter((line) => line.trim() !== "").map((line) => line.trim());
  const rows = lines.map((line) => line.text.trim());
  t.record("editorLines", lines.map((line) => ({ text: line.text, ...round1({ x: line.x, y: line.y, w: line.w, h: line.h }) })));
  t.record("editorViewport", round1(viewport));
  if (JSON.stringify(rows) !== JSON.stringify(expected)) throw new Error(`the text editor wraps a line: it shows ${JSON.stringify(rows)}`);

  // 7. Studio's page scrollbar painted transparent, in this throwaway window only: no layout change.
  const preview = await t.frameOf();
  const shownBars = await scrollbars(preview);
  const hiddenBars = await scrollbars(preview, HIDDEN_SCROLLBAR);
  t.record("scrollbarsBefore", shownBars);
  t.record("scrollbarsHidden", hiddenBars);
  const painted = thumbProblem(hiddenBars);
  if (painted) throw new Error(painted);
  const sizes = (bars) => JSON.stringify(bars.map(({ tag, gutter, clientWidth }) => [tag, gutter, clientWidth]));
  if (sizes(hiddenBars) !== sizes(shownBars)) throw new Error(`hiding the scrollbar changed the layout: ${sizes(shownBars)} before, ${sizes(hiddenBars)} after`);

  // 8. The pointer parked off the window, 40 px past its right edge at mid height: frame 0 shows no hover, and the kit, which
  // draws its own pointer at the logged position and clips it at the frame, draws none in the frame (the real pointer is not
  // in the screencast).
  const [windowWidth, windowHeight] = await page.evaluate(() => [innerWidth, innerHeight]);
  await t.moveTo(windowWidth + 40, windowHeight / 2, 0.1);
  await t.sleep(800);
  t.record("setupDrawings", found);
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

  // The text editor: line 1 and the tab bar out of the zoomed view, which starts at the top of the blank line under the
  // heading, so that its line number is whole; lines 3 to 13 whole in it.
  const { lines } = await editorLines(page);
  const [heading, ...rest] = lines;
  const drawioLine = lines.find((line) => line.text.trim().startsWith("```{drawio}"));
  const excalidrawLine = lines.find((line) => line.text.trim().startsWith("```{excalidraw}"));
  if (!drawioLine || !excalidrawLine) throw new Error(`the text editor shows no directive line: ${JSON.stringify(lines.map((line) => line.text))}`);
  const closingFence = lines.find((line) => line.y > excalidrawLine.y && line.text.trim() === "```");
  if (!closingFence) throw new Error("the text editor shows no closing fence after the {excalidraw} line");
  const directiveBlocks = lines.filter((line) => line.y >= drawioLine.y - 0.5 && line.y <= closingFence.y + 0.5);
  const mark1 = air(union(directiveBlocks), 8, 5);
  t.record("mark1Lines", directiveBlocks.map((line) => line.text));
  const tabsBottom = await page.evaluate(() => Math.max(...[...document.querySelectorAll(".editor-group-container .title")].map((title) => title.getBoundingClientRect().bottom)));
  const editorTop = heading.y + heading.h + 0.5;
  const zoomRect = rectAt(0, editorTop, cw, ch);
  const view = zoomView(zoomRect, cw, ch);
  t.record("zoom", { rect: round1(zoomRect), scale: round2(view.scale), window: { w: round2(cw), h: round2(ch) }, screen: round1(view.screen), visible: round1(view.visible), logo: round1(view.logo), tabsBottom: round2(tabsBottom), headingBottom: round2(heading.y + heading.h), firstShownLineTop: round2(rest[0].y), lastLineBottom: round2(lines.at(-1).y + lines.at(-1).h) });
  if (Math.abs(view.scale - ZOOM_TARGET) > 0.001) throw new Error(`the zoom scale is ${view.scale.toFixed(3)}, not ${ZOOM_TARGET}`);
  if (tabsBottom > view.screen.y || heading.y + heading.h > view.screen.y) throw new Error(`line 1 or the tab bar is cut by the zoomed view: tab bar to ${tabsBottom}, line 1 to ${heading.y + heading.h}, view from ${view.screen.y}`);
  const unread = viewProblems(view, [...rest.map((line) => [`the line ${JSON.stringify(line.text)}`, line]), ["mark 1", mark1]]);
  if (unread.length > 0) throw new Error(unread.join("; "));

  await until(AT.zoom);
  t.zoom("directives", zoomRect);
  t.record("zoomAt", seconds());

  // Studio, measured while the zoom goes in: the view starts between the sentence and the flow, and holds the two
  // drawings with their captions.
  const before = await readDrawings(t);
  if (!drawn(before)) throw new Error(`the two drawings are not both drawn at the start: ${JSON.stringify(before)}`);
  t.record("drawioBefore", before.drawio.sig);
  t.record("excalidrawBefore", before.excalidraw.sig);
  const rects = await drawingRects(t);
  const sentenceBottom = rects.sentence.y + rects.sentence.h;
  const studioTop = (sentenceBottom + air(rects.drawio.image, 10, 8).y) / 2;
  const panRect = rectAt(cw, studioTop, cw, ch);
  const studio = zoomView(panRect, cw, ch);
  const named = [["the flow", rects.drawio], ["the sketch", rects.excalidraw]].flatMap(([name, drawing]) => partsOf(drawing).map((rect, i) => [`${name}${i ? "'s caption" : ""}`, rect]));
  t.record("pan", { rect: round1(panRect), screen: round1(studio.screen), visible: round1(studio.visible), logo: round1(studio.logo), sentenceBottom: round2(sentenceBottom), toolbar: rects.toolbar ? round1(rects.toolbar) : null, drawings: Object.fromEntries(named.map(([name, rect]) => [name, round1(rect)])) });
  if (sentenceBottom > studio.screen.y) throw new Error(`the sentence is cut by the Studio view: it ends at ${sentenceBottom}, the view starts at ${studio.screen.y}`);
  if (rects.toolbar && rects.toolbar.y + rects.toolbar.h > studio.screen.y) throw new Error(`the toolbar of the preview reaches into the Studio view: ${rectText(rects.toolbar)}`);
  const unseen = viewProblems(studio, [...named, ["mark 2 (as predicted)", air(rects.drawio.image, 10, 8)]]);
  if (unseen.length > 0) throw new Error(unseen.join("; "));
  if (!inside(mark1, windowRect)) throw new Error(`mark 1 is outside the window: ${rectText(mark1)}`);

  await until(AT.mark1[0]);
  t.mark("1", mark1);
  t.record("mark1At", seconds());
  await until(mid(AT.mark1));
  t.keyFrame("directives");
  await until(AT.mark1[1]);
  t.unmark("1");

  await until(AT.pan[0]);
  t.pan("studio", panRect);
  t.record("panAt", seconds());
  await until(mid(AT.pan));
  t.keyFrame("panning");

  // The file is saved again: the saved version of flow.drawio replaces the file, as a save from draw.io would.
  await until(AT.write);
  const writtenAt = Date.now();
  writeFileSync(join(t.workspace, "diagrams", "flow.drawio"), CHANGED);
  t.record("writtenAt", round2((writtenAt - start) / 1000));
  const { after, redrawMs, redrawnAt } = await waitForRedraw(t, before.drawio.sig, writtenAt, seconds);
  t.record("redrawMs", redrawMs);
  if (!after) {
    throw new Error(`the draw.io drawing was not drawn again within 5 s of the write (a finding against the feature): ${JSON.stringify(await readDrawings(t))}`);
  }
  t.record("redrawnAt", redrawnAt);
  if (redrawnAt > AT.redrawLimit) {
    throw new Error(`the draw.io drawing was drawn again ${redrawMs} ms after the write, at ${redrawnAt} s: after ${AT.redrawLimit} s, so the take is refused (a finding against the feature)`);
  }
  t.record("drawioAfter", after.drawio.sig);
  t.record("excalidrawAfter", after.excalidraw?.sig ?? "");

  // Mark 2: the redrawn flow, measured as soon as it is drawn.
  const redrawn = await drawingRects(t);
  const mark2 = air(redrawn.drawio.image, 10, 8);
  const hidden = viewProblems(studio, [["mark 2", mark2], ...partsOf(redrawn.excalidraw).map((rect) => ["the sketch after the redraw", rect])]);
  if (hidden.length > 0) throw new Error(hidden.join("; "));
  await until(redrawnAt + AT.mark2Lead);
  t.mark("2", mark2);
  t.record("mark2At", seconds());
  await until(5.1);
  t.keyFrame("redrawn");
  // The layout is final: the flow is where mark 2 outlines it.
  const settled = air((await drawingRects(t)).drawio.image, 10, 8);
  const drift = Math.max(...["x", "y", "w", "h"].map((key) => Math.abs(settled[key] - mark2[key])));
  t.record("mark2Drift", round2(drift));
  if (drift > 2) throw new Error(`the flow moved after mark 2 was placed (${round2(drift)} px): mark ${rectText(mark2)}, flow now ${rectText(settled)}`);
  await until(AT.mark2End);
  t.unmark("2");
  await until(AT.end);
  t.record("marks", { 1: round1(mark1), 2: round1(mark2) });
}

/**
 * On disk, the document is its stage file and flow.excalidraw is its stage file, byte for byte; flow.drawio is the saved
 * version. Both drawings are drawn at the end, the draw.io one with a new picture and the Excalidraw one unchanged.
 * A result that differs is a finding against the feature, never fixed here.
 */
export async function verify(t) {
  const problems = [];
  for (const [name, expected] of [["design-notes.md", STAGE], ["diagrams/flow.excalidraw", EXCALIDRAW], ["diagrams/flow.drawio", CHANGED]]) {
    if (t.workspaceFile(name) !== expected) problems.push(`${name} on disk is not what it should be`);
  }
  if (t.workspaceFile("diagrams/flow.drawio") === DRAWIO) problems.push("diagrams/flow.drawio on disk is still the stage version");
  let found = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    found = await readDrawings(t);
    if (drawn(found)) break;
    await t.sleep(250);
  }
  if (!drawn(found)) problems.push(`the two drawings are not both drawn at the end: ${JSON.stringify(found)}`);
  else {
    const { drawioBefore, excalidrawBefore } = t.notes;
    if (found.drawio.sig === drawioBefore) problems.push("the draw.io drawing has the picture it had before the file was saved again");
    if (found.excalidraw.sig !== excalidrawBefore) problems.push("the Excalidraw drawing changed although its file did not");
  }
  if (typeof t.notes.redrawMs !== "number") problems.push("the take recorded no redraw time");
  const painted = thumbProblem(await scrollbars(await t.frameOf()));
  if (painted) problems.push(`at the end, ${painted}`);
  const dirty = await t.page.locator(".tabs-container .tab.dirty").count();
  if (dirty !== 0) problems.push(`${dirty} dirty tab(s) in the window`);
  if (problems.length > 0) throw new Error(problems.join("; "));
  return { redrawMs: t.notes.redrawMs, unchanged: ["design-notes.md", "diagrams/flow.excalidraw"], changed: ["diagrams/flow.drawio"] };
}
