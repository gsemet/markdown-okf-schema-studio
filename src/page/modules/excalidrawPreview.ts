/**
 * The Excalidraw drawer of the preview page (bundled by esbuild into `out/bundle/excalidrawPreview.js`,
 * a classic script). It hands the page runtime (`diagramRuntime.ts`) one `draw` function and nothing
 * else: the runtime finds the figures, queues, caches, themes, sizes and shows the result.
 *
 * Only the package's `restore` and `exportToSvg` run; no editor is mounted and no React tree is
 * created. The scene text is read as JSON (never evaluated), the drawing is an SVG whose fonts are
 * bundled and written into it as data: URLs, so the picture needs no request and no worker, and runs
 * under the page's Content Security Policy unchanged.
 */
import { exportToSvg, restore } from "@excalidraw/excalidraw";

import type { DiagramDrawer } from "./diagramRuntime";
import { EXCALIDRAW_FONT_FILES } from "./excalidrawFonts";
import { underPagePolicy } from "./excalidrawPlatform";
import { acceptedSceneFiles, fontFaceRules, isVisibleElement, parseExcalidrawScene, usedFontFamilies } from "./excalidrawScene";

// @implements_req SwRS-MDOKFSTUDIO-DIAG-131
// @implements_req SwRS-MDOKFSTUDIO-DIAG-132
/** A complete SVG document of the scene `source`, in the light or the dark look. */
async function drawExcalidraw(source: string, dark: boolean): Promise<string> {
  const scene = parseExcalidrawScene(source);
  const files = acceptedSceneFiles(scene.files);
  const restored = restore({ elements: scene.elements, appState: scene.appState, files } as Parameters<typeof restore>[0], null, null);
  const elements = restored.elements.filter(isVisibleElement);
  if (elements.length === 0) throw new Error("The Excalidraw drawing is empty.");
  const svg = await exportToSvg({
    elements: restored.elements,
    appState: { ...restored.appState, exportBackground: false, exportWithDarkMode: dark, exportEmbedScene: false },
    files: files as Parameters<typeof exportToSvg>[0]["files"],
    renderEmbeddables: false,
    skipInliningFonts: true,
  });
  const rules = fontFaceRules(usedFontFamilies(elements), EXCALIDRAW_FONT_FILES);
  let style = svg.querySelector("style.style-fonts");
  if (!style) {
    style = svg.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "style");
    style.setAttribute("class", "style-fonts");
    svg.insertBefore(style, svg.firstChild);
  }
  style.textContent = rules;
  return new XMLSerializer().serializeToString(svg);
}

const drawer: DiagramDrawer = {
  kind: "excalidraw",
  draw: (source, options) => underPagePolicy(() => drawExcalidraw(source, options.dark)),
};

(((globalThis as { studioDiagramDrawers?: DiagramDrawer[] }).studioDiagramDrawers) ??= []).push(drawer);
