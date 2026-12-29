---
type: StRS
id: StRS-MDOKFSTUDIO-FM-003
uuid: 60fdf0e4-1e1c-4639-8d9e-18bec4cfa145
title: A writer sees fields follow the schema and problems on their field
description: "When a document's type has a schema, Markdown OKF Studio SHALL list
  its fields in schema order with their type, description and allowed values, mark
  each field that violates the schema, summarise the issues in a badge, list the missing
  required fields and warn on undeclared fields in strict mode."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Fields and their problems
user_need: "A writer needs to see which fields the schema expects, in a stable order
  and with their meaning, and exactly which metadata is wrong, so that the metadata
  follows the schema, and a reviewer needs misspelled or stray metadata fields flagged
  so that a review catches them."
derived_by:
- SwRS-MDOKFSTUDIO-FM-009
- SwRS-MDOKFSTUDIO-FM-010
- SwRS-MDOKFSTUDIO-FM-018
- SwRS-MDOKFSTUDIO-FM-022
- SwRS-MDOKFSTUDIO-FM-035
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/frontmatter.test.ts
accepted_in_files:
- test/integration/previewEditingSchemaSteps.ts
---

## A writer sees fields follow the schema and problems on their field

### Normative behavior

When a document's type has a schema, Markdown OKF Studio SHALL list its fields in schema order with their type, description and allowed values, mark each field that violates the schema, summarise the issues in a badge, list the missing required fields and warn on undeclared fields in strict mode.

### Preserved stakeholder intent

A writer needs to see which fields the schema expects, in a stable order and with their meaning, and exactly which metadata is wrong, so that the metadata follows the schema, and a reviewer needs misspelled or stray metadata fields flagged so that a review catches them.

### Rationale and constraints

- The table has three columns (Name, Value, Description): declared present fields first in schema order, then undeclared keys in source order; names carry a type icon and a "(type)" label, and the row tooltip lists title, description, allowed values and issue messages.
- Properties from allOf, anyOf and oneOf branches are merged in declaration order, if/then/else follows the branch the values select, and required lists of visited branches apply.
- Known issue: anyOf and oneOf branches are merged even when they do not match (display only).
- The displayed type is enum, datetime, date, time, boolean, number, list, text or unknown; without a schema it follows the value.
- Known issue: type: object fields are labelled "(unknown)".
- Field names such as constructor or toString are neither present nor declared unless they really are.
- Validation uses JSON Schema 2020-12 with formats and reports all errors; each error attaches to its field row (red underline, tooltip); "Required field "x" is missing." for a missing required field, which gets an empty row; an error naming no field becomes its own red row.
- A red line under the table reads "Missing required fields: a, b" in schema order.
- The title badge counts errors, warnings and (only when neither exists) infos; pressing it scrolls the first row with an issue to the centre, focuses its value cell and highlights it for 1.5 s.
- Known issue: when only info rows carry issues the badge does nothing.
- A root additionalProperties: false reports every undeclared field as a schema error row "must NOT have additional properties" regardless of the strict setting.
- Known issue: that error is not attached to the field row.
- Messages are the English texts of the validator (for example "must be <= 5"); unknown schema keywords are ignored silently.
- The strict additional properties setting is a boolean, off by default; on, each undeclared field is listed with "Unknown field; it is not declared in the "{type}" schema." and the badge counts it; off, such fields are listed without warning.
- The strict setting applies only when a schema matched and is independent of the schema's own additionalProperties.

### Use case diagram

```mermaid
sequenceDiagram
    participant Host
    participant Validator
    participant Page as Preview
    actor Writer
    Host->>Validator: the frontmatter and the schema of its type
    Validator-->>Host: the issues (JSON Schema 2020-12)
    Host->>Page: fields in schema order with their issues on their rows
    Host->>Page: the badge and the line of missing required fields
    Writer->>Page: press the badge
    Page-->>Writer: scroll to the first row with an issue and focus its value cell
```

### Main paths

#### Path S1: Fields and their problems

1. The type of the document has a schema
   - SwRS-MDOKFSTUDIO-FM-009: the page shows Name, Value and Description columns, declared fields in schema order, then the other keys
   - Option SwRS-MDOKFSTUDIO-FM-009 (boundary): a required field that is absent
2. The fields are listed in schema order
   - SwRS-MDOKFSTUDIO-FM-018: the page validates the frontmatter and marks each violation on the row of its field
   - Option SwRS-MDOKFSTUDIO-FM-018 (nominal): a whole-document error gets a row of its own
3. Violations are marked on their field rows
   - SwRS-MDOKFSTUDIO-FM-010: the badge in the table title counts the errors then the warnings and scrolls to the first issue when pressed
   - Option SwRS-MDOKFSTUDIO-FM-035 (nominal): a red line under the table names the missing required fields
4. The reader is at the first row with an issue

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-FM-009](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-009.md): A reader sees the declared fields of a schema with their type
  - [SwRS-MDOKFSTUDIO-FM-010](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-010.md): A reader sees a badge counting issues that jumps to the first one
  - [SwRS-MDOKFSTUDIO-FM-018](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-018.md): A reviewer sees every schema violation on its field or in a row
  - [SwRS-MDOKFSTUDIO-FM-022](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-022.md): A reader sees a risky schema pattern skipped and flagged
  - [SwRS-MDOKFSTUDIO-FM-035](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-035.md): A writer sees the missing required fields named under the table
<!-- okf:links:end -->
