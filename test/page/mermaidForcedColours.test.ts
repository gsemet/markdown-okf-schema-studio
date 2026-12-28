/**
 * Requirement test of a Mermaid diagram in forced colours (CR-717, SwRS DIAG-002 S8), as Windows high
 * contrast asks for them. The scheme of the forced colours and the preview theme are independent, so
 * the light, dark, cream and high contrast (black) previews are each drawn in both schemes, in
 * headless Chromium. Forced colours replace the colours of the page, not
 * those inside the picture: the picture must be the one drawn without them, on the background of the
 * preview theme. Skipped, with a message, when no Chromium can start here.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { openPreviewPage } from "./chartPage";

const DOCUMENT = [
  "# T",
  "",
  "```mermaid",
  "erDiagram",
  "  ORDER {",
  "    int id PK",
  "    string name",
  "    date due",
  "  }",
  "```",
  "",
  "```mermaid",
  "flowchart LR",
  "  subgraph Inbox",
  "    A[Review] -->|yes| B{Ready?}",
  "  end",
  "  B -->|no| C[Wait]",
  "```",
  "",
  "```mermaid",
  "stateDiagram-v2",
  "  [*] --> Draft",
  "  Draft --> Review : submit",
  "  Review --> [*]",
  "```",
  "",
].join("\n");

interface Preview {
  readonly name: string;
  /** The theme of `THEMES` whose variables the host gives. */
  readonly themeId: "light" | "dark";
  /** The preview theme mode, when the preview does not follow the host. */
  readonly mode?: "cream";
  /** The host's variables that differ from those of `themeId`. */
  readonly variables?: Readonly<Record<string, string>>;
  /** The editor background of the preview theme, as the browser computes it. */
  readonly background: string;
}

const PREVIEWS: readonly Preview[] = [
  { name: "light", themeId: "light", background: "rgb(255, 255, 255)" },
  { name: "dark", themeId: "dark", background: "rgb(31, 31, 31)" },
  { name: "cream", themeId: "light", mode: "cream", background: "rgb(245, 241, 232)" },
  {
    name: "high contrast",
    themeId: "dark",
    variables: { "--vscode-editor-background": "#000000", "--vscode-editor-foreground": "#ffffff" },
    background: "rgb(0, 0, 0)",
  },
];
const SCHEMES = ["light", "dark"] as const;

interface Shown {
  /** The pictures of the entity, flowchart and state diagrams, as their `data:` URLs. */
  readonly pictures: readonly string[];
  /** The computed background of each picture element of the page. */
  readonly backdrops: readonly string[];
  /** The body background colour the page computes: the system's one in forced colours. */
  readonly page: string;
  /** The contrast of each attribute text of the entity on its row, in the picture opened as a document. */
  readonly rows: ReadonlyArray<{ readonly text: string; readonly ratio: number; readonly paint: string }>;
  /** The fill of each edge label box of the flowchart. */
  readonly edgeLabelBoxes: readonly string[];
}

/** The page drawn with the preview theme of `preview`, in forced colours of `scheme` when one is given. */
async function show(t: TestContext, preview: Preview, scheme?: "light" | "dark"): Promise<Shown | undefined> {
  const opened = await openPreviewPage(DOCUMENT, {}, preview.themeId, preview.mode, "mermaid", {
    ...(preview.variables ? { variables: preview.variables } : {}),
    ...(scheme ? { beforeLoad: async (page) => { await page.emulateMedia({ forcedColors: "active", colorScheme: scheme }); } } : {}),
  });
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return undefined;
  }
  try {
    const { page } = opened;
    await page.waitForFunction(() => {
      const diagrams = [...document.querySelectorAll<HTMLElement>(".myst-mermaid-diagram")];
      return diagrams.length === 3 && diagrams.every((diagram) => diagram.dataset.renderState !== undefined);
    }, undefined, { timeout: 60_000 });
    const inPage = await page.evaluate(() => {
      const images = [...document.querySelectorAll<HTMLImageElement>("img.myst-mermaid-image")];
      return {
        pictures: images.map((image) => image.getAttribute("src") ?? ""),
        backdrops: images.map((image) => getComputedStyle(image).backgroundColor),
        page: getComputedStyle(document.body).backgroundColor,
      };
    });
    assert.equal(inPage.pictures.length, 3, "every diagram is shown as a picture");
    // A diagram drawn before the theme variables were set is drawn again, under a new element id: the
    // pictures are compared without it.
    const pictures = inPage.pictures.map((picture) => picture.replace(/myst-mermaid-\d+/gu, "myst-mermaid"));

    const own = await opened.browser.newPage();
    const open = async (src: string) => own.setContent(decodeURIComponent(src.slice(src.indexOf(",") + 1)));
    await open(inPage.pictures[0]!);
    const rows = await own.evaluate(() => {
      // A computed colour, painted on a pixel: any syntax the browser computes, as red, green, blue, alpha.
      const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const channels = (colour: string): number[] => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = colour;
        context.fillRect(0, 0, 1, 1);
        return [...context.getImageData(0, 0, 1, 1).data];
      };
      const luminance = (colour: number[]): number => {
        const [red, green, blue] = colour.slice(0, 3).map((channel) => {
          const unit = channel / 255;
          return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
        }) as [number, number, number];
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      };
      return [...document.querySelectorAll("g.row-rect-odd, g.row-rect-even")].flatMap((row) => {
        const behind = getComputedStyle(row.querySelector("rect")!).fill;
        return [...row.querySelectorAll("text")].filter((text) => text.textContent?.trim()).map((text) => {
          const fill = getComputedStyle(text).fill;
          const [top, below] = [channels(fill), channels(behind)];
          const alpha = top[3]! / 255;
          const shown = [0, 1, 2].map((index) => top[index]! * alpha + below[index]! * (1 - alpha));
          const [light, dark] = [luminance(shown), luminance(below)].sort((a, b) => b - a) as [number, number];
          return { text: text.textContent!.trim(), ratio: (light + 0.05) / (dark + 0.05), paint: `${fill} on ${behind}` };
        });
      });
    });
    await open(inPage.pictures[1]!);
    const edgeLabelBoxes = await own.evaluate(() => [...document.querySelectorAll("g.edgeLabel")]
      .filter((group) => group.querySelector("text")?.textContent?.trim())
      .flatMap((group) => {
        const box = group.querySelector("rect");
        return box ? [getComputedStyle(box).fill] : [];
      }));
    await own.close();
    return { ...inPage, pictures, rows, edgeLabelBoxes };
  } finally {
    await opened.close();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S8
test("in forced colours of either scheme, a diagram is the one of the preview theme, on its background", async (t) => {
  for (const preview of PREVIEWS) {
    const plain = await show(t, preview);
    if (!plain) return;
    assert.equal(plain.page, preview.background, `${preview.name}: the preview theme is applied`);
    assert.deepEqual([...new Set(plain.backdrops)], ["rgba(0, 0, 0, 0)"], `${preview.name}: without forced colours the picture has no backdrop`);
    for (const scheme of SCHEMES) {
      const pair = `${preview.name} preview, ${scheme} forced colours`;
      const forced = await show(t, preview, scheme);
      if (!forced) return;
      assert.equal(forced.page, scheme === "dark" ? "rgb(0, 0, 0)" : "rgb(255, 255, 255)", `${pair}: the colours are forced`);
      assert.deepEqual(forced.rows.map((row) => row.text), ["int", "id", "PK", "string", "name", "date", "due"], `${pair}: every attribute text was found`);
      assert.deepEqual(forced.rows.filter((row) => row.ratio < 4.5), [], `${pair}: every attribute is readable`);
      assert.equal(forced.edgeLabelBoxes.length, 2, `${pair}: the edge labels were found`);
      assert.deepEqual(forced.edgeLabelBoxes, [preview.background, preview.background], `${pair}: an edge label is on the preview background`);
      assert.deepEqual(forced.backdrops, [preview.background, preview.background, preview.background], `${pair}: the preview background is behind each picture`);
      assert.equal(forced.pictures[0], plain.pictures[0], `${pair}: the entity is drawn as without forced colours`);
      assert.equal(forced.pictures[1], plain.pictures[1], `${pair}: the flowchart is drawn as without forced colours`);
      assert.equal(forced.pictures[2], plain.pictures[2], `${pair}: the state diagram is drawn as without forced colours`);
    }
  }
});
