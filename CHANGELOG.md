# Changelog

## Unreleased

- fix: in the properties table, a text value of a field with no declared type (without a schema, or a field whose schema type the table has no control for, such as `type: object` or `oneOf`) is now edited as text and saved as typed; it was read as YAML, so `Fix for bug #12` was saved as `Fix for bug`, `Step 1: install` as a nested object and `2.0` as the number 2. Enter now saves a one-line value; to turn it into a number, a list or an object, edit the source (CR-775 keep-a-typed-front-matter-text-value-whe)
- feat: a click on a box or a labelled arrow of a Mermaid diagram offers **Edit** next to **Comment**, with the hint "Double-click to edit", and the text is now edited where the label stands, in its font and colours, wrapping as you type (CR-771 edit-button-in-the-diagram-tooltip-natur)
- fix: while a preview draws its first page, VS Code reporting its unchanged file as changed, or a colour theme change before that page is handed to the webview, no longer sends a second full page, which could leave the preview on a page that does not update (if that first page cannot be built or shown, the preview still renders again); a theme change while that page is still loading still sends one (CR-768 fix-the-theme-zoom-reduced-motion-red)
- feat: in VS Code, in reading mode, a double-click on a box or a labelled arrow of a Mermaid diagram kept in a `.mmd` file opens a field to edit its text too: Enter writes it in the file and saves it, the comment threads on the element follow in the document, and undo in the `.mmd` file takes the text back; a file with unsaved changes is not written, and with comments hidden or turned off a click opens the file as before (CR-765 edit-the-text-of-a-diagram-kept-in-a-mmd)
- fix: a Mermaid `.mmd` file that starts with a byte order mark above a frontmatter gives its elements again, so they can be commented (CR-765 edit-the-text-of-a-diagram-kept-in-a-mmd)
- chore: Vega charts are now rendered with Vega 6.4.6 and vega-interpreter 2.3.6 (CR-759 update-vega-to-6-4-6)
- chore: math is now rendered with KaTeX 0.19.8 (CR-758 update-the-dependencies-dependabot-canno)
- fix: a `$ref` to one definition of another schema file, such as `base.yaml#/$defs/x`, now gives the field that definition, and any number of such references work; a schema that did not validate before can now report problems, and a `#/...` reference written inside another file now reads that file, not the main schema (CR-762 schema-ref-and-reserved-field-bugs)
- fix: a field named `__proto__` listed in `tooltip_shows_fields` or `preview_shows_fields` now shows with the link, like any other field (CR-762 schema-ref-and-reserved-field-bugs)
- fix: a `(label)=` line in a footnote no longer makes the footnotes disappear from the preview, and a label nested in a list, quote or directive stays inside it (CR-764 gaps-left-around-sample-insertion-and-la)
- fix: inserted samples land at the right place around labels, link definitions, footnotes and directive fences, and the table actions leave the lines under a table alone (CR-764 gaps-left-around-sample-insertion-and-la)
- fix: with your own PlantUML JAR or command, a box that an `!include` draws no longer takes a comment meant for the box of the diagram; the Studio reads the included files as it does for the built-in engine, and offers no box and no group when one of them is not read (the standard library, a URL, a missing file) (CR-763 gaps-of-plantuml-element-comments)
- fix: the built-in PlantUML engine no longer draws a diagram as the type of the diagram drawn before it: a diagram of 10 lines or more could show a wrong drawing on a page with a diagram of another type (CR-763 gaps-of-plantuml-element-comments)
- fix: in a PlantUML diagram, a link written in a branch of `!if` that is not taken no longer takes the comment of the link that is drawn; such links are picked only when the drawing tells which one it drew (CR-763 gaps-of-plantuml-element-comments)
- fix: in a PlantUML sequence diagram, a participant first written after `newpage`, drawn on the first page, can now be commented; version 0.3 of CFM names it (CR-763 gaps-of-plantuml-element-comments)
- fix: a link pressed in the preview while a block or table cell editor is open now saves and opens the link, instead of sometimes ignoring the click (CR-767 fix-the-three-reds-around-main-at-001565)

## 1.19.0 - 2026-12-31

- feat: a comment can name a box, an arrow or a group of a PlantUML diagram kept in a `.puml` file too, as on one written in the document: a click on an element comments it, a click beside every element or with Ctrl or Cmd opens the file as before, nothing above the first `@start` line or included by the file takes a comment, and the file is never written (commit 75973dbb4, CR-734 comment-an-element-of-a-plantuml-diagram, PR #922)
- feat: in reading mode, a double-click on a box or a labelled arrow of a Mermaid diagram written in the document (flowchart, sequence, class, state or ER) opens a field to edit its text: Enter writes it, Escape cancels, the comment threads stay on the element, and a text that cannot be written without changing the diagram is refused with its reason (commit 370fe8d91, CR-753 edit-the-text-of-a-mermaid-box-or-arrow, PR #914)
- fix: the frontmatter check now treats a field or schema name like a built-in member of an object (`constructor`, `toString`, `__proto__`) like any other name, and applies a keyword written beside a `$dynamicRef` under `not`, so it can judge a document differently than before (commit 9a57a74cd, CR-755 carry-the-four-dependabot-updates-in-the, PR #921)
- chore: math is now rendered with KaTeX 0.19.4, and Vega charts with Vega 6.4.5 and vega-interpreter 2.3.5 (commit 9a57a74cd, CR-755 carry-the-four-dependabot-updates-in-the, PR #921)
- feat: a comment can name a box, an arrow or a group of a PlantUML sequence, class, state, component, use case or deployment diagram written in the document, as on a Mermaid diagram: a click on an element comments it, and it is highlighted and found again when the diagram changes; comments on an element are checked with the built-in engine only, and with a PlantUML JAR of your own that counts the lines in another way a click can land on a neighbouring element; version 0.2 of CFM defines these targets (commit 066a264f0, CR-733 comment-an-element-of-a-plantuml-box-and, PR #906)
- fix: in the embedded Studio, `refresh()` now also draws again a PlantUML diagram whose included file changed; it showed the old drawing (commit 75973dbb4, CR-734 comment-an-element-of-a-plantuml-diagram, PR #922)
- fix: a palette or slash menu action that inserts a sample block, with the caret in a list, a quote, a code, math or HTML block, a definition list or a table, now puts the block after the whole of it instead of cutting it in two, and after the block a `(label)=` line names instead of between the two; **HTML table** and **Table with caption** on the table of a list item keep the table inside the item (commit b0b3f5e03, CR-752 a-sample-inserted-inside-a-container-goe, PR #912)
- fix: the Copilot canvas plugin now carries js-yaml 4.3.3 (it was 4.3.2), which fixes the advisory GHSA-2xrw-5p2q-h55j: some YAML text could make js-yaml use all the memory of its process; the VS Code extension and the embedded Studio do not carry js-yaml (commit 42b333883, CR-754 update-js-yaml-past-its-advisory-so-ci-p, PR #919)
- fix: with your own PlantUML JAR or command, more diagrams that would read a file outside the workspace folder are now refused before PlantUML starts; a diagram whose file read Studio cannot follow is refused too, even when the file is inside the folder: write its path out in full. This stays a check of the diagram's text, not a guarantee. A preview stall on a very long diagram line is fixed too (commit a9ca89d26, CR-751 harden-the-file-read-check-of-plantuml-d, PR #913)
- fix: a closing context tag such as `</context>` no longer shows as text when its opening tag is written directly under a line of text; the content shows as before, with no panel (commit 9108e58b3, CR-736 context-tags-leave-stray-source-by-an-al, PR #908)
- fix: in a full Vega chart, a text mark with no colour of its own now takes the text colour of the theme instead of black, so tree labels can be read on a dark theme; such labels drawn on coloured marks change colour too, and `fill: {value: black}` on the text mark keeps them black. The Vega tree example of the writing skill now draws links that reach their nodes and cross no label (commit c2f9ebc88, CR-749 vega-tree-diagrams-are-hard-to-read-and, PR #905)
- fix: in edit mode, in front of a horizontal rule, the Delete block and move buttons of the insert bar now end above the zone of the rule, so a click just above its line opens the rule instead of moving or deleting the block above (commit 588bdf38b, CR-746 fix-three-editing-gaps-rule-button-sampl, PR #901)
- fix: a palette or slash menu action that inserts a sample block, such as Collapsible, Table or Mermaid diagram, with the caret in the middle of a paragraph now puts the block after the paragraph instead of splitting it (commit 588bdf38b, CR-746 fix-three-editing-gaps-rule-button-sampl, PR #901)
- fix: two crafted documents no longer stall or crash the preview (case 1: fences; case 2: emphasis), and two further crashes of the preview are fixed too (commit fe8faaf1a, CR-744 two-crafted-documents-still-stall-or-cra, PR #903)
- feat: a comment can name a box, an arrow or a group of a Mermaid diagram kept in a `.mmd` file, as on a diagram written in the document: a click on an element comments it, a click beside every element or with Ctrl or Cmd opens the file as before, and the file is never written; a diagram file now counts in the rank of the diagrams between the markers of a comment (commit e88c84058, CR-732 comment-an-element-of-a-mermaid-diagram, PR #891)
- fix: a file dropped on the preview and refused now says why in a short notice by the insertion bar, not only to screen readers (commit cea3e07f6, CR-743 refused-drop-notice, PR #897)
- fix: with your own PlantUML JAR or command, a diagram that reads a file outside the workspace folder through `!includeurl`, an include written with no space, an image tag with a space or `src=`, or `sprite` is now refused before PlantUML starts, as `!include` and the image tag with a colon already were; so are scheme-like names that PlantUML opens as files, an image tag written inside another, an image path that hides a character with `~`, and an include that starts at the home folder (commit 27cd6f626, CR-724 tool-chain-minor-points, PR #876)
- fix: installing the agent plugin with Claude Code or Codex now takes the skills of the last release, not those of the latest commit of the repository (commit 9b7d6a33c, CR-724 tool-chain-minor-points, PR #876)
- perf: on a long document, Studio does less work after each keystroke: only the changed part is searched again for files and tags, and the renderer sends the page once instead of twice (documents of about 2 MB, preparing and posting the page after a one-word edit: 19 ms → 11 ms in prose, 29 ms → 17 ms in a mixed document; medians in Node, outside VS Code). The time from keystroke to preview as a whole does not measurably change (commit 0cb6e9ed0, CR-726 keystroke-moves-chunks-not-the-whole-doc, PR #885)
- fix: on a long document, a picture file added or removed now shows in the open preview while the text of its block is unchanged; the warning for a file removed from such a document is no longer listed twice (commit 0cb6e9ed0, CR-726 keystroke-moves-chunks-not-the-whole-doc, PR #885)
- fix: in a list, an Arabic or Hebrew item now has its bullet, number or box on the right, beside its text, in the preview and in an exported HTML file; the code, tables and other blocks of such an item stay left-to-right, and in any Arabic or Hebrew text inline code, formulas and code blocks are no longer painted with their punctuation moved; export again a file exported before (commit 4b1c57284, CR-737 right-to-left-list-bullet, PR #890)
- fix: a `{code-cell}` no longer shows a `+++` line above its code (commit 9576e5cb8, CR-735 a-code-cell-shows-no-stray-line, PR #886)
- feat: a comment can name a box, an arrow or a group of a Mermaid sequence, class, state or ER diagram too, as on a flowchart: a participant, a message, a class, a relation, a state, a transition, an entity or a relationship is picked in the drawing, highlighted and found again when the diagram changes; version 0.2 of CFM defines these targets (commit b3ebd250c, CR-731 comment-an-element-of-the-other-diagram, PR #881)
- perf: on a long document with many comment threads, listing the threads and adding a comment no longer freeze VS Code; the reading of the document now runs in the background (2 MB document with 400 threads written in it, longest time the extension was busy without answering: listing 3.2 s → 0.02 s, a new comment 4.4 s → 0.03 s; medians of 3 in Node, on one loaded machine) (commit 528ffc805, CR-728 comment-threads-off-the-host-thread, PR #874)
- perf: coming back to the preview no longer searches the whole workspace once for each wiki link in view, and typing in the find bar no longer reads the whole page at each character; the tooltip and the warning icon of a wiki link can now be one return to the preview late, while a click still searches (20 wiki links among 10,000 files, from the return to the last answer in a real VS Code window: 171 ms → 38 ms; find bar on a 2 MB document in headless Chromium, each character after the first: 168 ms → 32 ms, the search after a one-paragraph edit: 162 ms → 48 ms; medians, on one machine) (commit 4c363421c, CR-725 wiki-links-and-find-bar-repeated-work, PR #873)
- perf: in edit mode, placing the blank-line blocks no longer searches every block of the document for each run of blank lines, so a large document with many runs no longer freezes for seconds; the blocks go to the same places. On a generated 2 MB page with 500 runs, turning edit mode on went from 6.1 s to 0.18 s and a one-word edit next to a run from 20.3 s to 0.22 s; on a 1 MB page with 1,000 runs, from 6.7 s to 0.15 s and from 19.2 s to 0.23 s (medians of 3 loads of the real preview page in headless Chromium, not a VS Code window, on one Windows 11 machine) (commit f526fb954, CR-730 blank-run-placement-without-block-loops, PR #872)
- perf: several smaller costs of the preview are gone, with the same pages: in the Auto width mode, the first measure of a page of 2,000 tables takes 0.5 s instead of 6.7 s; a preview left visible for more than 5 minutes no longer waits for a new render thread at the next edit (0.9 s → 0.04 s on a 0.6 MB document), the thread stopping only 5 minutes after the last preview is hidden or closed; 16,000 footnotes render in 3.6 s instead of 12.9 s; a 200 KB line of `` ` $ `` is read in 6 ms instead of 1.8 s, and a 100 KB line holding a long run of backticks in 5 ms instead of 40 s; the Git user name of a comment is read once per repository, and again when the Git state or a setting changes or a preview opens, so a change made with `git config` alone shows at the next of these (figures in Node or Chromium, on one machine) (commit 363ad3455, CR-729 remove-six-smaller-costs-of-the-renderer, PR #877)
- fix: a document with thousands of nested tags renders instead of failing: with unclosed `<div>`, `<span>` or `<details>` lines, or nested `:::{note}` lines, the page is cut at the usual marker where the nesting is too deep; a long run of unclosed `<p>` or `<li>` lines, which the page does not nest, is shown whole, with no marker (commit 363ad3455, CR-729 remove-six-smaller-costs-of-the-renderer, PR #877)
- fix: with no `comments.authorName`, a new comment is signed with the `user.name` of your global Git configuration when the repository sets none; it carried your operating system user name. Comments already written do not change (commit 363ad3455, CR-729 remove-six-smaller-costs-of-the-renderer, PR #877)
- feat: Studio draws Mermaid diagrams with Mermaid 13 (it was Mermaid 12). What you may see change: labels are now text in the picture, arrow labels have a rounded border and pictures differ a little in size; in a label, HTML other than `<br>`, bold, italic, underline, subscript and superscript tags and links, such as `<span style>`, `<code>` or `<img>`, and `fa:` icon names are shown as written; a source of more than 50,000 characters shows Mermaid's limit in the error box instead of a picture saying so; a flowchart of up to 5,000 arrows is drawn (it was 500), and its boxes, arrows and subgraphs take their own comments up to 500 arrows, as before; error messages give the line and the column; a mindmap with no layout of its own is arranged differently, as a tree on both sides of its root (it was spread around it); a sequence diagram keeps its text sizes, now follows `sequence.actorFontSize`, `messageFontSize` and `noteFontSize` in its configuration, and may wrap the title of a loop or another frame on two lines; on a dark theme the done, active and critical bars of a Gantt chart are darker, so their labels can be read; in Windows high contrast (forced colours) a diagram looks as it does without it: it is drawn in the colours of the preview theme, on that theme's background (the browser no longer repaints its labels); on a dark theme every attribute row of an entity can be read (every other row was light text on light grey). ELK stays the default layout of the diagrams that used it, a swimlane keeps its lanes, and `layout: elk`, the hand-drawn look and `$$` math work as before (commit b554c895b, CR-717 upgrade-mermaid-13-and-test-electron-4, PR #858)
- fix: in the find bar, a Replace all that leaves the text as it was, by the same text or by `$&`, now makes the first match current, as any other Replace all does; the page does not move (commit 188c20977, CR-723 replace-all-without-change-keeps-the-cur, PR #866)
- feat: the new setting `markdownOkfSchemaStudio.preview.hiddenComments` hides the gray chips of the HTML comments that start with a listed prefix, such as `markspec:`; the embedded Studio takes the same list with the `hiddenComments` option and the `setHiddenComments` method (commit c055fb2f6, CR-720 hide-technical-html-comments, PR #861, issue #828)
- fix: the preview checks the real place of a file dropped from the Explorer before reading its title: a disguised path, or a link that leaves the workspace, no longer brings in a file from outside; no way for a document to abuse this was found, and a file behind a link that leaves the workspace is no longer accepted (commit 9cad4e89c, CR-722 keep-files-dropped-on-the-preview-inside, PR #864)
- fix: a file or folder whose name starts with two dots, such as `..drafts`, is no longer taken as outside the folder that holds it: at the top of a workspace folder, its document gets a preview and takes a pasted image (commit 9cad4e89c, CR-722 keep-files-dropped-on-the-preview-inside, PR #864)
- fix: the same now holds for images, includes, links, frontmatter links and `conf.py`: a file or folder whose name starts with two dots is read, opened and found there as any other, where it was refused or ignored; a preview with restricted reads still refuses it, as it refuses every name that starts with a dot (commit 46368e1f4, CR-748 accept-names-starting-with-two-dots-in-t, PR #904)
- fix: in the find bar, a match you move to after Replace, once the new content is shown, now stays current when the answer to the replacement arrives late (commit 2567b41b6, CR-721 late-replace-answer-moves-the-current-match, PR #863)
- fix: what you copy or drag from the preview no longer carries the path of the document, and an exported page with a PlantUML file no longer carries the path of that file; export again a page exported before. A copied local image now pastes as its alternative text (commit adea5c41d, CR-719 raw-copy-leaks-the-local-document-path, PR #859)
- fix: a GitHub alert between context tags no longer hides itself or the text after it: it renders in its panel, under a heading, in a list item or a definition, with spaces or indentation around a tag line, or with text right after the closing tag (commit 3564c36da, CR-710 walks-myst, PR #848)
- fix: a `{csv-table}` with no `:header:` and no `:header-rows:` has no header row (commit 3564c36da, CR-710 walks-myst, PR #848)
- fix: a card of a grid shows its header above its title, as a card on its own does and as MyST does (commit 3564c36da, CR-710 walks-myst, PR #848)
- fix: context tags in a list item with no blank line around their content are drawn as a panel, instead of being lost (commit 3564c36da, CR-710 walks-myst, PR #848)
- fix: context tags with no blank line around their content are drawn as a panel in an included document too, and a `+++` line inside a panel of an included document no longer stops the preview (commit 3564c36da, CR-710 walks-myst, PR #848)
- fix: a review comment of a comments file now stays on its text when you type or paste lines at the start of its line, or remove the line just above it (commit 95256abcd, CR-707 walks-review, PR #849)
- fix: in edit mode, a review comment around a whole block no longer highlights the buttons of the insert bar too (commit 95256abcd, CR-707 walks-review, PR #849)
- Test-only: no behaviour change; three review requirements now say what the preview does (a resolved orphaned comment says ", resolved"; a comment over 10 000 characters is dropped with no message, a blank one is answered; in edit mode the change marks, removed-lines marker included, stay visible but cannot be clicked) (commit c7eed1552, CR-707 walks-review, PR #849)
- fix: after you type in a block in the preview, one Undo now takes back everything typed in that editing session, not only the part saved last; this needs a text editor that shows the document, and with none beside the preview Undo still takes back one automatic save at a time, as before (commit 88acf08d1, CR-705 strs-walks-editing, PR #847)
- fix: with your own PlantUML JAR, diagrams are now drawn on a Linux machine whose display Java cannot open (a virtual, forwarded or other user's display): each showed "PlantUML exited with code 1 … Can't connect to X11 window server" instead of its picture; Java is now started without a display (commit 7dabbed2c, CR-704 use-case-walks-diagrams, PR #845)
- fix: with animations on (the default), PlantUML, Excalidraw and draw.io diagrams now follow the theme button of the toolbar, and Mermaid edge labels and the series colours of charts no longer keep those of the theme before (commit 3bd1e4899, CR-704 use-case-walks-diagrams, PR #845)
- fix: after a window reload, the side preview comes back where you were reading, instead of a few lines earlier when the editor's sticky scroll is on (commit 1b846272f, CR-703 walks-workspace, PR #844)
- perf: a very long line of `[^` or of `[`, and a very long citation key followed by a line break, no longer hold the preview for seconds in the search for wiki links and citations; pages are unchanged, and a line of 200 KB of `[` still takes about half a second to parse (render of a 260-line document holding the line, 100 KB of `[^`: 5.0 s → 0.2 s, of `[`: 10.8 s → 0.2 s, a key of 100 KB: 24.5 s → 0.1 s; medians in Node, on one machine) (commit 3c4322ff2, CR-701 wiki-citation-scans, PR #843)
- feat: in reading mode, click a box, an arrow or a subgraph of a Mermaid flowchart to comment on that element (a dotted outline shows it first), and move a thread to another element with **Set target**; the diagram source is not changed (commit 056bb573c, CR-698 pick-an-element-of-a-flowchart, PR #842)
- fix: the Copilot canvas no longer lets Copilot add a reply to a comment thread you have resolved; the reply is refused with a message and the file is left as it was (commit b2d72fc16, CR-700 walks-delivery, PR #841)
- feat: the preview shows a review thread on one box, arrow or subgraph of a Mermaid flowchart, highlighted in the drawing and found again when the diagram changes, else marked "Target not found"; version 0.2 of Collaborative Flavored Markdown (CFM) defines this form (commit 100129415, CR-696 comments-on-an-element-of-a-diagram, PR #837)
- Test-only: `just perf-campaign` also times a keystroke on a generated document of about 400 render chunks, so that a return of the slowdown on very large documents is seen in a real VS Code window (commit 9bdf633ce, CR-694 campaign-400, PR #839)
- perf: some steps that read a very long line or a long run of labels no longer take a time that grows with the square of its length: in a 514-line document (8,514 lines with the labels), the cut of the document for a line of 100 KB went from about 4 s for unclosed footnote openings (`[^`), 7 to 8 s for spaces after `:name:` and 16 to 17 s for `[` beside a link definition to 2 ms or less, and placing the anchor icons of 8,000 consecutive labels went from 0.2 s to 10 ms or less before a paragraph and from 1 s to 13 ms or less before a heading (one machine); pages are unchanged (commit e9cea7d4f, CR-693 long-line-scans, PR #832)
- perf: in edit mode, placing the blank-line blocks reads the page a fixed number of times, however many runs of blank lines are inside lists, quotes, admonitions or cards (reads for one placement of 50 runs: in lists inside admonitions 151 before, 1 after; in list items or cards 101 before, 1 after; in quotes or admonitions 51 before, 1 after; whole content render with 50 runs in lists inside admonitions 455 before, 5 after) (commit 17f10de55, CR-692 blank-run-scans, PR #830)
- fix: a chart could make an exported HTML file contact a remote server when it was opened, although no script ran; the file now carries its own security policy and no remote reference but its links, and a file exported before must be exported again to be protected (commit 2ccccff6e, CR-688 export-remote, PR #820)
- perf: typing in a document larger than the preview's caches (more than 256 chunks) no longer renders and sanitizes the whole document again at each edit, and a document of more than 400 code blocks is no longer highlighted again whole; the preview keeps everything of the document rendered last, so its memory grows with that document (one-word edit in a document of 400 chunks, 44,800 lines: render 2.0 s → 45 ms, sanitizing 441 ms → 23 ms; second render of 1,600 code blocks: 136 ms → 43 ms; medians in Node, on one machine) (commit 44bab38ad, CR-687 cache-cliff, PR #817)
- perf: a document with thousands of `(label)=` lines, or with one very long line of tags that are never closed, no longer holds the preview for seconds in two of its steps; pages are unchanged, and other very long lines can still be slow (giving the anchor icons their ids, 8,000 labels: 7.9 s → 7 ms; reading the tags of a 200 KB line of `<a `: 5.5 s → 1 ms; each step timed alone, on one machine) (commit 87315de39, CR-686 linear-scans, PR #815)
- perf: in edit mode on a large document, an arrow key, Enter or Escape with no editor open, and a click on another block while an editor is open, no longer read the whole page once per block (2 MB document, real VS Code window, median: arrow key to the new selection 132 ms, was 60 s; click on another block with a changed editor open to its editor, 2.1 s, was 11.3 s) (commit 430a291d6, CR-685 page-scans, PR #813)
- fix: some lines of C# no longer hold up the preview: a line such as `f(var .var .var …` of 140 characters, or `((((a<(a)>v)x){} ((a<(a)>v)x){} …` of 240, took a minute or more to colour, as did a short binary literal such as `0b1_1_1_…z`, and now takes milliseconds, as do lines with several long runs of spaces, which took over 15 seconds; a line of 3,000 characters, the longest that is coloured, with a very long name in a non-Latin script can still take several seconds, as before (4.1 to 7.2 s measured on a loaded machine); the colours are unchanged (commit 98d52a9f2, CR-684 csharp-line, PR #819)
- fix: Replace in the find bar now shows the next match: the page scrolls to it and stays there when the content is rendered again, replacing the last match goes to the first one, and a replacement by the same text moves on to the next match without writing anything (commit d24879a64, CR-679 replace-then-next-match-out-of-view, PR #802)
- fix: the colours of a code block no longer depend on how busy the machine is: part of a line could be left plain, and stayed so; a line of more than 3,000 characters (1,000 in Markdown, Haml and any block but JSON that holds the start of a Ruby `HAML` heredoc such as `<<~HAML`; 20,000 in JSON) is now shown as plain text, and the other lines keep their colours (commit de52a4cf5, CR-678 tests-that-fail-once-under-load, PR #801)
- fix: closing the find bar or a confirmation or picker no longer scrolls the page back to what had the focus, so it stays on the match or where you were reading; and right after the page changed height, a radio option chosen with the arrow keys, a tab, a list field item, the block you return to with Shift+Tab from its Copy button and the reply box no longer leave the window (commit 24afb542e, CR-677 page-focus-scrolls-taken-back, PR #800)
- fix: a review comment or reply is no longer lost when the document changes while you write it: a new comment follows its passage when the outside changes did not touch it, else the box keeps your text and offers **Select again**; typed text also survives a preview reload, hidden comments and a removed thread; a failed comment action says what could not be done with a short reason; the Copilot canvas applies your edit again over a change of other lines instead of stopping on a kept draft (commit 8a51fd970, CR-671 concurrent-comment-edits, PR #793)
- perf: with the comment threads stored in the Markdown file itself, saving a comment on a large document with many threads is faster (2 MB, 400 threads: Save to highlight median 1531 ms, was 5046 ms, measured in a replica of the page and the host, not in a VS Code window) (commit 9b233b07a, CR-668 save-slow-with-threads-in-markdown, PR #786)
- perf: a diagram you edit while it is on screen is redrawn before the offscreen diagrams that were already waiting, in Mermaid, PlantUML, charts, draw.io and Excalidraw (time from the edit to the new picture, median 2.9 s → 1.6 s for Mermaid and 4.3 s → 2.1 s for PlantUML with the built-in engine, one run); a failure in the step that prepares the drawing (reading the theme, loading the engine) no longer makes the page retry without end: the waiting diagrams are dropped and the failure is reported once (commit 2fe7f5d46, CR-661 diagram-queue-edited-visible-diagram-waits, PR #780)
- fix: long runs of spaces, digits, brackets or unclosed tags, and toctree glob patterns with many wildcards, no longer slow the preview down in the scans this change rewrites; pages are unchanged, except that a toctree glob pattern with a class starting with `]` (such as `[]a]*`) now matches no document (commit ae0f09d9e, CR-666 cyber-medium-2, PR #783)
- fix: a document with a crafted comment thread or SVG style no longer freezes the Studio or runs it out of memory; every document reads as before (commit 2c71f88b9, CR-665 read-hostile-comment-threads-and-svg-styles, PR #782)
- fix: the Strikethrough button on a word between two single tildes glued to the text, as in `5~10~20`, now strikes it: `5~~10~~20` (also when only one of the two tildes is glued, as in `~x~y`); a press always strikes (commit c65c2bebd, CR-656 gfm-gaps-leftovers, PR #764)
- fix: a Markdown comment line (`% text`) whose text held `-->` could end the comment early and let markup from its text into the preview (a textarea or an image, and a textarea could swallow the paragraphs after it). This is a security fix: no script ran, the sanitizer still removed scripts and event handlers, and the text now always stays inside the comment, as the stock MyST writer does (commit 4ef3610c0, CR-655 mdoc-comment-escaping-attack-test, PR #770)
- fix: dragging the start or end grip of a comment on text now follows the pointer character by character, without the highlight jumping to the end of the block or shrinking to one character and back (commit e2099325d, CR-651 edge-grip-flicker, PR #760)
- fix: a new comment no longer breaks the comment thread written just before it: when the new passage opens the block right after a thread, its start marker gets a line of its own, so both threads stay under their passages and Reply, Resolve and Delete keep working; a document already damaged this way reads correctly again when opened, with no message lost and nothing written by opening it (commit 572676284, CR-652 orphan-thread, PR #761)
- fix: a comment on the first word of a nested paragraph, list item, footnote, card or note, or on a word of a note's title, now highlights exactly the selected word and keeps both grips, and the grip can be dragged back to the first character of a block; the start marker goes where the word's line allows (right before the word, after a heading mark, table pipe or task box, alone above the word, or alone after a list or footnote mark with the text on the next line), so the page does not change; comments written by earlier versions read right at once and are rewritten into these places at the next save (commit 5dc592915, CR-653 nested-first-word, PR #768)
- fix: marketplace installations of the Copilot plugin include the prebuilt Studio canvas; existing installations can update without changing the plugin version. Future releases carry the catalog pin in the release PR (commit 45380b62a, PR #758).
- perf: on a large document, the comment box opens faster, and Save with many review threads is faster (2 MB: comment box median 21 ms, was 213 ms; Save to highlight median 936 ms, was 1730 ms; 500 kB: comment box 8 ms, was 57 ms; Save 263 ms, was 322 ms) (commit f2fe0bfdf, CR-663 perf-findings-after-campaign-2026-12-19, PR #781)
- fix: the comment box now opens on a page that holds a `% comment` line, wherever the line is (the Comment button showed and the box did not open), and copying a selection there puts its Markdown on the clipboard (commit 1a2297ed3, CR-667 comment-box-stays-closed-with-percent-line, PR #787)
- fix: searching the preview for text that is only in a folded section now scrolls to the match (the section unfolded and the page stayed where it was); also, when the height of the page had just changed, a find match, a selected block, a heading of the contents column or a link you asked for is no longer taken back or left at the wrong place (commit 03506bdaa, CR-675 page-own-scrolls-taken-back, PR #792)
- fix: the review skill and the Copilot canvas guide of the two skills now tell the agent that the content of a watched file can ask only for an edit of that file or a reply, and to ask you in the chat, quoting the passage, before anything else, such as a command, another file, a web or network request, a git or forge action or a change of its own settings or instructions, and to open the picture of a comment thread with no question only when it is in the folder of the file or below (commit bf85fcacd, CR-689 review-scope, PR #821)
- fix: the Copilot canvas now tells Copilot, in the notification of a new comment and in the description of its `comments` action, that a comment can ask only to edit the open Markdown file or to reply, and to ask you in the chat before anything else; the picture a thread is about is named as an exception when it is an image file in the folder of the document or below (commit ab9bf227a, CR-691 canvas-text, PR #826)
- fix: in a Studio embedded in a web application, the undo, redo, select all and delete line keys now work in a block or table-cell text box, instead of doing nothing (commit 2bbbfd56d, CR-713 walks-embed, PR #855)
- fix: following a link in the preview, or clicking one in edit mode, no longer scrolls the page to the top first, so **Back** returns to the line you left instead of the start of the document; an external link clicked in the preview is now opened by the extension only, no longer by VS Code as well, so in edit mode a plain click on it only edits its block (commit 4d89523e3, CR-708 walks-preview, PR #850)
- fix: closing the preview while the save dialog of **Export to HTML** is open no longer shows a false "Could not export the page" error after the file is written (commit 780c0c279, CR-708 walks-preview, PR #850)
- fix: after the properties table has been updated in place, as when you edit the frontmatter, the preview no longer reloads the whole page to show the next change of the document (commit b9c9ee7ce, CR-712 walks-frontmatter, PR #854)
- fix: a frontmatter link that has the keyboard keeps it, with its tooltip, when the preview updates the properties table, and the tooltip of a link out of view no longer closes as the page scrolls to it (commit e349f3787, CR-712 walks-frontmatter, PR #854)
- fix: in edit mode, Alt+ArrowUp or Alt+ArrowDown pressed in a table cell editor is no longer passed on to VS Code; it moves nothing (commit da0de58a7, CR-709 strs-scenarios-editing, PR #871)
- fix: in edit mode, a block move that got no answer no longer leaves its insert bar marked as pending (commit da0de58a7, CR-709 strs-scenarios-editing, PR #871)
- fix: in edit mode, keyboard navigation no longer enters an included block held by an admonition or another container; it passes over it, as at the top level (commit da0de58a7, CR-709 strs-scenarios-editing, PR #871)
- fix: a GitHub alert in a document with lone CR line endings is now rendered as an alert (commit da0de58a7, CR-709 strs-scenarios-editing, PR #871)
- fix: in edit mode, blank lines inside a code or math directive are no longer shown as blank-line blocks (commit da0de58a7, CR-709 strs-scenarios-editing, PR #871)
- fix: rich text pasted as Markdown keeps the blank lines inside its code blocks (commit da0de58a7, CR-709 strs-scenarios-editing, PR #871)
- fix: Inline code beside a lone backtick no longer writes a broken run of backticks; it now makes no edit (commit da0de58a7, CR-709 strs-scenarios-editing, PR #871)
- fix: a copy of a selection inside, from or to the current side of a side-by-side card now puts its Markdown on the clipboard, as for any block, instead of the shown text or of a Markdown without that block (commit da0de58a7, CR-709 strs-scenarios-editing, PR #871)
- perf: the first preview of a window opens with less waiting, mostly in a large workspace: the render thread is started before anything else, a document with inline code and no code block no longer loads the code highlighter, files are read straight from disk, and the first render no longer waits for the typing delay or for the preview column to be locked; every render still runs in the background thread (commit 20fbd9c68, CR-742 faster-first-preview-in-a-large-workspac, PR #898)

## 1.18.0 - 2026-12-18

- perf: saving a comment on a large document with review threads no longer reloads the page, and Save and the comment box are faster (2 MB: Save to highlight median 1671 ms, was 2950 ms; comment box median 215 ms, was 487 ms; 500 kB: Save 303 ms, was 369 ms; comment box 57 ms, was 113 ms) (CR-649 comment-on-a-large-document-no-reload-cheaper-save-and-compose-box, PR #755)
- fix: the preview no longer jumps after a comment action (reply, resolve, reopen, delete, or the first action on a thread of a comments file) when the source editor is beside it and scroll sync is on: the highlight and its popover stay in view (CR-648 comment-action-does-not-scroll-the-preview, PR #754)
- fix: in the embedded Studio and the Copilot canvas, a comment on a frame drawn on an image is saved, and its frames can be changed, when the application gives real image addresses; every Save answered "The document changed meanwhile" (commit 0c7d6975, CR-645 fix-embed-image-frame-comment-address, PR #750)
- feat: the Copilot plugin includes a source-built Studio canvas for workspace Markdown files, with the real block editor, Markdown comments, guarded on-disk saves, external-file refresh and opt-in same-thread Copilot replies; macOS, Windows and Linux are targeted by one portable implementation (commit 54b19534, PR #742, issue #605)
- fix: a comment thread whose markers surround a whole code block is highlighted on the block (an outline you click to open the thread, with its badge below) and no longer listed as orphaned; the CFM 0.1 example 20 states it (commit 6216f60f, CR-638 thread-on-whole-code-block-orphaned, PR #743)
- feat: drag the start or the end of a comment on text: a grip at each end of the highlight, shown when the comment popover opens and while the pointer or the keyboard focus is on the highlight, moves that edge to another character of the same block, in one undo step (commit 8cbd4286, CR-629 move-a-text-comment-edges, PR #744)
- feat: the Markdown the Studio renders closes more of the gap with GitHub Flavored Markdown. A bare e-mail address, a `mailto:` address and an `xmpp:` address are links (`lodash@4.17.21`, `react@19.0.0-rc` and `pkg@1.x` are not: an address is a link only if its last character is a letter and the part after the `@` does not start with a digit, which is stricter than GitHub, where the first two are links); one or two matching tildes strike, three or more do not, and a single tilde between two letters or digits does not strike, so `5~10 and 20~30` stays as written; a written `<title>`, `<textarea>`, `<style>`, `<xmp>`, `<iframe>`, `<noembed>`, `<noframes>`, `<script>` or `<plaintext>` tag is shown as text, as on GitHub. Three visible changes in existing documents: in `git@github.com:org/repo.git` the part `git@github.com` is now an e-mail link, as on GitHub (a code span keeps it as text); `www.example.com` now opens as `http://www.example.com`, and a `<style>` or `<script>` written in a document now shows as text where it used to vanish; `xmpp` joins `http`, `https` and `mailto` as an address the preview opens (commit fed8c274)
- feat: the edition palette has Heading 6, an Inline code button (Cmd/Ctrl+E) and Bulleted list and Numbered list buttons, which were only in the slash menu; the five alert entries of the slash menu show the icons of their admonitions (commit 2e4f9b8b)
- docs: the Markdown that the Studio renders now has an official specification, Collaborative Flavored Markdown (CFM) 0.1, published on the project site at `cfm/`, with its examples shown beside what the Studio displays and a Markdown twin to copy or download (commit 3cc4a4c8)
- fix: after an edit, the preview page runs its features and plans its comment threads on the blocks the edit changed and no longer on the whole document, and shows what a full render shows; a tab set, a comment chip or a radio group above the edit keeps its state (commit b383b6f2, CR-633 page-touches-only-changed-blocks, PR #739)
- fix: an edit, also right after a comment, makes the host work on the changed block of a large document and no longer on the whole document: the page sent to the preview is not put together or parsed again for it, and the preview shows what a full render shows; a stale line number on a block after a comment, which a later edit could write at, is fixed (commit e590d28c, CR-632, PR #735)
- fix: in a list that mixes checkboxes and radio options, the radio group still names its own options to assistive technology after lines are added or removed above it, and a radio group, a list of radio options or a tab set that a later patch carries again gets the identifiers of its lines (commit 8840e0af, CR-631 radio-aria-owns-stale, PR #725)
- perf: the handles of edit mode that take no room (table row and column handles, list item handles, insertion bars) are built for the blocks near the viewport, and the first Tab in edit mode builds the rest, so the Tab order is unchanged; turning edit mode on and opening a block no longer read the whole page (CR-619, PR #722)
- perf: a comment action (create, reply, resolve, reopen, delete, move, retarget) under a `conf.py` that enables MyST
  extensions, and a diagnostic on or below the changed line, no longer render the whole document: the page is
  updated in place (#716) (commit bc94f6d0)
- perf: large Markdown documents render, sanitize and patch faster on edits with lower memory usage. The MyST
  renderer now caches unchanged top-level sections with bounded memory and skips `unified`/`selectAll` overhead, the
  sanitizer reuses cached sanitized chunks across edits, content patches send surgical block-range deltas (kilobytes
  instead of megabytes) while preserving untouched review comment marks, layout reads and writes are batched on page
  initialization, and diagrams render viewport-first in cooperative slices after the first paint (commit 5ba6fcef, CR-613 pr-706, PR #709)
- fix: the review skill no longer misses a save made while its watcher starts: the watcher now records the size and time of each file before it reads it, so a save landing in between is reported like any later one (CR-616). The Windows test of the watcher also waits for the state entry of every file it watches, which ended its rare failures (exit code 3 instead of 0) under load (commit cb488e09)
- embed: the front matter is validated against its OKF schema by the project's own interpreter of JSON Schema draft 2020-12, which compiles nothing with `new Function`, so the validation runs under a content policy without `unsafe-eval`; Ajv leaves the shipped bundles, and the package build fails on an unlisted `eval` or `new Function` in the host bundle or the render worker (commit af303b7d, CR-612 validate-frontmatter-schemas-under-a-str, PR #711)
- fix: Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z undo and redo the text of the raw YAML box and of the other fields of the properties table, and of the comment boxes, label rename, picker search and find bar, instead of undoing the document (on macOS, the key did nothing in the box and undid the document) (commit 6fc882f0, CR-618)
- feat: the Copilot plugin can be published with its Studio canvas already built, on a `copilot-plugin` branch that is never merged into `main`, by the owner's release dispatch with `publish=copilot-plugin`, so that a marketplace install needs no build; reinstall the plugin or run `copilot plugin update markdown-okf-schema-studio` to replace a canvas built from source (CR-644 copilot-canvas-from-marketplace, PR #746)
- perf: editing a paragraph of a long document that holds labels, references or link definitions renders only the changed section again, and no longer the whole document, and the page stays the same as a full render (CR-614, PR #710)
- docs: the requirements site is built from the pages okf-schema 0.20 writes (CR-642, PR #747); six scenarios of the delivery requirements differ on the new site and are accepted for 1.18.0, a fix is planned for the next release: DELIV-001 S1 code excerpts are plain, without colour or line numbers; DELIV-001 S3 and DELIV-011 S2 a missing or invalid report stops a hand-run `npm run site`; DELIV-014 S3 a diagram that cannot be drawn now fails in the chunks step; DELIV-036 S2 no "waived" badge in the project's coverage mode; DELIV-008 S4 the map is 84.97 percent of its natural width at 800 px, where the requirement asks for at least 85 percent

## 1.17.0 - 2026-12-13

- security: the security documentation says only what the code does and a test proves. `SECURITY.md` now says that
  external PlantUML gets the `ALLOWLIST` profile through its environment, for the JAR and for the `plantuml` command
  alike, that an old PlantUML or a launcher that drops the environment does not apply it, and that the skills and their
  scripts make no network call; a build test fails on a network module, a network call or a Python network import in the
  shipped host code. `release-notes.md`, `.python-version` and `tsconfig.vscode-min.json` are no longer shipped in the
  VSIX (commit 17411e70, CR-609, PR #702)
- security: the sizes the preview reads and writes are bounded. A schema pattern that could backtrack for minutes (for
  example `^(a+)+$`) is not run: the field shows a warning that the pattern was not checked; a value over 2048
  characters is not matched. A linked file is read only for its first 64 KiB for the tooltip, the preview fields and the
  line marker, and says so when its frontmatter ends later. A block edit over 1 MiB, or a field name over 1024
  characters, is not sent: the editor stays open and says the edit is too big. The source of a script is the page nonce alone
  (the host source is gone from `script-src`, and the `allowExternalScripts` option is removed). The tooltip of a link
  shows its path relative to the workspace root, not an absolute one (commit a2f3a07c, PR #698)
- security: a repository can no longer turn on Java for PlantUML, choose the program it runs, or let links leave the
  workspace: `plantuml.useJar`, `plantuml.jarPath` and `frontmatter.allowOutsideWorkspaceLinks` are read from the user
  settings only (a workspace or folder value is ignored and the preview says so), `plantuml.jarPath` must be absolute,
  `java` and `plantuml` are always run from the full path found on the PATH, the PlantUML process gets only an
  allowlisted environment (no `JAVA_TOOL_OPTIONS`), and a workspace `frontmatter.bundleRoot` or `projectRoot` counts
  only inside a workspace folder (commit efa687d6, PR #700)
- perf: an edit of a document with a frontmatter analyses the frontmatter once instead of twice, and resolves its links
  (reads of the linked files) only when a link-bearing value, a setting, a linked file or the set of Markdown files
  changed, so an edit of the body reads no linked file; a preview no longer watches its whole resource root
  recursively but one folder at a time, only the folders of the files its render reads (the document, its included
  files, its linked files and its PlantUML includes), and an event of any other file costs nothing; the properties
  table, the refresh on a changed include and on a linked file, and the redraw of a PlantUML include work as before
  (CR-607 analyse-the-frontmatter-once-per-edit-an, PR #699; analyses of the frontmatter per edit: 2 before, 1 after;
  link resolutions after an edit of the body: 1 before, 0 after; recursive watches per preview: 1 before, 0 after) (commit 6e5f76e6)
- perf: with edit mode on, a live update of a large document (a block committed, a keystroke in the source editor)
  restyles far fewer elements: the bar of the hovered block is shown by a mark the page sets on it instead of a style
  rule that reaches it from the block before it, and the row and column handles of a table that the update keeps are
  kept instead of built again; the bars, the handles and the gestures look and work as before; elements restyled by a
  content patch of one paragraph of the generated review document in Chromium, edit mode on: 1,840 before, 359 after;
  edit mode off: 3 (commit 379eb8b4, CR-604 keep-edit-mode-restyle-small-on-a-live-u, PR #697)
- perf: the preview of a long document measures only the blocks near the viewport (the viewport and one viewport above
  and below it) when it opens, scrolls and settles after a layout change, instead of every block, so the cost no longer
  grows with the length of the document; the reported line, the source scroll and the links land where they did
  (commit 13549961, CR-603 measure-only-the-blocks-near-the-viewpor, PR #696)
- perf: saving, answering, resolving, moving, retargeting and deleting a review comment (a review thread) no longer
  renders the whole document: the page is updated in place with the marker elements of the thread and the lines that
  moved, also when the document includes files or has diagnostics above the change; a page that cannot apply the
  update, or does not confirm it in 2 s, gets the render as before, and a new comment on a document governed by a
  `conf.py` that enables MyST extensions still renders (CR-602 save-a-comment-without-rendering-the-who, PR #695;
  "Save to highlight" median, where the page takes the update: 500 kB 1579.6 ms before, 419.9 ms after; 2 MB 5382.2 ms
  before, 1520.1 ms after; with such a `conf.py`, 500 kB 1579.6 ms before, 850.1 ms after; 2 MB 5382.2 ms before,
  3678.2 ms after) (commit dcc8df60)
- perf: a keystroke in the source editor is cheaper on a large document: the preview page is parsed once per render instead of three times, and the plan of an update no longer parses either page (CR-601 make-a-source-editor-keystroke-cheap-on, PR #693; 500 kB: 874.6 ms before, 799.8 ms after; 2 MB: 2791.7 ms before, 2572.3 ms after) (commit 36a98abc)
- fix: a large page is no longer reloaded in full when it takes more than 2 s to apply an update, so an editor
  opened after the update is no longer destroyed by the reload; a page that confirmed an update and gives no news
  for 30 s is still reloaded (commit 6a740839, CR-600 stop-reloading-a-large-page-in-full-afte, PR #691)
- feat: a web application (React and Vite, also as an Electron app) installs the experimental
  `markdown-okf-schema-studio-embed` package from the GitHub release, and shows and edits a Markdown file with
  `createStudio(container, options)`: text in, changes out, three modes, one chunk per diagram engine; a sample
  Vite application proves it in Chromium under the desktop application's content policy (CR-597
  embeddable-studio, PR #689, issue #413) (commit 587efc3a)
- fix: a code block keeps a small right margin in every width mode, and a long line no longer runs into its right
  border; a line that ends within that margin now scrolls with a horizontal scrollbar, or widens the block in
  Auto width (commit 84fbc6a9, CR-608 code-block-right-margin, PR #682)
- Test-only: `just perf-campaign` measures a checkout on very complex generated documents, and the report of the
  first campaign is kept under `docs/performance/` (commit dfaf9537, CR-593 performance-report-and-tools, PR #680)
- chore: the package step refuses a VSIX that holds a file outside the list of what the extension ships, and names
  it (commit c324e1f7, CR-599 fix-security-docs-and-package-check, PR #681)
- feat: a reviewer can move, resize, remove and add the frames of a saved image comment while its popover is open;
  a comment on a whole image takes frames, and one whose picture is no longer found takes a new frame
  (commit 6f1e71e6, CR-591 image-comments, PR #678)
- feat: a reviewer can draw one or several frames on an image in the preview and comment on them; the frames are
  shown over the unchanged picture and kept in the Markdown file, SVG pictures included (CR-590 image-comments,
  PR #677) (commit 937f0f21)
- feat: a reviewer can move the ends of the passage a comment names inside a code block with two grips, and set
  that passage again from a selection with "Set target", also on a comment whose passage was deleted or that has
  none yet (commit 7ffea41c, CR-589 code-comments, PR #676)
- A comment now highlights exactly the selected passage, where it highlighted its whole block, other words or only
  a badge, for words of a footnote definition, of a tight list item written over two lines, of a table without
  outer pipes or in a quote or an alert, of a paragraph before `$$` math, of an indented heading and of a block
  ending in a literal backslash; "Copy as Markdown" takes exactly these words too, with
  `preview.rawCopy.balanceEdges` off (the default). A comment also highlights exactly its passage in a tight list
  item that breaks a code span, a `{code}` role or `$…$` math over two lines or that starts with a tag such as
  `<kbd>`, and in a paragraph that breaks such a role or such math over two lines. A comment that ends on an
  `<img>` tag closing a note, a dropdown, a tab, a card or a GitHub alert no longer adds about 15 pixels of space
  under the image when an HTML comment stands right above it, and in a tab no longer highlights the other tab; a
  comment moved from a comments file onto such a tag in an alert no longer highlights from the alert's first line
  when a fenced code block comes before it. A comment on a web address written as a `[https://…]` reference link
  that has a definition now marks that link, not its whole paragraph. The shapes that still highlight more, or
  show only a badge, are listed in the known limits of Review Comments (CR-586
  comment-highlight-exact-remaining-cases, PR #675) (commit 2a9a2de7)
- feat: a reviewer can comment on an exact passage inside a code block; the code is left unchanged, the passage
  is highlighted, found again when the code moves and reported as "Target not found" when it is gone
  (commit f9685830, CR-588 code-comments, PR #674)
- The `review` skill's watcher now streams each change to an agent that has a monitor tool, with no restart
  between two comments, and a saved comment reaches the agent after 3 s of quiet instead of 10 s
  (commit 13b38218, CR-587 adapt-review-watcher-to-available-monitoring, PR #672)

## 1.16.0 - 2026-12-10

- Test-only: the integration step that saves commented documents closes the preview before its save checks, so the
  preview can no longer take the focus back and leave the save unsent
  (CR-583 flaky-comment-write-save-timeout, PR #665)
- A very deeply nested context-tag block now renders much faster: a document with 20,000 nested levels builds in
  under a second instead of about half a minute (CR-582 fix-main-ci-deep-page-build-test, PR #663)
- The Description column and the frontmatter properties keep the reader's choice when moving to another document
  in the same preview panel (commit 4ff1faab, CR-580 keep-frontmatter-display-choices, PR #662)
- A frontmatter link in the properties table that stays on its loading state can now be clicked and followed, and a
  failed link resolution or a Studio tab shown again no longer leaves links loading (CR-581 pending-frontmatter-link-click, PR #661)
- Commenting a whole heading writes the start marker right after the `#` marks instead of at the end of the line
  above, and documents written with the old placement are repaired at their next save (commit a5f4b439, issue #636)
- The project site has a Performance page with the scores of the latest heavy run: for selecting text to
  comment and for creating a comment, the median time, the maximum and whether it is met (commit 98958d09, CR-519 perf-kpi-pages, PR #627)
- Test-only: a guard-rail test checks that the preview's content security policy stays first and single against a `>` in the attributes of a raw `<head>` or `<meta>` (commit dc6771aa, CR-576, PR #655)
- In Auto width, a linked image alone in a paragraph now breaks out of the text column like an unlinked one, and
  a paragraph of several images, linked or not, widens to its widest image (commit 847ff836, CR-573 auto-width-images, PR #650)
- Mermaid diagrams are smaller by default and cleaner in every theme (commit bbbab288, CR-572 mermaid-too-big, PR #654)
- A new agent skill, `review` (`/markdown-okf-schema-studio:review`, and `review inline`), watches the Markdown
  files an agent edited and answers the writer's comments in the chat or as replies in Studio comment threads
  (commit ffaff19c, CR-574 review-skill, PR #651)
- Splitting a Studio tab (the Split Editor button, Open to the Side or Open With beside) now makes a linked pair: the
  Markdown text on the left, Studio on the right. They scroll together, both panes follow the next Markdown file you
  open or link to in either, the anchor button unlinks and relinks them, and the pair survives a window reload
  (commit ef9d5778, CR-575 source-studio-split, PR #657)
- A deeply nested SVG or context-tag block, a chart spec whose YAML alias points into itself, or a chart data file
  that names itself no longer hangs or crashes the preview; a chart spec that contains itself now shows a message
  saying so (commit de21fbdc, CR-577 cyber-medium-4-recursion-and-data-expansion, PR #656)
- Fewer ways around the file and URL checks: the preview page, the exported HTML and the Open in browser copy keep
  the document's text and the status messages where they belong, the exported file drops a script URL written with
  a tab, a control character or an SVG `set` or `animate`, and a schema `$ref` that leaves the schema folder is not
  read (a warning shows it); for the PlantUML JAR, the include check also covers comments, line continuations,
  `!define` paths, `#` in a folder name, `%load_json`, `!theme ... from` and `<img:>`, and refuses a diagram
  whose includes cannot all be checked (more than 8 deep, more than 64 files, a file over 5 MiB or unreadable, or more than 8 MiB of included text to scan);
  an include that uses a `!define` with parameters, a `!definelong` or a word defined twice is refused as
  computed, even when it stays inside the folder; and for a file outside a workspace folder the JAR reads no
  dot-folder and nothing from the home folder, a relative JAR or executable path is refused, and on Windows a
  bare `java` or `plantuml` is started only from the `PATH`, never from the document's folder (commit 77650f89, CR-578, PR #659)
- The Side-by-side mode now stays on, or off, when you follow a link, go Back or Next, or open another document in the
  same preview: each document shows its own cards at once, and a document with nothing to compare (not known to Git,
  an untrusted workspace, not a file) says so instead of showing nothing (commit c5272aaa, CR-579 keep-side-by-side-mode-across-navigation, PR #660)

## 1.15.1 - 2026-12-06

- A comment that starts or ends on an image or a URL stays around it and highlights it, not the whole block, and
  so does one on an `<img>` tag alone on its line (commit db99bd18, CR-545 comment-images, PR #607, issue #604)

## 1.15.0 - 2026-12-04

- Review comments are written into the Markdown file, in HTML comments the preview hides, around the selected
  words (in a table cell, a list item or a note too), so they follow the text through any rewrite and show in
  Git diffs; threads of earlier `.comments.json` files are still read and
  move into the file on their first reply, and `preview.showComments` turns the feature off
  (commit ee14d363, CR-543 comments-in-file, PR #606, issue #604)
- A change to a large document redraws far less of the preview: blocks that only moved stay in place, and
  Auto width measures a wide table or image again only when it can have changed; on a 464-line test document
  with edit mode off, writing one comment restyles 74 elements instead of 23,973
  (commit 76231e1b, CR-543 comments-in-file, PR #606, issue #604)

## 1.14.1 - 2026-12-02

- The Open VSX registry accepts the extension again: the Excalidraw drawer no longer carries excalidraw.com's
  Firebase key, and the package step refuses a VSIX that holds a secret (commit 5c01543f, CR-539 ovsx-secret, PR #596)

## 1.14.0 - 2026-12-02

- A code block whose caption is written as an inline option with Markdown (`{code-block caption="..."}`)
  shows its caption once in the preview, where links and bold text in it were shown twice
  (commit 635af780, CR-537 deps1202, PR #588)
- On the published site, tables take the full width with their headers on the left, How we ship shows the
  steps of a release, How we test has a simpler table and calls its simulated level the simulated VS Code host,
  and the Requirements home shows where `@tests_req` and `@accepts_req` sit (commit 6856e3fd, CR-531 site, PR #563)
- A Mermaid diagram, a PlantUML diagram and a chart can be kept in a file (`.mmd`, `.puml`, `.vl.json`, `.vg.json`)
  and drawn by a directive or an image link, with the same options (caption, alternative text, width, alignment,
  label) and one message when the file cannot be read
  (commit eb022a66, CR-528 diagram-align, PR #573, issue #557)
- An Excalidraw drawing is drawn natively in the preview, in the colours of the theme and with its own fonts, from an
  `excalidraw` fence, a `{excalidraw} file.excalidraw` directive or an image link to the file, and a click on a drawing
  of a file opens the file; a common renderer for diagram kinds carries it
  (commit 32333607, CR-527 diagrams-native, PR #561, issue #557)
- A scroll the reader makes just after a height change (an image loads, a comment closes) is kept and
  reported to the text editor, where the page could go back to the old reading position and report nothing
  (commit 863355ee, CR-532 scroll-after-layout, PR #564)
- A draw.io diagram is drawn natively in the preview, in the colours of the theme, from a `drawio` fence, a
  `{drawio} file.drawio` directive (`:page:` picks a page by name or number) or an image link to the file, and a
  click on a drawing of a file opens the file; the draw.io viewer is bundled and loaded only on a page with a
  draw.io diagram, and `.drawio.svg` and `.drawio.png` stay plain images
  (commit e5aeec83, CR-535 drawio-rendering, PR #570, issue #557)
- A PlantUML diagram read from a `.puml` file, or written in a document pulled in by `{include}`, draws its
  `!include` files with the built-in engine, where it showed `could not be read`
  (commit f8757b5e, CR-526 include-fix, PR #560, issue #557)
- The published site has a **Videos** page with every feature clip and the one-minute demo, each shown as a
  picture that plays on a click, and the README shows five features as GIFs (commit fbcf825e, CR-522 pages-video-gallery, PR #555)
- A Mermaid or PlantUML diagram or a chart that draws no longer has a source section under it, in the preview
  and in the HTML export; a figure that fails to render still shows its source, closed, under its message
  (commit 1dede756, CR-521 remove-diagram-source-disclosure, PR #553)
- Charts and diagrams take the colours of the editor theme: heatmaps and colour ramps run from the page
  background to the accent, Vega links and rules use the muted colour, and Mermaid treemaps, Sankey diagrams,
  mindmaps, timelines, kanban boards and radar charts use the same palette with readable labels, in the
  preview and in the HTML export; a colour you set yourself still wins (commit 428b721e, CR-536 chart-theme, PR #567)

## 1.13.0 - 2026-11-27

- Less work around comments on a large document: saving one now restyles a few elements instead of the whole
  page, with the same layout around aligned images and tables, and the Comment button, the copy button and the
  edit mode outline follow the selection or the pointer at most once per frame
  (commit 0118f6fb, CR-516 comment-restyle, PR #549, issue #547)
- In edit mode, a click or Enter inside an admonition or a GitHub alert now edits the selected paragraph,
  list item or directive only (a diagram, a formula or a code block opens whole); the title or the frame, and
  Enter on the admonition selected as a whole, still open all of it. The move chord moves a block of its body
  inside it, the arrows keep the caret at the edges of its lists, and erasing a block of an alert keeps the
  alert (commit 3873e96d, CR-514 enter-admonition, PR #540)
- A frontmatter field with a schema error now shows its name in red on a red-tinted background and a wavy red
  underline under its value; a field with a warning shows the same in the warning colour, and a whole-table
  warning row (such as "Schema could not be parsed") now shows in the warning colour too (commit 5f0746d7, CR-513 field-error, PR #535)
- Charts in the preview are live: hovering a Vega-Lite mark shows its values in a themed box (`"tooltip": null`
  on a mark turns it off; a Vega chart shows only the tooltips it defines), and the HTML export keeps the drawn
  chart as a static inline SVG (commit 17b779d5, CR-503 vega-charts-live-view, PR #523)
- Vega-Lite and Vega charts now draw their legend, axis and title text at a size that follows the page text
  (so the Markdown font size and the zoom), with horizontal discrete x labels and the subtitle in the label
  colour; the preview no longer shows the collapsed **Chart source** section under a chart (the HTML export
  keeps it); a specification's own `config` still wins (commit e09285ef, CR-502 vega-charts-readable-legends, PR #520)
- Each screenshot of the published gallery now has its own link, `gallery.html#<capture id>`, that opens it
  directly, stays the same from one CI run to the next, and follows Back and Forward (commit 797deff2, CR-506 gallery-links, PR #526)
- New command **Open in Studio at This Line** (Command Palette and the title bar menu of a Markdown text
  editor): it opens the file in a Studio tab at the caret's line and marks it, keeps the text tab, and
  reveals a Studio tab of the file already open in another group instead of opening a second one. In a
  Studio tab, a link to another Markdown file and Studio's Back and Next now open the target at its
  heading or line, in a Studio tab when it opens as one (commit 3b45e105, CR-483 searched-line, PR #500)
- Ctrl/Cmd+C of a text selection in the preview now copies the Markdown under the selection (as text) and the
  rendered selection (as HTML), in reading and edit mode (commit 5742c426, PR #498)
- New setting `preview.rawCopy.balanceEdges` (off by default): the raw Markdown copy of a text selection also gets the
  opening and closing delimiters and lines of the constructs its edges cut through (commit 54d54119, PR #499)
- The published docs site now plays a feature clip as a looping video where a page shows its GIF; the first one
  shows the raw copy with `balanceEdges` on (commit 1ca60e83, PR #501)
- In Auto width, a code block whose longest line is a little wider than the column now widens until the line
  fits, instead of keeping a scroll bar; a captioned code block widens too (commit 8f6eb3e5, CR-508 code-auto-width, PR #525)
- Less work in the preview when review comments change: adding, answering, resolving or deleting a comment now
  updates only the highlights, badges and orphan entries that differ, and no longer redraws the other comment
  marks (commit d8e1c9ea, CR-517 perf-547-comment-update-and-author, PR #550, issue #547)

## 1.12.1 - 2026-11-24

- Open Preview to Side, Refresh Preview and a restored panel complete once the page shows the document again,
  as in 1.12.0 (commit b5e0cdfd, CR-479 heavy-red, PR #495)
- A Markdown file now opens as text again, whoever opens it (Explorer, Quick Open, search result, link): the
  opening watcher is gone, and so are the settings `open.searchResultsInStudio` and
  `open.markdownFilesInStudio` of 1.11.0. To open every `.md` file in Studio, associate `*.md` with Studio in
  `workbench.editorAssociations`; the first activation does it for you where `open.markdownFilesInStudio` was
  on. With the association, an Explorer click opens Studio, and a jump to a line opens Studio at the top and
  the side preview marks nothing. With the default settings, a search result or a jump opens the text
  editor at the line again, as it did before 1.11.0, explicitly (CR-477 raw-text, PR #493)
- The editor of a blank-lines block now closes after Done, instead of staying on "Saving Markdown…"
  (commit b37a0e56, CR-474 blank-save, PR #491, issue #485)
- Cancel and Escape now always close an editor whose save is still running, and a save that fails
  gives your text back in an editor you can save again, instead of leaving the block on "Saving
  Markdown…" (commit dcc84def, CR-475 save-guard, PR #492, issue #485)
- Each extra blank line in edit mode now shows as its own blank-line block, and typing in one writes
  your text in place of that one blank line and keeps the others (commit 755e828d, CR-476 blank-per-line, PR #494,
  issue #485)

## 1.12.0 - 2026-11-22

- Hovering a green change bar in the side preview now shows a tooltip with the changed source lines of its
  block (for example "Changed lines 26–28 since last commit"). Lines removed since the last commit get a
  red marker in the same column, with its own tooltip, and a click on a bar or a marker opens the
  side-by-side diff of that single block in place (a second click or Escape closes it).
- The line marker is now exact in tables, tabs and the front matter: it marks the table row of the
  line (the header row for the delimiter line), shows a hidden tab first (a nested one, or one in a
  closed dropdown, too) and marks the exact line inside it, and marks the property row of the front
  matter, opening a collapsed properties table for a property line.
- The side preview now marks the target line with the arrow when a jump (a search result, Quick Open
  `file.md:40`, Go to Line, Problems, a link) takes the text editor to a line, switching to the file
  first when it is another one. The arrow stays through scrolls and cursor moves and goes when you
  type in the file or the preview switches to another file; with scroll sync on, the preview scrolls
  only when the line is off screen. A link followed in the side preview marks its target line too.
- The side preview now works next to a text diff: the book button appears in the diff's title bar, Open
  Preview to Side previews the real file whichever side holds the cursor and opens no extra editor, the
  preview follows a diff that becomes active, and scrolling the file's side of the diff scrolls the preview.
- The requirements pages on the website name every requirement by its full ID (for example
  `StRS-MDOKFSTUDIO-BLOCK-003`) in the page heading, the browser tab, the shared link title, the
  breadcrumb and the previous and next links. The search finds a requirement from its full ID, its
  short ID such as `BLOCK-014` or a bare number such as `14`, in any case and with or without the
  leading zeros, and lists the exact ID matches first.
- In edit mode, blank lines between two list items or inside a list item now show as a
  blank-lines block you can select, type in or remove; text typed there stays in the item.
- Copy, cut and paste on a list followed by blank lines no longer fail with "The preview is out of
  date": the list is copied without the blank lines, a cut leaves one blank line between the blocks
  around it, and a paste after the list gets one blank line on each side.
- Blank-line runs inside quotes, alerts, admonitions, panels, cards and other containers now show as a
  selectable blank-lines block in the side preview, like the ones between top-level blocks (#475).
- A review comments file whose thread date names a day that does not exist, such as 2026-02-30, is now
  refused like any other bad date, instead of loading with the date rolled over to the next month (#469).
- A MyST dropdown written as a `:::{dropdown} Title` directive (colon or backtick fence) now shows its
  body in the side preview, closed unless it has `:open:`, and is mapped to its source lines like an
  admonition; its content used to disappear (#479).

## 1.11.0 - 2026-11-21

- The requirements pages on the website draw each use case as one joined map, smaller and readable:
  states shared by several paths are drawn once, each path keeps its own colour, every behaviour
  shows its full ID, a line above the map says what a path, a situation and a step are, and Play
  walks the path in its colour.
- The block editor of a file with CR LF line endings no longer stays stuck on "Saving Markdown..."
  after you leave it without a change; a block you edit keeps the line endings of its file.
- Each block's bar has a Delete block button (x), and Delete or Backspace on a selected block
  deletes it. Emptying a block and pressing Done now removes the block instead of leaving blank
  lines; a new block no longer keeps its leading blank lines, and one inserted after a list gets
  one blank line before it.
- In edit mode, two or more blank lines between blocks, at the start or at the end of a document
  now show as a blank-lines block you can reach with the arrow keys, click or press Enter on to
  write a block in their place, or remove with Delete or its Delete block button, which keeps one
  blank line.
- A search result, a Quick Open `file.md:40` or a link to a line opens Studio at that line, with an
  arrow marker in the margin (setting `open.searchResultsInStudio`, on by default). The new setting
  `open.markdownFilesInStudio` opens every Markdown file in Studio and replaces the
  `workbench.editorAssociations` entry; **Open as Text** reads the raw text of one file.

## 1.10.0 - 2026-11-20

- In edit mode, a click on a list item edits that item only, instead of the whole list; a click on
  the list itself, outside its items, still edits the whole list. From the keyboard, Enter on an
  item or on a block inside an item, reached with Right as before, now edits that item or that
  block only, instead of the whole list.
- A new setting, `markdownOkfSchemaStudio.preview.listItemsInToc` (off by default), also lists the
  items of top-level lists in the table of contents, by their first line, under the heading before
  them: documents that write each requirement as a list item get a usable outline.
- When a render fails without a message, the preview now shows "The render failed." (or "The latest
  render failed." over the kept page) instead of "undefined" or an empty message.
- In edit mode, each list item has a handle on its left, as table rows do: drag it among its
  sibling items, or focus it and press Alt+Up or Alt+Down, to move the item with its sub-items in
  one edit; an ordered list keeps its numbers in order, and the lists of alerts and admonitions get
  their handles left of the box.

## 1.9.3 - 2026-11-19

- Committing a block edit in edit mode shows the result at once on long documents: the preview no
  longer waits for the typing pause before applying it, and the table handles are placed in the next
  frame instead of during the page update.

## 1.9.2 - 2026-11-19

- The install docs name Windsurf next to VSCodium and Cursor, give VS Code 1.95 as the minimum, and say the
  Agents window is a VS Code feature.
- Edit mode is lighter on long documents with many tables: placing the row and column handles, flagging
  the tables that scroll sideways and revealing the caret while typing no longer lay out the page once
  per table, handle or key release, and opening an editor on a paragraph no longer measures every
  table again.

## 1.9.1 - 2026-11-14

## 1.9.0 - 2026-11-14

- A click on a card of a grid written in a list item whose marker is followed by a tab, or whose cards
  are indented with a tab, opens the editor on the card instead of the line above.
- A click on a card of a grid written in a list item, whose content starts with a blank line, opens the
  editor on the card instead of the line above.
- The floating toolbar is now four buttons wide on four rows: Refresh, Edit, Export and the chevron;
  Anchor, Theme, Back and Next; Width, Fold, Zoom out and Zoom in; then Table of contents,
  Side-by-side, Diff and Comments. It keeps the same width, so it still covers as little of the page,
  and it is one row shorter.
- A grid written inside a GitHub alert stays inside it, with all its cards, and the text after the
  alert is no longer swallowed into a code block.

## 1.8.1 - 2026-11-13

## 1.8.0 - 2026-11-13

- A click on a card of a grid written inside a quote, whose content starts with a blank quoted line,
  opens the editor on the card instead of the line above.
- A GitHub alert that starts with a heading or a bold line keeps its title ("Note", or the text
  after `[!NOTE]`) and shows that heading or bold line in its body, as GitHub does. MyST
  admonitions and Quarto callouts still take their title from a leading heading or bold line.
- Export to HTML keeps the content of a table cell or a front matter field that is being edited, as
  last saved; the editor stays open and is not in the file.
- A long heading in the sticky band stays on one line, cut with an ellipsis, and no longer covers the
  first line of the section below.
- Cmd+S (Ctrl+S elsewhere) saves the document from the preview, even while a block, a table cell
  or a frontmatter field is being edited: the text typed so far is written first, the text box stays
  open and a frontmatter field closes.

## 1.7.1 - 2026-11-12

- The published site has a requirements viewer: the 16 areas, the use cases of an area, each use
  case drawn as a map of its main paths, and each behaviour with its rule, scenarios, source files
  and tests. Search works on every page and the pages read without JavaScript. The old
  Requirements page link redirects to it, and its figures count the requirements by their real
  lifecycle instead of "unknown".
- Almost every use case of the requirements now has its main paths written step by step, each step
  backed by the behaviours that move the user on. A check fails when a path cites a behaviour that
  does not exist, is not active, or belongs to another use case.
- The whole published site has one cream look, the one of the extension's Cream theme: the same
  colours, fonts and header on every page and every share picture, with no dark mode.
- A link to the home, Contributing, How we ship, Gallery or requirements pages shared on X or any
  site that reads Open Graph shows a large picture card; the gallery card shows the live number of
  captures.
- On the site, the requirements breadcrumb shows the full current page on its own row, and wide
  code blocks and tables scroll inside themselves instead of widening the page on a small screen.
- Without JavaScript, the requirements viewer hides its search and play buttons, which need it.
- The requirements viewer passes the accessibility checks.

## 1.7.0 - 2026-11-11

- The Rename label field of a table's label now opens above its anchor icon, so it no longer
  hides the first rows of the table, and a click on a cell opens the cell editor right away.
- Find now scrolls a wide table sideways to show the match, instead of counting a match you could
  not see when the table was scrolled to another column.
- In the last cell of a table, the cell editor now shows "Tab: new row". If you press Tab there
  by mistake, Escape (or Cancel) in the new row, still empty, removes it again.
- Pasting cells copied from a spreadsheet into a table cell now fills the cells from that one,
  rightwards and downwards, and adds the rows and columns the table lacks. One undo takes the whole
  paste back. Pasting a single value works as before.
- A table inside a quote, a GitHub alert (Note, Tip, ...) or a MyST admonition now opens the cell editor and the table bar, like any other table, instead of the raw Markdown editor. The `>` prefixes and the rest of the quote are kept as written.
- Export to HTML (a command and a toolbar button) saves the page as one self-contained `.html` file in the preview's theme and width: images and Mermaid, PlantUML and Vega diagrams are embedded, tabs and dropdowns work without JavaScript, the properties table opens on a click, links to other files are removed after a warning, and comments and editing controls are left out.

## 1.6.1 - 2026-11-11

- A table row with a block id or another token after its closing pipe (`| a | b | ^row-a`) can be edited
  and moved again: the handles work and a click on a cell opens the cell editor. A column move keeps a
  `^id` at the end of its row instead of carrying it into the middle.
- A table whose delimiter row uses one or two dashes (`:--`, `--:`) can now be edited cell by cell, like one written with three.
- Pressing Escape, or the Cancel button, in a table cell now cancels only the text typed in that cell. The cells you left with
  Tab, an arrow key or a click keep their text in the file, as the preview already showed, instead of
  being silently dropped.
- After an undo, a redo or a Revert File, the preview table shows what the file holds. A table whose
  cell editor is open closes it and shows the restored text instead of staying out of date, and a
  table whose cell you left with Tab is rebuilt instead of keeping the text you had typed.
- In a narrow pane, the editor of a table cell now fits the pane: its field and its Done and Cancel
  buttons stay visible instead of running past the right edge.
- When you undo or redo the deletion of a table row that carried a review comment, the comment mark
  comes back on that row instead of staying lost.
- In edit mode, one click on a property below an open field editor now opens it, instead of needing a
  second click when the editor was left unchanged and closing it moved the rows up.

## 1.6.0 - 2026-11-10

- Inline code written as `` `= this.field` `` (or `` `=this.field` ``) now shows the value of that field
  of the document's own front matter, as in Obsidian: text and numbers as they are, lists joined with commas,
  objects as one line of YAML, `this.a.b` for a nested field. The value is shown as plain text. A field
  the front matter does not have leaves the code as written with a warning underline and a warning in
  the diagnostics. The value updates when the front matter changes, and the writing skill explains it.
- A drawing written as an `svg` fence, or as a raw `<svg>` that fills its own block, is now drawn in
  the page and follows the theme: write colours as `var(--surface)`, `var(--text)`, `var(--accent)`
  and the like. Scripts, styles, links and other active content are removed, a picture keeps its
  size (capped at the column, and it can break out in Auto width), and a click in edit mode opens its
  source. An `<svg>` inside a sentence is still dropped.
- In Auto width, a wide table keeps its full width while you edit one of its cells, and moving from
  cell to cell does not change it, instead of shrinking to the text column and cutting the last
  column. A table that fits the text column stays in it. A table edited as Markdown source still
  keeps the column width.
- A table cell you leave with Tab or an arrow key shows the text you just typed, instead of staying
  empty or showing its old text until the page renders again. Words such as `snake_case_name` and
  sums such as `2 * 3 * 4` stay plain there instead of flashing as emphasis, and a `//host` link
  target is no longer kept.
- The table of contents stays just below the toolbar each time the toolbar opens or closes, instead of
  sliding under the open toolbar or dropping far below the closed one.

## 1.5.0 - 2026-11-06

- A document can be edited whatever the workspace trust, in Restricted Mode and in a file outside
  every workspace folder: blocks, frontmatter, checkboxes, comments, pasted images and dropped files.
  Reading limits stay: includes and resources remain in the document's folder, and the features that
  need trust stay off with their reason.
- A file that VS Code itself keeps read-only now says so on every edit, instead of reporting success.
- A comment on a sentence that runs over several source lines is highlighted in the text, instead of
  showing only a badge on its block.
- The comment editor stays inside the window near the bottom of the page and follows its text when
  the page scrolls.
- Escape closes the comment editor wherever the focus is, and so does a click outside it. When a
  draft would be lost, the editor asks whether to keep it.

## 1.4.0 - 2026-11-05

- Tables are easier to read: the heading and the even rows have a soft tint, and the row under the
  pointer is highlighted. The colours follow the theme.
- A preview opened right after another one closed keeps the focus: an editor just opened in it no
  longer closes by itself about a second later.

## 1.3.2 - 2026-11-03

Versions 1.3.0 and 1.3.1 were not published: their release checks failed. Their changes ship in
1.3.2.

- GitHub Copilot CLI now finds the writing skill plugin through its own marketplace catalog, which
  lists the plugin with its version.
- A cell editor opened in a table that breaks out of the column stays in view when the table goes
  back into the column for the edit.
- On a narrow pane the table of contents, when its toolbar toggle is on, shows as a thin rail on the
  right with one tick per heading and the current section highlighted; hovering or focusing the rail
  opens the table of contents above the text, and a click on a tick goes to that heading. Wide panes
  keep the column.
- A button next to the "Frontmatter properties" title collapses and expands the properties table. It
  stays collapsed while the document is open and shows again after a reload or when a document opens.
- In Restricted Mode, images next to the document or in the workspace folder now display, including
  file names with spaces. Includes, files that are not images and hidden folders such as `.ssh` stay
  refused.
- Table row and column handles in edit mode follow the table's real edges, also after the table breaks
  out of the column or after a row or column move.
- Select all, copy, cut, paste, undo, redo and word moves typed in the find and replace fields act on
  those fields only, instead of the page or the editor behind the bar.
- A schema file added to the schema folder right after another change is found on the next render.
- On Windows, a PlantUML include or `{uml}` file named by a drive path such as `C:\diagrams\a.puml` now
  says it must be a relative path to a local file.
- New Content tabs button in the MyST edit bar (`/tab-set` in the slash menu) inserts a tab set of two tabs, and a PlantUML diagram button in the Full edit bar (`/plantuml`) inserts a sequence diagram.
- A `+++` line inside a directive, a quote, a list item or an alert no longer breaks the render of the
  whole document: it shows as text, and only a `+++` line at the root of the document stays a block break.
- A document always opens in preview mode (a new one or another one in the same panel), and
  pressing E in the preview (outside any text field) switches to edit mode.
- On a narrow pane the table of contents rail no longer covers the text (the content keeps 16 px free for it),
  the opened overlay stays clear of the toolbar tooltips, and Escape typed in the text or in a field is left
  to its own handler instead of closing the overlay.
- The MyST slash menu now lists the version admonitions (versionadded, versionchanged, deprecated) and gives every admonition kind the icon of its preview callout; a version admonition inserts `:::{versionadded} 1.0` with the version selected.
- New Card and Grid buttons in the MyST edit bar, and `/card` and `/grid` in the slash menu, open a
  small form: the card title, header, footer and link, or the grid columns, gutter, number of
  cards and the header, footer and link of each card. Insert writes the `{card}` or `{grid}` with
  `{grid-item-card}` directives.
- A new Code-block (MyST) button in the edit bar (MyST palette, after Key) opens a form for the
  language, line numbers, emphasized lines, caption and name of a `{code-block}` directive. With the
  caret in a directive it edits that block's options and leaves the other options and the code
  untouched; elsewhere it inserts a new directive.
- In Auto width, a table stays in the reading column when its columns fit (short columns keep their
  text on one line, prose wraps) and only breaks out when it needs more room, such as a cell with a
  code block.
- A new Option button in the edit bar (GFM and MyST palettes, next to Checkbox) turns the selected
  lines into an option list `- ( ) ` and back. In the block editor, Enter at the end of an option
  item starts the next line with `- ( ) `, and Enter on an empty option ends the list, as for task
  lists.
- In the block editor, putting the caret on the type of a GitHub alert (`> [!NOTE]`) or of a MyST
  admonition (`:::{note}`) lists the types with their icons above it; a pick changes the type only
  (arrows move, Enter picks, Escape closes).

## 1.2.0 - 2026-11-01

- A new Side-by-side button in the floating toolbar (reading mode) turns each block changed since the
  last Git commit into a small diff: the block at the last commit on the left, as it is now on the
  right, both rendered, with removed and added words marked. Added blocks have an empty left side and
  deleted blocks come back with an empty right side. The green bar stays the default; the button is
  disabled in edit mode and the file is never changed. A paragraph deleted right before an edited one
  is paired with the right lines.
- Dropping files from the VS Code Explorer onto the preview in edit mode (hold Shift while dropping, so
  VS Code hands the drop to the page) writes a Markdown link per file at the drop point: a bar shows
  where it lands, a Markdown file becomes `[first heading](relative%20path.md)`, an image becomes
  `![name](relative/path.png)` and any other file a link with its name. Only files inside a workspace
  folder count, and only the inserted block changes in the source.
- In edit mode, a click, Enter or Space on a link opens the editor of the block that holds it instead
  of following the link (a `:link:` card used to jump to its target on any click). Cmd/Ctrl+click,
  Cmd/Ctrl+Enter and middle click follow the link; reading mode is unchanged.
- A wide table keeps its sideways scroll when a cell editor closes, the pane is resized or an image
  loads, and Tab, Shift+Tab and the arrow keys scroll it so the cell editor stays in view.
- In a narrow preview pane, the first lines of text wrap around the expanded floating toolbar instead
  of sitting under it.
- The properties table of a note: a refused field value (for example a number above the schema
  maximum) no longer leaves the field editor stuck; a schema-less number now saves with Cmd/Ctrl+Enter
  from the YAML box; and the link list editor no longer warns about a valid sibling file in a
  workspace with more than 500 Markdown files.
- Find and replace: Replace all no longer skips a block because a link or image target in it repeats
  the query.
- An unquoted line that continues a GitHub alert's paragraph stays inside the alert, as on GitHub,
  and the palette no longer rewrites the alert above when you change the type there.
- Radio choice lists keep a single Tab stop and the keyboard focus after a choice, refuse a choice
  while a block editor is open, and refuse one in a read-only file.
- The Comments button of the toolbar, and the setting `preview.showComments`, now hide every review
  mark and not only the chips: the highlighted quotes and their underline, the badges and the
  Orphaned comments box go, the quoted text stays as plain text, and a click on it no longer opens a
  thread popover. Showing the comments brings everything back.
- Radio choice lists: two or more list items in a row that start with `( )` or `(x)` render as a
  radio group, labelled by the paragraph above the list. One click on another option, or Space or
  Enter on it, moves the `x` in the Markdown: at most two lines change, in one undo step. A plan can
  offer two or three approaches with the recommended one preselected and let the reader decide in
  the preview.
- Editing the body or the title of a card in a `{grid}` in edit mode no longer hides the text box
  under the edition palette: the card widens and pushes the other cards of its row aside, the
  palette sits above the text box (it may be wider than the card and scrolls vertically past a
  maximum height) and the text box keeps a readable width.
- Enter in the editor of a card title or of its `:header:` or `:footer:` line now saves the line and
  closes the editor, like Done: it no longer adds a blank line that ended the card's options and
  cut the card. Shift+Enter, Alt+Enter, Tab and Shift+Tab do nothing there, and the status line
  reads "Enter: done".

## 1.1.0 - 2026-10-29

- Studio runs in the VS Code Agents window: the extension declares its support, so VS Code no
  longer disables it there. Files of the active agent session open editable; other files open
  read-only.
- A read-only preview becomes editable on the same tab, keeping its reading position, when a
  workspace folder that holds its file is added (in the Agents window, when its agent session
  becomes active).
- Removing a workspace folder no longer closes the previews of its files: each tab stays open and
  shows its file read-only, until a folder that holds the file is added again. In the Agents
  window, switching agent sessions keeps the Studio tab.
- A click in the body of a MyST admonition (`:::{note}` or the backtick fence form) in edit mode
  opens the whole directive, like a GitHub alert, instead of the clicked paragraph only.
  Context-tag panels such as `<instructions>` keep paragraph-level editing.
- Saving comments replaces the comments file in one step: it no longer disappears for a moment, so
  a tool or a reader that opens it at that time no longer fails to find it.

## 1.0.1 - 2026-10-29

- Cmd/Ctrl+F with the focus in a block editor, a table cell editor or a front matter field opens the
  find bar at once, so what you type next goes into the find query: the first characters no longer
  land in the Markdown and get saved. A single-line selection in the field seeds the query, and
  Escape in the find bar no longer returns the focus to an editor that is still saving.
- A table cell editor whose source arrives after you pressed Cmd/Ctrl+F no longer takes the focus
  from the find field, so the search text no longer ends up in the table cell.
- A click in the body of a GitHub alert (`> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`,
  `[!CAUTION]`) in edit mode opens the whole alert, from the marker line to its last quoted line,
  instead of the clicked paragraph only. A list, diagram or code block inside an alert opens the
  alert too; an alert inside a list item opens that alert only.
- Two causes of a comment thread losing its highlight and badge after an edit are fixed: a new
  thread no longer stays invisible when the preview updated the threads twice in a row (only a
  reload showed it), and after a reload from disk, a revert or an undo to the saved text, or lines
  added or removed while the comments file is saved, the threads are placed again against the
  current text.
- Mermaid flowchart labels are no longer cut off in the VS Code preview ("Yes|", "Nc", "Hold and
  inspe", "Swap with a spar"). The page's security policy blocked Mermaid's own style sheet while
  Mermaid measured the labels, so they were measured in the page font and drawn wider in the
  diagram picture. Labels are now measured and drawn with the same pinned system font and size,
  and a drawing waits for the page fonts to be ready first. Labels stay HTML labels.
- The editor refuses to open or save a block whose range, as sent by the preview, starts on a blank
  line: it answers that the preview and the document disagree about the block's lines (refresh and
  try again) and changes nothing, instead of editing the wrong text.
- A GitHub alert (`> [!NOTE]`) inside a `:::{card}`, a `:::{tab-item}` or another colon container no
  longer ends that container early: the text after the alert stays in the card or tab.
- The Marketplace listing is now filed under the categories Programming Languages and Formatters,
  with the keywords markdown, OKF and MyST (they take effect with this publication). The README
  announces 1.0, no longer links the reports index, and the requirements page links its `tiers/`
  folder.
- For contributors, release: a push to main that changes the version runs the heavy real-window
  jobs (integration and stress) in its own CI run, and the version is tagged only when they and
  the checks are green; otherwise the run says "Release not tagged", and "Re-run failed jobs" on
  that run tags it once green (see CONTRIBUTING). Artifacts are named per attempt, so a re-run
  publishes the reports of the new attempt, not the first one. Pages reuses the reports of that
  run, validates a manually given run id, and falls back to running the suite when a download
  fails. Also since 1.0.0: the tag job no longer gets skipped behind skipped heavy jobs, and the
  release-notes prompt stays under the argument-size limit.
- For contributors, tests: a hung real-window run fails within minutes, naming its last step, and
  leaves a dump under `out/reports/e2e/hang-dumps/` instead of hitting the 30-minute job timeout.
  The alert-dropdown and review-thread stress scenarios record the focus and window events behind
  their rare failures and redo a step once only when the window provably lost the focus. Find in
  preview joins the stress plan, a real-input test covers Find right after a block click, and the
  headless table bar check now requires the exact shipped position. The real-window step for the
  table of contents in edit mode, which failed twice in CI with "Edit mode did not switch to off",
  now records the edit toggle state before each click and in its failure message, and joins the
  trusted stress run. This is instrumentation and stress coverage; the cause of that flake is not
  proven.

## 1.0.0 - 2026-10-28

- The writing skill can be installed as an agent plugin: the repository root is a plugin for Claude
  Code (`.claude-plugin/`), an Agent Plugins 1.0.0 `plugin.json` read by GitHub Copilot, VS Code
  agent plugins and OpenAI Codex, and a Codex marketplace (`.agents/plugins/marketplace.json`), all
  pointing at the single `skills/writing-for-markdown-okf-schema-studio/` folder. The README section
  "Usage with coding agent" lists the install commands of each host (plugin first; copying the skill
  folder is only a last resort for hosts without plugin support), and the skill tells the reader how
  to install the extension. The plugin manifests are not part of the VSIX, and `just version` keeps
  their `version` equal to the extension version (a test fails on drift).
- Motion for the floating toolbar: every tooltip (main toolbar, edit bar and table menu) now slides
  in from the left with a short fade; rows 2 to 5 unroll and roll up as one block when you press the
  chevron; and when a preview opens with the toolbar collapsed it unrolls for a moment and rolls up
  again, to show that it can expand (a press or key press cancels it, your saved choice is not
  changed, and it plays once per panel, never again on a refresh, a reload or when the panel follows
  another document). With the system preference for reduced motion none of this animates.
- Keyboard navigation goes down and up the structure of the page in edit mode: Right moves the
  selection into a table (its first cell), an admonition, card or tab (its first inner block) or,
  with nothing selected, to the first block; Left and Escape go back up. On a table cell the arrow
  keys move cell to cell and stop at the edges, Escape returns to the table and Enter opens the cell
  editor. The selected cell is outlined and announced.
- Clicking the shown panel of a `{tab-item}` in edit mode opens the whole tab item for editing, as
  documented, instead of the single paragraph inside it.
- A front matter field changed or added since the last commit now gets its own green change bar on its
  row of the properties table, like a changed block of the body. A removed field marks the whole table.
- The floating toolbar now has five rows of at most three buttons: Refresh, Edit and the chevron;
  Anchor, Back and Next; Theme, Zoom out and Zoom in; Width and Table of contents; then Fold, Diff and
  Comments. It is narrower (three buttons instead of six), so it covers less of the page.
- Pasting a web address (`http:`, `https:` or `mailto:`) into a block editor makes a Markdown link: `[text](url)`
  over selected text, `<url>` alone and `![](url)` for an image address (`.png`, `.jpg`, `.gif`, `.svg`,
  `.webp`). Cmd/Ctrl+Shift+V still pastes the raw text, and code, link targets and other schemes are
  left alone.
- Link-target search by name (wiki-style links) skips `node_modules`, `.git`, `_build`, `.venv` and
  `venv`, no longer applies VS Code's `files.exclude` (files hidden by it can now be found) and stops
  at 50 matches per root, so a name matching more files may resolve from the first 50 only.
- Failures of work the extension runs in the background (saving a display choice, refreshing the
  preview, moving the comments of a renamed file) are now written to the "Markdown OKF-Schema Studio"
  output channel (View > Output) instead of the developer console.
- The MyST render of the preview no longer runs on the extension host thread: it runs in a
  background thread, a render that a newer edit made useless is stopped once it has run more than 1 s
  and twice the last render time, and the preview waits a little longer after the last keystroke when
  the document is slow to render (twice the last render time, at most 1 s).
- A table column in the preview never narrows below 5em of text, so a table with many columns no
  longer wraps words letter by letter ("docu / ment"); a table that no longer fits scrolls sideways
  or breaks out in Auto width. Edit mode keeps its larger 8em cell minimum.
- An edit another tool applies to the document you have open in the text editor now glows in the
  preview too, when you pressed no key in the last half second or the edit is away from your cursor.
  Typing at your cursor still does not glow. Backspace, Delete and a paste glow when they are the
  first key after a pause.
- MyST cards, tabs and version notes render like MyST. A standalone `{card}` shows its `:header:` and
  `:footer:` options (or the `^^^` and `+++` separators), `:link:` and `:class-card:`, like a
  `{grid-item-card}`. A `{tab-set}` of `{tab-item}`s shows a tab bar with ARIA tab roles and one
  panel at a time; click a tab, or use the arrow keys, Home and End. `:selected:` picks the tab
  shown first, and tabs with the same `:sync:` key follow each other in one `:sync-group:`. In edit
  mode each tab item is a block of its own. `{versionadded}`, `{versionchanged}` and `{deprecated}`
  are now titled "Added in version X", "Changed in version X" and "Deprecated since version X",
  without the trailing colon.
- Vega-Lite and Vega charts. A `vega-lite` or `vega` fenced block (JSON or YAML) is drawn as a chart
  in the preview, in every palette mode, as an SVG picture that follows the preview theme. The
  chart runtime is bundled, loads only on a page that holds a chart and needs no `unsafe-eval`
  (expressions run in the Vega interpreter); the page keeps `connect-src 'none'`. Data is inline or a
  CSV, TSV or JSON file next to the document, read with the rules of `{include}`; a remote URL
  shows a message instead of the chart. An invalid specification shows its error in place, like
  Mermaid. The new **Full** palette mode (Strict, GFM, MyST, Full) adds the Vega-Lite chart and
  Vega chart commands to the palette and the slash menu (`/chart`, `/vega`). See
  `docs/user/charts.md`.
- A writing skill for agents. The folder `skills/writing-for-markdown-okf-schema-studio/` teaches an
  agent (Claude Code, GitHub Copilot) which Markdown Studio renders and how to choose between SVG,
  Mermaid, PlantUML, Vega-Lite, cards, tabs, admonitions and tables, so a generated plan or report
  looks good in the preview. It is self-contained, ships in the extension package, and a test renders
  all its examples. Install it as a plugin (see "Usage with coding agent" in the README); copying
  the folder to your skills folder is only a last resort for hosts without plugin support.
- A `[TOC]` or `[[_TOC_]]` line on its own (the GitLab, Typora and Markdown Preview Enhanced
  markers, any case), or a MyST `{contents}` directive, renders the table of contents of the
  document: its headings as a nested list of links to them (`:depth:` limits the depth of
  `{contents}`, `:local:` keeps the current section). The list is generated, never written to the
  file, and follows the headings as they change. The edition palette has a Table of contents button,
  and `/toc` in the slash menu inserts `[TOC]`. In edit mode the block is an admonition-like frame
  titled with the literal marker instead of the list.
- README-style HTML renders like on GitHub: `<div align="center">` and `<p align>`, `<br>`, `<img>`
  with its width, height and alt, logos and badges inside `<a>`, `<picture>` with
  `prefers-color-scheme` sources (the image follows the preview theme), `<details>`, `<kbd>`,
  `<sub>` and `<sup>`; Markdown after a blank line inside an HTML block is rendered. In edit mode
  each HTML block is an admonition-like frame titled with its literal opening tag
  (`<div align="center">`); a click edits the raw source of that block only. No script, event
  handler, `style` or `class` is kept.
- Edit mode titles an opened comment with its literal tag, in code font: `<!-- -->` for a comment and
  `<!-- TODO -->` for a TODO comment, instead of the words Comment and TODO (read mode keeps the
  words). A comment starting with `todo` in lower case (`<!-- todo cite -->`) is now a TODO comment
  (green chip), like `TODO` and `Todo`.
- Find and replace in the preview: `Cmd+F` / `Ctrl+F` with the focus in the preview opens a find bar
  that highlights every match of the rendered text (tables, admonitions and folded sections
  included, which unfold), with match case, whole word, regular expression, a match count, and
  `Enter` / `Shift+Enter` / `F3` to walk the matches. The replace field replaces one match or all
  of them in the Markdown source at the matched span only, in one undo step, expands `$1` groups of
  a regular expression, and counts the matches that cannot be replaced from the preview (formulas,
  link targets, generated text); it is disabled with the reason in a read-only preview. The key
  is left to VS Code when the focus is in the text editor. See [Find and Replace](docs/user/find.md).
- Fold and unfold sections in the preview: a chevron next to each heading (on hover and focus)
  hides the blocks up to the next heading of the same or a higher level, `Cmd+Alt+[` / `Ctrl+Alt+[`
  toggles the current section, and the Fold button of the toolbar and the commands "Fold All
  Sections in Preview" / "Unfold All Sections in Preview" fold or unfold every section. The folds are
  a view state kept per document across reloads and never written to the file; the browser find and
  links to a folded block unfold it, and a block in a folded section cannot be edited.
- PlantUML through Java (`plantuml.useJar`) now runs with the PlantUML `ALLOWLIST` security profile
  (the workspace folder as allowlist path) and an explicit image size limit of 4096. Includes of files
  inside the workspace still work; URL includes are refused. `JAVA_HOME` is used when it is an
  absolute path holding a java binary.
- In Restricted Mode the frontmatter path settings (`frontmatter.bundleRoot`, `frontmatter.projectRoot`
  and `frontmatter.allowOutsideWorkspaceLinks`) are ignored, like the PlantUML engine settings. The
  code-block copy button and the PlantUML `!include` reads of the built-in engine now answer only
  to a real click and to files the extension itself named; nothing changes in normal use.
- A read-only preview (Restricted Mode, or a file outside every workspace folder) no longer exposes
  your home folder: when the document sits in the home folder, a folder above it or a file-system
  root, `{include}` and local images are refused with a warning and the preview may load no local
  file from it. In any folder, a read-only preview also refuses paths inside dot-directories such as
  `.ssh`, `.aws` or `.config`. Trusted workspaces are unchanged.
- A fence left open in the middle of a document no longer hides the rest of it: a backtick or colon
  fence (such as ```` ```{list-table} ````) with no closing fence and a heading after it shows its
  opening line as a code block, with an "unclosed fence" warning on that line, and the sections after
  it render normally. The source is not changed.
- The Edit (pencil) button is no longer hidden in a read-only preview (Restricted Mode, or a file
  outside every workspace folder): it stays in the toolbar, greyed out, and its tooltip says why
  editing is unavailable.
- Table editing: while a row or column handle is dragged, the whole table and the strip of the
  handles are a drop zone. The marker shows on the nearest gap (left or right half of a column, upper
  or lower half of a row), follows the pointer, and goes when the pointer leaves the table, where a
  release cancels the move. Before, it showed only with the pointer exactly on a cell.
- Keyboard block navigation survives leaving the window: when the page itself held the focus (a click
  on its margin, a window or tab that comes back), Up and Down only scrolled the page under an orange
  ring around the whole preview. They now move the block selection again, the selection is restored
  when the window or tab comes back, and the page never shows a focus ring.
- Code blocks are easier to read: the syntax highlighting now uses the VS Code TextMate grammars
  and Dark+ colors (through Shiki, without WebAssembly), code blocks sit on the dark Dark+
  background in every preview theme, and blocks of two lines or more show line numbers that are
  never copied. Two new settings, `markdownOkfSchemaStudio.preview.codeBlocks.darkBackground` and
  `markdownOkfSchemaStudio.preview.codeBlocks.lineNumbers` (both on by default), turn these off. A
  MyST `{code-block}` with `:linenos:` or `:lineno-start:` stays numbered whatever the setting says.
- Dropdown admonitions show their state: a chevron at the right of the title points right while the
  dropdown is closed and down while it is open, in every admonition kind and theme.
- Review comment threads are readable in every theme: the popover text no longer takes a pale host
  colour on the Cream or White theme, dates, quotes and placeholders are no longer faded, and every
  comment text colour reaches a 4.5:1 contrast in the Dark, White and Cream modes. The setting
  `markdownOkfSchemaStudio.comments.authorName` can now be overridden per workspace or folder.
- A directive the parser cannot build, such as an unclosed ```` ```{list-table} ```` or a
  `:::{table}` with no body, no longer fails the preview: its own lines show as a code block and
  the rest of the document renders.
- Edit bar: every button shows the same sliding tooltip as the floating toolbar (name and shortcut),
  the Horizontal rule button is drawn as three dashes (`---`) instead of the centred-text icon, and a
  horizontal rule can be clicked up to 12 px above or below its line to open its editor.
- Table editing: the table bar has Row above, Row below, Col left and Col right (insert before or
  after the selected cell) and Row − / Col − (delete). A press saves the table and reopens the editor
  in the new cell, so Col + no longer wipes the title of the selected column and Row − / Col − work.
  A plain `{list-table}` (one header row, one-line cells) has the same buttons.
- Table editing: a column handle above each column of a pipe table or a `{list-table}` moves the
  column (drag, or Alt+Left and Alt+Right), as the row handle moves a row; a row or column handle
  now works while a cell of the table is being edited, instead of doing nothing; a click on a
  cell of a `{list-table}` opens its raw editor in view instead of making the table vanish.
- Moving a block up or down no longer answers "The preview is out of date" when the block is next to a
  list: a list is mapped up to the blank line after it, and the host now drops blank lines at the end of a
  moved range. A move refused because the host still held an older render is sent once more after the
  next render before any message is shown.
- Inserting a figure with the Figure button now opens the figure form right after the image is
  chosen, on the caption field, instead of leaving a bare directive; Escape keeps the inserted
  figure with its default values.
- Edit mode follows VS Code's undo, redo, select-all and delete-line keys in the block and table
  cell text boxes: Cmd/Ctrl+Z, Cmd+Shift+Z (Ctrl+Shift+Z or Ctrl+Y), Cmd/Ctrl+A and Cmd/Ctrl+Shift+K
  are VS Code key bindings on the open text box, so rebinding them in Keyboard Shortcuts applies.
  Delete line is one undoable step.
- Keyboard-only block editing: in edit mode, with no editor open, Up and Down select a block
  (starting at the block nearest the top of the pane) and move the selection, Enter opens the selected
  block, and Escape or Cmd/Ctrl+Enter closes the editor and leaves its block selected, so a document
  can be edited without the mouse.
- A final editor save captures the block or table position before showing its saving status,
  so a status-induced layout change cannot replace the position visible when Save was requested.
- Opening or closing comments above the reading line keeps the text in place, including when
  the browser emits a scroll event before the layout adjustment finishes.
- The edition palette's mode selector follows the forced preview theme instead of the VS Code
  dropdown colours. Toolbar tooltips stay opaque on disabled Back, Next and zoom controls, and
  long theme labels stay next to their button rather than shifting left on hover.
- Sticky headings and table of contents: the pinned heading band no longer lists a collapsed
  (zero-height) heading as a parent, nor headings inside admonitions and the properties table, which
  the table of contents leaves out too; the fold button of a table-of-contents entry is named "Unfold"
  while its section is folded; the editor-selection outline goes to the block that contains the cursor
  line instead of the block whose first line is nearest.
- Links and history in the preview: a link to a missing or blocked file keeps its text and colour and
  is followed by a small warning icon whose tooltip names the problem (for example "File not found:
  docs/guid.md"); link tooltips are refreshed when the preview regains focus; Back and Next within the
  same document scroll even when the preview does not follow the editor, and a Back or Next whose
  document cannot be opened no longer moves the history position; a file name with a literal `%` is
  reachable (`100%25.md`) and an escaped percent is no longer decoded twice.
- Open Preview to Side now works from a Studio Open With tab: it previews that tab's file instead of
  asking for a Markdown file.
- A failed load of the render engine at start-up is no longer remembered: the first render tries the
  load again.
- Removed the setting `markdownOkfSchemaStudio.preview.doubleClickToSwitchToEditor`: it had no
  visible effect, because a single click in the preview already reveals the matching source line (and
  still does). If it is set in your `settings.json`, VS Code shows an unknown-setting hint; delete
  the line.
- Table editing in edit mode: Col + and Col − keep the padding, the indentation and the outer pipes
  of every line instead of rewriting the table; an unescaped pipe inside a code span now splits a cell
  in the editor as it does in the preview (write `\|` to keep it in the cell, which is what the editor
  writes when you type one); the table bar draws one rule per button group and its rule before the cell
  formatting group wraps together with the group.
- In edit mode, each body row of a Markdown pipe table or a MyST `{list-table}` now shows the grab
  handle of the frontmatter list editor. Drag it onto another row to move the row, or focus it and
  press Alt+Up or Alt+Down. A move is one edit (one undo), the header rows stay in place, and the
  handle sits just left of the table, outside it and centred on its row; a table that leaves no
  room there is pushed right, so the handle is never clipped. A list-table row moves as a whole item (its nested cell lines
  included) and the `:header-rows:` stay fixed. Captioned and HTML tables show no handle.
- A hidden `.partial` file left in a folder by a pasted image whose save was cut off (crash, closed
  window) is now removed at the next image paste into that folder once it is older than 10
  minutes. Only files with the extension's exact naming are touched.
- For contributors: the source is organised in layers (`src/core`, `src/host-api`, `src/page`,
  `src/node-services`, `src/session`, `src/host-vscode`), and `just check` now enforces their import
  boundaries (dependency-cruiser) and a file-size ratchet (800 lines per file in `src/`, 1 500 in
  `test/`; larger files may only shrink). Settings, palette actions and MyST directives each have
  one registry; the `package.json` settings schema is generated from the settings registry
  (`just generate-settings`) and `just check` fails when it was edited by hand. See "Architecture"
  in CONTRIBUTING.md.
- The Python build and documentation tools now require Python 3.11 or later (was 3.10), so the
  docs dependencies can move to Pillow 13 and a current `certifi`, which fix the reported security
  advisories. `uv` picks a matching interpreter automatically.
- When the page uses MyST syntax that its `conf.py` does not enable (a missing extension such as
  `dollarmath` or `colon_fence`), the preview now says so: a discreet one-line banner at the top
  counts the warnings, with an **Open Problems** button and a close button. Closed, it stays closed
  for that document until VS Code restarts and comes back when the warnings change. It never covers
  the floating toolbar and moves no content. Until now these warnings were only in the Problems
  view and as editor squiggles.
- A pasted image now goes on a paragraph of its own, with a blank line before and after it (like
  GitHub and Obsidian), instead of being glued to the end of the text line. Pasted in the middle of
  a line, it splits the paragraph there.
- An image written inside a paragraph (`Text ![logo](logo.png) more text`) now sits in its line of
  text, centred on it, instead of looking like a picture above the paragraph. An image alone in its
  paragraph stays a centred figure.
- The preview is faster on long documents and keeps what you are doing. Typing never reloads the
  page, unchanged blocks and Mermaid diagrams stay in place while the changed ones update, and
  scrolling does much less work per frame. An inline editor that is open in the preview now stays
  open, with its text and caret, when you save the file, switch the colour theme or a diagram
  finishes drawing: the preview catches up when you close the editor. A change made in the text
  editor above or below the block you edit no longer closes it; a change inside that block shows an
  explicit error in the editor instead of losing your text.
- New starting points for a workspace that has not chosen yet: the preview opens in the cream
  theme, the floating toolbar is collapsed to its first row (the chevron shows the other rows) and
  the edition palette offers the GFM buttons (`editing.defaultPaletteMode` now defaults to `gfm`).
  If you already picked a theme, expanded the toolbar or chose a palette mode in a workspace, that
  choice is kept; a palette mode you set in your settings is kept too. In the Settings UI the
  settings are now grouped in five categories, most used first: Preview, Editing, Frontmatter,
  Comments and PlantUML. No setting was renamed.
- The preview now has light, short animations: block, table cell and frontmatter editors, the
  edition palette, the table bar, the `/` menu and the palette menus fade in softly when you open
  them, a block fades back in when its editor closes, and a theme switch from the toolbar fades the
  colours. After a change made outside the preview (another tool or an agent writing the file, a
  file changed on disk) or an undo or redo, the blocks that changed glow briefly; typing in the
  active text editor does not glow. Nothing moves the
  layout, nothing animates when the page loads or follows the editor's scrolling, and the
  system's "reduce motion" setting turns every animation off.
- PlantUML diagrams now render out of the box: the preview draws them with the PlantUML engine
  bundled with the extension, without Java, without the `plantuml` command and without any
  network access, also in Restricted Mode. They follow the light or dark preview theme. The
  built-in engine loads no URL and no standard library (such diagrams show a message saying so)
  and lays out class-like diagrams with PlantUML's Smetana engine, so a few layouts differ from
  the JAR. The new setting `markdownOkfSchemaStudio.plantuml.useJar` (off by default) switches back
  to Java with `plantuml.jarPath`, or to `plantuml` on PATH, in trusted workspaces. **If you had set
  `plantuml.jarPath`, the preview now uses the built-in engine until you tick `useJar`.**
- PlantUML diagrams can live in their own files: `{uml} path/to/diagram.puml` (as in
  sphinxcontrib-plantuml) and `{plantuml} path.puml` without a body render that file, read with the
  same rules as `{include}`. Local `!include`, `!include_many`, `!include_once` and `!includesub`
  files work with the built-in engine too, nested includes resolve next to the including file, and
  the preview redraws a diagram when one of its files changes. In Restricted Mode only files in the
  document's folder and below are read. A missing file, a path outside the workspace or an include
  cycle shows a message instead of the diagram.
- For contributors: the real VS Code window tests now pass on macOS when the test window was
  launched behind another app. Each test window (the three window suites and the reload campaign)
  is first brought to the front, and the run waits until VS Code reports it focused. Before, a
  window macOS had left in the background failed every undo step ("one undo to restore …"),
  on any VS Code version. On a locked screen, or without the macOS Automation permission for
  System Events, the run now fails at once and says why. `STUDIO_VSCODE_EXECUTABLE` runs the
  tests against another VS Code build. The `/` menu scenario waits for the page to settle and for
  the caret in its text box before typing, and joins the stress plan.
- `Ctrl+A` (`Cmd+A` on macOS) in a text box of the preview (a frontmatter value, a block or table
  cell editor) now always selects that box's text. Pressed right after clicking into the box, it
  could select the whole source document in the text editor and close the frontmatter editor.
- Tab, Enter, Escape and the arrow keys that a preview editor (block, table cell, frontmatter)
  acts on now stay in the preview. VS Code no longer also runs its own shortcut for a key the
  editor has already used; keys the editor does not use, such as `Ctrl+Tab`, still reach VS Code.
- For contributors: pull request CI now runs only the simulated tests (static checks and the
  Playwright visual tests); the real VS Code window tests (integration and stress) are a manual
  job, started with `gh workflow run ci.yml --ref <branch> -f heavy=true`. New real-window tests
  cover incoming-change bars, review threads (create, reply, resolve), image paste and the
  read-only preview in Restricted Mode.
- For contributors: the linked-file refresh test now waits until the preview reports that the
  linked file is watched before saving it, and a timeout prints what each watcher of the file
  reported (armed or why not, events seen). `just ci-stress` repeats it as `linked-target-save`.
- For contributors: the real VS Code window screenshots now come from one registry
  (`test/shared/captureRegistry.ts`) and one shared writer, so every capture has a stable
  `<group>/rNN-<slug>` id, a folder per feature group inside its run folder, a "locks" sentence and
  an entry in the run manifest and the product-owner gallery. Several real-window runs can now
  run at the same time (own user-data and extensions directories, debugging port and evidence
  folders per run). Four captures were taken at a more telling moment (the comment wrapper
  after `Ctrl+/`, the open language list, the open link panel, the open field picker before
  Escape) and the frontmatter ones are cropped to the preview.
- MyST `{list-table}` directives now render like pipe tables, with their title, `:header-rows:`
  (any number, including none), `:widths:` and `:align:`, and a click on one opens the whole
  directive for editing. New List table and Pipe table buttons (palette and `/` menu) convert the
  table at the caret between pipe, `{list-table}` and simple HTML tables, never to HTML, in one
  undo step; the table bar also gets a List table button. A conversion that would lose content (a
  list-table cell with several lines or block content, a title, a label or several header rows
  going to a pipe table) shows a message and changes nothing.
- New inline comment threads: a `<!-- THREAD` comment with `Author (YYYY-MM-DD HH:MM):` headers and
  indented messages shows in the preview as a green chip with a speech bubble. Click it to read the
  messages in a box, reply (your name and the time are added) or delete the thread; the rest of the
  file is left byte for byte as it was. Start one from the Thread button or `/thread`. The
  `preview.showComments` setting hides thread chips with the gray ones.
- MyST `{grid}` and `{toctree}` now render in the preview instead of showing a "not available"
  placeholder. A grid lays out its `grid-item` and `grid-item-card` blocks (title, header, body,
  footer, and a link that makes the whole card clickable) in the number of columns given by its
  `1 1 2 2` argument, and falls back to fewer columns as the pane narrows; it works with ``` and
  `:::` fences, nested. A toctree lists the documents it names as links that open in the preview,
  labelled with each document's first heading (or the file name, or your `Title <target>`), with
  `:caption:` as a heading, `:hidden:` hiding the list, `:glob:` patterns listing matching files in
  order, and a missing target shown with a warning style.
- With the caret inside an existing Markdown link, the link button (or Cmd/Ctrl+K) now opens the
  panel pre-filled with the link's text and URL, and Save replaces that link (its title is kept);
  one undo restores it. A reference-style link (`[text][ref]`) is read from its definition when it
  is in the same block and saved as an inline link, otherwise the panel starts empty. The Image
  button with the caret inside an image replaces its file and keeps its alt text and title.
- Pasting rich text (Google Docs, Word, a web page, a VS Code copy) into a block editor now inserts
  it as Markdown: headings, bold, italic, strikethrough, links, nested lists, inline and fenced
  code, quotes, simple tables and images (as links). One undo removes the paste, and
  Cmd/Ctrl+Shift+V still pastes plain text.
- HTML comments now show as a chip labelled "comment" instead of a bare `<!--`, including
  comments written one after the other on a line. A new Comments button in the floating toolbar
  hides and shows the gray chips in both preview and edit mode, and remembers the choice per
  workspace. The open comment box, the comment compose box and the thread box now have square
  corners.
- A MyST `{code-block}` now keeps its code left-aligned like a plain fenced block, and its
  `:caption:` is a title bar joined to the top of the block (left-aligned, monospace, same width
  and border) instead of a centred italic line below it. Line numbers, emphasized lines and the
  copy button work as before.
- Hebrew and Arabic paragraphs, headings, list items, quotes and table cells are now right-aligned
  in the preview, like on GitHub; left-to-right text is unchanged.
- The edit bar (format buttons or table row and column buttons) now stays in view while you edit a
  tall block or table: it sits just above the block without covering its text, and when you
  scroll so the top of the block is out of view it stays at the top of the viewport (below the
  preview controls) until the block ends. It also stays visible in narrow panes (360 and 460 px),
  where it wraps onto several rows inside the pane. The text and the cursor never move.
- A linked file changed on disk (by a save, git or another tool) now refreshes its excerpt and
  title in the preview reliably on Linux too: the file's folder is watched directly instead of
  only through VS Code's workspace watcher, which could miss the change.
- Long words and bare URLs now wrap inside their paragraph, list item, quote or table cell instead
  of widening the page and making it scroll horizontally.
- An invalid Mermaid diagram now shows one error line, however many times the theme changes, with
  a collapsed "Show the parser error" section giving the reason (line, expected token).
- The green bar of blocks changed since the last commit no longer touches the text or follows the
  rounded corners of code blocks: every bar now sits in one column at the left margin of the page,
  with square ends and the full height of its block, whatever the indentation. Nothing moves.
- The current section in the table of contents keeps its bar and tint but now has square corners.
- Text you type in an open editor (a paragraph, a table cell or a property) is no longer lost when
  you follow a link to another file, go Back or Next, or switch editor tab right after typing:
  the editor is saved and closed first, and the preview then switches. A property value that
  is not valid YAML, does not fit the schema or is not a number is written as typed in that case,
  and the preview then shows the validation error.
- A leading properties table no longer keeps its Description toggle under the floating toolbar
  when the page loads slowly: the table gives up the toolbar's width once its layout settles.
- Saving a linked file in the editor now refreshes its excerpt and title in the previews that
  link to it right away, instead of waiting for the file watcher (which could miss the write).
- Closing a locked preview no longer makes the next Quick Open from your own locked group open
  the file in a new empty editor group.
- GitHub `[!CAUTION]` alerts and MyST `caution` callouts are now red with a stop-sign (octagon)
  icon, like on GitHub, instead of the Warning amber with a triangle.
- New slash menu: typing `/` at a line start or after a space in a block text box (paragraph,
  insertion point, Start writing, table cell) opens a command menu at the caret with completion
  (`/h2`, `/table`, `/note`). It lists the palette's commands for the current mode, runs them like
  their palette buttons, and closes on Escape, a second `/`, a space or leaving the text box.
  It also offers Bulleted and Numbered list (menu only), ranks MyST commands first in MyST mode,
  and keeps Enter and Tab as plain keys when only a loose match exists.
- A chevron button on the first row of the floating toolbar collapses the other rows (hidden from
  the Tab key too), and the choice is remembered per workspace.
- Full width mode now uses the same 16 px side margins as a table that breaks out of the column
  in Auto mode, instead of up to 78 px of empty space on each side.
- The gap above the first element is now the same 40 px everywhere: a title, text, picture, table,
  properties table, an empty document (Start writing), in read and edit mode. The floating
  toolbar no longer adds extra space: an open first-block editor gives up the width the toolbar
  covers instead (only a pane of 480 px or less still pushes it below the toolbar).
- The edit palette now sits on top of the edit box, outside its border, instead of inside it. It
  sticks to the top of the viewport while you scroll a tall edit box (below the sticky heading
  band and the floating toolbar), and goes away with the box. The text stays where it was.
- The palette mode select now reads "MyST" instead of "MyST (includes GFM)" (the setting values
  are unchanged).
- Review comments follow the text: when you edit the document, threads move with their lines, and
  a moved or reloaded document looks for each quote again (nearby first, then everywhere; only a
  clear match counts, otherwise the thread is listed as orphaned and stays in the file). Moved
  lines are saved to the comments file when you save the document, never while typing. Renaming
  a document renames its comments file too (an existing one is never overwritten).
- Review comments: the thread popover has **Resolve** / **Reopen** and **Delete** (it asks "Delete
  thread?" with Yes and No in the popover). Threads whose text can no longer be found are listed
  in an "Orphaned comments" box at the end of the preview, with their quote, and stay in the file
  untouched. The popover shows the reason when a change is refused; read-only previews offer
  neither button. A thread whose text moved is placed only when its quote (12 characters or more)
  occurs exactly once; otherwise it is listed as orphaned.
- Review comments: select text in the preview and press the "Comment" button that appears next to
  it (or Cmd/Ctrl+Alt+M) to start a comment thread; open a thread to reply. Comments are saved in
  `<name>.comments.json` next to the document, created if needed, with the author from the new
  `comments.authorName` setting, else your Git `user.name`, else your system user name. Nothing is
  written in read-only previews (untrusted workspaces), and an invalid file is never overwritten.
- Review comments: when `notes.comments.json` sits next to `notes.md`, the preview highlights the
  quoted text of each comment thread (or marks its block with a badge when the text is not found),
  also in edit mode. Clicking a highlight opens a popover with the thread: author, date, the
  plain-text comments and whether it is resolved. Documents without such a file behave as before.
- In edit mode, with blocks selected, Alt+Up and Alt+Down (or the up and down arrows of the "+" bar
  under the last selected block) move the whole selection past the block beside it in one undo
  step, and the selection and the focus follow it. Nothing moves at the ends of the document, and
  without a selection Alt+Up and Alt+Down still move the single focused block.
- In edit mode, with blocks selected (Shift+click or Shift+Up/Down), Cmd/Ctrl+C copies their exact
  Markdown to the clipboard and Cmd/Ctrl+X cuts them in one undo step, together with one blank
  line so no gap or glued blocks are left. Cmd/Ctrl+V on a selection, or on a focused "+" bar,
  inserts the clipboard text as new blocks after it, also in one undo step. Blocks from an
  included file and the frontmatter are refused with a message; text boxes keep their own keys.
- In edit mode, Shift+click on a block selects every body block from the block you last clicked
  or opened to that one, and Shift+Up or Shift+Down grows or shrinks the selection. Selected
  blocks get an outline and a screen reader announces "3 blocks selected". Escape or a plain
  click clears it, and so does any change to the document. The properties table and blocks that
  come from an included file are never selected, and an include ends a range. Text selection by
  dragging, and everything in preview mode, work as before.
- Pasting an image (a screenshot) into an open block editor saves it next to the document as
  `image.png`, then `image-1.png`, `image-2.png` and so on, and inserts `![image.png](image.png)`
  with the alt text selected. Text on the clipboard still wins over an image. Only png, jpeg, gif
  and webp up to 10 MB are accepted, and nothing is saved in a read-only preview, for an unsaved
  document or outside the workspace.
- In edit mode the "+" bar under each body block also shows an up and a down arrow. A click swaps
  the block above the bar with its neighbour in one edit (one undo step) and keeps the moved block
  where it was on screen, so repeated clicks keep moving it. A list or a code block moves as one
  block. The arrows are disabled at the ends and for blocks that come from an included file, and
  a move is refused, with a message, when a comment or a link definition sits between the blocks.
  Alt+Up and Alt+Down move the focused block (or the block whose bar button has the focus); in the
  text box, Cmd+Alt (Ctrl+Alt elsewhere) + Up or Down saves the edit, moves the block and reopens
  the editor with the caret where it was. Option/Alt+arrow alone keeps word navigation.
- Editing a table cell shows the formatting buttons that make sense in a cell (bold, italic,
  strikethrough, link, emoji, colour, keys, sub/superscript, as the palette mode allows) in the
  row and column bar, after a separator, with the same shortcuts (Cmd/Ctrl+B, +I, +K). Block
  buttons never appear there. Text inserted in a cell gets its `|` escaped and its line breaks
  replaced by spaces, so a link or a colour cannot split the table.
- The edition palette gets a Colour button in every mode. Its picker has Text and Background tabs,
  16 swatches, a hex field (Enter applies, invalid values are refused) and Remove. It wraps the
  selection in `<span style="color:#hex">` or `background-color`, and changes, extends or removes
  the span the selection is in. Only colours the preview keeps (hex, `rgb()`, `rgba()`) are
  written, also in table cells. With the caret in a colour code (`#rgb`, `#rrggbb`, `rgb(…)`), a
  swatch button shows that colour and opens the picker to replace the code in place.
- Text and background colours set with `<span style="color: #c00; background-color: rgb(…)">` now
  render coloured. Only hex (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`) and `rgb()`/`rgba()` values
  are kept; named colours, `var()`, `url()`, `!important` and other properties are still removed.
- Edit mode shows an Edit figure button over a hovered figure. It opens the block editor with a
  form above the text box: Source (with Browse), Alt text, Caption, Legend, Width, Align and Name.
  Apply rewrites the `{figure}` directive as one undo step and keeps every option the form does
  not edit, in its order. The Figure button does the same when the caret is inside a `{figure}`,
  and on a Markdown image alone in its paragraph it converts the image to a figure. A width needs
  a number with px, %, em or rem.
- The edition palette gets an Image button in every mode and a Figure button in MyST mode. Both
  open the system file dialog in the document's folder. Image writes `![name](path)` with the
  name selected; Figure writes `:::{figure} path`, `:alt: name` and an empty caption line (the
  selected lines become the caption). The path is relative with `/` separators, in `<…>` when it
  has spaces or parentheses. The block editor stays open while the dialog is shown; Cancel changes
  nothing. Files outside the workspace folders, on another drive, or that are not png, jpeg, gif,
  webp or svg are refused, and so is a read-only or untrusted preview.
- The edition palette gets six more MyST buttons. Reference lists the `(label)=` names of the
  document (with the heading or text after each) and writes `` {ref}`label` ``; with text
  selected it writes `` {ref}`text <label>` ``. Document link opens the system file dialog and
  writes `` {doc}`../path/file` `` relative to the document, without the extension. Citation
  lists the keys of the workspace `.bib` files (at most 20 files and 2 MB, node_modules and build
  folders skipped, a few seconds at most) and writes `` {cite}`key` ``. Dropdown writes a
  collapsible `:class: dropdown` note, Table with caption wraps the table at the caret in
  `:::{table} Caption`, and Key (MyST) wraps the selection in `` {kbd}`…` ``.
- The edition palette gets six MyST buttons, shown in MyST mode only. Admonition opens a list
  (Note, Tip, Important, Warning, Caution, Danger, Attention, Error, Hint, See also, Custom) and
  wraps the current lines in a `:::{type}` fence, one colon longer than any fence inside; Custom
  writes a titled block with a `:class:`. Definition list writes `Term` and `: Definition`, Math
  offers inline `$…$`, display `$$` and aligned `\begin{align}`, Subscript and Superscript wrap
  the selection in `{sub}` and `{sup}`, and Label puts `(label-name)=` above the block.
- The preview shows MyST figure size and alignment (`:width:` in px, %, em or rem; `:align:` left,
  center or right, on `{figure}` and `{image}`), and a `(name)=` label now shows a faint anchor
  icon in the left margin of the labelled block, with the tooltip "Anchor: name"; `{ref}` links to
  it jump there. `\begin{align}` blocks in `$$` and `{math}` already render with KaTeX.
- In edit mode, clicking a label's anchor icon opens a small field with its name. Enter renames the
  `(name)=` line as one undo step, Escape cancels, and a status line says how many `{ref}` uses of
  the old name remain (they are not rewritten). The rename is refused while another edit is open,
  in a read-only preview, or when the label is no longer on that line.
- The edition palette gets five more GitHub (GFM) buttons, also shown in MyST mode. Collapsible
  wraps the lines in `<details><summary>`, Footnote adds `[^n]` at the caret and an empty `[^n]: `
  at the end, Mermaid inserts a flowchart fence, Column alignment (Left, Center, Right) rewrites
  only that column's delimiter cell of the table at the caret, and Key wraps the selection in
  `<kbd>`. The preview now renders raw `<details>`/`<summary>` and `<kbd>`.
- The edition palette gets three GitHub buttons, shown in the GitHub (GFM) and MyST modes. Alert
  writes `> [!NOTE]` and quotes the current lines, then a list of types (Note, Tip, Important,
  Warning, Caution) opens at the caret to change it; Escape keeps Note. Checkbox toggles `- [ ]`
  on the current lines. HTML table converts the Markdown table at the caret to an HTML `<table>`
  with its text and alignment, or inserts a new 2 × 2 one. Each is one undo step.
- The edition palette gets a Table button and an Emoji button. Table opens a 9 x 9 grid: the cells
  from the top left to the pointer light up with their size (for example 3 × 4) and one click
  inserts that pipe table on its own lines, header row first, with the first header cell selected.
  Emoji opens a picker with about 150 emoji in six categories and a filter on English names; it
  inserts the character at the caret (Shift+click keeps the picker open). Both close with Escape.
- A select at the start of the edition palette chooses its buttons: Strict Markdown, GitHub (GFM)
  or MyST. The choice is remembered per workspace and the new setting
  `editing.defaultPaletteMode` gives the starting mode; rendering is unchanged.
- The block editor gets a Link button and Cmd/Ctrl+K. A small panel with Text and URL fields opens
  under the palette, prefilled from the selection (a selected URL fills the URL, a selected link is
  read back); Enter inserts `[text](url)` as one undo step and Escape returns to the text box.
- An edition palette now sits above the text box of an open block editor, also when you insert a
  new block: heading level (Paragraph, H1 to H5), bold, italic, strikethrough, code block with a
  language list, blockquote, horizontal rule and TODO. Buttons never close the editor, each is one
  undo step, and the tooltips show the shortcut of your platform.
- In the block editor, Cmd/Ctrl+B toggles **bold**, Cmd/Ctrl+I toggles *italic* and Ctrl+/ (Cmd+/)
  toggles a plain `<!-- … -->` comment around the current line or the selected lines, like Toggle
  Line Comment in a code editor (a `<!-- TODO: … -->` line is left alone). The TODO button and the
  `/todo` command still insert a TODO comment, and the TODO tooltip shows no shortcut. Each is one
  undo step.
- Tables and figures narrower than the text column are now centred in every width mode. In Auto,
  a wide table or figure takes the width it needs, up to the space left of the table of contents,
  and is centred on that space. Code blocks keep their behaviour.
- For a document in a Sphinx project, the preview now warns when the document uses MyST syntax
  that needs an extension missing from `myst_enable_extensions` in the nearest `conf.py`
  (for example `:::` fences without `colon_fence`). One warning per extension names the first
  line, in the preview status area and in the Problems panel (with a squiggle on that line).
  Editing, creating or deleting a `conf.py` updates open previews without reopening them.
  Nothing is warned without a `conf.py` or when its lists cannot be read as plain strings,
  and the rendering itself does not change.
- Blocks you changed since the last Git commit, unsaved edits included, now show a green bar on
  their left, like the editor gutter. Files that are not in Git show nothing. The Diff button at
  the end of the second toolbar row shows or hides the marks (remembered per workspace). The new
  `preview.showIncomingChanges` setting (default on) turns the marks, and the button, off.
- A comment or TODO chip now opens into a box with the comment text when you click it (or press
  Enter or Space on it) and closes again on a second click; what is open stays open while you type.
  The new `preview.showComments` setting (default on) hides the gray comment chips, at once and in
  open previews. TODO chips always show.
- HTML comments now show as a small gray `<!--` chip where they sit, and the word TODO, or a
  `<!-- TODO ... -->` comment, as a green chip. The chip's tooltip holds the comment text. Tool
  comments (`markdownlint-*`, `prettier-ignore`, `toc`, `cspell:`, `vale`) stay hidden.
- A TOC button on the second toolbar row shows a column on the right, below the toolbar, with the
  h1 to h4 headings of the document; clicking an entry scrolls to the heading. It is off by default,
  remembered per workspace and hidden on panes narrower than 760 px. Entries with sub-entries fold
  with a twisty, and the entry of the section you are reading is highlighted and kept in view.
- Back and Next buttons at the start of the second toolbar row return to the place before a followed
  link and forward again, across documents and in-page anchors; external links are not recorded,
  and each preview panel keeps its own history.
- A Width button on the second toolbar row cycles Margin (the `maxContentWidth` column), Auto (wide
  tables, figures, images and code blocks break out to the pane width) and Full width, remembered
  per workspace.
- Every preview now starts its first element 40 px below the top, whatever it is (text, heading,
  table, properties, image, empty page); an open first-block editor only moves lower to clear the
  toolbar.
- The preview toolbar has a second row with Zoom - and Zoom + (70 % to 200 %, 10 % steps); the text
  and the column scale together, and the zoom is remembered per workspace.
- In edit mode, clicking an image inside a link (Cmd/Ctrl+click still follows it) or a raw
  `<img>` block now edits it, and ArrowUp from the first block no longer closes the editor.
- `~~text~~` now renders struck through in the preview, like on GitHub.
- Editing a block that comes from an included file now opens the `{include}` directive in the
  host document instead of unrelated lines.
- Editing, moving or deleting a block placed after a GitHub alert (`> [!NOTE]`) now acts on that
  block's own lines; before, each alert shifted every block after it by one line, so an edit could
  overwrite the wrong lines.
- Pointing at any code block shows a copy button at its top right; one click copies the raw code and
  the icon turns into a check mark for a moment.
- Every setting now explains what it does and what each value changes, in a grouped order; the
  scroll and PlantUML jar path descriptions are corrected.

## 0.3.1 - 2026-10-15

- Linked-file metadata in the properties table refreshes reliably when a linked target is saved,
  even if the per-target file watcher is not armed yet.
- Releases deploy GitHub Pages together with the VS Code Marketplace publication.
- The UI fixes for Windows from 0.3.0, which was never published, ship in this release.

## 0.2.1 - 2026-10-15

- Release and GitHub Pages deployments now run from version tags matching the package version.

- When VS Code restores several preview panels after a reload, every panel stays interactive:
  only the newest follows the active editor, the others become fixed previews of their document.
  The remembered collapsed-descriptions state is now bounded to the 200 most recent documents and
  stored under one key (existing entries are migrated).
- Editing a block in the preview no longer breaks after the preview reloads: the edit lock is
  released when a new page loads or when the preview closes.
  Saving an unchanged buffer no longer re-renders the preview, and saves, PlantUML diagrams and
  link updates wait for an open block edit to finish instead of closing it.
- Documents with very many includes (more than 2000 expansions or 10 Mi characters of included
  text per render) now show one warning and the includes beyond the budget appear as placeholders instead of freezing
  the editor; repeated includes of the same file are read and parsed once per render.
- Long editing sessions no longer accumulate memory from schema validation: resolved schemas and
  their compiled validators are reused until a schema file changes.
- PlantUML rendering now times out after 30 s, caps stderr at 64 KiB, kills the whole process
  group on cancel or timeout, and no longer crashes the extension host when the process exits
  before reading its input.
- Inline code is now a subtle pill: a tint and hairline border derived from the text colour, 4px
  radius, slightly smaller monospace, wrapping with padding on every line and never growing the
  line height. It scales in headings, follows link colours and stays compact in tables.
- The preview theme button now also offers a light "Cream" theme (warm paper background, warm
  near-black text, clay links, darker-cream code blocks); the loop is current, dark, white, cream.
  All text and background pairs meet WCAG AA 4.5:1.
- Bare `http://`, `https://` and `www.` URLs in prose, lists and table cells now render as links
  (GFM autolink-literal rules: trailing punctuation stays outside, balanced parentheses stay in;
  `www.` links open as `https://`). Code, math, existing links and emails are untouched, the links
  use the same navigation policy as Markdown links, and editing still shows the raw URL text.
- The inline editor of the document's first block and the "Start writing" button of an empty
  document no longer stick to the top edge of the preview: the first-block editor gets a 56 px top
  margin so its frame clears the floating toolbar (the owner asked for 20–40 px; 24 px left a wide
  frame under the toolbar) and the button gets a 24 px margin. In edit mode on an empty document,
  pressing Enter in the preview opens the new-block editor like "Start writing" (Cmd/Ctrl+Enter
  saves, Esc cancels).
- Fixed the missing insertion point (+) after a plain Markdown image paragraph: a lone image is
  now a source-mapped block, so a block can be inserted after it, also at the end of the document.
  Figure directives already offered it; tests now pin insertion after every figure shape.
- Fixed three keyboard bugs in the inline block and table-cell editors: ArrowUp/ArrowDown inside a
  wrapped paragraph now move the caret between visual lines and only leave the block (or cell) from
  the first or last visual line; typing `*`, `_`, a backtick or `~` over a selection wraps it (and
  keeps it selected, so a second press wraps again) as one undoable step; and undo/redo shortcuts
  keep working in every inline field without reaching the VS Code document.
- Changed the table-cell editor to match the block editor: same editor font, size and line height,
  compact Done and Cancel buttons under the field inside the cell (the cell grows vertically, columns
  keep their width), and the arrow keys now move cell to cell (Left/Right at the text edges, Up/Down
  on the first/last line) before falling back to block-to-block navigation. The table toolbar status
  is now vertically centred with its buttons.
- Fixed Home and End in the inline block editor and table-cell editor: they now move the caret to
  the start or end of the edited text (Shift extends the selection) instead of scrolling the
  preview or shifting a wide table on macOS.
- Changed the inline block editor: `Revert` is now `Cancel`, Escape cancels (in blocks and table
  cells) instead of keeping the text, Cmd/Ctrl+Enter still finishes, the status line shares one row
  with the Done and Cancel buttons, and the editor text is one size smaller.
- Fixed frontmatter values ending in `...` or `---` closing the block early, which dropped keys and
  made properties-table edits corrupt the file. Edits that would lose or duplicate a key are now
  refused.
- Fixed GitHub alerts (`> [!NOTE]`) rendering as plain blockquotes in CRLF documents.
- Fixed schema fields named like `Object.prototype` members (`constructor`, `toString`) being
  treated as present.

## 0.1.1 - 2026-10-15

- Published the extension to the VS Code Marketplace and added its canonical install link.
- Added manual recovery paths for Marketplace releases and GitHub Pages deployments.

## 0.1.0 - 2026-09-25

- Completed the focused Task 07 validation campaign for the active-file Sphinx/MyST preview.
- Added the reproducible `just release-check` campaign recipe.
- Recorded the automated hard-gate, stock-preview, security, package, and accessibility evidence.
- Release decision: `NO RELEASE` because current-window rendering and VoiceOver speech output remain
  unverified in the available macOS automation environment.
