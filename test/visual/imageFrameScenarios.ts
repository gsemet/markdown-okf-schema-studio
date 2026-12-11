/**
 * Frames on pictures (CR 590). The check of `capture_image_frame_checks.py` draws on every picture of
 * `107-image-frames` at 70 % and 200 % zoom and in each width mode; the other scenarios show the
 * threads of `45-review-threads` on pictures at 70 % and 200 %.
 */

import { WIDE } from "./scenarioAssertions";
import type { ScenarioDefinition } from "./scenarioAssertions";

const picture = (id: string, line: number, frames: number[][], more: Record<string, unknown> = {}) => ({
  id,
  source: "document",
  orphaned: false,
  anchor: { line, endLine: line, quote: "", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2 days ago",
  comments: [{ id: id.replace("t_", "c_"), author: "Marie Dubois", createdAt: "2 days ago", body: "Align these two boxes." }],
  target: {
    kind: "image",
    image: 1,
    src: "../external-img/fleet-loop.svg",
    frames: frames.map(([x, y, width, height]) => ({ x, y, width, height })),
  },
  ...more,
});

const FRAMES_MESSAGE = {
  data: { type: "previewComments", threads: [picture("t_frames01", 38, [[30, 12, 75, 24], [150, 60, 100, 48]])] },
};

const FRAMES = (id: string, line: number, endLine: number, body: string, target: Record<string, unknown>,
  more: Record<string, unknown> = {}) => ({
  id,
  source: "document",
  orphaned: false,
  anchor: { line, endLine, quote: "", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2 days ago",
  comments: [{ id: id.replace("t_", "c_"), author: "Tom Becker", createdAt: "2 days ago", body }],
  target: { kind: "image", image: 1, ...target },
  ...more,
});

const boxes = (...frames: number[][]) => frames.map(([x, y, width, height]) => ({ x, y, width, height }));

/** The threads on pictures of `45-review-threads`: found with two frames and one, resolved, and not found. */
const PICTURE_THREADS_MESSAGE = {
  data: {
    type: "previewComments",
    threads: [
      FRAMES("t_visual07", 88, 88, "These two steps should use the same words.",
        { src: "../external-img/fleet-loop.svg", frames: boxes([30, 12, 90, 30], [150, 66, 100, 36]) }),
      FRAMES("t_visual08", 104, 110, "Name the middle car.", { picture: "svg", frames: boxes([141, 26, 118, 68]) }),
      FRAMES("t_visual09", 125, 125, "The first depot was renamed.",
        { src: "../external-img/depot-graph.svg", frames: boxes([10, 10, 40, 20]) }, { resolved: true }),
      FRAMES("t_visual10", 140, 140, "This button moved.",
        { src: "../external-img/old-toolbar.png", frames: boxes([4, 4, 40, 20]) }, { targetNotFound: true }),
    ],
  },
};

export const IMAGE_FRAME_SCENARIOS: ScenarioDefinition[] = [
  {
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-247#S2
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-250#S1
    id: "review-annotations/v45-image-frames-native-size-light-900",
    fixture: "107-image-frames",
    theme: "light",
    ...WIDE,
    scroll: { kind: "top" },
    render: { commentsEnabled: true, hostMessages: [FRAMES_MESSAGE] },
    imageFrameChecks: true,
    description: "Pictures of every native size case (an SVG file with width and height, with a viewBox only or neither, a "
      + "PNG, an inline SVG with a viewBox, with width and height or neither, an image with a width option): the same drag "
      + "posts the same native frame at 70 %, 200 % and each width mode, and a saved thread's frames stay over their area.",
  },
  ...([70, 200] as const).map((zoom, index) => ({
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-250#S2
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-251#S2
    id: `review-annotations/v${46 + index}-review-threads-on-pictures-${zoom}-light-900`,
    fixture: "45-review-threads",
    theme: "light" as const,
    ...WIDE,
    scroll: { kind: "selector" as const, value: '#sphinx-myst-preview-content img[alt="Fleet loop"]', offset: 100 },
    render: { zoom, hostMessages: [PICTURE_THREADS_MESSAGE] },
    description: `Review threads on pictures at ${zoom} % zoom: two frames on an SVG file, one on an inline SVG, a resolved `
      + "thread's dotted frame, and the outline of a thread whose picture is not found.",
  })),
];
