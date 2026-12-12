---
type: StRS
id: StRS-MDOKFSTUDIO-REVIEW-003
uuid: 347cc625-ce06-44bf-a651-807bf80c9a9e
title: A reviewer comments, replies, resolves and deletes, and no comment is
  lost
description: "When a reviewer selects text or draws frames on an image in the preview
  and saves a comment, or replies to, resolves, reopens or deletes a thread, or moves
  its target, the Studio SHALL write that change into the open document, as hidden
  markers and a hidden thread block, in one undo step under the name of its author,
  left for the reviewer or autosave to save, create no comments file, move a thread
  read from one into the document on its first action, keep every change made in quick
  succession, and, when a change cannot be saved, keep the typed text on screen and
  tell the reviewer why."
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-11T00:27:00+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-11T00:27:00+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Add a comment on selected text
- id: S2
  title: Reply to a thread and resolve it
user_need: As a reviewer, I attach a comment to the exact words I am talking
  about, answer a discussion and close it or remove it from the thread itself,
  see my name on my comments without extra work, and never lose a long comment
  because the file could not be written or because another one was saved at the
  same moment.
derived_by:
- SwRS-MDOKFSTUDIO-REVIEW-001
- SwRS-MDOKFSTUDIO-REVIEW-002
- SwRS-MDOKFSTUDIO-REVIEW-004
- SwRS-MDOKFSTUDIO-REVIEW-012
- SwRS-MDOKFSTUDIO-REVIEW-021
- SwRS-MDOKFSTUDIO-REVIEW-038
- SwRS-MDOKFSTUDIO-REVIEW-044
- SwRS-MDOKFSTUDIO-REVIEW-049
- SwRS-MDOKFSTUDIO-REVIEW-054
- SwRS-MDOKFSTUDIO-REVIEW-065
- SwRS-MDOKFSTUDIO-REVIEW-069
- SwRS-MDOKFSTUDIO-REVIEW-070
- SwRS-MDOKFSTUDIO-REVIEW-071
- SwRS-MDOKFSTUDIO-REVIEW-073
- SwRS-MDOKFSTUDIO-REVIEW-074
- SwRS-MDOKFSTUDIO-REVIEW-081
- SwRS-MDOKFSTUDIO-REVIEW-086
- SwRS-MDOKFSTUDIO-REVIEW-119
- SwRS-MDOKFSTUDIO-REVIEW-143
- SwRS-MDOKFSTUDIO-REVIEW-186
- SwRS-MDOKFSTUDIO-REVIEW-217
- SwRS-MDOKFSTUDIO-REVIEW-218
- SwRS-MDOKFSTUDIO-REVIEW-223
- SwRS-MDOKFSTUDIO-REVIEW-224
- SwRS-MDOKFSTUDIO-REVIEW-225
- SwRS-MDOKFSTUDIO-REVIEW-226
- SwRS-MDOKFSTUDIO-REVIEW-228
- SwRS-MDOKFSTUDIO-REVIEW-229
- SwRS-MDOKFSTUDIO-REVIEW-230
- SwRS-MDOKFSTUDIO-REVIEW-231
- SwRS-MDOKFSTUDIO-REVIEW-237
- SwRS-MDOKFSTUDIO-REVIEW-238
- SwRS-MDOKFSTUDIO-REVIEW-239
- SwRS-MDOKFSTUDIO-REVIEW-240
- SwRS-MDOKFSTUDIO-REVIEW-241
- SwRS-MDOKFSTUDIO-REVIEW-242
- SwRS-MDOKFSTUDIO-REVIEW-243
- SwRS-MDOKFSTUDIO-REVIEW-244
- SwRS-MDOKFSTUDIO-REVIEW-245
- SwRS-MDOKFSTUDIO-REVIEW-246
- SwRS-MDOKFSTUDIO-REVIEW-247
- SwRS-MDOKFSTUDIO-REVIEW-248
- SwRS-MDOKFSTUDIO-REVIEW-249
- SwRS-MDOKFSTUDIO-REVIEW-250
- SwRS-MDOKFSTUDIO-REVIEW-251
- SwRS-MDOKFSTUDIO-REVIEW-252
- SwRS-MDOKFSTUDIO-REVIEW-253
- SwRS-MDOKFSTUDIO-REVIEW-254
- SwRS-MDOKFSTUDIO-REVIEW-255
- SwRS-MDOKFSTUDIO-REVIEW-257
default_owner_email: gaetan@xeberon.net
---

## A reviewer comments, replies, resolves and deletes, and no comment is lost

### Normative behavior

When a reviewer selects text or draws frames on an image in the preview and saves a comment, or replies to, resolves, reopens or deletes a thread, or moves its target, the Studio SHALL write that change into the open document, as hidden markers and a hidden thread block, in one undo step under the name of its author, left for the reviewer or autosave to save, create no comments file, move a thread read from one into the document on its first action, keep every change made in quick succession, and, when a change cannot be saved, keep the typed text on screen and tell the reviewer why.

### Preserved stakeholder intent

As a reviewer, I attach a comment to the exact words I am talking about, answer a discussion and close it or remove it from the thread itself, see my name on my comments without extra work, and never lose a long comment because the file could not be written or because another one was saved at the same moment.

### Rationale and constraints

- The Studio never saves the document for a comment action and never creates a comments file.
- A thread of a comments file moves into the document on its first reply, resolve or reopen; a delete removes it from the comments file only.
- Selections in diagrams, math, the properties table and open editors offer no comment; a selection inside one code block comments on that exact passage, the code left unchanged.
- A comment on an image can point at one or several frames of it, the image left unchanged.
- A thread of a comments file takes no target.
- Deleting asks for confirmation inside the thread.
- Deleting the last thread of a comments file keeps the file with an empty list.
- Reasons a change cannot be saved include a damaged comments file, a comments file with unsaved changes in an editor and a document that is not saved yet.
- A change is also refused while a Markdown edit is open, when the document changed meanwhile and for a file that is read-only in VS Code.
- When the editor gives no answer in time, the text is kept and the reviewer can try again.
- Every change of the comments file reads the latest file first, so a change made by another tool in between is kept too.
- The author is the name the reviewer configured in a setting or, without one, the name known to Git or to the operating system; when no name can be found at all, the comment is stored as Anonymous.

### Use case diagram

```mermaid
sequenceDiagram
    actor Reviewer
    participant Page as Preview
    participant Host
    participant Doc as Document
    Reviewer->>Page: select text and press Comment
    Page-->>Reviewer: the comment box opens
    Reviewer->>Page: Save
    Page->>Host: create the thread
    Host->>Doc: markers and thread block under the author name, one undo step
    alt accepted
        Host->>Page: post the threads again
    else refused
        Host-->>Page: the reason
        Page-->>Reviewer: the typed text stays
    end
    Reviewer->>Page: reply, resolve, reopen, delete (confirmed) or move its target
    Page->>Host: the change for that thread
    Host->>Doc: change only the ranges of that thread
```

### Main paths

#### Path S1: Add a comment on selected text

1. A reader has selected text in a body block
   - SwRS-MDOKFSTUDIO-REVIEW-038: a Comment button appears near the selection
   - Option SwRS-MDOKFSTUDIO-REVIEW-038 (refusal): no button for a collapsed selection
   - Option SwRS-MDOKFSTUDIO-REVIEW-249 (nominal): the reader draws frames on an image, and the comment box opens
2. The Comment button is shown
   - SwRS-MDOKFSTUDIO-REVIEW-217: the comment box opens next to its text, inside the window
3. The comment box is open
   - SwRS-MDOKFSTUDIO-REVIEW-044: the reader presses Save or Cmd/Ctrl+Enter and the typed text is sent to the host
   - Option SwRS-MDOKFSTUDIO-REVIEW-044 (refusal): empty or blank text is not sent
   - Option SwRS-MDOKFSTUDIO-REVIEW-044 (nominal): Escape or Cancel closes the box
4. The comment is sent
   - SwRS-MDOKFSTUDIO-REVIEW-049: the comment carries the selected passage as the page reads it
5. The host has the comment and its passage
   - SwRS-MDOKFSTUDIO-REVIEW-054: the host writes the comment into the document
   - Option SwRS-MDOKFSTUDIO-REVIEW-226 (nominal): the markers are placed so that the rendered page keeps its look
   - Option SwRS-MDOKFSTUDIO-REVIEW-228 (refusal): an action that cannot be applied is refused with its reason and changes nothing
   - Option SwRS-MDOKFSTUDIO-REVIEW-065 (nominal): the author is the comments.authorName setting, else the Git user name
6. The comment is in the document

#### Path S2: Reply to a thread and resolve it

1. The thread popover is open
   - SwRS-MDOKFSTUDIO-REVIEW-044: the reader sends a reply and the thread id and the trimmed text go to the host
   - Option SwRS-MDOKFSTUDIO-REVIEW-241 (nominal): the reader drags an end of the highlight of a code target
   - Option SwRS-MDOKFSTUDIO-REVIEW-242 (nominal): the reader selects a passage of the code and presses Set target
   - Option SwRS-MDOKFSTUDIO-REVIEW-244 (nominal): the host writes the new target into that thread block only
   - Option SwRS-MDOKFSTUDIO-REVIEW-244 (refusal): a target that cannot be written is refused with its reason and changes nothing
2. The reply is sent to the host
   - SwRS-MDOKFSTUDIO-REVIEW-228: the host writes the reply into the thread block of that thread only
   - Option SwRS-MDOKFSTUDIO-REVIEW-229 (nominal): a thread of a comments file moves into the document with the reply
   - Option SwRS-MDOKFSTUDIO-REVIEW-074 (refusal): a malformed message changes nothing
3. The thread holds the reply
   - SwRS-MDOKFSTUDIO-REVIEW-086: the reader presses Resolve and the host sets the flag
   - Option SwRS-MDOKFSTUDIO-REVIEW-086 (nominal): Delete asks inside the popover
   - Option SwRS-MDOKFSTUDIO-REVIEW-086 (refusal): a refused or unanswered resolve or delete
4. The thread is resolved

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-REVIEW-001](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-001.md): The review comments file next to a document holds its threads as data
  - [SwRS-MDOKFSTUDIO-REVIEW-002](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-002.md): Comment thread text stays readable on every theme
  - [SwRS-MDOKFSTUDIO-REVIEW-004](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-004.md): A review comments file with any problem or over its limits is ignored with one warning
  - [SwRS-MDOKFSTUDIO-REVIEW-012](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-012.md): The host posts the review threads of the document and of its comments file and follows their changes
  - [SwRS-MDOKFSTUDIO-REVIEW-021](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-021.md): A highlight, badge or orphan entry opens the thread popover
  - [SwRS-MDOKFSTUDIO-REVIEW-038](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-038.md): Selected body text offers a Comment button and a keyboard shortcut
  - [SwRS-MDOKFSTUDIO-REVIEW-044](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-044.md): A comment editor sends its text on Save or Cmd+Enter and keeps it until the host accepts it
  - [SwRS-MDOKFSTUDIO-REVIEW-049](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-049.md): A new comment carries the selected passage as the page reads it
  - [SwRS-MDOKFSTUDIO-REVIEW-054](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-054.md): The host writes a new comment into the document, runs changes of the comments file one after another and drops a malformed create message
  - [SwRS-MDOKFSTUDIO-REVIEW-065](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-065.md): A comment carries the configured, Git or system author name
  - [SwRS-MDOKFSTUDIO-REVIEW-069](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-069.md): A comment create message needs a valid anchor and a bounded body
  - [SwRS-MDOKFSTUDIO-REVIEW-070](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-070.md): A comment reply message names a thread and carries a bounded body
  - [SwRS-MDOKFSTUDIO-REVIEW-071](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-071.md): Resolve and delete messages name a thread; resolve carries a flag
  - [SwRS-MDOKFSTUDIO-REVIEW-073](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-073.md): Comment messages are accepted for any revision of the document
  - [SwRS-MDOKFSTUDIO-REVIEW-074](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-074.md): Reply, resolve, reopen and delete of a comments-file thread change that thread only, and a malformed message changes nothing
  - [SwRS-MDOKFSTUDIO-REVIEW-081](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-081.md): The thread popover of a preview sends a reply and keeps it until accepted
  - [SwRS-MDOKFSTUDIO-REVIEW-086](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-086.md): Resolve, Reopen and a confirmed Delete wait for the host, one action at a time
  - [SwRS-MDOKFSTUDIO-REVIEW-119](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-119.md): A comments file is never written when the document is saved
  - [SwRS-MDOKFSTUDIO-REVIEW-143](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-143.md): A click or Enter on a chip toggles its comment box
  - [SwRS-MDOKFSTUDIO-REVIEW-186](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-186.md): The host appends a valid reply inside the thread comment under the author
  - [SwRS-MDOKFSTUDIO-REVIEW-217](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-217.md): The comment editors stay inside the window and follow their text
  - [SwRS-MDOKFSTUDIO-REVIEW-218](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-218.md): Escape or a press outside closes a comment editor and asks before dropping a draft
  - [SwRS-MDOKFSTUDIO-REVIEW-223](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-223.md): Saving one comment restyles few elements of a large document
  - [SwRS-MDOKFSTUDIO-REVIEW-224](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-224.md): A posted thread list changes only the elements of the threads that differ
  - [SwRS-MDOKFSTUDIO-REVIEW-225](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-225.md): Review threads in a Markdown source are read from markers and a thread block
  - [SwRS-MDOKFSTUDIO-REVIEW-226](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-226.md): A new thread is written around its passage without changing the rendered page
  - [SwRS-MDOKFSTUDIO-REVIEW-228](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-228.md): A comment action edits the open document as one undo step and writes no file
  - [SwRS-MDOKFSTUDIO-REVIEW-229](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-229.md): A thread of a comments file moves into the document on its first reply or state change
  - [SwRS-MDOKFSTUDIO-REVIEW-230](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-230.md): With review comments turned off no review comment is created or changed
  - [SwRS-MDOKFSTUDIO-REVIEW-231](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-231.md): Selection and comment creation on a large document stay under their maximums
  - [SwRS-MDOKFSTUDIO-REVIEW-237](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-237.md): A thread block targets a passage of a code block with a target element
  - [SwRS-MDOKFSTUDIO-REVIEW-238](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-238.md): A code target is found again at its stored start, else at the nearest occurrence
  - [SwRS-MDOKFSTUDIO-REVIEW-239](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-239.md): The passage of a code target is highlighted and opens its thread
  - [SwRS-MDOKFSTUDIO-REVIEW-240](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-240.md): A thread whose code target is not found badges its code block and says so
  - [SwRS-MDOKFSTUDIO-REVIEW-241](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-241.md): Grips at both ends of a code target's highlight drag its ends
  - [SwRS-MDOKFSTUDIO-REVIEW-242](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-242.md): Set target gives a thread the selected code passage
  - [SwRS-MDOKFSTUDIO-REVIEW-243](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-243.md): A retarget message is validated and handled whatever revision it names
  - [SwRS-MDOKFSTUDIO-REVIEW-244](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-244.md): The host writes a new code target into the thread block alone
  - [SwRS-MDOKFSTUDIO-REVIEW-245](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-245.md): A thread block names the frames of a picture in a target element
  - [SwRS-MDOKFSTUDIO-REVIEW-246](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-246.md): Images and inline SVG pictures take frames, diagrams and broken pictures do not
  - [SwRS-MDOKFSTUDIO-REVIEW-247](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-247.md): Frames are stored in the pixels of the picture itself
  - [SwRS-MDOKFSTUDIO-REVIEW-248](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-248.md): A picture target is found by its rank and its address between the markers
  - [SwRS-MDOKFSTUDIO-REVIEW-249](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-249.md): A drag on a picture draws frames and saves a comment on them
  - [SwRS-MDOKFSTUDIO-REVIEW-250](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-250.md): The frames of a thread are drawn over its picture
  - [SwRS-MDOKFSTUDIO-REVIEW-251](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-251.md): A framed picture that is no longer there is told, not lost
  - [SwRS-MDOKFSTUDIO-REVIEW-252](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-252.md): Change the frames of an image comment
  - [SwRS-MDOKFSTUDIO-REVIEW-253](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-253.md): Remove a frame of an image comment
  - [SwRS-MDOKFSTUDIO-REVIEW-254](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-254.md): Draw frames on an existing thread
  - [SwRS-MDOKFSTUDIO-REVIEW-255](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-255.md): Write the new image target of a thread
  - [SwRS-MDOKFSTUDIO-REVIEW-257](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-257.md): A comment action whose change is thread-only updates the shown page without a render
<!-- okf:links:end -->
