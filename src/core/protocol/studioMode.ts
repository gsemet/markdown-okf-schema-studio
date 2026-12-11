/**
 * The mode of a Studio and the controls a host hides: what the host tells the page in the boot
 * context and in the `previewMode` message, and what the session enforces. Pure module: no host
 * API, no DOM, no Node built-ins.
 *
 * - `readwrite`: the Studio of a VS Code tab: the Edit button, edit mode and every editor.
 * - `limited`: reading mode without the Edit button; the write gestures reading mode offers
 *   (task list checkboxes, radio buttons, comments) work.
 * - `readonly`: no write gesture at all.
 */

// @implements_req SwRS-MDOKFSTUDIO-BLOCK-287
/** The modes of a Studio, from the most to the least permissive. */
export const STUDIO_MODES = ["readwrite", "limited", "readonly"] as const;

/** One mode of {@link STUDIO_MODES}. */
export type StudioMode = (typeof STUDIO_MODES)[number];

/** The mode of the VS Code host, and of a Studio that names none. */
export const DEFAULT_STUDIO_MODE: StudioMode = "readwrite";

/** Whether a value is a {@link StudioMode}. */
export function isStudioMode(value: unknown): value is StudioMode {
  return typeof value === "string" && (STUDIO_MODES as readonly string[]).includes(value);
}

/** Whether the reader may enter edit mode: the Edit button, the shortcut and a restored edit mode. */
export function modeAllowsEditing(mode: StudioMode): boolean {
  return mode === "readwrite";
}

/** Whether the reader may use the write gestures of reading mode (checkboxes, comments). */
export function modeAllowsReadingWrites(mode: StudioMode): boolean {
  return mode !== "readonly";
}

/**
 * The controls a host may hide from the page. Each is a button of the toolbar or the status pages,
 * or a gesture, that needs something the host does not offer. `open-as-text` names the entry that
 * puts a text editor in the place of the Studio: the page has no such entry today, and a host that has
 * no text editor names it so that none ever shows.
 */
export const HIDDEN_CONTROLS = [
  "export",
  "problems",
  "anchor",
  "diff",
  "side-by-side",
  "paste-image",
  "open-as-text",
] as const;

/** One control of {@link HIDDEN_CONTROLS}. */
export type HiddenControl = (typeof HIDDEN_CONTROLS)[number];

/** Whether a value is a list of known, distinct controls. */
export function isHiddenControlList(value: unknown): value is readonly HiddenControl[] {
  return Array.isArray(value)
    && value.length <= HIDDEN_CONTROLS.length
    && value.every((control, index) =>
      typeof control === "string" && (HIDDEN_CONTROLS as readonly string[]).includes(control)
      && value.indexOf(control) === index);
}

/** The toolbar buttons a hidden control removes: its `data-sphinx-preview-*` attribute names. */
export const HIDDEN_CONTROL_BUTTONS: Readonly<Partial<Record<HiddenControl, string>>> = {
  export: "data-sphinx-preview-export",
  anchor: "data-sphinx-preview-anchor",
  diff: "data-sphinx-preview-diff-toggle",
  "side-by-side": "data-sphinx-preview-sbs-toggle",
};

/** The reason a refused edit gives (the page shows it where it shows a failed edit). */
export const MODE_EDIT_REFUSED = "This Studio is not in read-write mode: editing is not available.";

/** The reason a refused reading-mode write gives. */
export const MODE_WRITE_REFUSED = "This Studio is read-only: the document cannot be changed.";
