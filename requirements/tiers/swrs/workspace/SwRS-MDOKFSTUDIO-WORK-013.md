---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-013
uuid: 40e3fb26-3aba-495b-a13a-d97a56b0796c
title: "The status region is a polite live region of plain text"
description: "When a status is written, Markdown OKF Studio SHALL write it as a polite
  live region that holds the label, the message and the diagnostics as plain text
  and never as markup."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-003
- StRS-MDOKFSTUDIO-WORK-004
depends_on: []
scenarios:
- id: S1
  title: Status with diagnostics
- id: S2
  title: Pending notice
- id: S3
  title: Markup in a message
- id: S4
  title: Quote in a code
- id: S5
  title: Status page
- id: S6
  title: Patch rebuilds the status region
- id: S7
  title: A dollar sign in a diagnostic stays text
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/previewStatus.ts
- src/page/features/statusRegion.ts
- src/session/webview.ts
tested_in_files:
- test/core/preview/previewStatus.test.ts
- test/integration/stockCoexistence.test.ts
- test/page/lifeReq.requirements.test.ts
- test/page/runtimeContentPatch.test.ts
default_owner_email: gaetan@xeberon.net
---

## The status region is a polite live region of plain text

### Normative behavior

When a status is written, Markdown OKF Studio SHALL write it as a polite live region that holds the
label, the message and the diagnostics as plain text and never as markup.

### Scenario S1 (nominal): Status with diagnostics

- GIVEN a stale render with two diagnostics
- WHEN the status region is written
- THEN the aside holds a strong label, a message span and a list with one item per diagnostic carrying its severity, and a code attribute when the diagnostic has a code

### Scenario S2 (nominal): Pending notice

- GIVEN a pending notice shown over a ready page
- WHEN the notice is written
- THEN it is also an aside with role status and aria-live polite, so assistive technology announces it politely

### Scenario S3 (refusal): Markup in a message

- GIVEN an error message that contains an img element with an onerror attribute
- WHEN it is shown in the status region
- THEN the characters appear as text and no element is created

### Scenario S4 (boundary): Quote in a code

- GIVEN a diagnostic code that contains a double quote
- WHEN the attribute is written
- THEN the quote is escaped in the attribute value

### Scenario S5 (nominal): Status page

| Input | Outcome |
| --- | --- |
| a preview with no render yet, its page is built | the body carries data-sphinx-preview-status-page, the status markup follows and the style reads the neutral editor tokens (the nonce is SwRS-MDOKFSTUDIO-TRUST-006) |
| a preview whose first render failed, its page is built | the same structure shows Preview unavailable |

### Scenario S6 (nominal): Patch rebuilds the status region

| Input | Outcome |
| --- | --- |
| a page with a Preview ready region and a patch carrying Preview is stale with two lines | the region shows the new label and two list items |
| a page that was loaded without a status region and a patch arrives | the new region becomes the first child of the body |
| a patch whose status lines carry codes | each line keeps its code attribute |
| a patch whose status line carries a code that is not a string | the patch is refused and the page content stays as it was |

### Scenario S7 (boundary): A dollar sign in a diagnostic stays text

- GIVEN a page with a status, and a diagnostic whose text holds `$'`, `` $` `` or `$&`
- WHEN the status is set on the page
- THEN the page grows by the status markup only, once, at the start of the body, with the characters as text, and the scripts of the page are not copied

### Verification notes

- Method: test/integration/stockCoexistence.test.ts builds pending and error status pages and asserts the strong label followed by the message span, the body marker, the neutral editor tokens and the nonce in style-src.
- Method: test/page/runtimeContentPatch.test.ts "T34: the patch rebuilds the status region from plain text" (status with diagnostics, markup in a message, region replaced), "T34: a page loaded without a status region gets one as the first child of the body" and "CR 050: a patch keeps the code of each status line and refuses a malformed one" (code attribute); the host markup escaping (escapeHtml in statusMarkup, the quote in a code) has no direct test.
- Method: test/page/pageMessages.test.ts (host message previewPendingOverlay: pending notice).
- Method: test/core/preview/previewStatus.test.ts (a dollar sign in a diagnostic: the length of the page, the place of the markup, one copy of the scripts; a second status replaces the first).
- Criteria: the aside has the two ARIA attributes and the three kinds of child; no element is created from message text; the page html matches the body marker, the token definitions and the nonce; document.body.firstChild is the new aside.
- Statement details (scenarios S1, S5): the region is an aside with role status and aria-live polite; the label is bold, the message is in its own element and the diagnostics are a list.

### Related requirements

- SwRS-MDOKFSTUDIO-TRUST-006: the nonce of the status page.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-003](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-003.md): A writer sees the preview update in place as the text changes
  - [StRS-MDOKFSTUDIO-WORK-004](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-004.md): A reader knows the render state and why a preview has no source
<!-- okf:links:end -->
