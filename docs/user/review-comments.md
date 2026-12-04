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
cell, a list item or a note too. When the passage cannot be highlighted (a code block, a diagram or
math), a small badge marks the block instead.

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

![A sentence is selected in the preview, the Comment button pressed, a comment typed and saved with Ctrl+Enter / ⌘Enter: the sentence is highlighted and a click opens its thread with Reply, Resolve and Delete](../demo-video/clips/comment-thread/comment-thread.gif)

Each action edits the open document, as one undo step. The Studio does not save the file: save it
yourself, or let autosave do it. It writes through the editor only, so a change another program
saved to the same file meanwhile is never overwritten; VS Code reports the conflict. An action is
refused, with the reason, when it cannot be applied, for example while a Markdown edit is open in
the preview, when the file is read-only, or in a new document that was never saved. A comment you
typed stays in its box.

A new comment is also refused ("The document changed meanwhile. Try again.") when the document
changed while its box was open, unless the selected text is still where it was and appears nowhere
else. Saving again from the same box is refused again: copy what you typed, close the box and select
the passage again.

The markers go exactly around the selected text where this cannot change how the document renders:
in a paragraph, a heading, a table cell, a list item, a quote or a note. A passage that starts at
the start of a line has its start marker at the end of the line before (for the first line of a note
or alert with no title, the last line of text before it); where there is no line before, or it
cannot take the marker (as at the start of the document or after a fenced code block), the start
marker gets a line of its own before the block. A passage that starts or ends inside a code span, a
role or inline math, even one that wraps over several lines, takes that whole construct: its marker
goes just outside it, never inside, and the highlight covers the whole construct. Elsewhere (inside
a link address, an image's alternative text or an autolink, a fenced code block, a figure, a
`csv-table` or a diagram) the range widens to the whole block, with each marker on its own line. In
a note or a list table fenced with backticks (`` ```{note} ``), the markers stay around the words;
this is a known limit: a viewer that does not know MyST shows such a fence as code, markers
included. In a table written in HTML (`<table>`), the thread is kept but its text is not
highlighted. The Comment button is not shown while a block editor is open, or over code blocks,
diagrams, display math or the properties table.

The markers are part of the source, so a block editor shows them in its text. Keep both when you
rewrite the passage. Edit mode never offers a marker, a thread block or a blank line inside one as a
block of its own.

The **Thread** button of the edition palette, and `/thread`, start a thread from a block editor: they
put the markers around the text of the editor and add an empty thread block below it, ready for the
first message (see [Editing](editing.md)).

Comments work in Restricted Mode and for a file outside the workspace. The name stored with a
comment is the `markdownOkfSchemaStudio.comments.authorName` setting, else your Git `user.name`,
else your operating system user name. The setting can be set per user, per workspace or per folder
(`.vscode/settings.json`), for example to sign the comments of one project with an alias.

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
ordinary HTML comments and removes the Comments button.

Comments written with `<!-- THREAD` keep their chip with **Reply** and **Delete thread**.
