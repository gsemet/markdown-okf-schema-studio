/**
 * Values fixed when the page bundle is built (`scripts/page-bundle.mjs` defines them), so the page
 * does not carry the libraries that compute them.
 */

declare const STUDIO_HIGHLIGHT_LANGUAGES: readonly string[];
/** Set only by a test build (`test/page/runtimeHarness.ts`); the shipped bundle leaves it undefined. */
declare const STUDIO_ZONE_MARGIN_VIEWPORTS: number | undefined;

/** The code languages the preview highlights (`src/core/render/highlight.ts`), for the palette. */
export const HIGHLIGHT_LANGUAGES: readonly string[] = STUDIO_HIGHLIGHT_LANGUAGES;

/**
 * How far the measured zone reaches above and below the viewport, in viewport heights (see
 * `features/blockLayout.ts`). One height each side keeps a reader's scroll of up to a viewport inside
 * the zone, so the page measures again once per viewport scrolled, not once per frame. A test build
 * can widen it to cover a whole fake page.
 */
export const ZONE_MARGIN_VIEWPORTS: number = typeof STUDIO_ZONE_MARGIN_VIEWPORTS === "number"
  ? STUDIO_ZONE_MARGIN_VIEWPORTS
  : 1;
