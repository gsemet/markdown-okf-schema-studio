---
type: StRS
id: StRS-MDOKFSTUDIO-REVIEW-006
uuid: 2ee9ae44-902d-43ee-9a80-996823108b14
title: A writer sees which blocks changed since the last commit
description: When a file tracked by Git differs from its last commit, Markdown
  OKF Studio SHALL mark each changed block of the preview with a green bar, and
  stop showing the bars when the writer hides the changes.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: See what changed since the last commit
user_need: A writer needs to see at a glance what changed since the last commit,
  unsaved edits included, and to read the document without the bars when they
  are not needed, so that a change can be reviewed block by block.
derived_by:
- SwRS-MDOKFSTUDIO-REVIEW-033
- SwRS-MDOKFSTUDIO-REVIEW-034
- SwRS-MDOKFSTUDIO-REVIEW-035
- SwRS-MDOKFSTUDIO-REVIEW-036
- SwRS-MDOKFSTUDIO-REVIEW-040
- SwRS-MDOKFSTUDIO-REVIEW-041
- SwRS-MDOKFSTUDIO-REVIEW-042
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/review.test.ts
accepted_in_files:
- test/integration/realWindowGaps.ts
---

## A writer sees which blocks changed since the last commit

### Normative behavior

When a file tracked by Git differs from its last commit, Markdown OKF Studio SHALL mark each changed
block of the preview with a green bar, and stop showing the bars when the writer hides the changes.

### Preserved stakeholder intent

A writer needs to see at a glance what changed since the last commit, unsaved edits included, and to
read the document without the bars when they are not needed, so that a change can be reviewed block
by block.

### Rationale and constraints

- Files that Git does not know, other schemes and untrusted workspaces show nothing.
- The bars never move the text.
- Hiding the changes is done with the toolbar button or the setting; the setting is the master switch and removes the toolbar button, and the button choice is kept per workspace.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Doc as VS Code document
    participant Git as Git extension
    participant Host as Host (incoming changes)
    participant Page as Preview
    Writer->>Doc: edit the document
    Host->>Git: read the file at the last commit (at most 1 MiB)
    Git-->>Host: the text at the last commit
    Host->>Host: compare the lines with the shown text
    Host->>Page: the changed line ranges
    Page->>Page: mark the innermost changed blocks with a green change bar
    Writer->>Page: press the Diff button
    Page-->>Writer: the change bars are hidden
```

### Main paths

#### Path S1: See what changed since the last commit

1. A file tracked by Git differs from its last commit
   - SwRS-MDOKFSTUDIO-REVIEW-033: the host posts the line ranges that differ from the file at HEAD
   - Option SwRS-MDOKFSTUDIO-REVIEW-033 (refusal): an untracked file gets no marks
2. The page holds the changed line ranges
   - SwRS-MDOKFSTUDIO-REVIEW-034: the innermost mapped blocks that meet a range get a thin green change bar that moves nothing
   - Option SwRS-MDOKFSTUDIO-REVIEW-034 (refusal): a malformed range is ignored
   - Option SwRS-MDOKFSTUDIO-REVIEW-036 (nominal): a changed or added front matter field gets its own change bar
3. Changed blocks carry a green bar
   - Option SwRS-MDOKFSTUDIO-REVIEW-040 (nominal): the pointer over a bar shows the changed lines of its block in a tooltip
   - Option SwRS-MDOKFSTUDIO-REVIEW-041 (nominal): removed lines with nothing in their place get a red marker between the blocks around them, with a Removed lines tooltip
   - Option SwRS-MDOKFSTUDIO-REVIEW-042 (nominal): a click on a bar or marker shows the side-by-side diff of that block only, a second click or Escape closes it
   - SwRS-MDOKFSTUDIO-REVIEW-035: the reader presses the Diff button and the bars are hidden
4. The change bars are hidden

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-REVIEW-033](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-033.md): The host posts the lines that differ from the last commit
  - [SwRS-MDOKFSTUDIO-REVIEW-034](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-034.md): Changed blocks get a thin change bar that moves nothing
  - [SwRS-MDOKFSTUDIO-REVIEW-035](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-035.md): The Diff button and its setting hide and show the change bars
  - [SwRS-MDOKFSTUDIO-REVIEW-036](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-036.md): Changed or added front matter fields get their own change bar
  - [SwRS-MDOKFSTUDIO-REVIEW-040](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-040.md): A change bar shows its changed lines in a tooltip
  - [SwRS-MDOKFSTUDIO-REVIEW-041](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-041.md): A span of removed lines gets a red marker with a tooltip
  - [SwRS-MDOKFSTUDIO-REVIEW-042](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-042.md): A click on a change bar or marker opens the diff of that block only
<!-- okf:links:end -->
