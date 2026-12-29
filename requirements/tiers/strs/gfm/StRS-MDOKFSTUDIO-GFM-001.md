---
type: StRS
id: StRS-MDOKFSTUDIO-GFM-001
uuid: 90675ebe-7c19-40bb-af92-107409d27763
title: A reader reads highlighted and diff code
description: When a writer previews a document with a fenced code block or a
  diff block, Markdown OKF Studio SHALL show the code literally, with syntax
  highlighting for a supported language and distinct treatments for added and
  deleted lines of a diff.
project: markdown-okf-schema-studio
scope: gfm
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Read highlighted code
- id: S2
  title: Review a diff
user_need: A writer needs code samples to read as they would in published
  documentation, in the language and colours of their editor, so that a reviewer
  sees at a glance what a change adds and removes.
derived_by:
- SwRS-MDOKFSTUDIO-GFM-001
- SwRS-MDOKFSTUDIO-GFM-006
- SwRS-MDOKFSTUDIO-GFM-007
- SwRS-MDOKFSTUDIO-GFM-008
- SwRS-MDOKFSTUDIO-GFM-009
- SwRS-MDOKFSTUDIO-GFM-012
- SwRS-MDOKFSTUDIO-PREVIEW-015
- SwRS-MDOKFSTUDIO-PREVIEW-077
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/gfm.test.ts
accepted_in_files:
- test/integration/acceptance/code-blocks.acceptance.ts
---

## A reader reads highlighted and diff code

### Normative behavior

When a writer previews a document with a fenced code block or a diff block, Markdown OKF Studio SHALL show the code literally, with syntax highlighting for a supported language and distinct treatments for added and deleted lines of a diff.

### Preserved stakeholder intent

Writers need code samples to read as they would in published documentation, in the language and colours of their editor. Reviewers need to see what a change adds and removes at a glance.

### Rationale and constraints

- Unsupported languages stay plain monospace text.
- Highlighting does not follow the VS Code theme: code uses the Dark+ colours in every preview theme, or the Light+ colours when the dark code background setting is off.
- A diff is a visualization only: no comparison and no per-line navigation. The literal markers stay in the text.
- Plain fences of two lines or more are numbered when the line numbers setting is on, which is the default.

### Use case diagram

```mermaid
sequenceDiagram
    actor R as Reader
    participant P as Preview page
    R->>P: opens a document with a fenced code block or a diff block
    alt a code block in a supported language
        P-->>R: the code in the Dark+ colours, or Light+ when the dark code background is off
    else an unknown or absent language
        P-->>R: the code as plain monospace text
    end
    opt two lines or more, with the line numbers setting on
        P-->>R: the lines are numbered
    end
    opt a diff or patch block
        P-->>R: added and deleted lines marked in a full-width panel, markers kept
    end
```

### Main paths

#### Path S1: Read highlighted code

1. A document holds a fenced code block
   - SwRS-MDOKFSTUDIO-GFM-007: the preview colours the keywords, strings, numbers and comments of the language named by the fence label
   - Option SwRS-MDOKFSTUDIO-GFM-007 (refusal): an unknown or absent language stays plain text
2. The code is coloured
   - SwRS-MDOKFSTUDIO-PREVIEW-015: with the line numbers setting on, a block of two lines or more is numbered
   - Option SwRS-MDOKFSTUDIO-PREVIEW-015 (boundary): a single line is never numbered
3. The lines of the code are numbered

#### Path S2: Review a diff

1. A document holds a diff block
   - SwRS-MDOKFSTUDIO-GFM-009: lines starting with + are marked as additions and lines starting with - as deletions
   - Option SwRS-MDOKFSTUDIO-GFM-009 (boundary): the first character decides the mark
2. Additions and deletions are marked in a full-width panel

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-GFM-001](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-001.md): Body text, headings, lists and block quotes are typeset readably
  - [SwRS-MDOKFSTUDIO-GFM-006](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-006.md): Inline code is a readable tinted pill in every context
  - [SwRS-MDOKFSTUDIO-GFM-007](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-007.md): Fenced code is highlighted by its language and shown literally
  - [SwRS-MDOKFSTUDIO-GFM-008](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-008.md): Code blocks use one font scale, one box and scroll long lines
  - [SwRS-MDOKFSTUDIO-GFM-009](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-009.md): Diff blocks show additions and deletions
  - [SwRS-MDOKFSTUDIO-GFM-012](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-012.md): A setting puts code blocks on a Dark+ background in any theme
  - [SwRS-MDOKFSTUDIO-PREVIEW-015](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-015.md): Code lines are numbered
  - [SwRS-MDOKFSTUDIO-PREVIEW-077](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-077.md): A setting puts code blocks on a Dark+ background in any theme
<!-- okf:links:end -->
