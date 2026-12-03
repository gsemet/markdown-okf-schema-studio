// Tests of the camera (remotion/src/camera.mjs): with no pan it is the kit's zoom formula from before pans, frame by
// frame; with a pan the held zoom moves to the second rectangle. Node built-ins only: no ffmpeg, no VS Code, no Remotion.
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { cameraAt } from "../remotion/src/camera.mjs";
import { parseClip } from "./storyboard.mjs";

/** Remotion's `Easing.inOut(Easing.cubic)`, clamped, as Clip.tsx gives it to the camera. */
const ramp = (frame, start, end) => {
  const k = Math.min(1, Math.max(0, (frame - start) / (end - start)));
  return k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
};

/** The zoom of Clip.tsx before pans, copied as it was: the reference a clip with no pan must keep, value for value. */
function zoomBeforePans(frame, { size: [cw, ch], width: W, height: H, fps, rate, zoom, holdTo }) {
  const k = W / cw;
  let scale = 1, ox = 0, oy = 0;
  if (zoom && holdTo !== undefined) {
    const target = Math.min(2, cw / zoom.w, (0.86 * ch) / zoom.h);
    const inStart = Math.round((zoom.t / rate) * fps);
    const outStart = Math.round(holdTo * fps);
    const zoomFrames = Math.round(0.6 * fps);
    const z = ramp(frame, inStart, inStart + zoomFrames) - ramp(frame, outStart, outStart + zoomFrames);
    scale = 1 + (target - 1) * z;
    const fx = Math.min(0, Math.max(W - W * target, W / 2 - (zoom.x + zoom.w / 2) * k * target));
    const fy = Math.min(0, Math.max(H - H * target, (H * 0.86) / 2 - (zoom.y + zoom.h / 2) * k * target));
    ox = fx * z;
    oy = fy * z;
  }
  return { scale, x: ox, y: oy };
}

const CLIPS = new URL("../../clips/", import.meta.url);
const shippedClips = readdirSync(CLIPS)
  .map((name) => ({ name, file: fileURLToPath(new URL(`${name}/clip.md`, CLIPS)) }))
  .filter(({ file }) => existsSync(file));

/** Zoom rectangles in a window of 1169x660: middle, each far corner (the offset is clamped), small (the 2x cap), whole. */
const RECTS = [
  { x: 250, y: 168, w: 668, h: 324 },
  { x: 0, y: 0, w: 668, h: 324 },
  { x: 501, y: 336, w: 668, h: 324 },
  { x: 100, y: 120, w: 200, h: 90 },
  { x: 0, y: 0, w: 1169, h: 660 },
];

test("with no pan, the camera of every shipped clip is the zoom formula from before pans at every frame", () => {
  assert.ok(shippedClips.length > 10, "the shipped clips are found");
  let zoomed = 0;
  for (const { name, file } of shippedClips) {
    const story = parseClip(file);
    if (story.pan || !story.zoom) continue;
    zoomed += 1;
    for (const rect of RECTS) {
      for (const rate of [0.9, 1, 1.2]) {
        const view = { size: [1169, 660], width: story.width, height: story.height, fps: story.fps, rate, zoom: { ...rect, t: Math.max(0, story.zoom.holdTo - 3) * rate }, holdTo: story.zoom.holdTo };
        for (let frame = 0; frame < Math.round(story.length * story.fps); frame++) {
          assert.deepStrictEqual(cameraAt(frame, view, ramp), zoomBeforePans(frame, view), `${name}, rate ${rate}, frame ${frame}`);
        }
      }
    }
  }
  assert.ok(zoomed > 5, "shipped clips with a zoom were compared");
});

test("a clip with no zoom keeps the whole window at 1x", () => {
  const view = { size: [1169, 660], width: 1280, height: 720, fps: 24, rate: 1 };
  assert.deepStrictEqual(cameraAt(100, view, ramp), { scale: 1, x: 0, y: 0 });
});

/** A clip of 9 s at 24 fps that zooms on the left at 1.7 s, pans to the right from 6.5 to 7.4 s and holds to its end. */
const PANNED = {
  size: [1169, 660],
  width: 1280,
  height: 720,
  fps: 24,
  rate: 1,
  zoom: { t: 1.7, x: 0, y: 192, w: 668, h: 324.3 },
  holdTo: 9,
  pan: { rect: { x: 501, y: 120, w: 668, h: 324.3 }, from: 6.5, to: 7.4 },
};
const { pan: _pan, ...HELD } = PANNED;
const at = (view, seconds) => cameraAt(Math.round(seconds * view.fps), view, ramp);
const close = (actual, expected, what) => assert.ok(Math.abs(actual - expected) < 1e-6, `${what}: ${actual}, expected ${expected}`);

test("before the pan starts the camera is the one of the same clip with no pan", () => {
  for (let frame = 0; frame <= 6.5 * 24; frame++) assert.deepStrictEqual(cameraAt(frame, PANNED, ramp), cameraAt(frame, HELD, ramp), `frame ${frame}`);
});

test("the pan moves the held zoom to the second rectangle, at the same scale, eased, and stays to the last frame", () => {
  const start = at(PANNED, 6.5);
  const end = at(PANNED, 7.5);
  // The scale 1.75: the first rectangle is at the left edge of the frame, the second at the right edge.
  close(start.scale, 1169 / 668, "scale");
  close(start.x, 0, "x at the first rectangle");
  close(end.x, 1280 - 1280 * start.scale, "x at the second rectangle, kept inside the frame");
  assert.ok(end.y > start.y, "the second rectangle is higher in the window");
  let previous = start;
  for (let frame = Math.round(6.5 * 24); frame < 9 * 24; frame++) {
    const now = cameraAt(frame, PANNED, ramp);
    assert.equal(now.scale, start.scale, `frame ${frame}: no zoom out and in again`);
    assert.ok(now.x <= previous.x && now.y >= previous.y, `frame ${frame}: the camera goes one way`);
    if (frame >= 7.4 * 24) assert.deepStrictEqual(now, end, `frame ${frame}: at rest on the second rectangle`);
    previous = now;
  }
  // Eased: the middle of the move is half way, the first tenth of it much less than a tenth.
  close(cameraAt(6.95 * 24, PANNED, ramp).x, end.x / 2, "middle of the pan");
  assert.ok(cameraAt(6.59 * 24, PANNED, ramp).x / end.x < 0.02, "slow start");
});

test("a zoom that goes out after a pan goes out from the second rectangle to the whole window", () => {
  const view = { ...PANNED, holdTo: 8 };
  assert.deepStrictEqual(at(view, 8), at(PANNED, 8));
  const out = at(view, 8.7);
  close(out.scale, 1, "scale");
  close(out.x, 0, "x");
  close(out.y, 0, "y");
});
