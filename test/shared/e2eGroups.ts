/**
 * The e2e feature groups of the P9 campaign (not the okfreq scopes: those are the 13 of `requirements/config.yml`), tracked in git, not left
 * in a change request's working folder. Imported by `test/visual/scenarios.ts` and
 * `renderFixtures.ts`
 * (which hands the list to `capture.py` through the render manifest).
 *
 * Group ids are frozen after P9: scenarios, captures and requirements refer to them.
 */

export interface E2eGroup {
  /** Stable identifier, used in scenario ids (`<group>/vNN-...`) and folder names. */
  readonly id: string;
  readonly title: string;
  /** What the visual scenarios and captures of this group cover (not an okfreq scope). */
  readonly scope: string;
  /** Source directories and files the group maps to. */
  readonly srcAnchors: string;
}

/** Declaration order is the display order everywhere (index, gallery, manifests). */
export const GROUPS = [
  { id: "rendering-core", title: "Rendering core", scope: "CommonMark blocks, inline code, long documents, CJK/RTL text, missing images (admonition colours and layouts belong to `myst`)", srcAnchors: "src/core/render, src/core/security/html-sanitizer, src/core/preview/previewStyles" },
  { id: "code-blocks", title: "Code blocks", scope: "Fenced code, syntax highlighting, diff fences, unknown grammar, copy button", srcAnchors: "src/core/render, src/page/modules (copy)" },
  { id: "gfm", title: "GitHub Flavored Markdown", scope: "Autolinks, task lists and toggles, strikethrough, alerts, footnotes, raw HTML, colour spans", srcAnchors: "src/core/render, src/core/mapping (checkbox)" },
  { id: "myst", title: "MyST syntax", scope: "Directives, roles, admonitions, context tags, math, figures and labels, citations, conf.py checks, label rename", srcAnchors: "src/core/render, src/core/mapping/labelRename, src/core/myst" },
  { id: "diagrams", title: "Diagrams", scope: "Mermaid (themes, fallback, errors), PlantUML (built-in engine light/dark, {uml} diagram files and local !include light/dark, unsupported standard-library include; JAR success, unconfigured, executable not found), Excalidraw drawings (fence, {excalidraw} directive, image link to a .excalidraw file, light/dark, a click on a file drawing) and draw.io diagrams (fence, {drawio} directive with a page, image link to a .drawio file, light/dark, a click on a file diagram); Mermaid, PlantUML and chart files drawn by a directive or an image link alone in its paragraph with the shared options (caption, alternative, width, class), and a file that cannot be read shown in one error layout", srcAnchors: "src/core/render/plantUmlRenderer, src/page/modules/plantumlDiagram, mermaid and plantuml bundles" },
  { id: "frontmatter-schema", title: "Frontmatter and OKF schema", scope: "Properties table, schema validation and errors, generic YAML, x-okf-link details", srcAnchors: "src/core/frontmatter" },
  { id: "frontmatter-editing", title: "Frontmatter editing", scope: "Editing the properties table: field values, lists, booleans, enum and key suggestions, add/remove/rename, title", srcAnchors: "src/core/frontmatter, src/page/modules, src/core/mapping" },
  { id: "layout-width", title: "Layout and width", scope: "First-element gap, Margin/Auto/Full width, max content width, overflow, narrow and wide panes", srcAnchors: "src/core/preview/previewStyles, src/page/runtime" },
  { id: "theme-zoom", title: "Theme and zoom", scope: "Host themes, forced white/cream/dark modes, high contrast, zoom 70-200 %", srcAnchors: "src/core/preview/previewStyles, src/core/preview/previewToolbar" },
  { id: "toolbar-navigation", title: "Toolbar and navigation", scope: "Toolbar rows and collapse, sticky headings, TOC, Back/Next, anchor, title-bar and Quick Open entries", srcAnchors: "src/core/preview/previewToolbar, src/page/modules" },
  { id: "block-editing", title: "Block editing", scope: "Edit mode, block editors, keyboard, undo, insert points, move, selection, clipboard", srcAnchors: "src/page/modules, src/core/mapping" },
  { id: "palette-slash", title: "Edition palette and slash menu", scope: "Palette modes, popups, shortcuts, link panel, figure form, slash menu, image pick and paste", srcAnchors: "src/page/modules/editPalette, src/page/modules/editActions" },
  { id: "table-editing", title: "Table editing", scope: "Cell editors, cell bar, Tab/Enter navigation, minimal diffs", srcAnchors: "src/page/modules, src/core/mapping" },
  { id: "review-annotations", title: "Review annotations", scope: "Comment and TODO chips, review threads, sidecar, orphans, incoming changes", srcAnchors: "src/core/comments, src/page/modules/incomingChanges" },
  { id: "lifecycle-sync", title: "Lifecycle and sync", scope: "Open, refresh, reload and restore, Open With, scroll sync, incremental patches, status pages, coexistence", srcAnchors: "src/extension.ts, src/core/preview, src/page/runtime" },
  { id: "trust-security", title: "Trust and security", scope: "Restricted Mode and standalone previews (editable, restricted reads), refused messages, CSP, resource policy", srcAnchors: "src/core/security, src/core/protocol" },
] as const satisfies readonly E2eGroup[];

export type GroupId = (typeof GROUPS)[number]["id"];

export const GROUP_IDS: readonly GroupId[] = GROUPS.map((group) => group.id);

export function isGroupId(value: string): value is GroupId {
  return (GROUP_IDS as readonly string[]).includes(value);
}

/** Position of a group in `GROUPS` (display order). */
export function groupIndex(group: GroupId): number {
  return GROUP_IDS.indexOf(group);
}

/** An integration test file that produces no screenshot, with its group and what it locks. */
export interface IntegrationTestRow {
  readonly file: string;
  readonly group: GroupId;
  readonly locks: string;
}

export const INTEGRATION_TESTS: readonly IntegrationTestRow[] = [
  { file: "test/integration/trusted-suite.ts", group: "trust-security", locks: "Trusted command preview: CSP with nonce, no unsafe-inline, KaTeX stylesheet, dirty buffer rendered, `_build` untouched" },
  { file: "test/integration/untrusted-suite.ts", group: "trust-security", locks: "Restricted Mode: editable side preview and Open With, enabled Edit button, palette-mode/image-pick/paste/move/clipboard/comment messages applied" },
  { file: "test/integration/standalone-suite.ts", group: "trust-security", locks: "File outside the workspace: editable, its folder is the resource root, schema not found, frontmatter save applied" },
  { file: "test/integration/projectFeatures.test.ts", group: "rendering-core", locks: "Webview HTML keeps links, local images/SVG, headings, admonitions, inline/display math (offline KaTeX), code directives" },
  { file: "test/integration/stockCoexistence.test.ts", group: "lifecycle-sync", locks: "Coexists with the built-in Markdown preview; status-page layout scoped by a body marker" },
  { file: "test/integration/previewEditing.test.ts", group: "frontmatter-editing", locks: "Frontmatter saves (values, lists, nullable, afterField), block edit protocol, insertion, edit lock after reload, copy-code message (+ frontmatter-e2e captures)" },
  { file: "test/integration/previewHistory.test.ts", group: "toolbar-navigation", locks: "Back/Next across documents and in-page anchors and (label)= targets; refused while a block editor is open; external links not recorded" },
  { file: "test/integration/exportHtml.test.ts", group: "toolbar-navigation", locks: "Export to HTML in the real host: command declared and registered, a cancelled warning writes no file, an accepted export writes one file with the PNG and the Mermaid diagram embedded and the relative link as text" },
  { file: "test/integration/editKeys.test.ts", group: "block-editing", locks: "Real keys in the block text box through VS Code key bindings: several undo and redo steps, select all of the box, delete line in one undoable step" },
  { file: "test/integration/fieldUndoKeys.test.ts", group: "frontmatter-editing", locks: "Real Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z in the raw YAML box of the properties table step through its typing, in the side preview and the custom editor, without undoing the document" },
  { file: "test/integration/openAtLine.test.ts", group: "lifecycle-sync", locks: "The raw text stays text in the real window: with and without the *.md association no watcher closes or replaces a tab (plain opening, jump at a line, openWith default), a plain opening under the association is a Studio tab with no marker, Open as Text turns it into a text tab; the jump under the association opens Studio at the top with no marker, the jump with the file open as text keeps the text tab and opens a Studio tab beside it" },
  { file: "test/integration/openAtLineStudio.test.ts", group: "lifecycle-sync", locks: "Open in Studio at This Line in the real window, associated and default: a Studio tab in the editor's group marked at the line, the text tab kept, no second tab when a Studio tab is open in another group; a #heading link from a Studio tab marks its target, Studio Back/Next and VS Code Go Back/Go Forward walk the history, Reopen With Text Editor and openWith default stay text, a link that opens as text keeps the source history" },
  { file: "test/integration/sourceStudioPair.test.ts", group: "lifecycle-sync", locks: "Split a Studio tab into a source/Studio pair in the real window: Split Editor right and down, Open With beside and vscode.open beside make the same pair, a text split, a split while a pair exists and a Studio tab of another document beside make none; a document opened in either pane is followed by the other in its role, a .txt file is not, the Anchor button unlinks and relinks, Open as Text keeps the pair and closing the editors ends it" },
  { file: "test/integration/openAtLineProbe.test.ts", group: "lifecycle-sync", locks: "The measured probe of every way to jump to a line (plain jump, Search, Quick Open, #L42 and #heading links, Problems, Go to Symbol), associated and default, file not open or its Studio tab elsewhere: no entry gives a Studio tab a line, nothing marks it, a default jump is a text editor at the line, and the probe leaves no tab" },
  { file: "test/integration/reverse-migration-suite.ts", group: "lifecycle-sync", locks: "Reverse migration in a window of its own: the retired open.markdownFilesInStudio seeded in the user settings.json and the .code-workspace file becomes the *.md association in both files after one activation, the retired keys are gone" },
  { file: "test/integration/saveKey.test.ts", group: "lifecycle-sync", locks: "Cmd/Ctrl+S in the side preview saves the document at once after typing: block and cell text boxes stay open and focused, a frontmatter field closes, the dirty mark goes and stays off; the custom editor save is checked in the same file" },
  { file: "test/integration/windowSwitchKeys.test.ts", group: "block-editing", locks: "Keyboard block navigation with the page itself focused (margin click) and after leaving for another editor tab: ArrowDown selects a block, the page shows no focus ring" },
  { file: "test/integration/paletteMode.test.ts", group: "palette-slash", locks: "Palette mode: setting gives the start, page choice stored per workspace and wins, invalid mode not stored" },
  { file: "test/integration/labelRename.test.ts", group: "myst", locks: "Label rename from the anchor icon: one edit, one undo, stale line refused" },
  { file: "test/integration/blockMove.test.ts", group: "block-editing", locks: "Block move from the insert bar: one swap, one undo; stale/overlapping/frontmatter/include moves refused" },
  { file: "test/integration/blockClipboard.test.ts", group: "block-editing", locks: "Copy/cut/paste blocks as exact Markdown; refusals (stale, frontmatter, include, bounds)" },
  { file: "test/integration/emptyBlocks.test.ts", group: "block-editing", locks: "An emptied block and Delete block on a real LF and CRLF file: the block goes with one separator, the line endings stay, one undo brings it back (two after an autosave)" },
  { file: "test/integration/blankLines.test.ts", group: "block-editing", locks: "A shown blank line written in place and removed on a real LF and CRLF file: the text replaces that one line, a separator is added only next to a non-blank line, only that line goes on delete, one undo brings it back" },
  { file: "test/integration/mystPickers.test.ts", group: "palette-slash", locks: "Citation and reference pickers: bounded .bib scan without node_modules, document labels" },
  { file: "test/integration/imagePicker.test.ts", group: "palette-slash", locks: "Image button dialog: relative path, opens in document folder, outside/non-image/stale refused" },
  { file: "test/integration/imagePaste.test.ts", group: "palette-slash", locks: "Pasted image written next to the document with numbered names; type sniffing; refusals write nothing" },
  { file: "test/integration/updateGlow.test.ts", group: "lifecycle-sync", locks: "Update glow ranges: none for the preview's own edit or typing in the active editor; an outside edit and an undo carry the changed lines" },
  { file: "test/integration/incomingChanges.test.ts", group: "review-annotations", locks: "Untracked file gets no incoming-change message (only the negative case is tested)" },
  { file: "test/integration/reviewComments.test.ts", group: "review-annotations", locks: "Comments file: invalid file posts nothing, valid threads posted as data, file changes followed, deletion clears. Threads in the document: followed after an outside change, an unsaved comment never overwrites another write, nothing written with preview.showComments off" },
  { file: "test/integration/inlineThread.test.ts", group: "review-annotations", locks: "Inline comment thread: reply appends one message above the closing marker with the configured author and keeps CRLF, delete removes the thread and one blank line, stale lines refused, one undo each" },
  { file: "test/integration/commentWrite.test.ts", group: "review-annotations", locks: "Create/reply/resolve/delete threads written into the document with one Undo, comments-file threads moved or deleted, author name, refusals and Restricted Mode writes" },
  { file: "test/integration/commentDraftWindow.ts", group: "review-annotations", locks: "A comment or a reply typed while another program writes the file: saved on its passage, or kept through a conflict, a Refresh and a removed thread; delete refused on a read-only comments file" },
  { file: "test/integration/consecutiveComments.test.ts", group: "review-annotations", locks: "A new comment never breaks the thread before it (reproduction played in the real editor, LF and CRLF): every thread valid and under its passage after each step, reply, resolve and delete on the first thread, the edited document restored by deleting all; a damaged document (block sharing its line with the next start marker) opens unchanged and takes a reply with nothing lost" },
  { file: "test/integration/staleRecordAfterThreadChange.test.ts", group: "review-annotations", locks: "A block's line stays right after a comment change and a patch (CR 654): after a comment created or deleted and an edit that brings the blocks back to their former lines (a delta, or the whole content), edit mode off and on, the page holds the line, block and tab attributes a freshly loaded preview holds, and no thread change falls back to a document load" },
  { file: "test/integration/commentAnchors.test.ts", group: "review-annotations", locks: "Anchors follow edits (multi-cursor), orphaning, no write while typing, dirty sidecar never overwritten" },
  { file: "test/integration/fileReads.test.ts", group: "trust-security", locks: "The host file port answers as `workspace.fs` does: files, directories, missing paths and links" },
  { file: "test/integration/genericMarkdown.test.ts", group: "frontmatter-schema", locks: "Generic (non-OKF) YAML frontmatter rendered and saved in the custom editor" },
  { file: "test/integration/dirtySnapshots.test.ts", group: "lifecycle-sync", locks: "Unsaved buffer snapshots render (no disk read), versions ordered" },
  { file: "test/integration/sourceMapping.test.ts", group: "lifecycle-sync", locks: "Rendered blocks map to source lines (admonition containers included)" },
  { file: "test/integration/diffPreview.test.ts", group: "lifecycle-sync", locks: "The side preview next to a text diff: the title button is offered on a diff of a Markdown file, the command previews the real file and opens no text editor, the preview follows a diff that becomes active and scrolls with its real file's side (side by side and inline), and a diff with no file side previews the working-tree file and moves no scroll" },
  { file: "test/integration/diffPreviewScroll.test.ts", group: "lifecycle-sync", locks: "The side preview follows the scroll of an inline diff's real-file editor (a scroll with no cursor move), and a staged-like diff (no file side) previews the working-tree file, opens no text editor and moves no scroll, side by side and inline" },
  { file: "test/integration/sidePreviewJump.test.ts", group: "lifecycle-sync", locks: "A jump (a search click, Open at a line, a Go to Line, a link, an API move with the Command kind) marks its target line in the side preview, which follows the editor: it switches to the jumped file, a cursor move never marks, the marker stays through scrolls and goes on an edit or a switch, and a Studio tab marks nothing; the kinds each move carries are recorded" },
  { file: "test/integration/lifecycle.test.ts", group: "lifecycle-sync", locks: "Panel title, no re-render without change, menu URI argument, non-Uri ignored, source dir cleanup on dispose" },
  { file: "test/integration/mystDiagnostics.test.ts", group: "myst", locks: "conf.py-driven MyST extension warnings in Problems; unrelated conf.py ignored; cleared on close; none when untrusted" },
  { file: "test/integration/serializer.test.ts", group: "lifecycle-sync", locks: "Panel restore after reload: missing-source page, two restored panels, newest follows" },
  { file: "test/integration/workspaceDisposal.test.ts", group: "lifecycle-sync", locks: "Removing a workspace folder disposes its previews without deleting sources" },
  { file: "test/integration/scroll-sync-suite.ts", group: "lifecycle-sync", locks: "Block move keeps the block under the pointer, block navigation, width-mode persistence, keyboard toggles" },
];

/** Plain JSON for the Python harness and the gallery scripts. */
export function groupsJson(): { groups: readonly E2eGroup[]; integrationTests: readonly IntegrationTestRow[] } {
  return { groups: GROUPS, integrationTests: INTEGRATION_TESTS };
}
