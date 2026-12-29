---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-014
uuid: fb3f5753-b060-495e-aaaa-a1285de7e958
title: "A writer picks labels, documents, citations and code languages"
description: "When a writer inserts a reference, a document link, a citation or a
  code block, Markdown OKF Studio SHALL offer the labels, documents, bibliography
  keys or highlightable languages to choose from, write the matching role or fence,
  and answer each request for a list within a bounded time with the result or a reason
  the writer can read."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Refer to a label of the document
- id: S2
  title: Fence code in a language
user_need: "A writer needs to link to a label, a document or a bibliography entry
  by choosing it, to choose a code language from a list, and never to wait on an editor
  that is stuck, so that a code block is highlighted without trial and error and a
  refusal or silent failure is explained and can be retried."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-011
- SwRS-MDOKFSTUDIO-EDIT-083
- SwRS-MDOKFSTUDIO-EDIT-100
- SwRS-MDOKFSTUDIO-EDIT-101
- SwRS-MDOKFSTUDIO-EDIT-102
- SwRS-MDOKFSTUDIO-EDIT-103
- SwRS-MDOKFSTUDIO-EDIT-107
- SwRS-MDOKFSTUDIO-EDIT-108
- SwRS-MDOKFSTUDIO-TRUST-003
- SwRS-MDOKFSTUDIO-TRUST-016
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing-palette.test.ts
accepted_in_files:
- test/integration/acceptance/palette-slash.acceptance.ts
---

## A writer picks labels, documents, citations and code languages

### Normative behavior

When a writer inserts a reference, a document link, a citation or a code block, Markdown OKF Studio
SHALL offer the labels, documents, bibliography keys or highlightable languages to choose from,
write the matching role or fence, and answer each request for a list within a bounded time with the
result or a reason the writer can read.

### Preserved stakeholder intent

Writers expect lists to come from the workspace, and a failure to be explained rather than silent.

A writer needs to link to a label, a document or a bibliography entry by choosing it, to choose a
code language from a list, and never to wait on an editor that is stuck, so that a code block is
highlighted without trial and error and a refusal or silent failure is explained and can be retried.

### Rationale and constraints

- The scan of the bibliography files is bounded so that it never blocks a large repository.
- A preview that is not trusted does not read the workspace for citations or documents; it refuses what reads or writes files, and reading the labels of the open document stays allowed.
- A request answered after the editor closed is ignored.
- The language list includes the short names (aliases) of the languages; plain text is always offered first.
- The host offers the labels of the open document, a file picker for documents, the keys of the bibliography files of the workspace and exactly the languages the preview can highlight.
- Every request for a list, a file or a conversion is answered within a bounded time, with the result or a reason the writer can read.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Page as Preview page
    participant Host as Host
    participant Field as Text box
    Writer->>Page: press the Reference button
    Page-->>Writer: the list shows Loading
    Page->>Host: ask for the targets
    Host->>Host: list the labelled targets, or scan at most 20 bibliography files of at most 2 MiB each
    alt the list has entries
        Host-->>Page: the entries, possibly cut, with a note
        Page-->>Writer: the list of targets
        Writer->>Page: pick one
        Page->>Field: write the reference or the citation
    else the list is empty or the host fails
        Host-->>Page: an empty list or an error
        Page-->>Writer: a message and no edit
    end
```

The list is bounded and says when it was cut.

### Main paths

#### Path S1: Refer to a label of the document

1. The palette is shown above the text box
   - SwRS-MDOKFSTUDIO-EDIT-100: the writer presses Reference and a popover opens with a filter field, showing Loading... until the host answers
2. The host is asked for the labels
   - SwRS-MDOKFSTUDIO-EDIT-107: the host lists the (name)= lines of the document that lie outside code fences
   - Option SwRS-MDOKFSTUDIO-EDIT-107 (refusal): lines inside fences and bad names are not listed
3. The labels are listed
   - SwRS-MDOKFSTUDIO-EDIT-101: the writer chooses a label and {ref} with the label in backticks is written in place of the selection
   - Option SwRS-MDOKFSTUDIO-EDIT-100 (boundary): the list is empty, the host fails, or the list is cut
4. A ref role is in the text

#### Path S2: Fence code in a language

1. The palette is shown above the text box
   - SwRS-MDOKFSTUDIO-EDIT-083: the writer presses Code block and a menu lists text, then each language the preview highlights, once and sorted
2. The language menu is open
   - SwRS-MDOKFSTUDIO-EDIT-083: the writer chooses a language and the touched lines are wrapped in a fence of that language
   - Option SwRS-MDOKFSTUDIO-EDIT-083 (refusal): no language or an invalid language name
3. The lines are wrapped in a fenced code block

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-011](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-011.md): Done, Cmd/Ctrl+Enter or leaving the text box commits the edit
  - [SwRS-MDOKFSTUDIO-EDIT-083](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-083.md): The Code block list wraps lines in a fence of a highlighted language
  - [SwRS-MDOKFSTUDIO-EDIT-100](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-100.md): The Reference and Citation buttons open a filterable list
  - [SwRS-MDOKFSTUDIO-EDIT-101](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-101.md): A chosen label is written as a MyST reference
  - [SwRS-MDOKFSTUDIO-EDIT-102](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-102.md): The Document link button writes a link to a picked Markdown file
  - [SwRS-MDOKFSTUDIO-EDIT-103](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-103.md): A chosen bibliography key is written as a citation
  - [SwRS-MDOKFSTUDIO-EDIT-107](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-107.md): The host lists the label targets of the document
  - [SwRS-MDOKFSTUDIO-EDIT-108](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-108.md): The host lists citation keys from nearby bibliography files
  - [SwRS-MDOKFSTUDIO-TRUST-003](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles page messages the same whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-016](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-016.md): Every page request is answered once or ends with a readable error
<!-- okf:links:end -->
