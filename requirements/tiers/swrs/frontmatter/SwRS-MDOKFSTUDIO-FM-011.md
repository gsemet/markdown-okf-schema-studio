---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-011
uuid: 438c6922-af45-483e-927a-599d9d430b9a
title: A writer sees the table refreshed in place after an edit
description: "When the frontmatter of the shown document changes, Markdown OKF Studio
  SHALL re-analyse it shortly after the last change and replace the properties section
  on the open page without reloading it, holding the new markup back while a field
  editor is open."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FM-001
scenarios:
- id: S1
  title: Typing in the frontmatter
- id: S2
  title: Page not ready
- id: S3
  title: New table while a field editor is open
- id: S4
  title: Editor closed
- id: S5
  title: One analysis per revision
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/hostHandlers.ts
- src/session/features/frontmatter.ts
tested_in_files:
- test/integration/realInput/frontmatterFields.ts
- test/page/runtimeFrontmatterFields.test.ts
- test/session/frontmatterOnce.test.ts
- test/session/linkEnrichment.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A writer sees the table refreshed in place after an edit

### Normative behavior

When the frontmatter of the shown document changes, Markdown OKF Studio SHALL re-analyse it shortly after the last change and replace the properties section on the open page without reloading it, holding the new markup back while a field editor is open.

### Scenario S1 (nominal): Typing in the frontmatter

- GIVEN a preview open on a document and the writer changing a field value in the editor
- WHEN 300 ms pass without further edits
- THEN the properties section is replaced in place and the rest of the page, its scroll position and its open editors are untouched

### Scenario S2 (refusal): Page not ready

- GIVEN the page is not ready for the current render
- WHEN the table changes
- THEN the whole document is loaded again instead of patching

### Scenario S3 (boundary): New table while a field editor is open

- GIVEN a frontmatter field editor open on the page
- WHEN the host posts a new properties table
- THEN the page keeps the current table and remembers the markup and its sequence number

### Scenario S4 (nominal): Editor closed

- GIVEN the writer saves or cancels the editor
- WHEN the editor closes
- THEN the remembered markup replaces the table

### Scenario S5 (boundary): One analysis per revision

- GIVEN a document whose revision was just edited
- WHEN the 300 ms refresh and the render of that revision both need its frontmatter
- THEN the frontmatter is analysed once for that revision (with no link read), the other reuses the analysis, and a later edit analyses it once more

### Verification notes

- Method: test/session/frontmatterOnce.test.ts (one edit and its refresh analyse the frontmatter once: scenario S5).
- Method: test/session/linkEnrichment.test.ts (the table changes while the page is not ready) and test/integration/realInput/frontmatterFields.ts, scenarioListEditorClickAndKeys (the table follows a saved value in a real window).
- Method: test/page/runtimeFrontmatterFields.test.ts (new table while a field editor is open, editor closed).
- Criteria: Each new change restarts the 300 ms timer; unchanged markup posts nothing. Only the latest deferred markup is kept.
- Detail: the re-analysis runs 300 ms after the last change, and the held markup is applied after the editor closes.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-001](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-001.md): A writer reads document metadata as a table above the text
<!-- okf:links:end -->
