/**
 * The one font Mermaid diagrams measure and draw their labels with.
 *
 * The page shows a diagram as an SVG image. Mermaid measures each label on a canvas of the page
 * and writes the font and size it measured with into the image, so both sides must name a font
 * that resolves the same way in each: these values, in Mermaid's configuration and theme.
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

/**
 * The sizes, in px, of the two texts Mermaid drew at a fixed size before its version 13, whatever
 * size the theme names: the labels, messages and notes of a sequence diagram, and the labels of
 * the relationships of an entity relationship diagram. Version 13 draws both at the theme's size,
 * which overflows the notes and crowds the actors, so the page asks for the former sizes.
 */
// @implements_req SwRS-MDOKFSTUDIO-DIAG-045
export const MERMAID_SEQUENCE_FONT_SIZE = 16;
// @implements_req SwRS-MDOKFSTUDIO-DIAG-045
export const MERMAID_RELATIONSHIP_FONT_SIZE = 14;
