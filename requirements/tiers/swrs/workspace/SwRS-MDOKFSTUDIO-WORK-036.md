---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-036
uuid: e82cc284-f3a8-4d13-9f90-3b69d3cded03
title: "A requested line reaches the page once and beats the restored place"
description: "When a session holds a requested line, Markdown OKF Studio SHALL post
  it once to a visible page that shows the document, as soon as the page is ready,
  and let it win over the reading place the page restored for its document."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-009
scenarios:
- id: S1
  title: Nominal case
- id: S2
  title: Boundary cases
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/navigation/pendingLine.ts
- src/core/protocol/hostToPage.ts
- src/session/features/scrollSync.ts
tested_in_files:
- test/core/protocol/hostToPage.test.ts
- test/session/toolbarReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## A requested line reaches the page once and beats the restored place

### Normative behavior

When a session holds a requested line, Markdown OKF Studio SHALL post it once to a visible page that
shows the document, as soon as the page is ready, and let it win over the reading place the page
restored for its document.

### Scenario S1 (nominal): Nominal case

- GIVEN a side preview that follows the editor or a Studio tab, asked to mark line 42 of its document while its page is not ready
- WHEN the page reports ready
- THEN previewRevealLine with line 42 is posted once and becomes the anchor of the next render, so the line wins over the restored reading place

### Scenario S2 (boundary): Boundary cases

| Input | Outcome |
| --- | --- |
| the page is already ready | the line is posted at once |
| a line below 1, not an integer or not a number | the message is refused by the router and nothing moves |
| a pending line older than 5 seconds | it is dropped |
| a pending line taken | it is taken once |
| the page shows another document than the line's | the line waits for the page of its document, or is dropped by a switch to a third one |
| the page is hidden | the line waits for the page to report ready again |
| the if-off-screen mode | the line takes no anchor |

### Verification notes

- Method: test/host/studioLine.test.ts (a Studio tab takes a pending line when it opens and a live one is handed it), test/core/protocol/hostToPage.test.ts, test/page/pageMessages.test.ts and test/session/toolbarReq.requirements.test.ts ("a requested line waits for the page to be ready, is posted once and becomes the anchor", "a requested line is posted at once when the page is already ready").
- Criteria: each outcome of the tables above holds.
- Statement details moved here (scenario S2): the session posts the previewRevealLine message; the requested line belongs to a document and an age, and is posted only within 5 seconds; the line takes the anchor except in the if-off-screen mode, where the editor leads.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-009](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-009.md): A reader sees a jump marked and opens Studio at a line or the raw text
<!-- okf:links:end -->
