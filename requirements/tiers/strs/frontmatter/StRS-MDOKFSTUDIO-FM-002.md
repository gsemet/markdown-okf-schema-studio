---
type: StRS
id: StRS-MDOKFSTUDIO-FM-002
uuid: 6431bb3a-8a6d-410b-8416-630e14f0882f
title: A document finds its schema and schema problems are reported
description: When a document's frontmatter has a string type, the Studio SHALL
  look for the matching schema file in the nearest schema folder, load it in
  YAML, JSON or JSON5 with its references inlined, and tell the writer when none
  applies or when the schema cannot be used, without hiding the metadata.
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: A schema is found and loaded
- id: S2
  title: No schema is looked up
user_need: As a writer of Open Knowledge Format documents, I get schema-aware
  metadata simply by setting the type and learn when no schema is found; as a
  schema author, I write schemas in the format I prefer, reuse shared
  definitions, see at once that my schema is broken and why, and see my edits
  applied to my documents.
derived_by:
- SwRS-MDOKFSTUDIO-FM-003
- SwRS-MDOKFSTUDIO-FM-006
- SwRS-MDOKFSTUDIO-FM-007
- SwRS-MDOKFSTUDIO-FM-008
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A document finds its schema and schema problems are reported

### Normative behavior

When a document's frontmatter has a string type, the Studio SHALL look for the matching schema file in the nearest schema folder, load it in YAML, JSON or JSON5 with its references inlined, and tell the writer when none applies or when the schema cannot be used, without hiding the metadata.

### Preserved stakeholder intent

As a writer of Open Knowledge Format documents, I get schema-aware metadata simply by setting the type and learn when no schema is found; as a schema author, I write schemas in the format I prefer, reuse shared definitions, see at once that my schema is broken and why, and see my edits applied to my documents.

### Rationale and constraints

- The schema folder is the first _schema (preferred) or _schemas folder found walking up from the folder of the document to the workspace folder root; the schema file is {type}.schema.yaml, .yml, .json or .json5 whose stem equals the type, case-insensitively.
- A missing schema file shows an info row and an info badge; no schema folder gives the generic table with no info row; the info row appears only when the frontmatter has a string type.
- In Restricted Mode, and for a standalone file outside the workspace, no schema is looked up and an info row says that schema validation requires a trusted workspace.
- A relative reference that is a whole node is inlined from the schema folder; JSON5 support is minimal (comments only).
- A schema that cannot be parsed gives the generic table with a warning row, an empty schema file leaves the type without schema with an informational row, and a schema that cannot be compiled shows a red row counted as one error while the fields stay listed.
- A schema edit is used at the next analysis (a document change, refresh, re-render or settings change); open previews are not refreshed by it.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Typed: the frontmatter has a string type
    Typed --> Untrusted: Restricted Mode or a standalone file
    Typed --> Searching: walk up to the nearest schema folder
    Searching --> NoFolder: no schema folder
    Searching --> NoFile: no file named by the type
    Searching --> Parsing: the schema file is found
    Parsing --> ParseError: the file cannot be parsed
    Parsing --> Compiling: relative references inlined
    Compiling --> CompileError: the schema cannot be compiled
    Compiling --> Applied: the schema applies to the frontmatter
    Untrusted --> [*]: info row
    NoFolder --> [*]: generic table
    NoFile --> [*]: info row
    ParseError --> [*]: warning row
    CompileError --> [*]: red row
    Applied --> [*]: fields follow the schema
```

### Main paths

#### Path S1: A schema is found and loaded

1. The frontmatter has a string `type`
   - SwRS-MDOKFSTUDIO-FM-006: the page walks up to the nearest `_schema` folder and picks the file named by the type
   - Option SwRS-MDOKFSTUDIO-FM-006 (refusal): no schema folder, or no file for the type
2. A schema file is found
   - SwRS-MDOKFSTUDIO-FM-007: the page loads it from YAML, JSON or JSON5, inlining its relative `$ref` references
   - Option SwRS-MDOKFSTUDIO-FM-007 (refusal): a schema that cannot be parsed shows a row of the table
3. The schema is loaded
   - SwRS-MDOKFSTUDIO-FM-008: an edit of the schema is used at the next analysis, without refreshing the open preview by itself
4. The next analysis uses the new content of the schema

#### Path S2: No schema is looked up

1. The frontmatter has no string `type`
   - SwRS-MDOKFSTUDIO-FM-003: the page shows a two-column Names and Values table of the keys in source order
   - Option SwRS-MDOKFSTUDIO-FM-003 (refusal): markup in a name or a value is shown as text
2. The generic Names and Values table is shown

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-FM-003](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-003.md): Without a schema the table lists the keys in source order, escaped
  - [SwRS-MDOKFSTUDIO-FM-006](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-006.md): A typed document finds its schema in the nearest schema folder
  - [SwRS-MDOKFSTUDIO-FM-007](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-007.md): Schemas in YAML, JSON or JSON5 with relative references compile or report a row
  - [SwRS-MDOKFSTUDIO-FM-008](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-008.md): Schema edits are picked up on the next analysis
<!-- okf:links:end -->
