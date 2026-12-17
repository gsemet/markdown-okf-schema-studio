# Features and Inline Editing

Markdown OKF-Schema Studio is a visual Markdown editor for VS Code that supports several popular
Markdown flavours and extensions:

- [CommonMark](https://commonmark.org/)
- [GitHub Flavored Markdown (GFM)](https://github.github.com/gfm/)
- [Sphinx MyST](https://myst-parser.readthedocs.io/)
- [OKF](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md)
- [OKF-Schema](https://github.com/gsemet/okf-schema)

| Titled and nested MyST admonitions | Mermaid diagrams and captioned MyST figures |
| --- | --- |
| [![A titled tip containing a nested warning admonition](../../images/readme/myst-admonitions.png)](../../images/38-edit-mode-remembered.png) | [![A Mermaid flowchart followed by a MyST figure with a local SVG and caption](../../images/readme/myst-diagrams-and-figure.png)](../../images/38-edit-mode-remembered.png) |

| Schema-aware properties | Direct metadata editing | Inline Markdown editing |
| --- | --- | --- |
| [![JSON Schema-aware OKF properties table](../../images/readme/schema-properties.png)](../../images/readme/schema-properties.png) | [![Editing an OKF frontmatter property in place](../../images/readme/edit-frontmatter.png)](../../images/readme/edit-frontmatter.png) | [![Edit affordance on rendered Markdown](../../images/readme/inline-editing.png)](../../images/readme/inline-editing.png) |

| Version notes, a card and tabs (cream) | Version notes, a card and tabs (dark) |
| --- | --- |
| [![Version notes, a card with header and footer, and a tab set on the cream page](../../images/readme/myst-cards-tabs-cream.png)](../../images/readme/myst-cards-tabs-cream.png) | [![The same version notes, card and tab set on the dark page](../../images/readme/myst-cards-tabs-dark.png)](../../images/readme/myst-cards-tabs-dark.png) |

- **MyST cards, tabs and version notes:** a standalone `{card}` shows its `:header:` and `:footer:`
  options (or the `^^^` and `+++` separators), a `:link:` and `:class-card:` names, like a
  `{grid-item-card}`. A `{tab-set}` of `{tab-item}`s shows a tab bar and one panel at a time: click
  a tab or use the Left and Right arrow keys, Home and End; `:selected:` picks the first tab shown
  and tabs with the same `:sync:` key follow each other in the sets of one `:sync-group:`. In edit
  mode a click on a tab only selects it, and a click on the shown panel edits that `{tab-item}`.
  `{versionadded}`, `{versionchanged}` and `{deprecated}` are titled "Added in version X",
  "Changed in version X" and "Deprecated since version X".
- **MyST rendering:** directives, admonitions, `{grid}` cards (columns follow the pane width) and
  `{toctree}` lists of links to the documents they name, tables, math (including `align`
environments),
  Mermaid, PlantUML, images and figures with their `:width:` and `:align:`, media, `(label)=`
  anchors (shown as a small icon; in edit mode a click on it renames the label), and permitted
  external links render in the preview.

  ![One design note in reading mode, zoomed: a Mermaid flowchart, a PlantUML sequence, a Vega-Lite line chart, then after a scroll a Vega bar chart, a KaTeX equation and an inline SVG drawing, each outlined in turn and named by a caption](../demo-video/clips/advanced-renderings-tour/advanced-renderings-tour.gif)
- **OpenKnowledge Format and OKF-Schema properties:** frontmatter field can be shown as a
  schema-aware properties table,
  with validation diagnostics, enum controls, typed scalar editors,
  and YAML editors for arrays and objects.
- **Inline editing:** click a rendered block to edit its source Markdown. Save with Done
  or Cmd/Ctrl+Enter; Cancel or Escape restores the original block. Tables and frontmatter support
  keyboard navigation, row creation, and focused field editing.
  A click on a list item edits that item only; a click on the list itself, outside its items,
  edits the whole list. In an admonition or a GitHub alert, a click on a paragraph or a list item
  of its body edits that paragraph or item, and a click on its title or its frame edits the whole
  admonition or alert. A directive written in that body (a `{mermaid}` diagram, a `{math}` formula,
  a `{code-block}`) edits and moves as a whole, fence lines included. Text written on a directive's
  opening line is no block of its own there: the body of `:::{warning} Text`, or a card title,
  edits its whole directive, and a `{table}` caption the admonition around it. A `{table}`
  directive is the exception: its table is edited on its own rows, without the directive lines, and
  it does not move (see below). Where a block of the body cannot be edited on its own lines (a
  formula written under text with no blank line, or a block that would take only one of the two
  tags of an HTML element), the block or the admonition around it is edited. The same holds for the
  whole body of a directive whose `---` block of options is followed by another `---` line.
  From the keyboard, select the list, press Right to go to its items and
  Right again to go to the blocks of an item, Left to go back up, and Enter to edit the selected
  list, item or block.
  In edit mode each list item also has a handle on its left, as table rows do: drag it among its
  sibling items, or focus it and press Alt+Up or Alt+Down. The item moves with its sub-items, and an
  ordered list keeps its numbers in order. Inside an alert or an admonition, the handles sit left of
  the box.

  ![In edit mode, the second item of an ordered list is dragged by its handle above the first and moves with its two sub-items: the numbers stay in order and the raw Markdown beside follows](../demo-video/clips/drag-list-item/drag-list-item.gif)

  The "+" bar under a body block also has up and down arrows that swap the block above the bar
  with its neighbour in one undo step; blocks from an included file are not moved.
  The "+" bar and its arrows show on one block at a time: the one that moved last, by keyboard
  selection or mouse hover; moving the mouse hides the keyboard selection ring.
  Alt+Up/Down moves the focused block; Cmd/Ctrl+Alt+Up/Down does it from the block text box.
  In a block text box, Cmd/Ctrl+B toggles bold, Cmd/Ctrl+I toggles italic, Cmd/Ctrl+E toggles inline code, and Ctrl+/ (or Cmd+/)
  toggles a plain `<!-- … -->` comment on the current or selected lines; each is one undo step.
  A `<!-- TODO: … -->` line is left alone by Ctrl+/; the TODO button and `/todo` insert and remove
  TODO comments.
  In edit mode an opened comment chip is titled with the syntax that produced it, in code font:
  `<!-- -->` for a comment and `<!-- TODO -->` for a comment whose text starts with TODO, in any case,
  with or without a colon, on one line or several. Read mode keeps the words Comment and TODO.
  README-style HTML renders like on GitHub: `<div align>` and `<p align>` (left, center, right,
  justify), `<br>`, `<img>` with `src`, `alt`, `width` and `height`, a logo or badge inside
  `<a>`, `<picture>` with `<source media="(prefers-color-scheme: dark)" srcset>`, `<details>` and
  `<summary>`, `<kbd>`, `<sub>` and `<sup>`. Markdown after a blank line inside an HTML block is
  rendered as Markdown. A picture follows the preview theme (light image on the cream and white
  pages, dark image on the dark page), not your operating system. Scripts, event handlers, `style`
  and `class` attributes and script links are never kept. In edit mode each such block (`div`,
  `p`, `picture`) is framed like an admonition and titled with its literal opening tag, for example
  `<div align="center">`; a click edits the raw source of that block and nothing outside it.
  A paragraph that holds only `[TOC]` or `[[_TOC_]]` (any case; the markers of GitLab, Typora and
  Markdown Preview Enhanced), or a MyST `{contents}` directive, renders as the table of contents of
  the document: the headings as a nested list of links, each one scrolling to its heading. Limit
  the depth with `:depth: 2` and keep only the current section with `:local:`, both on
  `{contents}`; the bracket markers take no option. The list is generated and never written to the
  file; only the marker is saved, and the list follows the headings as you edit them. It lists the
  headings of the document itself, not those of an `{include}`, and a repeated heading text gets
  the usual `-1`, `-2` suffix. In edit mode the block is framed like an admonition and titled with
  the literal marker (`[TOC]`, `[[_TOC_]]` or `{contents}`) in code font instead of showing the
  list, and a click edits the marker line. The Table of contents button of the edition palette
  (also `/toc` in the slash menu) inserts
  `[TOC]` after the current line.
  In a block or table-cell text box the VS Code keys apply: Cmd/Ctrl+Z undoes and
  Cmd+Shift+Z (Ctrl+Shift+Z or Ctrl+Y) redoes the last change, as many times as you need;
  Cmd/Ctrl+A selects the whole text of the text box; Cmd/Ctrl+Shift+K deletes the current line or
  the selected lines. They are the commands "Undo in the Edited Text Box", "Redo in the Edited Text
  Box", "Select All in the Edited Text Box" and "Delete Line in the Edited Text Box" (key
  bindings only, none in the Command Palette) while a text box is open in the focused preview, so
  rebinding them in Keyboard Shortcuts changes the keys.
  In the fields of the properties table (the raw YAML box, a value, a key, a list item), in the comment
  and reply boxes, the label rename field, the picker search and the find and replace fields, the same
  undo and redo keys act on the text of the field only, never on the document.
  Cmd/Ctrl+S in the preview saves the document, wherever the focus is: the text typed so far in a
  block or table-cell text box is written first and the text box stays open with its caret, while an
  open frontmatter field of the properties table writes its value and closes. It is the command
  "Save the Previewed Document" (key binding only, none in the Command Palette), so it can be
  rebound in Keyboard Shortcuts.
  The Thread button (or `/thread`) starts a review comment thread on the block: it puts a start and
  an end marker around the text of the editor and writes an empty thread block below it, signed with
  your name (`comments.authorName`, else your Git `user.name`), with the caret on the first message.
  Save the block, then read and answer the thread on its highlighted text (see
  [Review Comments](review-comments.md)). Where markers around the editor text would change how the
  document renders (a list item or another nested block, a part of a directive, a labelled block),
  the comment box opens instead, for the whole top-level block; save a changed editor first. The
  button is not offered when `preview.showComments` is off, in a table cell, when there is no text to
  surround, or while the text leaves a fence, a math block, an HTML comment or a `<pre>`, `<script>`,
  `<style>` or `<textarea>` block open.
  An existing `<!-- THREAD` comment, holding `Author (YYYY-MM-DD HH:MM):` headers each followed by
  the indented text of the message, still shows as a green chip with a speech bubble: click it to
  read the messages, type a reply (Cmd/Ctrl+Enter or Reply) or delete the whole thread. A reply is
  appended with your name and the local time and changes nothing else in the file; one undo step
  each.
  Keyboard only: with edit mode on and no editor open, Up and Down select a block (the first press
  takes the block nearest the top of the pane) and move the selection, Enter opens the selected
  block, Escape cancels the editor and Cmd/Ctrl+Enter saves it; either way the block stays selected,
  so Up, Down and Enter carry on from it. After you leave the window or the tab and come back, the
  selection is restored (the same block, else the one nearest the top), and a click on the margin
  of the page keeps Up and Down working; the page itself never shows a focus ring.
  On an empty document the Start writing button is the selection (it shows the selection ring and
  the hint "Enter to create a new block"): Enter or Down opens the new-block editor, no click needed.
  Structure: with a block selected, Right goes down one level (a table to its first cell, an
  admonition, card or tab to its first inner block, and with nothing selected the first block of the
  page); Left and Escape go back up one level. On a selected table cell the four arrows move cell to
  cell and stop at the edges of the table, Escape returns to the table block, and Enter opens the
  cell editor as a click does; the selected cell is outlined and announced. Up and Down on an inner
  block move to its neighbours inside the same parent. Left at the top level does nothing, and
  Escape at the top level clears the selection as before.
  A list has three levels: the list, its items, and the blocks inside an item. Right goes from a
  selected list to its first item and from an item to its first block, Left goes back up, and Enter
  edits the selected list, item or block. Enter on an admonition or an alert selected as a whole
  opens all of it, and on an element reached inside it with the arrows opens that element only.
  In the editor of an item, Down at the end and Up at the start open the next or previous item of
  the list, then the block after or before the list. Inside an admonition or an alert they stop at
  the list: at the end of the last item and at the start of the first, the caret stays, as it does
  at the edges of the editor of any other block of its body. In the editor of an item,
  Cmd+Alt+Up/Down (Ctrl+Alt elsewhere) saves the item and moves the whole list, whose editor then
  opens. In the editor of a block of an admonition or an alert (for an item or a list, the whole
  list), the same keys move that block among the blocks of the admonition, never out of it. Some
  blocks do not move: one inside a list item, a quote, a card or a grid of the box (an item of a
  list in such a quote, card or grid too), and the table of a `{table}` directive, with or without
  a caption; a block next to that table does not move past it either. A move that would put a
  `---` line first in the body, or a heading first in an admonition without a title or in a
  callout, is refused with a reason: the content would not show, or the heading would become the
  title (a `{div}` whose options mention a `callout-` class is refused the same way). Erasing a paragraph or an item of an alert keeps the alert, with an empty `>` line in its
  place. If the erased block holds a lazy continuation line (a line without the `>`), an empty
  line is written instead, and the quoted lines after it are no longer part of the alert.

  ![In edit mode, from the keyboard only: E turns edit mode on, Down selects a note admonition, Enter opens it whole and Escape closes it, Right goes inside it, Down reaches its list, the arrows go down to an item of a nested sub-list, Enter opens that item alone, one word is changed and Ctrl+Enter saves](../demo-video/clips/keyboard-navigation/keyboard-navigation.gif)

  Block selection: Shift+click selects the blocks between the last clicked block and the one you
  click, Shift+Up/Down extends or shrinks the selection, Escape or a click clears it.
  With a selection, Cmd/Ctrl+C copies its exact Markdown, Cmd/Ctrl+X cuts it (one undo step), and
  Cmd/Ctrl+V pastes the clipboard text as new blocks after the selection or after the block of a
  focused "+" bar (one undo step).
  Alt+Up/Down (or the arrows of the selection's last block) moves the whole selection (one undo
  step), and the selection follows.
  Every palette button shows a tooltip with its name and shortcut when you hover or focus it, sliding
  in like the floating toolbar's. A horizontal rule is easy to hit: a click up to 12 px above or below
  its line opens its editor.
  An edition palette above the text box adds headings (levels 1 to 6), bold, italic, strikethrough, inline code (also Cmd/Ctrl+E),
  bulleted and numbered list buttons,
  links (Cmd/Ctrl+K opens a link panel with text and target, pre-filled when the caret is in a
  link), tables from a size grid, emoji from a picker, text and background colours
  (a Colour picker with 16 swatches and a hex field; a swatch button appears when the caret is in a
  colour code), code blocks with a language,
  blockquotes, horizontal rules and images picked from a file dialog (or pasted: a screenshot on the
  clipboard is saved next to the document as `image.png`, `image-1.png`, … and inserted as a
  paragraph of its own, with a blank line before and after it, and its alt text selected; Enter keeps it and moves the caret just after the image). An image
  written inside a paragraph is drawn in its line of text; an image alone in its paragraph is a
  centred figure. Pasting rich text (from Google Docs, Word, a web page or VS Code) into a
  block editor inserts it as Markdown (headings, bold, italic, strikethrough, links, lists, code,
  quotes, simple tables, images as links) in one undo step; Cmd/Ctrl+Shift+V pastes plain text.
  Pasting a web address (`http:`, `https:` or `mailto:`, copied as plain text) into a block editor
  makes a link: over selected text it gives `[text](url)`, on its own it gives `<url>`, and an image
  address (`.png`, `.jpg`, `.jpeg`, `.gif`, `.svg`, `.webp`) gives `![](url)` (`![text](url)` over
  selected text). Cmd/Ctrl+Shift+V pastes the address as it is. Inside code, inside the target of a
  link and for any other scheme the paste is left as plain text. Only the pasted span changes.
  Dropping files from the VS Code Explorer onto the page in edit mode (hold Shift while dropping,
  otherwise VS Code opens the file) shows a line at the nearest gap between blocks and writes a new
  block there with one link per file, relative to the document: `[First heading](relative%20path.md)`
  for a Markdown file (its name when it has no heading), `![name](relative/path.png)` for an image
  and `[name](path)` for any other file. Files outside the workspace folders are skipped, and
  nothing happens while a block editor is open. The drop is one undo step.
  A select at its start (Cmd/Ctrl+Shift+M) chooses the Strict, GFM, MyST or Full button set for the
  workspace (GFM until you choose, or the `editing.defaultPaletteMode` setting).
  The palette sits just above the text box, never over its text; when you scroll so the top of the
  box is out of view, it stays at the top of the viewport (below the preview controls) until the
  box ends, in narrow panes too, where it wraps inside the pane. The table toolbar of a cell
  editor does the same above its table.
  In GitHub (GFM) and MyST mode it also adds GitHub alerts with a
  type list, task-list checkboxes, HTML tables, collapsible sections, footnotes, Mermaid diagrams,
  table column alignment and `<kbd>` keys; MyST mode adds admonitions with a type list,
  definition lists, math (inline, display, aligned), subscript, superscript, `(name)=` labels,
  `{ref}` and `{doc}` references, `{cite}` citations from the workspace `.bib` files, dropdowns,
  tables with a caption, figures and `{kbd}` keys; Full mode adds, on top of MyST, the
  [Vega-Lite and Vega chart](charts.md) commands.

  ![In edit mode, a click on a paragraph opens its editor with the GFM buttons; Ctrl+Shift+M then Down switch the palette to MyST, which adds the MyST buttons, while the GitHub alert and the MyST tip around the paragraph render the same](../demo-video/clips/block-editor-modes/block-editor-modes.gif)

  In edit mode, hovering a figure shows Edit figure
  (or press Figure with the caret in a `{figure}`): a form edits the source (with Browse), alt text,
  caption, legend, width, alignment and name, and leaves every other option as it was. Figure on a plain paragraph picks an image, writes the
  `{figure}` and opens the same form at once on the caption; Escape keeps the figure as inserted.

  ![In edit mode, Edit figure over a figure opens one form: the caption is retyped, Width set to 40%, Align to Right and Name to fig-harbour-light; Apply writes the new option lines under the kept alt line, and Ctrl+Enter / ⌘Enter shows the smaller figure floating right of the text](../demo-video/clips/figure-editor/figure-editor.gif)

  Editing a table cell adds the inline buttons (bold, italic, link, colour, emoji and so on) to the
  row and column bar.
  Cells copied from a spreadsheet (tab-separated text) and pasted into an open table cell fill the
  cells from that one, rightwards and downwards; the columns and rows the table lacks are added,
  in one undo step.

  ![Five lines of tab-separated tasks are copied from a text editor with Ctrl+C / ⌘C and pasted with Ctrl+V / ⌘V into the header cell of a two-column table in Studio: a Due column and three rows are added](../demo-video/clips/paste-spreadsheet-cells/paste-spreadsheet-cells.gif)

  MyST `{list-table}` directives render with their title, `:header-rows:`, `:widths:` and
  `:align:`, styled like a pipe table. The table bar has a List table button that turns the pipe
  table into a `{list-table}`; in MyST mode, with the caret in a pipe, `{list-table}` or simple
  HTML table, the List table and Pipe table buttons (also `/list-table` and `/pipe` in the slash
  menu) convert it to the other form in one undo step. A conversion that would lose content (a
  list-table cell with several lines or block content, a title, a label or several header rows to a
  pipe table) shows a message and changes nothing; column alignment colons and `:widths:` are
  dropped. Conversion never writes HTML. A click on a cell of a `{list-table}` opens the whole
  directive in the raw Markdown editor, in place of the table.
  In edit mode a pipe table or a `{list-table}` shows a handle left of each body row and a handle
  above each column (outside the cells, the same mark as the list editor of the properties). Drag
  a handle onto another row or column, or focus it and press Alt+Up and Alt+Down (Alt+Left and
  Alt+Right for a column), to move it: the header rows stay in place, the move is one edit and one
  undo, and it works while a cell of the table is open too (the text typed in the cell moves with
  its row or column). In a list-table the cells and the `:widths:` numbers of a moved column move
  together and the `* -` and `  -` markers keep their places.

  ![In edit mode, the row "Fix the login bug" is dragged by its handle to the top of a pipe table, then the "Due" column by its handle to the first place: the raw Markdown beside follows each move and every cell keeps its spacing](../demo-video/clips/table-anchors/table-anchors.gif)

  Typing `/` at a line start opens a Notion-style command menu with completion
  (see [Slash Menu](slash-menu.md)).
- **Linked evidence:**
  [`x-okf-link`](https://okf-schema.readthedocs.io/en/latest/reference/okfreq-frontmatter.html)
  annotations can show target metadata and source line numbers for implementation
  and test evidence.
  Saved target files refresh their displayed metadata.
- **Source navigation:** relative links, heading fragments,
  and linked files open through VS Code and select the corresponding source location.
- **Scroll synchronization:** the preview and source editor can follow one another, preserve the
  current reading position while rendering, and show configurable sticky headings.
- **Safe edition:** wrapping and non-destructive editing operation are applied
  to the raw source, for instance to avoid rewrapping
  the entire document unnecessarily.
- **Review comments:** threads stored as hidden HTML comments in the document are highlighted in
  the preview and open in a popover; select text to start a thread and reply to existing ones (see
  [Review Comments](review-comments.md)).

Checkboxes in task lists, paragraphs, and table cells are editable in place. Trust never makes a
document read-only: in Restricted Mode, and for a file outside every workspace folder, you edit,
paste images next to the document and comment as usual. Only a file that VS Code itself holds
read-only (`files.readonlyInclude`) stays read-only. What Restricted Mode narrows is what the
preview reads: includes and other resources stay in the document's folder, images also come from
the workspace folder, schema files are not looked up,
and features that need trust, such as the PlantUML Java engine and the citation list, are
disabled with their reason.

Radio choice lists let a reader pick one option in the preview. Start two or more consecutive list
items with `( )`, or `(x)` for the selected one, followed by a space:

```markdown
Fix direction:

- (x) A click in the margin around the block opens its editor
- ( ) Alt+click on the link opens the editor
- ( ) Leave as is: edit link-only blocks in the source
```

The items render as one radio group, labelled by the paragraph just above the list. Clicking an
option, or pressing Space or Enter on it, moves the `x` in the source: the old option becomes
`( )` and the new one `(x)`, so at most two lines change and one undo reverts the choice. Clicking
the selected option changes nothing, and the arrow keys only move the focus between the options.
A blank line, a heading, another list or an item without a marker ends a group; a single `( )`
item stays plain text, and a list can mix task items and radio items. A group with no `(x)`
renders with nothing selected, and a group with two keeps both until the first click. Nested
lists form their own groups. In a numbered list (`1. ( )`) each option keeps its number, so a plan
can refer to "option 2". Radio groups render in every palette mode and follow the same rules
as checkboxes: refused while a block editor is open. On
GitHub and in plain editors the `( )` and `(x)` text stays readable.

![A plan asks to pick one of three options: a click on the second option selects it in the page, and in the raw Markdown beside the x moves from the first option to the second](../demo-video/clips/radio-buttons/radio-buttons.gif)

An inline block editor that is open in the preview keeps its text and caret while you save the
file, switch the colour theme or a diagram finishes drawing; the preview shows the newer render
when you close the editor. A change made in the text editor outside the block you edit leaves the
editor open; a change inside that block shows an error in the editor, and your text stays there to
copy.

## See It In Use

These captures are real Studio views from the end-to-end campaign. The fleet-dispatch document
shows Markdown source beside nested MyST admonitions, a Mermaid flowchart, and a captioned SVG
figure. The second capture shows the edit hover affordance.

[![Fleet-dispatch Markdown source beside a white Studio preview with nested MyST admonitions, a Mermaid flowchart, and a captioned SVG figure](../../images/38-edit-mode-remembered.png)](../../images/38-edit-mode-remembered.png)

[![The Studio edit affordance revealed by hovering over rendered content](../../images/21-edit-hover.png)](../../images/21-edit-hover.png)
