/**
 * The MyST engine: the parser and the HTML writer, loaded once and shared by every render. Both
 * packages are ESM-only, so they come through a cached dynamic import.
 */

import { MYSTMD_DIAGRAM_DIRECTIVES, type MystDirectiveSpec, withoutMystDirectives } from "./diagramKinds";
import { createFastMystToHtml, type MystHtmlPrimitives, type TargetCounts } from "./fastMystToHtml";
import type { MystNode } from "./mystNode";

// @implements_req SwRS-MDOKFSTUDIO-GFM-014
// @implements_req SwRS-MDOKFSTUDIO-GFM-019
// @implements_req SwRS-MDOKFSTUDIO-GFM-005
/** Parser options shared by every `mystParse` call so all parse sites agree. */
export const MYST_PARSE_OPTIONS = { extensions: { strikethrough: true } };

/** The MyST parser and HTML writer. */
export interface MystEngine {
  mystParse: (source: string, options?: typeof MYST_PARSE_OPTIONS) => MystNode;
  mystToHtml: (ast: MystNode, targetCounts?: TargetCounts) => string;
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-001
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
function takeOverMystDirectives<Spec extends MystDirectiveSpec>(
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
  // Reuse a single MarkdownIt tokenizer for directive/role-free fragments (grid cards, tab panels,
  // titles, plain sections): `mystParse` otherwise constructs a fresh MarkdownIt instance on every call.
  const cachedTokenizer = parser.createTokenizer(MYST_PARSE_OPTIONS);
  const stockParse = parser.mystParse as (source: string, options?: typeof MYST_PARSE_OPTIONS) => MystNode;
  const tokensToMyst = parser.tokensToMyst as (content: string, tokens: unknown[], opts?: Record<string, unknown>) => MystNode;
  const mystParse: MystEngine["mystParse"] = (source, options) => {
    if ((options === undefined || options === MYST_PARSE_OPTIONS) && !source.includes("{")) {
      return tokensToMyst(source, cachedTokenizer.parse(source, {}), {});
    }
    return stockParse(source, options);
  };
  const mystToHtml = createFastMystToHtml(writer as unknown as MystHtmlPrimitives);
  return { mystParse, mystToHtml };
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
