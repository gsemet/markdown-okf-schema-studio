---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-054
uuid: 6dd60298-e3f3-4d78-9c84-739d062fd800
title: The page holds the source text of the render it shows
description: When the page reports ready for the current render, Markdown OKF
  Studio SHALL give the page the full source text of that render's document, and
  drop it when a content patch or a reload replaces the render.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-010
scenarios:
- id: S1
  title: The source text is posted when the page is ready
- id: S2
  title: A patch drops the source text
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/protocol/hostToPage.ts
- src/session/features/viewState.ts
tested_in_files:
- test/core/protocol/hostToPage.test.ts
- test/page/runtimeRawCopy.test.ts
- test/session/previewSourceText.test.ts
default_owner_email: gaetan@xeberon.net
---

## The page holds the source text of the render it shows

### Normative behavior

When the page reports ready for the current render, Markdown OKF Studio SHALL give the page the full
source text of that render's document, and drop it when a content patch or a reload replaces the
render.

### Scenario S1 (nominal): The source text is posted when the page is ready

- GIVEN a render is shown and the page reports ready
- WHEN the host receives that ready
- THEN the host posts previewSourceText with the whole document text and the render's identity

### Scenario S2 (boundary): A patch drops the source text

- GIVEN a content patch or another render replaces the shown one
- WHEN the page receives no new previewSourceText yet
- THEN the page holds no usable source text and a copy holds the shown text, not the Markdown

### Verification notes

- Method: unit tests of the protocol (test/core/protocol/hostToPage.test.ts), the session (test/session/previewSourceText.test.ts: a page ready for the current render gets the text addressed to it, one ready for another render gets nothing) and the page (test/page/runtimeRawCopy.test.ts: a copy before the text arrives holds the shown text, the text of another render is not kept, a content patch drops it).
- Detail: the host posts previewSourceText with the full text and the identity of the render; the page uses the text only while its shown render has that identity.
- Criteria: the text is posted once per ready and is dropped on a patch

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
