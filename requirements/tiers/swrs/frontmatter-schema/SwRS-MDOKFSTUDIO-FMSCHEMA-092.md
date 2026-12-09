---
type: SwRS
id: SwRS-MDOKFSTUDIO-FMSCHEMA-092
uuid: d92ad3b7-9f0c-4190-b462-6316e3e8a45d
title: The Description column and the frontmatter properties keep the reader's
  state across the documents of a panel
description: When a reader moves to another document in the same preview panel,
  or the panel loads a page again, the extension SHALL start the page with the
  latest state of the Description column and of the frontmatter properties shown
  in that panel, each carried apart and held in the panel's memory only.
project: markdown-okf-schema-studio
scope: frontmatter-schema
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FMSCHEMA-001
annotation_exemption: false
exemption_reason:
scenarios:
- id: S1
  title: The Description column holds across documents
- id: S2
  title: The frontmatter properties hold across documents
- id: S3
  title: Where the state is kept and where it is not
derived_by: []
implemented_in_files:
- src/core/protocol/bootContext.ts
- src/core/protocol/pageToHostMessages.ts
- src/page/features/pageInput.ts
- src/page/runtime.ts
- src/session/features/rendering.ts
- src/session/features/viewState.ts
tested_in_files:
- test/host/lifeReq.requirements.test.ts
- test/integration/previewEditing.test.ts
- test/page/runtimeFrontmatterFields.test.ts
- test/page/runtimeLineMarkerPlacement.test.ts
- test/page/runtimeScroll.test.ts
default_owner_email: gaetan@xeberon.net
---

## The Description column and the frontmatter properties keep the reader's state across the documents of a panel

### Normative behavior

When a reader moves to another document in the same preview panel, or the panel loads a page again, the extension SHALL start the page with the latest state of the Description column and of the frontmatter properties shown in that panel, each carried apart and held in the panel's memory only.

### Scenario S1 (nominal): The Description column holds across documents

- GIVEN a preview panel on document A with the Description column collapsed, and a document B whose stored choice is shown
- WHEN the reader moves to B, then back to A, then expands the column on A and moves to B and back
- THEN B starts collapsed, A starts collapsed although its own earlier panel state said shown, and after the expansion B and A both start shown

### Scenario S2 (nominal): The frontmatter properties hold across documents

- GIVEN a preview panel on document A with the frontmatter properties collapsed and the Description column shown
- WHEN the reader moves to B, then back to A, then expands the properties on A and moves to B and back
- THEN B and A start with the properties collapsed (aria-expanded false, labelled Expand frontmatter properties), the Description column keeps its own state, and after the expansion both start expanded

### Scenario S3 (boundary): Where the state is kept and where it is not

| Input | Outcome |
| --- | --- |
| A, then a document without frontmatter, then C | C starts with the state A had; the page without a table reports it unchanged |
| A move to a document of another root, which replaces the session in the same panel | Both states hold |
| The panel loads the same document again (Refresh, a render that cannot be patched) | The page starts with the carried state |
| A new preview panel | It starts with nothing carried: the Description column follows the stored choice or the width, the properties start expanded |
| The state shown changed by an automatic expansion (the issue badge, the line marker on a property row) | The expanded state is the one carried |
| A move to a line of a property row while the carried state is collapsed | The properties expand first and the row is marked, as before |
| A state report that is not a boolean for either control | That control's carried state is unchanged |
| A restart of VS Code | Nothing is carried: the state is never written to the workspace state, the settings or the panel state |

### Verification notes

- Method: `test/host/lifeReq.requirements.test.ts` (carried state across A, B and back, both controls and independence, a document without frontmatter in between, a replaced session, a new panel, a reload of the same document).
- Method: `test/page/runtimeScroll.test.ts` and `test/page/runtimeFrontmatterFields.test.ts` (the page starts with the carried boot value, a press reports `viewToggle`), `test/page/runtimeLineMarkerPlacement.test.ts` (a row jump expands a carried collapsed table).
- Method: `test/integration/previewEditing.test.ts` (both controls collapsed on A, B opened collapsed, expanded, back on A expanded, in a real window).
- Criteria: the boot context field carriedView holds the last boolean reported for each control by a page of the panel; it is held in a per-panel map of the host and in no stored state.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FMSCHEMA-001](../../strs/frontmatter-schema/StRS-MDOKFSTUDIO-FMSCHEMA-001.md): Frontmatter appears as a readable, configurable properties table
<!-- okf:links:end -->
