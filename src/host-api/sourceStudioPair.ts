/**
 * The `SourceStudioPairView` port: what the preview sessions ask of the host about the source/Studio
 * pair (the two editor groups made by splitting a Studio tab). The host owns the pair; the sessions
 * only learn whether a page is the Studio pane's and tell the host when its anchor button changes.
 * A host without editor groups has none.
 */

/** The host's view of the source/Studio pair, for the sessions. */
export interface SourceStudioPairView {
  /** True when a Studio tab shown in the editor group at `column` is in the Studio pane of the pair. */
  isStudioPane(column: number | undefined): boolean;
  /** The reader switched the anchor button of a page in the Studio pane: the pair's link is `linked`. */
  anchorModeChanged(column: number | undefined, linked: boolean): void;
}
