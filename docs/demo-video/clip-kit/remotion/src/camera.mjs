// The camera of a clip: the scale and the offset of the footage at one frame. Pure (no React, no Remotion): Clip.tsx
// gives it the eased ramp, `just clip-kit-test` checks it.

/** A zoom keeps its rectangle above the caption. */
export const CLEAR = 0.86;
export const MAX_ZOOM = 2;
/** How long the zoom takes to go in, and to go out. */
export const ZOOM_SECONDS = 0.6;

/** The offset that centres `rect` above the caption at `scale`, the footage kept over the whole frame. */
function centred(rect, scale, k, width, height) {
  return {
    x: Math.min(0, Math.max(width - width * scale, width / 2 - (rect.x + rect.w / 2) * k * scale)),
    y: Math.min(0, Math.max(height - height * scale, (height * CLEAR) / 2 - (rect.y + rect.h / 2) * k * scale)),
  };
}

/**
 * { scale, x, y } of the footage at `frame`. `view`: `size` ([width, height] of the filmed window), `width` and
 * `height` of the composition, `fps`, `rate` (filmed seconds per clip second), `zoom` (the take's zoom { t, x, y, w, h })
 * and `holdTo` (the storyboard's hold end, in seconds), both absent for a clip with no zoom, and `pan`
 * ({ rect, from, to }, absent for a clip with no pan): from `from` to `to` the held zoom's centre moves from the zoom
 * rectangle to `rect`, at the zoom's scale. `ramp(frame, start, end)` is 0 up to `start`, 1 from `end`, eased between.
 */
export function cameraAt(frame, view, ramp) {
  const { size: [cw, ch], width, height, fps, rate, zoom, holdTo, pan } = view;
  if (!zoom || holdTo === undefined) return { scale: 1, x: 0, y: 0 };
  const k = width / cw;
  const target = Math.min(MAX_ZOOM, cw / zoom.w, (CLEAR * ch) / zoom.h);
  const inStart = Math.round((zoom.t / rate) * fps);
  const outStart = Math.round(holdTo * fps);
  const zoomFrames = Math.round(ZOOM_SECONDS * fps);
  const z = ramp(frame, inStart, inStart + zoomFrames) - ramp(frame, outStart, outStart + zoomFrames);
  let at = centred(zoom, target, k, width, height);
  if (pan) {
    const p = ramp(frame, pan.from * fps, pan.to * fps);
    const end = centred(pan.rect, target, k, width, height);
    at = { x: at.x + (end.x - at.x) * p, y: at.y + (end.y - at.y) * p };
  }
  return { scale: 1 + (target - 1) * z, x: at.x * z, y: at.y * z };
}
