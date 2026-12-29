---
type: StRS
id: StRS-MDOKFSTUDIO-REVIEW-002
uuid: 347cc625-ce06-44bf-a651-807bf80c9a9e
title: A reviewer comments, replies, resolves and deletes, losing no comment
description: When a reviewer saves a comment on text, image frames or a diagram
  element, or replies to, resolves, reopens, deletes or retargets a thread,
  Markdown OKF Studio SHALL write that change into the open document as one undo
  step, keep every change made in quick succession, and keep the typed text and
  tell why when a change cannot be saved.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-29T13:38:38+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-29T13:38:38+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Add a comment on selected text
- id: S2
  title: Reply to a thread and resolve it
user_need: A reviewer needs to attach a comment to the exact words being
  discussed, to answer a discussion and close it or remove it from the thread
  itself, to see their name on their comments without extra work, and never to
  lose a long comment because the file could not be written or because another
  one was saved at the same moment, so that a review conversation never costs a
  comment.
derived_by:
- SwRS-MDOKFSTUDIO-REVIEW-001
- SwRS-MDOKFSTUDIO-REVIEW-002
- SwRS-MDOKFSTUDIO-REVIEW-004
- SwRS-MDOKFSTUDIO-REVIEW-008
- SwRS-MDOKFSTUDIO-REVIEW-010
- SwRS-MDOKFSTUDIO-REVIEW-012
- SwRS-MDOKFSTUDIO-REVIEW-013
- SwRS-MDOKFSTUDIO-REVIEW-014
- SwRS-MDOKFSTUDIO-REVIEW-015
- SwRS-MDOKFSTUDIO-REVIEW-016
- SwRS-MDOKFSTUDIO-REVIEW-017
- SwRS-MDOKFSTUDIO-REVIEW-018
- SwRS-MDOKFSTUDIO-REVIEW-022
- SwRS-MDOKFSTUDIO-REVIEW-026
- SwRS-MDOKFSTUDIO-REVIEW-031
- SwRS-MDOKFSTUDIO-REVIEW-037
- SwRS-MDOKFSTUDIO-REVIEW-038
- SwRS-MDOKFSTUDIO-REVIEW-043
- SwRS-MDOKFSTUDIO-REVIEW-044
- SwRS-MDOKFSTUDIO-REVIEW-045
- SwRS-MDOKFSTUDIO-REVIEW-046
- SwRS-MDOKFSTUDIO-REVIEW-048
- SwRS-MDOKFSTUDIO-REVIEW-049
- SwRS-MDOKFSTUDIO-REVIEW-050
- SwRS-MDOKFSTUDIO-REVIEW-051
- SwRS-MDOKFSTUDIO-REVIEW-057
- SwRS-MDOKFSTUDIO-REVIEW-058
- SwRS-MDOKFSTUDIO-REVIEW-059
- SwRS-MDOKFSTUDIO-REVIEW-060
- SwRS-MDOKFSTUDIO-REVIEW-061
- SwRS-MDOKFSTUDIO-REVIEW-062
- SwRS-MDOKFSTUDIO-REVIEW-063
- SwRS-MDOKFSTUDIO-REVIEW-064
- SwRS-MDOKFSTUDIO-REVIEW-065
- SwRS-MDOKFSTUDIO-REVIEW-066
- SwRS-MDOKFSTUDIO-REVIEW-067
- SwRS-MDOKFSTUDIO-REVIEW-068
- SwRS-MDOKFSTUDIO-REVIEW-069
- SwRS-MDOKFSTUDIO-REVIEW-070
- SwRS-MDOKFSTUDIO-REVIEW-071
- SwRS-MDOKFSTUDIO-REVIEW-072
- SwRS-MDOKFSTUDIO-REVIEW-073
- SwRS-MDOKFSTUDIO-REVIEW-074
- SwRS-MDOKFSTUDIO-REVIEW-075
- SwRS-MDOKFSTUDIO-REVIEW-076
- SwRS-MDOKFSTUDIO-REVIEW-079
- SwRS-MDOKFSTUDIO-REVIEW-082
- SwRS-MDOKFSTUDIO-REVIEW-083
- SwRS-MDOKFSTUDIO-REVIEW-084
- SwRS-MDOKFSTUDIO-REVIEW-085
- SwRS-MDOKFSTUDIO-REVIEW-087
- SwRS-MDOKFSTUDIO-REVIEW-088
- SwRS-MDOKFSTUDIO-REVIEW-089
- SwRS-MDOKFSTUDIO-REVIEW-090
- SwRS-MDOKFSTUDIO-REVIEW-091
- SwRS-MDOKFSTUDIO-REVIEW-092
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/review.test.ts
accepted_in_files:
- test/integration/realWindowGaps.ts
---

## A reviewer comments, replies, resolves and deletes, losing no comment

### Normative behavior

When a reviewer saves a comment on text, image frames or a diagram element, or replies to,
resolves, reopens, deletes or retargets a thread, Markdown OKF Studio SHALL write that change into
the open document as one undo step, keep every change made in quick succession, and keep the typed
text and tell why when a change cannot be saved.

### Preserved stakeholder intent

A reviewer needs to attach a comment to the exact words being discussed, to answer a discussion and
close it or remove it from the thread itself, to see their name on their comments without extra
work, and never to lose a long comment because the file could not be written or because another one
was saved at the same moment, so that a review conversation never costs a comment.

### Rationale and constraints

- The Studio never saves the document for a comment action and never creates a comments file.
- A thread of a comments file moves into the document on its first reply, resolve or reopen; a delete removes it from the comments file only.
- Selections in diagrams, math, the properties table and open editors offer no comment; picking a box, an arrow or a group of a Mermaid or PlantUML box-and-arrow diagram comments on that element, and a selection inside one code block comments on that exact passage, the source left unchanged in both cases.
- A comment on an image can point at one or several frames of it, the image left unchanged.
- A thread of a comments file takes no target.
- Deleting asks for confirmation inside the thread.
- Deleting the last thread of a comments file keeps the file with an empty list.
- Reasons a change cannot be saved include a damaged comments file, a comments file with unsaved changes in an editor and a document that is not saved yet.
- A change is also refused while a Markdown edit is open and for a file that is read-only in VS Code. When the document changed meanwhile, the change is kept if its passage or thread is still found without doubt; otherwise it is refused, and the reviewer can select a passage again with the typed text. Moving the target of a comment, and a reply in a thread written as chips, are still refused when the document changed meanwhile.
- When the editor gives no answer in time, the text is kept and the reviewer can try again.
- Every change of the comments file reads the latest file first, so a change made by another tool in between is kept too.
- The author is the name the reviewer configured in a setting or, without one, the name known to Git or to the operating system; when no name can be found at all, the comment is stored as Anonymous.
- A comment action is written into the open document as hidden markers and a hidden thread block, in one undo step, under the name of its author, and left for the reviewer or autosave to save.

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
   - SwRS-MDOKFSTUDIO-REVIEW-012: a Comment button appears near the selection
   - Option SwRS-MDOKFSTUDIO-REVIEW-012 (refusal): no button for a collapsed selection
   - Option SwRS-MDOKFSTUDIO-REVIEW-069 (nominal): the reader draws frames on an image, and the comment box opens
   - Option SwRS-MDOKFSTUDIO-REVIEW-091 (nominal): the reader clicks a box, an arrow or a group of a Mermaid or PlantUML box-and-arrow diagram, and a Comment button appears beside it
2. The Comment button is shown
   - SwRS-MDOKFSTUDIO-REVIEW-037: the comment box opens next to its text, inside the window
3. The comment box is open
   - SwRS-MDOKFSTUDIO-REVIEW-013: the reader presses Save or Cmd/Ctrl+Enter and the typed text is sent to the host
   - Option SwRS-MDOKFSTUDIO-REVIEW-013 (refusal): empty or blank text is not sent
   - Option SwRS-MDOKFSTUDIO-REVIEW-013 (nominal): Escape or Cancel closes the box
4. The comment is sent
   - SwRS-MDOKFSTUDIO-REVIEW-014: the comment carries the selected passage as the page reads it
5. The host has the comment and its passage
   - SwRS-MDOKFSTUDIO-REVIEW-015: the host writes the comment into the document
   - Option SwRS-MDOKFSTUDIO-REVIEW-046 (nominal): the markers are placed so that the rendered page keeps its look
   - Option SwRS-MDOKFSTUDIO-REVIEW-048 (refusal): an action that cannot be applied is refused with its reason and changes nothing
   - Option SwRS-MDOKFSTUDIO-REVIEW-016 (nominal): the author is the comments.authorName setting, else the Git user name
6. The comment is in the document

#### Path S2: Reply to a thread and resolve it

1. The thread popover is open
   - SwRS-MDOKFSTUDIO-REVIEW-013: the reader sends a reply and the thread id and the trimmed text go to the host
   - Option SwRS-MDOKFSTUDIO-REVIEW-061 (nominal): the reader drags an end of the highlight of a code target
   - Option SwRS-MDOKFSTUDIO-REVIEW-062 (nominal): the reader selects a passage of the code and presses Set target
   - Option SwRS-MDOKFSTUDIO-REVIEW-064 (nominal): the host writes the new target into that thread block only
   - Option SwRS-MDOKFSTUDIO-REVIEW-064 (refusal): a target that cannot be written is refused with its reason and changes nothing
2. The reply is sent to the host
   - SwRS-MDOKFSTUDIO-REVIEW-048: the host writes the reply into the thread block of that thread only
   - Option SwRS-MDOKFSTUDIO-REVIEW-049 (nominal): a thread of a comments file moves into the document with the reply
   - Option SwRS-MDOKFSTUDIO-REVIEW-017 (refusal): a malformed message changes nothing
3. The thread holds the reply
   - SwRS-MDOKFSTUDIO-REVIEW-018: the reader presses Resolve and the host sets the flag
   - Option SwRS-MDOKFSTUDIO-REVIEW-018 (nominal): Delete asks inside the popover
   - Option SwRS-MDOKFSTUDIO-REVIEW-018 (refusal): a refused or unanswered resolve or delete
4. The thread is resolved

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-REVIEW-001](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-001.md): The comments file next to a document holds its threads as data
  - [SwRS-MDOKFSTUDIO-REVIEW-002](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-002.md): Comment thread text stays readable on every theme
  - [SwRS-MDOKFSTUDIO-REVIEW-004](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-004.md): A comments file with any problem or over its limits is ignored once
  - [SwRS-MDOKFSTUDIO-REVIEW-008](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-008.md): The host posts the review threads of the document and of its file
  - [SwRS-MDOKFSTUDIO-REVIEW-010](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-010.md): A highlight, badge or orphan entry opens the thread popover
  - [SwRS-MDOKFSTUDIO-REVIEW-012](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-012.md): Selected body text offers a Comment button and a keyboard shortcut
  - [SwRS-MDOKFSTUDIO-REVIEW-013](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-013.md): A comment editor sends its text on Save and keeps it until accepted
  - [SwRS-MDOKFSTUDIO-REVIEW-014](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-014.md): A new comment carries the selected passage as the page reads it
  - [SwRS-MDOKFSTUDIO-REVIEW-015](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-015.md): The host writes a new comment into the document
  - [SwRS-MDOKFSTUDIO-REVIEW-016](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-016.md): A comment carries the configured, Git or system author name
  - [SwRS-MDOKFSTUDIO-REVIEW-017](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-017.md): A reply, resolve or delete of a comments-file thread changes it only
  - [SwRS-MDOKFSTUDIO-REVIEW-018](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-018.md): Resolve, Reopen and a confirmed Delete wait for the host
  - [SwRS-MDOKFSTUDIO-REVIEW-022](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-022.md): A comments file is never written when the document is saved
  - [SwRS-MDOKFSTUDIO-REVIEW-026](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-026.md): A click or Enter on a chip toggles its comment box
  - [SwRS-MDOKFSTUDIO-REVIEW-031](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-031.md): The host appends a valid reply inside the thread comment
  - [SwRS-MDOKFSTUDIO-REVIEW-037](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-037.md): The comment editors stay inside the window and follow their text
  - [SwRS-MDOKFSTUDIO-REVIEW-038](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-038.md): Escape or a press outside closes an editor and guards a draft
  - [SwRS-MDOKFSTUDIO-REVIEW-043](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-043.md): Saving one comment restyles few elements of a large document
  - [SwRS-MDOKFSTUDIO-REVIEW-044](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-044.md): A posted thread list changes only the elements that differ
  - [SwRS-MDOKFSTUDIO-REVIEW-045](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-045.md): Review threads of a Markdown source are markers and a thread block
  - [SwRS-MDOKFSTUDIO-REVIEW-046](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-046.md): A new thread is written around its passage without changing the page
  - [SwRS-MDOKFSTUDIO-REVIEW-048](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-048.md): A comment action edits the open document as one undo step
  - [SwRS-MDOKFSTUDIO-REVIEW-049](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-049.md): A comments-file thread moves into the document on its first action
  - [SwRS-MDOKFSTUDIO-REVIEW-050](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-050.md): With review comments off, no review comment is created or changed
  - [SwRS-MDOKFSTUDIO-REVIEW-051](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-051.md): Selection and comment creation on a large document stay in budget
  - [SwRS-MDOKFSTUDIO-REVIEW-057](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-057.md): A thread block targets a passage of a code block
  - [SwRS-MDOKFSTUDIO-REVIEW-058](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-058.md): A code target is found at its stored start, else at the nearest copy
  - [SwRS-MDOKFSTUDIO-REVIEW-059](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-059.md): The passage of a code target is highlighted and opens its thread
  - [SwRS-MDOKFSTUDIO-REVIEW-060](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-060.md): A thread whose code target is not found badges its code block
  - [SwRS-MDOKFSTUDIO-REVIEW-061](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-061.md): Grips at both ends of a code target's highlight drag its ends
  - [SwRS-MDOKFSTUDIO-REVIEW-062](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-062.md): Set target gives a thread the selected code passage
  - [SwRS-MDOKFSTUDIO-REVIEW-063](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-063.md): A retarget message is validated and handled whatever revision it names
  - [SwRS-MDOKFSTUDIO-REVIEW-064](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-064.md): The host writes a new code target into the thread block alone
  - [SwRS-MDOKFSTUDIO-REVIEW-065](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-065.md): A thread block names the frames of a picture in a target element
  - [SwRS-MDOKFSTUDIO-REVIEW-066](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-066.md): Images and inline SVG take frames, diagrams and broken ones do not
  - [SwRS-MDOKFSTUDIO-REVIEW-067](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-067.md): Frames are stored in the pixels of the picture itself
  - [SwRS-MDOKFSTUDIO-REVIEW-068](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-068.md): A picture target is found by its rank and address between the markers
  - [SwRS-MDOKFSTUDIO-REVIEW-069](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-069.md): A drag on a picture draws frames and saves a comment on them
  - [SwRS-MDOKFSTUDIO-REVIEW-070](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-070.md): The frames of a thread are drawn over its picture
  - [SwRS-MDOKFSTUDIO-REVIEW-071](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-071.md): A framed picture that is no longer there is told, not lost
  - [SwRS-MDOKFSTUDIO-REVIEW-072](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-072.md): A reviewer changes the frames of an image comment
  - [SwRS-MDOKFSTUDIO-REVIEW-073](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-073.md): A reviewer removes a frame of an image comment
  - [SwRS-MDOKFSTUDIO-REVIEW-074](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-074.md): A reviewer draws frames on an existing thread
  - [SwRS-MDOKFSTUDIO-REVIEW-075](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-075.md): The host writes the new image target of a thread alone
  - [SwRS-MDOKFSTUDIO-REVIEW-076](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-076.md): A thread-only comment action updates the shown page without a render
  - [SwRS-MDOKFSTUDIO-REVIEW-079](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-079.md): Changes of one comments file run in turn and are written in one step
  - [SwRS-MDOKFSTUDIO-REVIEW-082](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-082.md): Grips at both ends of a text comment's highlight drag its edges
  - [SwRS-MDOKFSTUDIO-REVIEW-083](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-083.md): The host moves the two markers of a text thread to the dragged passage
  - [SwRS-MDOKFSTUDIO-REVIEW-084](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-084.md): A new comment follows its passage when the document changes
  - [SwRS-MDOKFSTUDIO-REVIEW-085](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-085.md): A typed comment or reply is kept until it is saved or discarded
  - [SwRS-MDOKFSTUDIO-REVIEW-087](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-087.md): A thread can name an element of a diagram
  - [SwRS-MDOKFSTUDIO-REVIEW-088](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-088.md): A commented element of a diagram is found again
  - [SwRS-MDOKFSTUDIO-REVIEW-089](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-089.md): A commented element of a diagram is highlighted and opens its thread
  - [SwRS-MDOKFSTUDIO-REVIEW-090](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-090.md): A commented element that is not there is told, not lost
  - [SwRS-MDOKFSTUDIO-REVIEW-091](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-091.md): A reader picks an element of a diagram and comments it
  - [SwRS-MDOKFSTUDIO-REVIEW-092](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-092.md): Set target gives a thread the picked element of a diagram
<!-- okf:links:end -->
