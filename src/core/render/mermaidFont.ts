/**
 * The one font Mermaid diagrams measure and draw their labels with.
 *
 * The page shows a diagram as an SVG image, and Mermaid measures each HTML label in the page
 * before it draws it. The page's Content Security Policy blocks the style sheet Mermaid puts in
 * its SVG while it measures, so the label would be measured with the page font and size, then
 * drawn in the image with the font and size of that style sheet: wider, so the end of the label
 * is cut ("Yes|", "Nc", "Hold and inspe"). Both sides use these values instead: Mermaid's
 * configuration and theme for the image, and the page style sheet for the element Mermaid
 * measures in (`MERMAID_MEASURE_CLASS`).
 *
 * A system font stack only, no web font: an SVG image cannot load the page's fonts.
 */
// @implements_req SwRS-MDOKFSTUDIO-DIAG-001
export const MERMAID_FONT_FAMILY = '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, Ubuntu, "Helvetica Neue", Arial, sans-serif';

/**
 * The label size Mermaid draws every diagram that sets none with, written out so both sides use
 * it. It is not the size the reader sees: the page shows the picture scaled down by
 * `MERMAID_DISPLAY_SCALE`, so the text reads at `MERMAID_FONT_SIZE` x `MERMAID_DISPLAY_SCALE`
 * (20px x 0.7 = 14px, two points under Mermaid's own 16px, never under 12px) and the whole picture,
 * boxes and spacings Mermaid fixes itself, is that much smaller. A diagram that sets its own size
 * in an `init` directive or its front matter is measured, drawn and shown at that size instead
 * (`mermaidAuthorSize.ts`): no scale.
 */
// @implements_req SwRS-MDOKFSTUDIO-DIAG-001
// @implements_req SwRS-MDOKFSTUDIO-DIAG-045
export const MERMAID_FONT_SIZE = "20px";

/**
 * The one factor the page shows a drawn diagram at (width and height of its image) when the
 * diagram sets no size of its own and no `:width:` (SwRS DIAG-045 S1). The effective text size,
 * `MERMAID_FONT_SIZE` x this, is 14px.
 */
// @implements_req SwRS-MDOKFSTUDIO-DIAG-001
// @implements_req SwRS-MDOKFSTUDIO-DIAG-045
export const MERMAID_DISPLAY_SCALE = 0.7;

/** The class of the element the page gives Mermaid to measure and draw a diagram in. */
export const MERMAID_MEASURE_CLASS = "myst-mermaid-measure";
