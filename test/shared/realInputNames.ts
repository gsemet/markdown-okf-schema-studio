/**
 * The names of the scenarios of the default real-input run (`STUDIO_REAL_INPUT_SCENARIO` unset), in
 * run order: the trusted step `real-input` of part 2 logs one `passed: real-input/<name>` line for
 * each (scenarioLog.ts). `realInput/run.ts` builds its list from them and refuses a list that differs,
 * so a log of a healthy run holds exactly 112 such lines. A name that is a key of the stress or
 * single-scenario tables of `run.ts` is that key; every other name is the scenario's name in
 * kebab case. No vscode: the unit tests read this list.
 */
export const QA210_REPLAY_NAMES = ["card-header-enter-commits", "alert-lazy-continuation", "replace-all-next-to-link-target", "link-hint-matches-table", "schemaless-number-commits", "field-blur-minimal-diff", "crlf-alert-edit-keeps-line-endings", "toolbar-expand-keeps-first-lines-clear"] as const;

export const DEFAULT_RUN_NAMES = [
  "paragraph-blur-commit", "comment-block-edit", "ctrl-enter-commit", "review-comments",
  "hidden-review-marks", "todo-toggle", "arrow-navigation", "table-cell-enter", "table-cell-bold", "table-cell-inline-code",
  "table-insert-slash", "table-minimal-diff", "open-with-editor", "frontmatter-value-minimal-patch",
  "frontmatter-rename", "frontmatter-title", "escape-cancels", "typing-undo-grouping",
  "undo-stays-in-editor-side", "undo-stays-in-editor-open-with", "enter-continues-list", "tab-indents",
  "shortcuts", "palette", "slash-menu", "link-panel", "link-prefill", "alert-dropdown",
  "alert-type-pick-probe", "figure-editor", "preview-keeps-markdown", "caret-at-click", "edit-affordances",
  "edit-mode-no-reflow", "table-tab", "table-toolbar", "wide-table-tab", "table-escape",
  "label-rename-above-table", "table-short-delimiter", "table-grid-paste", "table-grid-paste-header",
  "raw-copy", "table-in-container", "table-row-tokens", "table-row-tokens-tailed", "table-stale-render",
  "table-stale-render-revert", "table-comment-undo", "comment-retarget", "comment-text-retarget", "comment-frames", "comment-frames-change", "comment-diagram-pick", "comment-sequence-message", "comment-diagram-file", "comment-plantuml", "comment-plantuml-file", "diagram-text-edit", "table-structure", "table-moves", "list-item-moves",
  "line-ending-leave", "boolean-one-click", "list-editor", "list-link-completion",
  "frontmatter-actions-layout", "required-and-positioned-add", "custom-key-and-open-new-field",
  "add-field-position-and-escape", "readable-link-diagnostics", "refused-value-keeps-editor-usable",
  "card-header-enter-commits", "alert-lazy-continuation", "replace-all-next-to-link-target",
  "link-hint-matches-table", "schemaless-number-commits", "field-blur-minimal-diff",
  "crlf-alert-edit-keeps-line-endings", "toolbar-expand-keeps-first-lines-clear",
  "insert-blocks-from-preview", "insert-after-final-figure", "block-move-keys", "block-selection",
  "block-move-selection", "image-editing", "focus-change-keeps-preview-still", "hidden-preview-catches-up",
  "flush-before-link", "link-edit-mode", "pending-link-click", "pending-link-hide-show", "flush-before-back", "flush-before-tab-switch",
  "flush-cell-frontmatter", "flush-frontmatter-typed", "find-after-click", "find-wide-table", "live-chart",
  "save-position", "status-page-two-lines", "title-bar-button", "toolbar", "preview-group-lock",
  "source-studio-split",
  "pending-overlay-without-reload", "properties-table-without-reload", "content-patched-in-place",
  "large-document-patched", "incoming-changes", "review-threads", "image-paste", "figure-insert",
] as const;

export type DefaultRunName = (typeof DEFAULT_RUN_NAMES)[number];
