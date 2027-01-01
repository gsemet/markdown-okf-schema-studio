/**
 * The boot context of a preview page: what the host tells a page about its render and settings
 * before the page runtime starts. It travels as data, never as code: the host writes it as inert
 * JSON in a `<script type="application/json">` element marked with {@link RUNTIME_CONTEXT_ATTRIBUTE},
 * placed before the runtime script, and the runtime reads it first (see `src/page/main.ts`). Pure
 * module: no host API, no DOM, no Node built-ins.
 */

import type { PreviewBootSettings } from "../configuration/previewConfiguration";
import type { ViewPreferences } from "../state/previewViewPreferences";
import type { PreviewThemeMode } from "../state/previewTheme";
import type { PreviewPanelState } from "../state/previewState";
import type { Revision } from "./revision";
import type { HiddenControl, StudioMode } from "./studioMode";

/** The render a page shows: the identity every page message carries (see `./envelope.ts`). */
export interface ScrollContext {
  /** The document the render belongs to (the host's document key, a URI string). */
  documentId: string;
  /** The revision of the document text the render was made from (see src/core/protocol/revision.ts). */
  revision: Revision;
  /** The render request; a new render of the same revision has another one. */
  requestId: number;
}

/**
 * The boot context of a page: its render identity, the source file and the settings it starts with.
 * The preview settings with a `boot` entry in the settings registry (`PREVIEW_SETTINGS`) travel
 * under their own names; the host writes them as configured and the page reads them through
 * `readPreviewBootSettings`.
 */
export interface PreviewRuntimeContext extends ScrollContext, Partial<PreviewBootSettings> {
  /** The file system path of the previewed document. */
  activeSourceFile: string;
  /** The theme mode the page starts in (the toolbar theme button; saved state wins). */
  previewThemeMode?: PreviewThemeMode;
  /** The per-workspace view preferences; the webview's own saved state wins (zoom). */
  initialViewPreferences?: ViewPreferences;
  /** True when the page offers the Comment button and the reply box (T43); the host always sets it. */
  commentsEnabled?: boolean;
  /** True when the host saves files: the text of a diagram kept in a `.mmd` file can then be edited. */
  diagramFileEdit?: boolean;
  /** The name a new inline comment thread starts with (comments.authorName, else the Git user). */
  threadAuthor?: string;
  /** The host's color theme kind (VS Code `ColorThemeKind` numbering). */
  themeKind?: number;
  /** False when no visible text editor shows the previewed document. */
  pairedTextEditor?: boolean;
  /** True in the Studio pane of a source/Studio pair: the anchor button stays usable. */
  sourceStudioPair?: boolean;
  /** The workspace's palette mode (stored choice, else the setting); saved state wins on load. */
  initialPaletteMode?: "strict" | "gfm" | "myst" | "full";
  /** The panel's side-by-side choice (changes since the last commit): true starts the page with the mode on. */
  initialSideBySide?: boolean;
  /** Fractional source line to show at the preview reading line on load (see anchorPolicy). */
  initialAnchor?: number;
  /** Set after an inline save: the edited element's source line and viewport top (rule R7). */
  initialPin?: { line: number; viewportTop: number };
  /** CR 050: the key of the warning set whose banner the user closed for this document. */
  dismissedWarningBanner?: string;
  /** CR 050: false in Restricted Mode, where the Problems view does not list the conf.py warnings. */
  warningsInProblems?: boolean;
  // @implements_req SwRS-MDOKFSTUDIO-EMBED-005
  /**
   * The mode of the Studio (see `studioMode.ts`), so the Edit button never shows for a moment in a
   * mode that has none. Absent in the VS Code host's pages: they are read-write.
   */
  studioMode?: StudioMode;
  // @implements_req SwRS-MDOKFSTUDIO-EMBED-004
  /** The controls the host hides (the web host's page builder takes them from the host); absent: none. */
  hiddenControls?: readonly HiddenControl[];
  /** The panel state the page restores (scroll, focus, selection, open disclosures). */
  initialState?: Pick<PreviewPanelState, "sourceLine" | "scrollTop" | "focusedBlockId" | "selectedText" | "openDisclosures" | "descriptionsCollapsed">;
  // @implements_req SwRS-MDOKFSTUDIO-FM-021
  /**
   * The reader's latest display choices in this panel, carried to every page it loads (kept in the
   * host's memory per panel, never stored). Absent fields leave the page to its start rules; not
   * part of the content patch key.
   */
  carriedView?: { descriptionsCollapsed?: boolean; frontmatterCollapsed?: boolean };
}

/**
 * Marks the `<script type="application/json">` element that carries the boot context of a page
 * (PERF-11). The page runtime is one cacheable file; only this element changes between renders.
 */
export const RUNTIME_CONTEXT_ATTRIBUTE = "data-sphinx-preview-runtime-context";

// @implements_req SwRS-MDOKFSTUDIO-TRUST-007
/** JSON of a boot context that is safe inside a `<script>` element (no `</script>`). */
export function serializeRuntimeContext(context: PreviewRuntimeContext): string {
  return JSON.stringify(context).replace(/</gu, "\\u003c");
}
