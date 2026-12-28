/**
 * Stand-ins for the layout engine and the two plugins the page registers on Mermaid before the first
 * drawing: each is a name, so a test can tell what was registered.
 */
export const MERMAID_PLUGIN_STAND_INS: Readonly<Record<string, string>> = {
  "@mermaid-js/layout-elk": `export default "elk-layouts";`,
  "@mermaid-js/plugin-hand-drawn/loader": `export const handDrawnLoader = "hand-drawn";`,
  "@mermaid-js/plugin-math": `export const math = "math";`,
};
