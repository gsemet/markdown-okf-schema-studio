# Review Comments

[![An open comment thread on a passage, with a comment, a reply, and the Resolve, Delete and Reply controls](../../images/readme/showcase-comment-thread.png)](../../images/readme/showcase-comment-thread.png)

Review comment threads are stored in the Markdown file itself, in HTML comments that the preview
hides. Two markers with the same thread ID surround the commented passage, and a thread block below
it holds the messages:

```markdown
Select a sentence, then click **Comment**. <!-- COMMENT:t_1a2b3c4d:start -->This passage is under
review.<!-- COMMENT:t_1a2b3c4d:end --> The next sentence.

<!-- COMMENT:t_1a2b3c4d:thread
<comment id="c_5e6f7a8b" name="Ada" date="2026-12-03T13:00:00.000Z">
Can we clarify this passage?
</comment>
<comment id="c_9c0d1e2f" name="Bob" date="2026-12-03T13:05:00.000Z">
Done, see the new wording.
</comment>
-->
```

The preview highlights the text between the two markers, in preview and in edit mode. Click a
highlight to read the thread in a popover: author, date, the comments as plain text, and a
"Resolved" note for closed threads (dimmed). The highlight covers the selected text only, in a table
cell, a list item or a note too, and the exact passage commented inside a code block (see
[Comment on a passage of code](#comment-on-a-passage-of-code)). A thread whose markers stand
around a whole code block, with no target, outlines the block itself (click it to open the thread)
and shows its badge below it. When the passage cannot be highlighted (math, or a diagram with no
element named), a small badge marks the block instead; a thread can name one
[element of a diagram](#comments-on-an-element-of-a-diagram), which the preview highlights. Of two threads around one code block, the one whose start marker
comes first outlines it and the other shows its badge beside it. A thread on a passage of code whose
code block is no longer between the markers shows its badge beside the first code block there, and its
popover says the passage was not found.

Because the threads are in the file, they travel with it: any editor or agent that rewrites the
document keeps a thread on its passage as long as the two markers and the thread block are kept, and
Git shows every comment in its diff. A Markdown renderer that passes HTML comments through or drops
them, such as GitHub, shows none of it. A renderer that escapes raw HTML shows the comments as text.

## Comment, reply, resolve and delete

To start a thread, select text in the preview: a small **Comment** button appears next to the
selection (or press Cmd+Alt+M on macOS, Ctrl+Alt+M elsewhere). Write the comment in the box and
press **Save** (Cmd/Ctrl+Enter); Escape cancels. A thread popover has a reply box, **Resolve** (then
**Reopen**) and **Delete**; Delete asks "Delete thread?" with Yes and No in the popover, and removes
the thread block and its markers.

![A sentence is commented in the preview and the thread appears in the Markdown text beside it; an agent replies in the same file; the reader asks for a change and a picture, the sentence changes and a timeline appears below it; the reader then resolves the thread and its header in the file says resolved](../demo-video/clips/discussions-in-markdown/discussions-in-markdown.gif)

Each action edits the open document, as one undo step. The Studio does not save the file: save it
yourself, or let autosave do it. It writes through the editor only, so a change another program
saved to the same file meanwhile is never overwritten; VS Code reports the conflict. An action is
refused, with the reason, when it cannot be applied, for example while a Markdown edit is open in
the preview, when the file is read-only, or in a new document that was never saved. The message
reads "Could not <action>: <reason>", and what you typed stays in its box or popover.

### When the document changes while you write

A new comment follows its passage. When the document changed while the box was open, for example
because another program or an agent added a reply or wrote lines above, **Save** puts the comment on
the same passage at its new place, as long as the changes did not touch the passage and its new
place is certain.

When the passage itself changed, or its place cannot be told for sure (identical table rows with a
row added, for example), nothing is written. The box keeps your text, says why, and offers **Select
again** and **Cancel**. Press **Select again**, select the passage and open a comment box as usual
(the button, the shortcut, **Thread**, frames on a picture or a picked element of a
diagram): your text is in it.

### What happens to text you typed

- **The preview is reloaded** (the **Refresh** button, the **Refresh Preview** command): the box or
  the reply field comes back with your text.
- **The thread you reply to is removed**, or its comments file is deleted: the popover stays with
  your text, says "This thread was removed. Your reply was not sent." and offers **Select again**, to
  send the text as a new comment, and **Cancel**. When the thread comes back, the popover is the
  usual one again.
- **Comments are hidden** (the **Comments** button or the setting below): the box or popover closes
  without a question, and comes back with your text when comments are shown again.

Two actions on a document that changed are still refused with "The document changed meanwhile. Try
again.": moving a comment (a grip or **Set target**), and a reply on a `<!-- THREAD` chip.

The markers go exactly around the selected text where this cannot change how the document renders:
in a paragraph, a heading, a table cell, a list item, a quote, a note, a card, a tab or a footnote.
The highlight is the selected word, and the thread has both grips, wherever the word is, also the
first word of a nested note, of a later list item or of a footnote, or a word of a note's title. Where the start marker goes depends on the
word:

- A word that does not open its line: the marker is right before it.
- A word after a sign of its line (the `#` of a heading, the first pipe of a table row, the box of a
  task item, a note's or card's title): the marker is right after the sign, on the same line.
- A word that opens a line of text (a paragraph, a quote, a note or an alert body): the marker is on
  a line of its own right above the word, in the same block.
- The first word of a list item or of a footnote: the marker is right after the item's number or
  bullet, and the text moves to the next line, indented to the item's text. The rendered list or
  footnote does not change.
- A word that opens a line continuing the paragraph above: the marker is at the end of the line
  before, so that the paragraph is not cut.
- A whole code block, display math, raw HTML, a figure or an image alone, or a passage that starts in a
  note's title and ends in its body: each marker is on a line of its own, before and after the whole
  block.

Some readers that do not render CFM show a little more in the raw text. In a note, an alert, a list
or a footnote, a reader that shows the `:::` or `[!NOTE]` lines as text, or does not know footnotes,
shows the marker's own line as one more break, or `[^1]` as a link and the footnote's text as a code block. A document written by an earlier
version, with the start marker at the end of the line before, is highlighted right when it opens and
is rewritten in the places above the next time you save it.

A passage that starts or ends inside a code span, a role or inline math, even one that wraps over
several lines, takes that whole construct: its marker goes just outside it, never inside, and the
highlight covers the whole construct. An image, an `<img>` tag and a URL written as `<...>` or bare
are taken whole in the same way, an `<img>` tag alone on its line included
(`> <img src="a.png" alt="alt">`). A URL in the text of a link (`[https://e.org/x docs](b.md)`) is
words like any others. An image has no text to highlight: a comment on the whole image shows an
outline around it. To comment on a whole image, select it with some of the text before or after it:
a selection that holds no text shows no **Comment** button. To comment on parts of an image, draw
on it, see [Comment on frames of an image](#comment-on-frames-of-an-image).

Elsewhere (inside a link address, a fenced code block, a figure, a `csv-table` or a diagram) the
range widens to the whole block, with each marker on its own line.

The Comment button is not shown while a block editor is open, or over diagrams, display math or the
properties table. Two places are different: inside a code block it comments on the selected passage
(see [Comment on a passage of code](#comment-on-a-passage-of-code)), and in a Mermaid or PlantUML
box-and-arrow diagram it comments on the element you click (see [Pick an element](#pick-an-element-and-comment-it)). The markers are part of the source, so a block editor shows them in its
text. Keep both when you rewrite the passage. Edit mode never offers a marker, a thread block or a
blank line inside one as a block of its own.

The **Thread** button of the edition palette, and `/thread`, start a thread from a block editor: they
put the markers around the text of the editor and add an empty thread block below it, ready for the
first message (see [Editing](editing.md)).

Comments work in Restricted Mode and for a file outside the workspace. The name stored with a
comment is the `markdownOkfSchemaStudio.comments.authorName` setting, else your Git `user.name`,
else your operating system user name. The setting can be set per user, per workspace or per folder
(`.vscode/settings.json`), for example to sign the comments of one project with an alias.

### Known limits

In these places the highlight can be wider than the passage (often the whole quote, list or note
around it), or the thread shows a badge instead, because no marker fits there without changing what
a Markdown viewer shows or what the preview draws. A limit marked *selection only* holds for a
passage you select in the preview: a thread moved from an earlier comments file (see "Comments files
from earlier versions" below) keeps its markers around its passage there. The other limits hold for
both.

- A footnote definition whose whole text is one token with no space, such as `[^1]: ![alt](a.png)`,
  `[^1]: <https://example.com/x>`, `[^1]: https://example.com/x`,
  `[^1]: <img src="a.png" alt="alt">` or `[^1]: Word.`. At top level, the definition and the
  definition lines under it with no blank line are taken in. The footnote's own text is not
  highlighted; a comment on it alone shows a badge when it is at top level, except a moved thread on
  a Markdown image (`[^1]: ![alt](a.png)`, not an `<img>` tag), which shows neither a highlight nor a
  badge.
- The same for one such token followed only by a title in parentheses or quotes, which other viewers
  read as a link definition: `[^1]: See (accessed today)`, `[^1]: See "accessed today"` or
  `[^1]: https://e.org/x (accessed today)`.
- A passage that starts or ends in a later paragraph, heading or table of a footnote or definition
  list indented four spaces or more, such as `    Second plain words here` after `[^1]: First.` or
  `: First.` and a blank line. A comment inside such a part of a footnote shows a badge, or, where a
  quote, an alert, a note or a list holds the footnote and other content, that content is
  highlighted. A definition list is highlighted whole.
- A passage that starts at the first character of a footnote definition (`[^1]: The first note.`,
  from `The`). The footnote's words are not highlighted: the thread shows a badge, or, where a quote,
  an alert, a note or a list holds the definition and other content, that content is highlighted.
  Two places differ, and highlight more than the passage:
  - a definition right under another one, with no blank line: the highlight also takes the link back
    of the footnote above, and more of the page where that footnote is one token (`[^1]: Word.`).
    Where the page shows the two footnotes in the other order, the thread shows a badge;
  - at top level, a definition right under body text, with no blank line: the highlight starts at
    the end of that text and takes what the page shows from there to the passage.
- *Selection only.* A passage in the first paragraph of a definition of a definition list that
  display math (`$$`) follows with no blank line.
- *Selection only.* A passage in the words under a heading that opens an item of a tight list
  (`- ## Title`, then `  plain words`; also a numbered item or a heading underlined with `---`), at
  top level, nested or in a quote, but not in a note or an alert: the highlight can take the whole
  list or quote around it.
- A passage that starts at the first character of a paragraph or a list item that comes right after
  one of these blocks (a passage that starts later in the line is not affected):
  - a footnote definition and a blank line, or a footnote definition that is a heading
    (`[^1]: ## Title`): the thread shows a badge (for a tab item, see the tab limit below);
  - a block of raw HTML (an element such as `<div>raw</div>`, not an HTML comment) and a blank line:
    the thread shows a badge, or, in a quote or an alert, the highlight starts at the start of the
    quote or alert;
  - inside a quote, an alert, a list or a directive (such as a note, a warning, a dropdown, a tab or a
    card): a table, or a rule (`***`), a target line (`(tgt)=`), display math (`$$`), a `%` comment
    or a link definition (`[l]: https://e.org`), with or without a blank line. The highlight starts at
    the start of the quote, alert, list or directive, with its title or tab labels;
  - inside a quote or an alert: a fenced code block and a blank line, with the same wider highlight.
- At top level, a passage that starts at the first character of a line right under display math
  (`$$`) with no blank line is refused ("The comment cannot be placed here."). The first **Reply**,
  **Resolve** or **Reopen** of a moved thread whose passage starts there, or right under a `%` comment
  with no blank line, is refused the same way.
- A passage that starts or ends in words under a tag line that opens a block of raw HTML, such as
  `caption words` on the line under `<img src="a.png">`, or on the image of that tag line: the
  highlight takes the image and the words, and a moved thread whose passage is in the words shows a
  badge. Inside a list item, under a tag line that closes its own tag (`- <div>alpha</div>`, then
  `  more words`), the markers stay around the words and the thread shows a badge.
- A passage that starts in a block of raw HTML inside a list item, a quote or a note and ends after
  it: the highlight starts at the start of the list item, quote or note.
- *Selection only.* A passage in a paragraph or a list item where the `(…)` part of a link, or an
  HTML tag other than `<img>`, is broken over two lines (`see [docs](`, then `b.md) now`).
- *Selection only.* A passage in a paragraph, a quote or a list item that holds `$$…$$` math written
  inside a line (`a $$x + y$$ now`).
- An end inside a block of raw HTML outside any quote, list or note, such as
  `<div>hello world</div>`: it can have no highlight, and its thread then shows a badge. A passage
  that runs from the text before such a block to the text after it highlights the block.
- A passage that starts or ends on an `<img>` tag on its own line, in these places:
  - right under a footnote definition, with no blank line, whose text is one token (`[^1]: first`,
    also with a title or indented lines under it) or ends in a list or a quote: the page shows the
    image in the footnote, and the highlight leaves the image out. A thread on the tag alone (a moved
    thread) shows a badge at top level; elsewhere it highlights the quote, list item, note, directive
    or alert from its start. A passage from the words before to the tag highlights those words, or
    the note, directive or alert from its start. In a tab item, both highlight the whole tab set;
  - right under a footnote definition of several words with no blank line (`[^1]: first note`): a
    thread on the tag alone stays on the image, but a passage from the words before to the tag
    highlights all that the page shows from those words to the image, which it shows in the
    footnotes (in a tab item, from the tab labels);
  - right under a block of raw HTML (not an HTML comment) with no blank line: at top level the thread
    shows a badge, except for a passage you select from the tag to words after it, which also
    highlights the raw HTML; inside a quote, an alert, a list item or a directive, the highlight starts
    at the start of it, with its title or tab labels;
  - right under a footnote definition that is a heading (`[^1]: ## Title`), or after a footnote
    definition and a blank line: a passage you select from the tag to words after it shows a badge.
    A thread on the tag alone shows one too right under the heading, and, after the blank line, where
    the tag closes a note, a warning, an admonition, a dropdown, a card or a tab item;
  - where the tag closes a note, a warning, an admonition, a dropdown, a card or a tab item, after a
    table, or after a rule, a target line, display math, a `%` comment or a link definition with or
    without a blank line, or after a footnote definition that ends in an indented heading, an indented
    code block, a fenced code block, a rule or a table: a passage that starts on the tag is
    highlighted from the start of the directive, with its title or tab labels;
  - where the tag closes a note, a warning, an admonition, a dropdown, a card or a tab item after a
    block of raw HTML (not an HTML comment) and a blank line: a thread on the tag alone shows a
    badge, and in a note, a warning, an admonition or a tab item the image gets about 15 pixels of
    space under it; a passage you select from the tag to words after it is highlighted from the start
    of the directive;
  - inside a quote, an alert, a list item or a note that the tag does not close, right under a `%`
    comment, a target line or display math with no blank line, or after a target line and a blank
    line outside a list item: a passage that starts on the tag is highlighted from the start of the
    quote, alert, list item or note.
- *Selection only.* A passage in a paragraph, a quote or a list item with a later line that starts
  like a numbered item without being one (`2019. was good`, `2) was good`).
- A passage that ends on a literal backslash the preview shows at the end of a line
  (`words here\`).
- *Selection only.* A passage that starts or ends in a `list-table` written inside a note or another
  admonition (`{seealso}` and `{admonition}` included), a `{dropdown}`, a quote or an alert
  (`:::{list-table}` under `::::{note}` or `::::{dropdown}`, `> :::{list-table}`). A list table that a
  `{tab-item}` holds inside a note, another admonition or a dropdown takes inline markers.
- *Selection only.* A passage in a tab item that holds display math (`$$`) or a footnote
  definition: the highlight takes the whole tab set, with its labels and its other tabs. Inside a
  note, the highlight can take the whole note.
- A passage in a version note (`{versionadded}`, `{versionchanged}`, `{deprecated}`): the highlight
  takes the whole note with its title.

Other limits:

- After a line that ends in a literal backslash, which the preview shows, a passage that starts at
  the first character of the next list item also highlights that backslash: `- one\` followed by
  `- two words`.
- A web address that touches the text before it, which the preview therefore shows as text and not
  as a link, such as `https://example.com/x` in `See ab_https://example.com/x now`: the highlight
  also takes the underscores before it (`_https://example.com/x`), or the whole word where there is
  none (`abhttps://example.com/x`).
- In a note or a list table fenced with backticks (`` ```{note} ``, `` ```{list-table} ``), the
  markers stay around the words: a viewer that does not know MyST shows these as code, markers
  included. There, an end inside an image or a URL, or beside an image that is a paragraph of its
  own, widens to the whole block. So does an end in a paragraph, list item or cell that holds an
  `<img>` tag, `![label]`, an image with brackets in its description or parentheses in its address,
  an image written over two lines or an image after a link.
- In a table written in HTML (`<table>`), the thread is kept but its text is not highlighted.
- The block editor and the table cell editor show the markers as they are written, such as
  `<!-- COMMENT:t_1a2b3c4d:start -->week 3<!-- COMMENT:t_1a2b3c4d:end -->` in a cell.

## Comment on a passage of code

Select any passage inside one code block, down to a single character, and click **Comment** (or press
Cmd+Alt+M or Ctrl+Alt+M). This works in a fenced code block (backticks or tildes), an indented code
block and the `{code}`, `{code-block}`, `{sourcecode}` and `{code-cell}` directives. The preview
highlights exactly that passage, across syntax colours and lines.

The code is never changed. The two markers stand around the whole block, each on its own line, and
the thread block holds a `<target>` element that names the passage:

````markdown
<!-- COMMENT:t_1a2b3c4d:start -->

```python
def area(width, height):
    return width * height
```

<!-- COMMENT:t_1a2b3c4d:end -->

<!-- COMMENT:t_1a2b3c4d:thread
<target kind="code" block="1" start="2:12" end="2:25">
width * height
</target>
<comment id="c_5e6f7a8b" name="Ada" date="2026-12-10T13:00:00.000Z">
Should this round the result?
</comment>
-->
````

- The text is the selected passage, with `&`, `<` and `>` written `&amp;`, `&lt;` and `&gt;`.
- `block` is the rank of the code block among the code blocks between the two markers: 1, unless
  they surround a note, a list or a quote that holds several.
- `start` and `end` are the `line:column` of the first and the last selected character, both counted
  from 1 in the code the preview shows (no fence, option line or indentation of the container), one
  column per character, an emoji included.

When the code changes, the Studio looks for the same text in the same code block: at its stored
position first, else the nearest place where it appears (of two at the same distance, the one after).
It never looks in another code block and never rewrites what the thread holds. When the text is no
longer there, the thread stays on its block, a badge marks it and its popover says "Target not
found: the commented passage is no longer in this code block." Use **Set target**, below, to name
the passage again.

To comment on the whole block instead, use **Thread** or `/thread` in the block's editor, as
[the clip of a thread on a whole code block](../demo-video/clips/comment-whole-code-block/comment-whole-code-block.gif)
shows: the block is outlined, and a click on it opens the thread.

![In the editor of a code block, the Thread button puts a comment thread around the block and the comment is typed there; after Ctrl+Enter / ⌘Enter the block is outlined, and a click on it opens the thread](../demo-video/clips/comment-whole-code-block/comment-whole-code-block.gif)

### Move or set the passage

With the popover of a thread open, the highlight of its passage has a grip at each end. Drag a grip
to move that end, to the character, inside the same code block, and release it to save. A grip stops
one character short of the other end, at the first and last character of the block and at 10 000
characters; Escape during a drag cancels it. Grips are for the pointer only.

**A comment on text** has a grip at each end of its highlight too, while the popover is open or the pointer is over the highlight. Drag a grip to a character of the same block of text and release it: the two markers of the thread move to the new passage, in one undo step, and the thread block stays where it is. A passage in another block, or one that would take the whole block when the thread did not, is refused and nothing changes. Escape during a drag cancels it.

![A passage of a plain sentence is selected, commented and saved; with its thread open, the grip at its end is dragged further along the sentence, then the grip at its start; the highlight follows, and the two markers move in the Markdown text beside the preview](../demo-video/clips/comment-edge-grips/comment-edge-grips.gif)

**Set target** names the passage from a selection. With the popover open, select a passage in a code
block and press **Set target**, next to **Comment**. Pressing in the code closes the popover, and
**Set target** stays offered for that thread until the selection is gone; a reply you typed is kept.
It is offered for a thread that already has a passage, found or not, and for a thread on a whole
code block.

Code in a list, a quote, a note or another block that holds the code block has no grips, whether the
markers stand around that block or inside it: use **Set target** there, in any code block between the
two markers. A thread on such a container with no
passage yet, and a thread whose markers stand inside a line of text, take no target.

Either way the Studio rewrites the `<target>` element alone, as one undo step: the markers, the
messages and the code stay as they are. A change that cannot be applied is refused with the reason,
as for **Resolve**.

A passage of more than 10 000 characters shows no **Comment** button. Code shown by
`{literalinclude}`, included content, a diagram, math and a code block written as HTML
(`<pre><code>`) take no comment on a passage (a Mermaid or PlantUML box-and-arrow diagram takes one
on each of its [elements](#pick-an-element-and-comment-it)). A version of the Studio that does not know `<target>`
lists such a thread as orphaned ("the thread block is not valid") and does not rewrite it.

## Comment on frames of an image

Drag on a picture to draw a frame: the **Comment** box opens. Drag again on the same picture to add
frames, up to 20 on one thread, and press the **×** of a frame to remove it. **Save** needs at least
one frame; **Cancel**, Escape or a press outside the box drops the frames. A frame is at least 8 by
8 pixels as you draw it. Drawing works in preview and in edit mode, with a mouse or a pen, not by
touch. A press without a drag does what it did before: it follows the link of a linked image, or
opens the comment under it.

![A frame is dragged around the chart on a picture of a shop dashboard, a comment is typed and saved: the frame stays on the picture; the clip then zooms on the Markdown text, where the frame line holds its x, y, width and height in pixels of the picture](../demo-video/clips/comment-picture-frame/comment-picture-frame.gif)

These pictures take frames: a Markdown image (inline or by reference), an `<img>` tag, an `{image}`
directive, a `{figure}`, an SVG file shown as an image, and an inline SVG (an `svg` fence or an
`<svg>` block of its own). Others take none: a diagram or a chart, a diagram file shown as an
image, an `<svg>` inside a sentence, a broken image, a picture with no size of its own (an inline
SVG with no `viewBox`, `width` or `height`), a picture of included content, a picture that begins
its line of a footnote (`[^1]: ![alt](a.png)`; write a word before it), and any picture while a
block editor is open.

The picture is never changed: the frames are drawn over it, and an export or "Copy as Markdown"
shows none. The two markers stand around the picture, and the thread block holds a `<target>`
element that names it:

````markdown
Open <!-- COMMENT:t_2b3c4d5e:start -->![The settings page](images/settings.png)<!-- COMMENT:t_2b3c4d5e:end --> to change it.

<!-- COMMENT:t_2b3c4d5e:thread
<target kind="image" image="1" src="images/settings.png">
<frame x="1210" y="36" width="388.5" height="96"/>
<frame x="64" y="702" width="260" height="88"/>
</target>
<comment id="c_6f7a8b9c" name="Ada" date="2026-12-11T13:00:00.000Z">
Should these two buttons look the same?
</comment>
-->
````

- `src` is the address of the picture as the source writes it. An inline SVG has `picture="svg"`
  and no `src`.
- `image` is the rank of the picture among the pictures between the two markers: 1, unless they
  surround several.
- Each `frame` is `x`, `y`, `width` and `height` in the pixels of the picture itself, from its
  top-left corner (the top-left of the `viewBox` for an inline SVG), with at most two decimals.
  Zoom, the width of the page and the `width` option of the image do not change them.

Press a frame, or reach it with Tab and press Enter, to open its thread. Where two frames overlap,
the smaller one opens. The frames of a resolved thread are dotted. A file replaced by another under
the same address keeps its frames; on a smaller one, a frame is cut to the picture, and where every
frame falls outside it, an outline goes around the whole picture.

When the picture is removed from between the markers or its address changes, the thread stays on
its block, a badge or an outline marks it and its popover says "Target not found: the framed image
is no longer here." A version of the Studio that does not know an image target lists such a thread
as orphaned ("the thread block is not valid").

### Change the frames of a saved comment

Open the thread, resolved or not. While its popover is open, each of its frames takes eight grips
and a **×**, in preview and in edit mode, with a mouse or a pen (there is no keyboard way):

- drag inside a frame to move it, or drag a corner or an edge to resize it; it stays inside the
  picture and a side stops at 8 pixels as shown;
- press **×** to remove the frame; the last frame has none;
- drag on the picture, outside its frames, to add a frame, up to 20.

A click on the picture, without a drag, does nothing. In preview mode a linked picture is still
followed, except when the click lands on what the open comment shows on it: the highlight of a
comment on the whole picture, or the outline of a target not found.

Each change edits the open document at once, as one step of the editor's undo, and only the
`<target>` element changes. Escape during a drag drops it. When a change cannot be written, the
frames go back and the popover says why.

A comment on a whole picture takes frames too, when its two markers surround that picture and
nothing else: open it and drag on the picture. A comment whose target is not found takes a new one:
open it and draw a frame on any picture between its markers.

## Comments on an element of a diagram

A thread can be about one box, arrow or group of a Mermaid or PlantUML box-and-arrow diagram:

- **Mermaid**: a flowchart, a sequence diagram, a class diagram, a state diagram or an entity
  relationship diagram. The diagram is a `mermaid` fence or a `{mermaid}` directive that holds its
  source, or a `.mmd` file shown with a `{mermaid}` directive, as an image link alone in its paragraph
  or as the picture of a `{figure}` or an `{image}`.
- **PlantUML**: a sequence, class, state, component, use case or deployment diagram written in the
  document, in a `plantuml` fence or a `{plantuml}` or `{uml}` directive, or a `.puml` file shown with
  a `{plantuml}` or `{uml}` directive, as an image link alone in its paragraph or as the picture of a
  `{figure}` or an `{image}`.

The preview highlights that element in the drawing, in preview and in edit mode, and a click on the
highlight opens the thread.

| Diagram | Box | Arrow | Group |
| --- | --- | --- | --- |
| `flowchart`, `graph` | a node | a link | a subgraph |
| `sequenceDiagram` | a participant or an actor | a message | a `box` with a title or a colour |
| `classDiagram` | a class (a click on a member picks it) | a relation, the link of an interface circle too | a `namespace` |
| `stateDiagram`, `stateDiagram-v2` | a simple state | a transition, those of `[*]` too | a composite state |
| `erDiagram` | an entity (a click on an attribute picks it) | a relationship | a `subgraph` |
| PlantUML sequence | a participant of any keyword (`participant`, `actor`, `database` and the others) | a message, from or to the outside too | a `box` with a title or a colour |
| PlantUML class | a class, an interface, an enum (a click on a member picks it) | a relation | a `package` or a `namespace` |
| PlantUML state | a simple state | a transition | a composite state |
| PlantUML component, use case, deployment | a component, an interface, an actor, a use case, a node without braces | a link | a frame with braces: `package`, `node`, `cloud`, `folder` and the others |

Notes, the `alt`, `loop` and `opt` blocks of a sequence, lifelines, activation bars, titles, the
`[*]`, choice, fork and join points of a state diagram, the regions of a concurrent state and the
circle of a class interface take no comment of their own. A participant is drawn above and below its
lifeline: click either drawing, and both are highlighted. A diagram with more than 500 arrows offers
no element.

In PlantUML, these take no comment of their own either: notes, the `alt`, `loop`, `opt` and `ref`
blocks, separators, lifelines, titles, headers, footers and legends, `return`, `[*]`, the regions of
a concurrent state, a `box` without title or colour, the choice, fork, join and end points, the ports
of a component, hidden links, and the circle that a link draws for an interface (`bar ()-- foo`; an
interface declared with `() bar` is a box). The arrows to these points, ports and circles are picked.
A frame with braces and no name (`cloud {`, or a stereotype alone as in `node <<server>> {`) takes
none, and what it holds does. What `hide <<stereotype>>` or `remove <<stereotype>>` takes out of the
drawing is not picked.
Three parts of a class diagram take none:

- a `diamond` (its links are picked);
- the outer frame `N` of `namespace N.sub` (the frame `N.sub` is picked);
- a relation cut by an association class, with the association: in `A -- B` with `(A, B) .. C`,
  neither line.

An object diagram, that is a source that declares an `object`, a `map` or a `json`, offers no element,
even for its classes. Only the first `@startuml` block is read. After a `newpage`, only the
participants of a sequence diagram are picked, since the first page draws them too; the messages and
`box` frames of the later pages take none. Nothing written above the first `@start` line is read. A
file that a `.puml` file includes is read to draw it, not to pick: its elements take no comment.

**Includes and macros.** What an `!include` brings, and what a `!procedure`, a `!function`, a loop, a
variable or a `!define` writes, takes no comment: comment on the whole diagram. The elements the
diagram writes itself are picked. A box that the include makes first takes none, even when the diagram
also names it. A box that the diagram writes before the include is picked, unless the included file
holds it on the same line number.

**Branches.** Between two elements that a link written in a branch of `!if`, `!ifdef` or `!ifndef`
joins, the links are picked only when the drawing tells which link it drew. With the built-in engine,
that is when every link written between these two elements is drawn and the diagram has no `!include`,
procedure call, loop, association class, variable or `!define`. In a diagram with an `!include`, a
message or a link written in a branch is not picked either when an included file holds, on the same
line number, one of its ends, a variable or a call.

### Pick an element and comment it

In reading mode, point at a box, an arrow or a group of the drawing: a dotted outline shows which
element a click would take. An arrow is taken within 6 pixels of its line, or on its label. Where
elements overlap, a box comes before an arrow, an arrow before a group, and the innermost group
before the one around it. Click the element: a **Comment** button appears beside it (or press
Cmd+Alt+M on macOS, Ctrl+Alt+M elsewhere). The box quotes the element as the source writes it; write
the comment and press **Save**. Escape, a click elsewhere or a text selection drops the outline and
the button. The click still shows the source line in the text editor.

A click on an element that already has a thread opens that thread, and offers nothing else. A thread
on the whole diagram does not stop you from picking its elements. A click on an element without a
thread picks it even where the highlight of another thread lies over it.

A double-click on a box or a labelled arrow of a Mermaid diagram written in the document
[edits its text](mermaid.md#edit-a-text-in-the-drawing) instead of commenting it. Where the text can be
edited, the buttons that a click shows also hold **Edit**, which does the same, and the hint
"Double-click to edit".

A diagram kept in a file is also a link to its file. A click on one of its elements picks the element
instead of opening the file, and a click beside every element opens the file, as before. Ctrl+click
(Cmd+click on macOS) anywhere on the drawing always opens the file. Where nothing can be picked, such
as with comments hidden or turned off, a click opens the file.

When the document or the diagram file changes while the box is open, the comment follows the text of
its element. When that text, the id of the element or an end of the arrow changed, nothing is written
and the box keeps your text, with **Select again**: click the element again and open the box.

Nothing is offered in edit mode (a click on a diagram opens its block editor, as before), on a
diagram of another type or another kind, on a diagram that cannot be drawn, in included content, on
the old side of a comparison, while comments are hidden or turned off, while a block editor is open or blocks are selected, or in a preview that cannot write. An element
whose place in the drawing cannot be tied to one line of the source is not picked either. There is no
keyboard way to pick an element.

### With your own PlantUML JAR

The built-in engine draws PlantUML diagrams unless you tick
`markdownOkfSchemaStudio.plantuml.useJar` (see [PlantUML](plantuml.md)).

- Comments on an element are checked with the built-in engine only.
- With a JAR of your own, or the `plantuml` command, they work when its drawing carries the element
  information. Otherwise nothing is offered on the drawing, the comment is on the whole diagram, and a
  thread on an element shows "Target not found".
- With an `!include`, the Studio reads the included files and picks as with the built-in engine: a box
  that an include makes is not picked. When one of them is not read (the standard library, a URL, a
  missing file), no box and no group of the diagram is picked.
- If that JAR counts the lines in another way, a click can land on a neighbouring element: read the
  element quoted in the comment box before you save.

### Move the comment to another element

Open a thread on an element, then click another element that has no thread: **Set target** appears
next to **Comment**. Press it, and the thread moves to that element, in one undo step; a reply you
typed is kept. It is also offered for a thread on a whole diagram, when its two markers surround that
diagram and nothing else, and for a thread whose element is not found. A thread on a passage of code
or on frames of a picture takes no element, and a thread on an element takes no passage and no frame.
A change that cannot be applied is refused with the reason, beside the button.

### What the file holds

The diagram is never changed. The two markers stand around the whole block, each on its own line (for
a diagram kept in a file, the block that names it; the file is not written), and the thread block holds a `<target>` element that names the element:

````markdown
<!-- COMMENT:t_9c8d7e6f:start -->

```mermaid
flowchart LR
  A[Request] --> B[Review]
  B -->|yes| C[Merge]
```

<!-- COMMENT:t_9c8d7e6f:end -->

<!-- COMMENT:t_9c8d7e6f:thread
<target kind="diagram" diagram="1" element="box" id="B" start="2:19" end="2:26">
[Review]
</target>
<comment id="c_1f2e3d4c" name="Ada" date="2026-12-25T13:00:00.000Z">
Who reviews here?
</comment>
-->
````

- `diagram` is the rank of the diagram among the diagrams between the two markers: 1, unless they
  surround several. A diagram file counts, also one that cannot be read; an empty directive and the
  diagrams of included content do not.
- `element` is `box`, `arrow` or `subgraph` (any group). `id` is the id the source writes; a
  flowchart subgraph written without one and a sequence `box` have none. An arrow has `from` and `to`,
  the ids of its two ends, and `id` only when a flowchart names it (`e1@-->`). In PlantUML, the end of
  a message from or to the outside is `[`, `]` or `?`.
- The text is the source of the element without what the attributes already say (`[Review]`,
  `-->|yes|`, the title of a subgraph; `as Alice`, `"Web shop"` of `participant "Web shop" as Shop`
  in PlantUML, the `: Hello` of a message), with `&`, `<` and `>`
  written `&amp;`, `&lt;` and `&gt;`.
- `start` and `end` are the `line:column` of the first and the last character of that text in the
  source of the diagram, both counted from 1. In a diagram file, they count in the whole file, from
  its line 1, the blank lines and what stands above `@startuml` included.

When the diagram changes, in the document or in its file, the Studio looks for the element in the diagram of that rank, among the
elements of the same kind:

1. by its `id`; an arrow without one, or whose id is gone, by its `from` and `to`;
2. else by the stored text, exactly. An arrow is looked for by its text only when it carries a label,
   so a bare `-->` whose end was renamed is not found, and neither is a reworded message among several
   between the same two participants: press **Set target**. Of several arrows between the same ends, only
   those with the stored text are kept;
3. of several matches, the nearest to the stored start wins (of two at the same distance, the one
   after).

It never rewrites what the thread holds. When the element is no longer there, the thread stays on
the diagram, a badge marks it and its popover says "Target not found: the commented element is no
longer in this diagram." The same happens when the diagram cannot be drawn, or when its file cannot
be read. The thread is not listed as orphaned.

Where two highlights overlap, the smaller one opens. Of two threads on one element, the first one
highlights it and the other shows its badge beside the diagram. The old side of a comparison shows
no highlight. A version of the Studio that does not know a diagram target lists such a thread as
orphaned ("the thread block is not valid") and does not rewrite it.

## Orphaned threads

A thread whose markers no longer delimit a passage is never dropped, moved or attached to other
text by the Studio. It is listed under **Orphaned comments** at the end of the preview, with the
reason:

- the start marker is missing
- the end marker is missing
- both markers are missing
- a marker appears more than once
- the end marker comes before the start marker
- another thread block uses this ID
- the thread block is not valid

Open it from there to reply, resolve or delete it. For "another thread block uses this ID" and "the
thread block is not valid", fix the thread block in the Markdown source first: the Studio does not
rewrite what it cannot read for certain. Fix the markers in the source to attach a thread again.

## Comments files from earlier versions

Earlier versions stored threads in a file named like the document with `.comments.json` instead of
its extension, for example `notes.comments.json` next to `notes.md`. These threads are still shown,
highlighted on their quoted text, and listed as orphaned when the text cannot be found. A file that
is not valid is ignored with a warning and is never overwritten. The Studio no longer creates such
a file, and a document save no longer writes it. Renaming a document still renames its comments
file, unless one with the new name exists.

The first **Reply**, **Resolve** or **Reopen** on one of these threads moves it into the Markdown
file, with all its messages, then removes it from the comments file. **Delete** only removes it from
the comments file. A thread whose quote is not found is moved to the end of the document without
markers, so it stays orphaned. The comments file stays, with an empty list, after its last thread
leaves. There is no command that moves all threads at once. Undo just after a thread was moved
removes it from the document while its entry in the comments file is already gone: Redo brings it
back.

## Hide or turn off comments

The **Comments** button of the floating toolbar hides all review marks at once: highlights, badges
and the Orphaned comments box disappear, the passage stays as plain text and a click on it opens no
popover. Press it again to show them.

The setting `markdownOkfSchemaStudio.preview.showComments`, on by default, turns the feature off:
no highlight, popover, Orphaned comments box, Comment button, comment shortcut or Thread button, and
no comment can be created or changed. The markers and thread blocks stay hidden in the preview, and
the document and the comments file are left as they are. The setting also hides the chips of
ordinary HTML comments and removes the Comments button. To hide the chips of some HTML comments
only, such as the technical markers of another tool, list their start in
[`preview.hiddenComments`](settings.md); review comments are not affected.

Comments written with `<!-- THREAD` keep their chip with **Reply** and **Delete thread**.
