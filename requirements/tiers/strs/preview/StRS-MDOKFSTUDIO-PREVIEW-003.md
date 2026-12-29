---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-003
uuid: 056076a8-38d3-4f28-bede-66a97220d9fd
title: A reader sees what cannot be rendered and keeps a usable preview
description: When content cannot be rendered or loaded, or a render fails,
  Markdown OKF Studio SHALL show a placeholder, a warning, the last good page
  marked as outdated or an error page, and keep the previous page until a newer
  render is ready.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: A render fails after a good one
- id: S2
  title: A construct needs a full build
user_need: A writer needs to know what the preview leaves out and to keep a
  trustworthy preview while they type and when something goes wrong, so that a
  gap is never mistaken for an empty result.
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-001
- SwRS-MDOKFSTUDIO-PREVIEW-003
- SwRS-MDOKFSTUDIO-PREVIEW-005
- SwRS-MDOKFSTUDIO-PREVIEW-006
- SwRS-MDOKFSTUDIO-PREVIEW-007
- SwRS-MDOKFSTUDIO-PREVIEW-008
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/rendering-core.acceptance.ts
---

## A reader sees what cannot be rendered and keeps a usable preview

### Normative behavior

When content cannot be rendered or loaded, or a render fails, Markdown OKF Studio SHALL show a
placeholder, a warning, the last good page marked as outdated or an error page, and keep the
previous page until a newer render is ready.

### Preserved stakeholder intent

A writer needs to know what the preview leaves out and to keep a trustworthy preview while they type
and when something goes wrong, so that a gap is never mistaken for an empty result.

### Rationale and constraints

- Covers unresolved directives, citations, refused includes and missing images; the preview stays read-only about them.
- When a render fails, the last good page stays visible and is marked as outdated, or an error page shows the failure message.
- A newer edit supersedes a render in progress; the previous page stays visible until a new one is ready.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Rendering
    Rendering --> GoodPage: render succeeds
    Rendering --> ErrorPage: first render fails
    Rendering --> StalePage: a later render fails
    GoodPage --> Rendering: new edit
    StalePage --> Rendering: new edit
    ErrorPage --> Rendering: new edit
    GoodPage: Good page
    StalePage: Last good page stays, marked stale, with the reason
    ErrorPage: Error page with the failure message
```

What the writer sees after each render: the page of a good render, the error page when the first render fails, and the last good page, marked stale, with the reason, when a later render fails; the next edit renders again.

### Main paths

#### Path S1: A render fails after a good one

1. The preview shows a good render
   - SwRS-MDOKFSTUDIO-PREVIEW-008: the next render fails and the status region says that the preview is stale, with the reason, while the previous page stays
   - Option SwRS-MDOKFSTUDIO-PREVIEW-008 (refusal): the very first render fails
   - Option SwRS-MDOKFSTUDIO-PREVIEW-003 (refusal): an image whose file is missing is kept
2. The last good page stays, marked stale, with the reason

#### Path S2: A construct needs a full build

1. The preview shows a good render
   - SwRS-MDOKFSTUDIO-PREVIEW-007: an unknown directive or another construct that only a build resolves shows an inert placeholder with a warning
2. A placeholder with a warning stands in its place

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-001](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-001.md): The preview renders the unsaved buffer and keeps the newest edit
  - [SwRS-MDOKFSTUDIO-PREVIEW-003](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-003.md): Images fit the column, sit on the line and survive a missing file
  - [SwRS-MDOKFSTUDIO-PREVIEW-005](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-005.md): An include is expanded in place and mapped to its directive
  - [SwRS-MDOKFSTUDIO-PREVIEW-006](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-006.md): Includes are bounded by depth, budget, size and allowed roots
  - [SwRS-MDOKFSTUDIO-PREVIEW-007](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-007.md): Build-dependent constructs show an inert placeholder with a warning
  - [SwRS-MDOKFSTUDIO-PREVIEW-008](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-008.md): A failed render keeps the previous page and shows the reason
<!-- okf:links:end -->
