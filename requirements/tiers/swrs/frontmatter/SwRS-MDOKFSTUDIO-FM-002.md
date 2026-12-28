---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-002
uuid: fedff6f5-b384-4dc1-962c-a74ebc4237a9
title: A writer hides the properties table while the body still renders
description: "When the properties table setting is off, Markdown OKF Studio SHALL
  show neither the properties table nor the raw frontmatter text and still render
  the body of the document."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FM-001
depends_on: []
scenarios:
- id: S1
  title: Setting off
- id: S2
  title: Setting at its default
- id: S3
  title: Document without frontmatter
- id: S4
  title: A frontmatter setting change re-analyses the open previews
- id: S5
  title: Which setting changes re-analyse
- id: S6
  title: The refresh replaces the table in the record
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/configuration/settingsRegistry.ts
- src/core/frontmatter/propertiesTable.ts
- src/session/features/frontmatter.ts
- src/session/hostEvents.ts
tested_in_files:
- test/core/frontmatter/propertiesTable.test.ts
- test/host/editCostCounters.test.ts
- test/session/diagReq.settings.requirements.test.ts
- test/session/linkEnrichment.test.ts
- test/visual/scenarioDefinitions2.ts
- test/walks/frontmatter.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A writer hides the properties table while the body still renders

### Normative behavior

When the properties table setting is off, Markdown OKF Studio SHALL show neither the properties table nor the raw frontmatter text and still render the body of the document.

### Scenario S1 (nominal): Setting off

- GIVEN a document with frontmatter and the heading `# Title`, with `frontmatter.propertiesTable` set to false
- WHEN the preview is rendered
- THEN no properties table and no frontmatter text appear and the heading Title is rendered at the top of the preview

### Scenario S2 (nominal): Setting at its default

- GIVEN the same document with `frontmatter.propertiesTable` unset (default true, boolean, no other accepted value)
- WHEN the preview is rendered
- THEN the properties table is shown above the heading

### Scenario S3 (boundary): Document without frontmatter

- GIVEN a document without frontmatter and the setting false
- WHEN the preview is rendered
- THEN the body is rendered as with the setting on

### Scenario S4 (nominal): A frontmatter setting change re-analyses the open previews

- GIVEN an open preview of the active document with an undeclared field
- WHEN `frontmatter.strictAdditionalProperties` is changed to true
- THEN the open table shows the unknown-field warning without reopening the preview

### Scenario S5 (boundary): Which setting changes re-analyse

| Input | Outcome |
| --- | --- |
| Any `markdownOkfSchemaStudio.frontmatter.*` setting changes | The frontmatter settings of every open preview are read again and the table of each preview whose document is the active editor's document is re-analysed |
| A change to a setting outside the preview, plantuml and frontmatter sections | The open previews are not re-analysed |
| A change in the preview or plantuml section | The same refresh runs; other previews are re-rendered from their last good render with the new settings, not re-analysed |

### Scenario S6 (nominal): The refresh replaces the table in the record

| Input | Outcome |
| --- | --- |
| The properties table of a document rendered by chunks is refreshed (a frontmatter edit, or a change of a frontmatter setting), the record of the page having a description | The table part of the record is replaced from the description, the page is parsed no time, and the table shown is that of the new analysis |
| The same refresh when the record has no description (a PlantUML JAR diagram) | The page is parsed to find the table, as before |

### Verification notes

- Method: `test/core/frontmatter/propertiesTable.test.ts` (setting off and on: the renderer returns no markup when the setting is off and does not touch the body; document without frontmatter).
- Method: `test/host/editCostCounters.test.ts` (S6): "a frontmatter edit of a long document is shown with no page parse".
- Method: `test/visual/scenarioDefinitions2.ts` (setting off: no table and no frontmatter text, heading at the top).
- Method: `test/session/diagReq.settings.requirements.test.ts`, unit test `a frontmatter setting change reads the settings again and analyses the table of the active document only` (setting change re-analyses; section filter).
- Criteria: Default true; the value is a boolean taken as stored; the change event is filtered by section.
- Detail: the setting is `markdownOkfSchemaStudio.frontmatter.propertiesTable`.

### Known issues

- Known issue: the frontmatter is still parsed and validated while the table is off; nothing is shown, so a schema problem cannot be seen.
- Known issue: a preview whose document is not the active editor's document is not re-analysed by this path; it only re-renders from its last good render.

### Related requirements

- SwRS-MDOKFSTUDIO-FM-001: the invalid-YAML error row that the setting also hides.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-001](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-001.md): A writer reads document metadata as a table above the text
<!-- okf:links:end -->
