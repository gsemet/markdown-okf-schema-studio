/**
 * The embeddable Studio (experimental): a Markdown Studio in a web page, in a sandboxed frame. This
 * module is the thin public entry: importing it creates no frame, no worker and no listener and loads
 * nothing else; `createStudio` loads the web host, the session and the core with one dynamic
 * `import()` at its first call, and each page asset (runtime, styles, each engine, the render
 * worker) the first time it is needed. The build step of the web host resolves `@studio/embed-page-assets`.
 */

import type { Studio, StudioOptions } from "./types";

export type {
  OpenTarget,
  Studio,
  StudioFileEntry,
  StudioFiles,
  StudioMode,
  StudioOptions,
  StudioTheme,
} from "./types";

/** The text of a page asset or of the render worker's script; undefined for a name the build does not have. */
async function assetText(name: string): Promise<string | undefined> {
  const { default: assets } = await import("@studio/embed-page-assets");
  const load = Object.hasOwn(assets, name) ? assets[name] : undefined;
  return load ? (await load()).default : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-009
// @implements_req SwRS-MDOKFSTUDIO-EMBED-017
/**
 * Shows `options.text` in a Studio inside `container` and resolves once the page shows it. The
 * application saves from `options.onChange`; it follows links through `options.onOpen`. See
 * {@link Studio} for what the instance does.
 */
export async function createStudio(container: HTMLElement, options: StudioOptions): Promise<Studio> {
  const { createWebStudio } = await import("./webStudio.js");
  return createWebStudio(container, options, {
    assets: (name: string) => assetText(name),
  });
}
