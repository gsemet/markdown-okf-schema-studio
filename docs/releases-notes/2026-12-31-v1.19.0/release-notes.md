<h1 align="center">Markdown OKF-Schema Studio 1.19.0</h1>

<p align="center">
  <b>A feature release: comment diagram elements, edit Mermaid labels, faster large documents.</b><br>
  <sub>223 changes since 1.18.0 · VS Code 1.95 or later · MIT</sub>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=GaetanSemet.markdown-okf-schema-studio">Install from VS Code Marketplace</a> ·
  <a href="https://open-vsx.org/extension/GaetanSemet/markdown-okf-schema-studio">Install from Open VSX</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio#readme">Read the guide</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/blob/v1.19.0/CHANGELOG.md">Full changelog</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/releases/tag/v1.0.0">1.0 showcase</a>
</p>

---

## 💬 Comment one box or arrow of a Mermaid diagram

A comment thread can now name one element of a Mermaid flowchart, sequence, class, state or ER diagram, written in the document or kept in a `.mmd` file. Previously, you could only comment on the diagram as a whole. Now the element is highlighted in the drawing and found again when the diagram changes. In reading mode, click the element (a dotted outline shows it first), and use **Set target** to move a thread. The diagram source is never changed, and a thread whose element is gone is marked "Target not found". Other Mermaid diagram kinds take no element comments.

<img src="comment-mermaid-element.png" alt="A flowchart with comment highlights on a group, on the Review box and on the arrow labelled yes">

## 🌿 Comment one element of a PlantUML diagram

PlantUML sequence, class, state, component, use case and deployment diagrams take the same comments, on a box, an arrow or a group. Previously, a comment could only cover the whole PlantUML diagram. It now stays on the element, also in a diagram kept in a `.puml` file, which is never written. Click the element in reading mode; in a `.puml` file, a click beside every element or with <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> opens the file. Element comments are checked with the built-in engine only. With your own PlantUML JAR that counts lines another way, a click can land on a neighbouring element.

<img src="comment-plantuml-element.png" alt="A PlantUML component diagram with one component highlighted and the Comment button over it">

## ✏️ Edit a Mermaid label with a double-click

You can now change the text of a box or a labelled arrow without opening the diagram source. Previously, you had to edit the Mermaid block and find the right line. Now a field opens on the element: <kbd>Enter</kbd> writes it, <kbd>Escape</kbd> cancels, and its comment threads stay on it. Double-click in reading mode, on a flowchart, sequence, class, state or ER diagram written in the document. A text that cannot be written without changing the diagram is refused with its reason.

<img src="edit-mermaid-label.png" alt="A text field open on a flowchart box, with the label Alpha selected">

## 🙈 Hide technical HTML comments

Tools often leave HTML comments in a document, and each one showed as a gray chip in the preview. Previously, you could not hide them. The setting `markdownOkfSchemaStudio.preview.hiddenComments` now hides the chips of comments that start with a listed prefix, such as `markspec:`. The list is empty by default; add prefixes in the VS Code settings. TODO chips and review threads are not affected.

<img src="hidden-comments.png" alt="The same report before, with four comment chips, and after listing markspec:, with only the reviewer note chip left">

## ⚡ Large documents answer much faster

Previously, keys in edit mode, comment actions and edits on a very large document could freeze the page or VS Code for seconds. Studio now redoes only the part that changed and reads comment threads in the background. You do not need to change a setting. These rows come from separate measurements, each under its own condition.

| What you do | Before | After |
|---|---|---|
| Arrow key to the next block in edit mode (2 MB, VS Code window) | 60 s | 132 ms |
| Turn edit mode on (2 MB, 500 blank-line runs, headless Chromium) | 6.1 s | 0.18 s |
| Add a comment: VS Code busy (2 MB, 400 threads, Node) | 4.4 s | 0.03 s |
| Save a comment and see it (2 MB, 400 threads, replica) | 5046 ms | 1531 ms |
| Render after a one-word edit (44,800 lines, Node) | 2.0 s | 45 ms |

<img src="performance-before-after.png" alt="Five pairs of bars on a log scale showing each measured time before and after, all much shorter after">

## Embedding API

The embeddable Studio, still experimental, adds the option `hiddenComments` and the method `setHiddenComments`, and no application has to change.

## 🛠 Smoother editing

Changed: Studio now draws diagrams with Mermaid 13, so pictures differ a little and some label HTML shows as written.

Changed: a new comment with no configured author takes your global Git name, not your system user name.

Changed: code lines over 3,000 characters show as plain text (1,000 in Markdown, Haml, `HAML` heredocs; 20,000 in JSON).

Changed: a toctree glob class starting with `]` now matches no document.

Changed: the frontmatter check can now judge fields named like `constructor` differently.

Changed: with your own PlantUML JAR, write out any included file path that Studio cannot follow.

Changed: export HTML pages again, so that older exports get the new protection.

Changed: a copied local image now pastes as its alternative text.

Changed: in edit mode, a click on an external link now only edits its block.

Known issue: some very long lines can still take seconds to render; split them.

Known issue: the PlantUML file-read check reads the diagram's text and is not a guarantee.

Known issue: some context tag layouts still show source; put blank lines around the content.

Known issue: a comment is refused when a `% text` line directly follows its block; add a blank line.

<details><summary><b>🐞 All fixes</b></summary>

- Fixed: Replace now shows the next match and keeps the one you moved to.
- Fixed: a comment or reply is no longer lost when the document changes while you write it.
- Fixed: one Undo now takes back a whole typing session in a block, beside a text editor.
- Fixed: `refresh()` in the embedded Studio redraws a PlantUML diagram whose included file changed.
- Fixed: a palette or slash menu sample now lands after the list, quote or table holding the caret.
- Fixed: inserting a sample no longer takes the label of a block directly under a list, quote, table or footnote.
- Fixed: the Copilot canvas carries js-yaml 4.3.3, which closes an advisory; the extension never carried it.
- Fixed: a long diagram line no longer stalls the preview, and more outside file reads are refused.
- Fixed: a closing context tag under a paragraph no longer shows as text.
- Fixed: Vega tree labels can be read on dark themes.
- Fixed: a click just above a horizontal rule opens the rule instead of moving the block above.
- Fixed: a sample inserted with the caret inside a paragraph lands after it.
- Fixed: two crafted documents no longer stall or crash the preview, with two other crashes.
- Fixed: a dropped file that is refused now says why on screen.
- Fixed: more PlantUML ways of reading a file outside the workspace are refused before PlantUML starts.
- Fixed: Claude Code and Codex installs now take the skills of the last release.
- Fixed: a picture file added or removed now shows in the open preview of a long document.
- Fixed: Arabic and Hebrew list items have their bullet on the right; export older pages again.
- Fixed: a `{code-cell}` no longer shows a `+++` line above its code.
- Fixed: deeply nested tags render, cut at the usual marker, instead of failing.
- Fixed: Replace all that changes nothing now goes to the first match.
- Fixed: a dropped file that leaves the workspace through a link or disguised path is refused.
- Fixed: a document in a folder whose name starts with two dots gets its preview and pasted images.
- Fixed: images, includes and links under names starting with two dots now work.
- Fixed: a Replace match you move to stays current when a late answer arrives.
- Fixed: copied or exported content no longer carries local paths; export older pages again.
- Fixed: a GitHub alert between context tags no longer hides itself or the text after it.
- Fixed: a `{csv-table}` with no header option has no header row.
- Fixed: a grid card shows its header above its title.
- Fixed: context tags in a list item with no blank lines draw as a panel.
- Fixed: context tags with no blank lines draw as a panel in included documents too.
- Fixed: a comment in a comments file stays on its text when you edit the lines around it.
- Fixed: a comment around a whole block no longer highlights the insert bar buttons.
- Fixed: with your own PlantUML JAR, diagrams draw on Linux machines with no usable display.
- Fixed: diagrams and charts now follow the toolbar theme button.
- Fixed: a reloaded side preview comes back where you were reading.
- Fixed: Copilot can no longer reply to a comment thread you resolved.
- Fixed: code block colours no longer depend on how busy your machine is.
- Fixed: some C# lines that took minutes to colour now take milliseconds.
- Fixed: closing the find bar or a picker no longer moves the page.
- Fixed: a chart can no longer make an exported page contact a remote server.
- Fixed: many long runs of characters and toctree wildcards no longer slow the preview.
- Fixed: a crafted comment thread or SVG style no longer freezes Studio.
- Fixed: Strikethrough now strikes a word between single tildes glued to the text.
- Fixed: the text of a `%` comment line can no longer end the comment and add markup.
- Fixed: dragging a comment grip follows the pointer without the highlight jumping.
- Fixed: a new comment no longer breaks the thread written just before it.
- Fixed: a comment on the first word of a nested block highlights exactly that word.
- Fixed: Copilot marketplace installs now include the Studio canvas.
- Fixed: the comment box opens on a page that holds a `%` comment line.
- Fixed: searching for text in a folded section now scrolls to the match.
- Fixed: the review skill asks you before doing more than editing the file or replying.
- Fixed: the Copilot canvas tells Copilot that a comment can only ask to edit or reply.
- Fixed: undo, redo and select all work in text boxes of the embedded Studio.
- Fixed: following a link no longer scrolls to the top first, so **Back** returns you.
- Fixed: closing the preview during **Export to HTML** no longer shows a false error.
- Fixed: after a frontmatter edit, the preview no longer reloads the whole page.
- Fixed: a focused frontmatter link keeps its focus and tooltip when the table updates.
- Fixed: <kbd>Alt</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd> in a table cell editor no longer reaches VS Code.
- Fixed: a block move with no answer no longer stays marked as pending.
- Fixed: keyboard navigation passes over an included block inside a container.
- Fixed: GitHub alerts render in documents with lone CR line endings.
- Fixed: blank lines inside code or math directives stay part of them.
- Fixed: rich text pasted as Markdown keeps the blank lines of its code blocks.
- Fixed: Inline code beside a lone backtick no longer breaks the backticks.
- Fixed: copying from a side-by-side card puts its Markdown on the clipboard.
- Fixed: a comment on a diagram element that cannot be drawn keeps its highlight and badge.
- Fixed: lines above `@startuml` are no longer listed as diagram elements.
- Fixed: a double-click just after a save no longer opens a label field that never saves.

</details>

<details><summary><b>🔎 Details</b></summary>

- A comment on a PlantUML or Mermaid element is defined by version 0.2 of Collaborative Flavored Markdown.
- Math is rendered with KaTeX 0.19.4, and charts with Vega 6.4.5 and vega-interpreter 2.3.5.
- Mermaid 13 draws flowcharts up to 5,000 arrows; element comments work up to 500 arrows.
- Mermaid 13 shows a source over 50,000 characters as an error.
- Mermaid error messages now give the line and the column.
- Context tag pairing now takes a time proportional to the text.
- After each keystroke, only the changed part is searched again (page preparation 19 ms to 11 ms, Node).
- The time from keystroke to preview as a whole does not measurably change.
- Listing 400 comment threads keeps VS Code free (3.2 s to 0.02 s busy, Node).
- Returning to a page with 20 wiki links answers faster (171 ms to 38 ms, VS Code window).
- Typing in the find bar on 2 MB no longer reads the whole page (168 ms to 32 ms, Chromium).
- Blank-line blocks are placed without searching every block (20.3 s to 0.22 s after an edit, Chromium).
- Blank-line runs inside lists and quotes need one page read, not up to 151 (Chromium).
- A click on another block with a changed editor open takes 2.1 s, was 11.3 s (VS Code window).
- Auto width measures 2,000 tables in 0.5 s, was 6.7 s (Chromium or Node).
- The comment box opens in 21 ms, was 213 ms (2 MB document).
- Saving with many threads takes 936 ms, was 1730 ms (2 MB document).
- A diagram you edit on screen redraws first (2.9 s to 1.6 s for Mermaid, one run).
- A long line of `[^`, or of `[`, renders in 0.2 s, was 5.0 s or 10.8 s (Node).
- Very long lines and many labels are read in linear time (up to 17 s to 2 ms, one machine).
- Giving anchor icons their ids for 8,000 labels takes 7 ms, was 7.9 s (step timed alone).
- The first preview of a window opens with less waiting, mostly in large workspaces.
- Each figure comes from one machine, in Node, Chromium or a VS Code window.
- They were measured on each change's code in December 2026, not on 1.19.0.
- Most are medians; runs and load differ, with 3 runs on a loaded machine for comment threads.

</details>

<details><summary><b>🛠 For contributors</b></summary>

- `just perf-campaign` also times a keystroke on a document of about 400 render chunks.
- Three review requirements now say what the preview does, with no change of behaviour.

</details>
