---
type: StRS
id: StRS-MDOKFSTUDIO-WORK-004
uuid: 9f060b5a-48a4-453f-8ba3-652c55267975
title: "A reader knows the render state and why a preview has no source"
description: "While a preview waits for a render, shows a failed render, recovers
  from one or has no usable source file, Markdown OKF Studio SHALL say so in the preview
  and, for a missing source, say why."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Wait for a render
- id: S2
  title: The source is gone
user_need: "A reader needs to tell whether the preview is current, rendering, stale
  after an error or recovered, and why a file has no preview, so that the reader trusts
  what the preview shows."
derived_by:
- SwRS-MDOKFSTUDIO-WORK-002
- SwRS-MDOKFSTUDIO-WORK-012
- SwRS-MDOKFSTUDIO-WORK-013
- SwRS-MDOKFSTUDIO-WORK-014
- SwRS-MDOKFSTUDIO-WORK-022
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/workspace.test.ts
accepted_in_files:
- test/integration/acceptance/lifecycle-sync.acceptance.ts
---

## A reader knows the render state and why a preview has no source

### Normative behavior

While a preview waits for a render, shows a failed render, recovers from one or has no usable source
file, Markdown OKF Studio SHALL say so in the preview and, for a missing source, say why.

### Preserved stakeholder intent

A reader needs to tell whether the preview is current, rendering, stale after an error or recovered,
and why a file has no preview, so that the reader trusts what the preview shows.

### Rationale and constraints

- A failed render keeps the last good page on screen and marks it stale.
- A slow render over a shown page announces itself in a small notice that does not move the page.
- The states are announced politely to assistive technology.
- The preview comes back by itself when the file is created again.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Ready: render done
    Ready --> PendingNotice: new edit, notice shown
    PendingNotice --> Ready: render done
    PendingNotice --> Failed: render fails, last good page kept
    Failed --> Recovered: next render succeeds
    Recovered --> Ready
    Ready --> SourceMissing: file deleted or moved
    Failed --> SourceMissing: file deleted or moved
    SourceMissing --> [*]
```

### Main paths

#### Path S1: Wait for a render

1. A new preview waits for its render
   - SwRS-MDOKFSTUDIO-WORK-012: the status reads Preview pending, with a pending notice for a slow render
   - Option SwRS-MDOKFSTUDIO-WORK-012 (refusal): a pending notice that is oversized or malformed is ignored
   - Option SwRS-MDOKFSTUDIO-WORK-012 (refusal): a failed render is labelled in the status
2. The status reads Preview ready

#### Path S2: The source is gone

1. The Markdown file of a preview is missing
   - SwRS-MDOKFSTUDIO-WORK-014: the page is replaced by the status Preview source missing with the reason of the case
   - Option SwRS-MDOKFSTUDIO-WORK-022 (refusal): a saved state that cannot be restored shows the same status with its reason
2. The status says Preview source missing
   - SwRS-MDOKFSTUDIO-WORK-014: the file is created and the source is rendered again
   - Option SwRS-MDOKFSTUDIO-WORK-014 (refusal): a created file that is not the source changes nothing
3. The preview shows the file again

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-WORK-002](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-002.md): A background failure is logged to the output channel
  - [SwRS-MDOKFSTUDIO-WORK-012](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-012.md): The status names the render state and shows pending notices
  - [SwRS-MDOKFSTUDIO-WORK-013](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-013.md): The status region is a polite live region of plain text
  - [SwRS-MDOKFSTUDIO-WORK-014](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-014.md): A preview without a source says why and recovers when it returns
  - [SwRS-MDOKFSTUDIO-WORK-022](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-022.md): A restored panel reopens its document or explains why it cannot
<!-- okf:links:end -->
