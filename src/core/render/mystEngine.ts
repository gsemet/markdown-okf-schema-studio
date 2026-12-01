/**
 * The MyST engine: the parser and the HTML writer, loaded once and shared by every render. Both
 * packages are ESM-only, so they come through a cached dynamic import.
 */

import { MYSTMD_DIAGRAM_DIRECTIVES, type MystDirectiveSpec, withoutMystDirectives } from "./diagramKinds";
import type { MystNode } from "./mystNode";

// @implements_req SwRS-MDOKFSTUDIO-GFM-008
// @implements_req SwRS-MDOKFSTUDIO-CORE-088
/** Parser options shared by every `mystParse` call so all parse sites agree. */
export const MYST_PARSE_OPTIONS = { extensions: { strikethrough: true } };

/** The MyST parser and HTML writer. */
export interface MystEngine {
  mystParse: (source: string, options?: typeof MYST_PARSE_OPTIONS) => MystNode;
  mystToHtml: (ast: MystNode) => string;
}

// @implements_req SwRS-MDOKFSTUDIO-CORE-001
/**
 * A loader that starts the import on its first call and shares it with later calls. A failed
 * import is forgotten, so the next call tries again instead of failing with the same error.
 */
export function createEngineLoader(importEngine: () => Promise<MystEngine>): () => Promise<MystEngine> {
  let pending: Promise<MystEngine> | undefined;
  return () => {
    if (!pending) {
      const attempt = importEngine();
      pending = attempt;
      attempt.catch(() => {
        if (pending === attempt) pending = undefined;
      });
    }
    return pending;
  };
}

/**
 * Removes the parser's own directives of `names`, so that the renderer reads them as unknown ones.
 * Every parse reads the parser's default list, so this reaches every parse site.
 */
export function takeOverMystDirectives<Spec extends MystDirectiveSpec>(
  defaults: { directives: Spec[] },
  names: readonly string[],
): void {
  defaults.directives = withoutMystDirectives(defaults.directives, names);
}

// myst-parser and myst-to-html are ESM-only, so they are pulled in through a cached
// dynamic import rather than a top-level require.
/** The engine, imported once (the first call starts the import, later calls share it). */
export const loadEngine = createEngineLoader(async () => {
  const [parser, writer] = await Promise.all([
    import("myst-parser"),
    import("myst-to-html"),
  ]);
  takeOverMystDirectives(parser.defaultOptions, MYSTMD_DIAGRAM_DIRECTIVES);
  return { mystParse: parser.mystParse, mystToHtml: writer.mystToHtml } as MystEngine;
});

/** Parses source with the same options the renderer uses; for tests of tree-based checks. */
export async function parseMystSource(source: string): Promise<MystNode> {
  const { mystParse } = await loadEngine();
  return mystParse(source, MYST_PARSE_OPTIONS);
}

/** Warms the engine so the first keystroke does not pay the module-load cost. */
export function preloadMystEngine(): void {
  void loadEngine().catch(() => undefined);
}
