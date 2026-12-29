---
type: StRS
id: StRS-MDOKFSTUDIO-GFM-002
uuid: fa141c5f-0336-4c39-9e9e-8abc65ee3bc1
title: A reader copies the exact code of a block
description: When a reader points at or tabs to a code block in any preview,
  Markdown OKF Studio SHALL offer a one-click copy of the exact code and confirm
  the copy.
project: markdown-okf-schema-studio
scope: gfm
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Copy a code sample
user_need: A reader needs to reuse code samples without selecting text by hand,
  even in Restricted Mode, so that a sample goes from the preview to the
  clipboard in one click.
derived_by:
- SwRS-MDOKFSTUDIO-GFM-010
- SwRS-MDOKFSTUDIO-GFM-011
- SwRS-MDOKFSTUDIO-GFM-018
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/trust.test.ts
accepted_in_files:
- test/integration/acceptance/trust-security.acceptance.ts
---

## A reader copies the exact code of a block

### Normative behavior

When a reader points at or tabs to a code block in any preview, Markdown OKF Studio SHALL offer a one-click copy of the exact code and confirm the copy.

### Preserved stakeholder intent

Readers need to reuse code samples without selecting text by hand, even in Restricted Mode.

### Rationale and constraints

- Not available for blocks being edited or for diagram sources; the button is revealed by pointing or by keyboard focus on the block, and Enter or Space on it copies.

### Use case diagram

```mermaid
sequenceDiagram
    actor R as Reader
    participant P as Preview page
    participant H as Extension host
    R->>P: points at or tabs to a code block
    alt a block being edited or a diagram source
        P-->>R: no Copy code button
    else any other code block
        P-->>R: the Copy code button at its top-right corner
        R->>P: clicks Copy code, or presses Enter or Space on it
        P->>H: asks to copy the exact code of the block
        alt the host writes the clipboard
            H-->>P: copied
            P-->>R: the button reads Copied
        else the request is too large or the clipboard fails
            H-->>P: refused, with its reason
            P-->>R: the button shows the reason, never Copied
        end
    end
```

### Main paths

#### Path S1: Copy a code sample

1. A code block is in the preview
   - SwRS-MDOKFSTUDIO-GFM-010: the pointer over the block, or its keyboard focus, shows the Copy code button at its top-right corner
   - Option SwRS-MDOKFSTUDIO-GFM-010 (refusal): some blocks never get a button
2. The Copy code button is shown
   - SwRS-MDOKFSTUDIO-GFM-011: the click puts the code lines on the clipboard and the button reads Copied
   - Option SwRS-MDOKFSTUDIO-GFM-011 (refusal): the button never claims a copy that did not happen
   - Option SwRS-MDOKFSTUDIO-GFM-018 (refusal): an oversized or non-string copy request is refused
3. The code is on the clipboard and the button reads Copied

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-GFM-010](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-010.md): A Copy code button appears on a hovered or focused code block
  - [SwRS-MDOKFSTUDIO-GFM-011](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-011.md): The copy button copies the raw code and confirms it
  - [SwRS-MDOKFSTUDIO-GFM-018](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-018.md): The host refuses an invalid copy request and answers every one
<!-- okf:links:end -->
