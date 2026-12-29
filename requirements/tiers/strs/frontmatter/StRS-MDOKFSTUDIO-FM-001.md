---
type: StRS
id: StRS-MDOKFSTUDIO-FM-001
uuid: 10650af4-e1c7-454f-8c9a-6f01d11f7428
title: A writer reads document metadata as a table above the text
description: "When a writer opens a document that starts with YAML frontmatter, Markdown
  OKF Studio SHALL show it as an escaped properties table at the top of the preview
  in a compact YAML-like form, refresh it in place after an edit, and explain an invalid
  block while the body still renders."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Read and fold the properties
- id: S2
  title: Edit the frontmatter
user_need: "A writer needs to read the metadata of a document as a table above the
  text, to fold it away, to keep that choice while moving between documents, and to
  see validation results update while typing, so that metadata is read safely without
  opening the YAML."
derived_by:
- SwRS-MDOKFSTUDIO-FM-001
- SwRS-MDOKFSTUDIO-FM-002
- SwRS-MDOKFSTUDIO-FM-003
- SwRS-MDOKFSTUDIO-FM-004
- SwRS-MDOKFSTUDIO-FM-005
- SwRS-MDOKFSTUDIO-FM-011
- SwRS-MDOKFSTUDIO-FM-019
- SwRS-MDOKFSTUDIO-FM-021
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/frontmatter.test.ts
accepted_in_files:
- test/integration/acceptance/frontmatter-schema.acceptance.ts
---

## A writer reads document metadata as a table above the text

### Normative behavior

When a writer opens a document that starts with YAML frontmatter, Markdown OKF Studio SHALL show it as an escaped properties table at the top of the preview in a compact YAML-like form, refresh it in place after an edit, and explain an invalid block while the body still renders.

### Preserved stakeholder intent

A writer needs to read the metadata of a document as a table above the text, to fold it away, to keep that choice while moving between documents, and to see validation results update while typing, so that metadata is read safely without opening the YAML.

### Rationale and constraints

- A block needs a first-line fence and a closing fence alone on its line; a document without a closing fence has no frontmatter. CRLF fences are accepted.
- Invalid YAML shows one row "Invalid frontmatter YAML: {parser message}" and an error badge of 1; a list, a scalar or an empty block shows "Invalid frontmatter YAML: Frontmatter is not a mapping."; the body of the document still renders.
- Frontmatter without a string type, or whose type has no schema, shows a generic two-column table in source key order.
- Values read like YAML in a lean table that fits the preview width and never pushes the page sideways.
- A toggle in the column headers collapses and restores the Description column; the choice survives a refresh and a narrow preview starts collapsed.
- The Description column and the folded properties keep their state when the panel shows another document, and when it loads a page again; the state lives in the panel's memory only.
- The frontmatter table setting is a boolean, on by default; off, the body still renders and neither the table nor the raw YAML is shown.
- The frontmatter is re-analysed 300 ms after the last change; while a field editor is open the new table waits.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Doc as VS Code document
    participant Host as Host (analyse)
    participant Page as Preview
    Writer->>Doc: open a document that starts with frontmatter
    Doc->>Host: the document text
    Host->>Host: extract the block between the fences and parse the YAML
    alt the block is a valid YAML mapping
        Host->>Page: the properties table and the body
    else the YAML is invalid
        Host->>Page: one error row with the parser message and the body
    end
    Writer->>Doc: edit the text
    Doc->>Host: re-analyse 300 ms after the last change
    Host->>Page: patch the table in place, held while a field editor is open
```

### Main paths

#### Path S1: Read and fold the properties

1. A document starts with a `---` line and a YAML mapping
   - SwRS-MDOKFSTUDIO-FM-001: the page shows the frontmatter as a properties table above the body
   - Option SwRS-MDOKFSTUDIO-FM-001 (refusal): YAML that does not parse shows one error row "Invalid frontmatter YAML" with the parser message, and the body still renders
   - Option SwRS-MDOKFSTUDIO-FM-001 (refusal): an opening fence without a closing fence
   - Option SwRS-MDOKFSTUDIO-FM-002 (nominal): with the propertiesTable setting off, neither the table nor the raw text shows
2. The properties table is shown
   - SwRS-MDOKFSTUDIO-FM-019: the writer presses the toggle next to the title and the table is hidden below the header
   - Option SwRS-MDOKFSTUDIO-FM-004 (nominal): each value is shown as YAML reads it, a boolean as a read-only checkbox
   - Option SwRS-MDOKFSTUDIO-FM-003 (nominal): without a type, a two-column Names and Values table lists the keys in source order
   - Option SwRS-MDOKFSTUDIO-FM-021 (nominal): the writer moves to another document in the same preview and the Description column and the folded properties keep their state
3. The table is hidden below its header

#### Path S2: Edit the frontmatter

1. The properties table is shown
   - SwRS-MDOKFSTUDIO-FM-011: the page re-analyses the frontmatter 300 ms after the last change and replaces the table
   - Option SwRS-MDOKFSTUDIO-FM-011 (boundary): while a field editor is open the new table is held back
2. The properties table shows the new frontmatter

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-FM-001](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-001.md): A reader sees a frontmatter block as a table or an error row
  - [SwRS-MDOKFSTUDIO-FM-002](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-002.md): A writer hides the properties table while the body still renders
  - [SwRS-MDOKFSTUDIO-FM-003](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-003.md): A document without a schema gets a plain two-column table
  - [SwRS-MDOKFSTUDIO-FM-004](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-004.md): A reader sees each property value as YAML reads it
  - [SwRS-MDOKFSTUDIO-FM-005](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-005.md): A writer collapses the Description column and the choice is kept
  - [SwRS-MDOKFSTUDIO-FM-011](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-011.md): A writer sees the table refreshed in place after an edit
  - [SwRS-MDOKFSTUDIO-FM-019](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-019.md): A writer collapses the properties table and its state is kept
  - [SwRS-MDOKFSTUDIO-FM-021](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-021.md): A reader keeps the table state across the documents of a panel
<!-- okf:links:end -->
