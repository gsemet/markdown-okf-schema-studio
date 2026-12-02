/**
 * A reader of the PNG files a browser screenshot writes (8-bit RGB or RGBA, not interlaced), for the
 * tests that look at colours: the project has no image library and adds none.
 */
import * as zlib from "node:zlib";

export interface Pixels {
  readonly width: number;
  readonly height: number;
  /** The RGBA bytes, row by row. */
  readonly data: Uint8Array;
}

export interface Colour { readonly red: number; readonly green: number; readonly blue: number }

/** The pixels of a screenshot. */
export function readPng(png: Buffer): Pixels {
  if (png.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw new Error("not a PNG file"); // pragma: allowlist secret (the eight-byte PNG file signature, not a secret)
  let width = 0;
  let height = 0;
  let channels = 0;
  const parts: Buffer[] = [];
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("latin1", offset + 4, offset + 8);
    const body = png.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const [depth, colourType, , , interlace] = [body[8]!, body[9]!, body[10]!, body[11]!, body[12]!];
      if (depth !== 8 || (colourType !== 2 && colourType !== 6) || interlace !== 0) throw new Error(`unsupported PNG (depth ${depth}, colour type ${colourType}, interlace ${interlace})`);
      channels = colourType === 6 ? 4 : 3;
    } else if (type === "IDAT") parts.push(body);
    offset += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const lines = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]!;
    for (let x = 0; x < stride; x += 1) {
      const value = raw[y * (stride + 1) + 1 + x]!;
      const left = x >= channels ? lines[y * stride + x - channels]! : 0;
      const up = y > 0 ? lines[(y - 1) * stride + x]! : 0;
      const upLeft = y > 0 && x >= channels ? lines[(y - 1) * stride + x - channels]! : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const [distanceLeft, distanceUp, distanceUpLeft] = [Math.abs(estimate - left), Math.abs(estimate - up), Math.abs(estimate - upLeft)];
        predicted = distanceLeft <= distanceUp && distanceLeft <= distanceUpLeft ? left : distanceUp <= distanceUpLeft ? up : upLeft;
      }
      lines[y * stride + x] = (value + predicted) & 255;
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    data[index * 4] = lines[index * channels]!;
    data[index * 4 + 1] = lines[index * channels + 1]!;
    data[index * 4 + 2] = lines[index * channels + 2]!;
    data[index * 4 + 3] = channels === 4 ? lines[index * channels + 3]! : 255;
  }
  return { width, height, data };
}

export const colourAt = (pixels: Pixels, x: number, y: number): Colour => {
  const index = (y * pixels.width + x) * 4;
  return { red: pixels.data[index]!, green: pixels.data[index + 1]!, blue: pixels.data[index + 2]! };
};

/** The relative luminance of an sRGB colour, 0 (black) to 1 (white). */
export function luminance({ red, green, blue }: Colour): number {
  const [r, g, b] = [red, green, blue].map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export const sameColour = (a: Colour, b: Colour, tolerance = 6): boolean =>
  Math.abs(a.red - b.red) <= tolerance && Math.abs(a.green - b.green) <= tolerance && Math.abs(a.blue - b.blue) <= tolerance;

export interface Box { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

/** The smallest box around the pixels that differ from `background`; undefined if none does. */
export function inkBox(pixels: Pixels, background: Colour, tolerance = 24): Box | undefined {
  let box: { left: number; top: number; right: number; bottom: number } | undefined;
  for (let y = 0; y < pixels.height; y += 1) {
    for (let x = 0; x < pixels.width; x += 1) {
      if (sameColour(colourAt(pixels, x, y), background, tolerance)) continue;
      box = box === undefined ? { left: x, top: y, right: x, bottom: y }
        : { left: Math.min(box.left, x), top: Math.min(box.top, y), right: Math.max(box.right, x), bottom: Math.max(box.bottom, y) };
    }
  }
  return box;
}

/** How many pixels (inside `within`, all by default) satisfy `test`. */
export function countPixels(pixels: Pixels, test: (colour: Colour) => boolean, within?: Box): number {
  let count = 0;
  const box = within ?? { left: 0, top: 0, right: pixels.width - 1, bottom: pixels.height - 1 };
  for (let y = box.top; y <= box.bottom; y += 1) {
    for (let x = box.left; x <= box.right; x += 1) if (test(colourAt(pixels, x, y))) count += 1;
  }
  return count;
}
