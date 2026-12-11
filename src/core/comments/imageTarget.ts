/**
 * The target of a review thread on a picture: which picture between the markers of the thread, and
 * the frames drawn on it, in the picture's own pixels from its top-left corner (the top-left of its
 * viewBox for an inline SVG picture).
 *
 * A picture written as `<svg>` has no address: its target says `picture="svg"` and is found by rank.
 *
 * Pure module with no host API, no DOM and no parser: the thread format, the host and the page share it.
 */

/** One rectangle of a picture, in its native pixels, with at most two decimals. */
export interface ImageFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What the `<target kind="image">` element of a thread block holds. */
export interface ImageTarget {
  kind: "image";
  /** The 1-based rank of the picture among the counted pictures between the markers of the thread. */
  image: number;
  /** The address as the source writes it; absent for an inline SVG picture. */
  src?: string;
  /** An inline SVG picture, which has no address. */
  picture?: "svg";
  frames: ImageFrame[];
}

/**
 * What the page sends to create a thread on a picture. The host turns `image` (a rank in the lines
 * `line` to `endLine` of the page's element) into the rank between the markers it writes.
 */
export interface ImageTargetRequest {
  kind: "image";
  /** The 1-based rank of the picture among the counted pictures of the lines `line` to `endLine`. */
  image: number;
  line: number;
  endLine: number;
  /** The address the page's `<img>` has; absent for an inline SVG picture. */
  src?: string;
  picture?: "svg";
  /** The native size of the picture, as the page measures it. */
  width: number;
  height: number;
  frames: ImageFrame[];
}

export const MAX_IMAGE_FRAMES = 20;

/** The longest address a request or a thread block carries. */
const MAX_SRC_LENGTH = 100_000;

const TOLERANCE = 1e-6;
const FRAME_NUMBER = /^\d{1,9}(?:\.\d{1,2})?$/u;
const FRAME = /<frame((?:[ \t\r\n]+[a-z]+="[^"<>]*")*)[ \t\r\n]*\/>/gu;
const ATTRIBUTE = /([a-z]+)="([^"]*)"/gu;
const FRAME_KEYS = ["x", "y", "width", "height"] as const;

const isRank = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 1;

const hasTwoDecimalsAtMost = (value: number): boolean => Math.abs(value * 100 - Math.round(value * 100)) < TOLERANCE * 100;

/** A number a frame can hold: finite, at least `minimum`, with at most two decimals. */
const isFrameNumber = (value: unknown, minimum: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= minimum && value < 1e9 && hasTwoDecimalsAtMost(value);

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-245
function isImageFrame(value: unknown): value is ImageFrame {
  if (typeof value !== "object" || value === null) return false;
  const { x, y, width, height } = value as ImageFrame;
  return isFrameNumber(x, 0) && isFrameNumber(y, 0) && isFrameNumber(width, 0.01) && isFrameNumber(height, 0.01);
}

const areFrames = (value: unknown): value is ImageFrame[] =>
  Array.isArray(value) && value.length >= 1 && value.length <= MAX_IMAGE_FRAMES && value.every(isImageFrame);

/** An address on one line, or none for an inline SVG picture. */
function hasAddress(src: unknown, picture: unknown): boolean {
  if (picture !== undefined) return picture === "svg" && src === undefined;
  // eslint-disable-next-line no-control-regex
  return typeof src === "string" && src.length >= 1 && src.length <= MAX_SRC_LENGTH && !/[\u0000-\u001f]/u.test(src);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-245
/** Whether `value` is a target a thread block can hold. */
export function isImageTarget(value: unknown): value is ImageTarget {
  if (typeof value !== "object" || value === null) return false;
  const { kind, image, src, picture, frames } = value as ImageTarget;
  return kind === "image" && isRank(image) && hasAddress(src, picture) && areFrames(frames);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-249
/** Whether `value` is what the page may send: every frame inside the native size it gives. */
export function isImageTargetRequest(value: unknown): value is ImageTargetRequest {
  if (typeof value !== "object" || value === null) return false;
  const { kind, image, line, endLine, src, picture, width, height, frames } = value as ImageTargetRequest;
  if (kind !== "image" || !isRank(image) || !isRank(line) || !isRank(endLine) || endLine < line) return false;
  if (!hasAddress(src, picture) || !areFrames(frames)) return false;
  if (!(Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0)) return false;
  return frames.every((frame) => frame.x + frame.width <= width + TOLERANCE && frame.y + frame.height <= height + TOLERANCE);
}

/** The attributes of a tag, or `undefined` for a name written twice. */
function attributesOf(written: string): Map<string, string> | undefined {
  const attributes = new Map<string, string>();
  for (const [, name, value] of written.matchAll(ATTRIBUTE)) {
    if (attributes.has(name!)) return undefined;
    attributes.set(name!, value!);
  }
  return attributes;
}

/** The frames written in the lines of a target element, or `undefined` when anything else is there. */
function readFrames(body: string): ImageFrame[] | undefined {
  const frames: ImageFrame[] = [];
  for (const [, written] of body.matchAll(FRAME)) {
    const attributes = attributesOf(written!);
    if (!attributes || attributes.size !== FRAME_KEYS.length) return undefined;
    const values = FRAME_KEYS.map((key) => attributes.get(key) ?? "");
    if (!values.every((value) => FRAME_NUMBER.test(value))) return undefined;
    const [x, y, width, height] = values.map(Number);
    frames.push({ x: x!, y: y!, width: width!, height: height! });
  }
  return body.replace(FRAME, "").trim() === "" ? frames : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-245
/**
 * The picture target of the attributes of an opening `<target>` line and of its body lines, else
 * `undefined`. `unescape` reads an attribute value back from its written form.
 */
export function readImageTarget(
  attributes: ReadonlyMap<string, string>,
  body: readonly string[],
  unescape: (value: string) => string,
): ImageTarget | undefined {
  const rank = attributes.get("image") ?? "";
  const source = attributes.get("src");
  const picture = attributes.get("picture");
  const known = ["kind", "image", picture === undefined ? "src" : "picture"];
  if (attributes.size !== known.length || !known.every((name) => attributes.has(name))) return undefined;
  const target = {
    kind: attributes.get("kind"),
    image: /^[1-9]\d{0,8}$/u.test(rank) ? Number(rank) : 0,
    ...(source === undefined ? {} : { src: unescape(source) }),
    ...(picture === undefined ? {} : { picture }),
    frames: readFrames(body.join("\n")),
  };
  return isImageTarget(target) ? target : undefined;
}
