---
type: StRS
id: StRS-MDOKFSTUDIO-FM-001
uuid: 10650af4-e1c7-454f-8c9a-6f01d11f7428
title: Frontmatter appears as a readable, configurable properties table
description: When a writer opens a document that starts with YAML frontmatter,
  the Studio SHALL show it as a properties table at the top of the preview,
  escaping every value, in a compact YAML-like form that fits the preview width,
  that follows the frontmatter settings and that refreshes in place shortly
  after the last edit, and, when the frontmatter is invalid, explains why while
  the body still renders.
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
user_need: As a writer, I read my document metadata as a table above the text,
  safely, without opening the YAML; I read values in the form I typed them, hide
  the Description column and fold the properties when I need room, keep those
  choices while I move between documents in the same preview, turn the table off
  or adjust how frontmatter is checked, and see validation results update while
  I type.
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
---

## Frontmatter appears as a readable, configurable properties table

### Normative behavior

When a writer opens a document that starts with YAML frontmatter, the Studio SHALL show it as a properties table at the top of the preview, escaping every value, in a compact YAML-like form that fits the preview width, that follows the frontmatter settings and that refreshes in place shortly after the last edit, and, when the frontmatter is invalid, explains why while the body still renders.

### Preserved stakeholder intent

As a writer, I read my document metadata as a table above the text, safely, without opening the YAML; I read values in the form I typed them, hide the Description column and fold the properties when I need room, keep those choices while I move between documents in the same preview, turn the table off or adjust how frontmatter is checked, and see validation results update while I type.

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
  - [SwRS-MDOKFSTUDIO-FM-001](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-001.md): The frontmatter block is found by its fences and parsed as a YAML mapping
  - [SwRS-MDOKFSTUDIO-FM-002](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-002.md): The propertiesTable setting hides the table while the body renders
  - [SwRS-MDOKFSTUDIO-FM-003](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-003.md): Without a schema the table lists the keys in source order, escaped
  - [SwRS-MDOKFSTUDIO-FM-004](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-004.md): Property values read like YAML in a lean table
  - [SwRS-MDOKFSTUDIO-FM-005](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-005.md): The Description column collapses and the choice is kept per document
  - [SwRS-MDOKFSTUDIO-FM-011](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-011.md): The table is refreshed in place after edits, after the field editor closes
  - [SwRS-MDOKFSTUDIO-FM-019](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-019.md): The frontmatter properties table collapses under its header and keeps its state across the page loads of a panel
  - [SwRS-MDOKFSTUDIO-FM-021](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-021.md): The Description column and the frontmatter properties keep the reader's state across the documents of a panel
<!-- okf:links:end -->
