---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-007
uuid: ac97b84d-58bc-4029-bf6e-5d18fd4af7de
title: A writer sees a schema in YAML, JSON or JSON5 load or fail in a row
description: "When a schema file is written in YAML, JSON or JSON5, Markdown OKF Studio
  SHALL load it, including its relative references to other files of the schema folder,
  and show a table row for a schema it cannot parse or compile."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FM-002
scenarios:
- id: S1
  title: JSON5 with comments
- id: S2
  title: Extension fallback of a relative reference
- id: S3
  title: Other forms of a relative reference
- id: S4
  title: A definition of another file
- id: S5
  title: Schema that cannot be parsed
- id: S6
  title: YAML syntax error
- id: S7
  title: Empty YAML schema
- id: S8
  title: Schema that cannot be compiled
- id: S9
  title: Compile failure in a narrow preview
- id: S10
  title: Warning row in a forced preview mode
- id: S11
  title: A reference that leaves the schema folder
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/frontmatter/frontmatterParse.ts
- src/core/frontmatter/okfFrontmatter.ts
- src/core/frontmatter/preloadedSchemaFiles.ts
- src/core/preview/styles/pageChromeStyles.markers.ts
- src/core/preview/styles/propertiesStyles.markers.ts
tested_in_files:
- test/core/frontmatter/diagReq.frontmatter.requirements.test.ts
- test/core/frontmatter/okfFrontmatter.test.ts
- test/core/frontmatter/schemaRefBoundary.test.ts
- test/core/frontmatter/schemaRegistry.test.ts
- test/core/preview/fieldIssueStyles.test.ts
- test/host-memory/preloadedSchemas.test.ts
- test/integration/previewEditingSchemaSteps.ts
- test/node-services/schemaFiles.test.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A writer sees a schema in YAML, JSON or JSON5 load or fail in a row

### Normative behavior

When a schema file is written in YAML, JSON or JSON5, Markdown OKF Studio SHALL load it, including its relative references to other files of the schema folder, and show a table row for a schema it cannot parse or compile.

### Scenario S1 (nominal): JSON5 with comments

- GIVEN a Note.schema.json5 file with a line comment, a block comment and one declared string property
- WHEN a document of type Note is analysed
- THEN the schema loads and the property is listed with its text type

### Scenario S2 (nominal): Extension fallback of a relative reference

- GIVEN a schema with allOf holding a node `$ref: base.schema` and a folder with base.schema.yml declaring an id string property
- WHEN the document is analysed
- THEN the resolved schema declares the id property and no $ref remains in it
- AND a node that is exactly a relative `$ref` is replaced by the content of the file, trying the name as written then `.json`, `.json5`, `.yaml` and `.yml`

### Scenario S3 (boundary): Other forms of a relative reference

| Input | Outcome |
| --- | --- |
| two schema files that refer to each other | the first inlined copy is kept, the inner reference stays as a reference to the schema root and the analysis ends |
| `$ref: base.schema.yaml#defs` and a base.schema.yaml whose key defs holds a number schema | the node is replaced by the content of the defs key |
| two properties a and b that both refer to the whole of base.schema.yaml, which is not part of a cycle | a is replaced by the file content and b becomes a reference to the schema root |
| several references to keys of one file without the leading slash, such as `base.schema.yaml#$defs/x` | each node is replaced by the content of its key |
| `#` or `#name` written in the other file | left as written |
| a `#/...` reference written in another file below an `$id` that is copied with it (a nested `$id`, or the `$id` of the file itself when the file is used whole), or in a file that is the whole schema (the schema is only `$ref: base.schema.yaml`) | left as written: the validator reads it in that file, and the table does not show the definition |
| a `#/...` reference written in the main schema | left as written: it reads the main schema, also beside a file with a definition of the same name |
| `$ref: nope.yaml` whose file does not exist | the node becomes a reference to the schema root (the fragment alone is kept when the reference has one) |

### Scenario S4 (nominal): A definition of another file

| Input | Outcome |
| --- | --- |
| `$ref: base.schema.yaml#/$defs/x` | the node is replaced by the definition: the table shows its type, description and allowed values, the value is checked against it and its `x-okf-link` works |
| several references to definitions of one file, the same or different ones, with or without a reference to the whole of that file before or after them | all are replaced |
| `~1`, `~0` and `%20` in the pointer | read as `/`, `~` and a space |
| a node that is exactly `$ref: "#/$defs/y"` in another file, used whole or through one of its definitions, through any number of files, apart from the cases of scenario S3 | replaced by the definition y of the file that holds the reference, also when the main schema has a y of its own |
| a definition selected below a node with its own `$id`, such as `base.schema.yaml#/$defs/holder/properties/p` | its `#/...` references read that node, not the root of the file |
| a definition that the referred file does not have, `constructor` included, or a broken `%` escape | the schema is found, its fields are listed and one red row starts with "Schema validation failed to run: "; a definition of the same name in the main schema is not used |
| a definition that leads back to itself, by the file name or by `#/...` | the analysis ends and the inner reference stays a reference to the same pointer in the main schema |

### Scenario S5 (refusal): Schema that cannot be parsed

| Input | Outcome |
| --- | --- |
| a Note.schema.json5 file that is not valid JSON after comments are stripped | the table is generic and one warning row starts with "Schema could not be parsed: {error}"; it is shown in the warning colour on a tinted background of that colour, spans every column and wraps its text, and the badge counts one warning |
| a Note.schema.json5 file with a trailing comma after the last property | the schema cannot be parsed and the warning row "Schema could not be parsed: {error}" is shown |

### Scenario S6 (refusal): YAML syntax error

- GIVEN a Note.schema.yaml file holding the line `type: [a`
- WHEN a document of type Note is analysed
- THEN no "Schema could not be parsed" row appears; the partly parsed content is used and here the validator rejects it with the "Schema validation failed to run" row

### Scenario S7 (boundary): Empty YAML schema

- GIVEN a Note.schema.yaml file that is empty or holds only comments
- WHEN a document of type Note is analysed
- THEN the type stays without schema: the table is generic, one informational row reads "schema file 'Note.schema.yaml' is empty" (the wording of okf-schema), the summary is 0 errors, 0 warnings, 1 info and the analysis does not throw

### Scenario S8 (refusal): Schema that cannot be compiled

- GIVEN a schema declaring a property with `type: nonsense`
- WHEN a document of type Note is analysed
- THEN one red alert row reads "Schema validation failed to run: schema is invalid: ..." and the badge reads 1 error
- AND the declared fields are still listed in schema order, with their documentation

### Scenario S9 (boundary): Compile failure in a narrow preview

- GIVEN the same table in a 460 px preview with the Description column hidden
- WHEN the preview is rendered
- THEN the row spans two columns and no text overflows

### Scenario S10 (boundary): Warning row in a forced preview mode

- GIVEN the warning row of a schema that cannot be parsed and the preview in the Dark, White or Cream mode, on a dark or on a light VS Code theme
- WHEN the preview is rendered
- THEN the text and the background of the row take their colours from the palette of the mode, whatever the VS Code theme: the background is as light or as dark as the page, the text has a contrast of at least 3:1 against what is painted behind it, and the row looks the same on both VS Code themes

### Scenario S11 (refusal): A reference that leaves the schema folder

| Input | Outcome |
| --- | --- |
| A `$ref` such as `../../x.yaml`, or a folder next to the schema folder whose name starts like it | The file is not read, the node becomes a reference to the schema root and the table shows one warning row that names the reference |
| An absolute `$ref`, with or without an extension | The file is not read, with the same row |
| A symbolic link in the schema folder that points outside it, to a file or to a folder | The file is not read, with the same row |
| A symbolic link that stays inside the schema folder, or a file in a subfolder | The file is inlined and the table shows no row |

### Verification notes

- Method: test/core/frontmatter/okfFrontmatter.test.ts (JSON5 with comments; extension fallback of a relative reference) and test/core/frontmatter/schemaRefBoundary.test.ts (the other forms of a relative reference, a cycle included; a definition of another file).
- Method: test/core/frontmatter/diagReq.frontmatter.requirements.test.ts, test `a JSON5 schema that cannot be parsed gives the generic table and one warning row; a YAML error is not reported as such` (schema that cannot be parsed, a trailing comma included; YAML syntax error).
- Method: test/core/frontmatter/diagReq.frontmatter.requirements.test.ts, test `an empty or comment-only YAML schema is reported as empty: generic table, one info note, no throw` (empty YAML schema).
- Method: test/core/frontmatter/schemaRegistry.test.ts (schema that cannot be compiled: the same error is reported at every analysis).
- Method: test/visual/scenarioDefinitions2.ts, visual scenario in dark and light, 900 px and 460 px (schema that cannot be compiled, compile failure in a narrow preview).
- Method: test/core/preview/fieldIssueStyles.test.ts, test `a warning row about the whole document takes the warning colour and wraps its message` (how the warning row is shown: schema that cannot be parsed).
- Method: test/core/preview/fieldIssueStyles.test.ts, test `in a forced preview mode the whole-document warning row takes its colours from the mode's palette` (warning row in a forced preview mode; the colours are computed from the shipped stylesheet with the tokens of a dark and of a light VS Code theme, not in a browser).
- Method: test/visual/scenarioDefinitions2.ts, visual scenarios `v34-schema-warning-row-light-900` and `v35-schema-warning-row-dark-900` (how the warning row is shown: schema that cannot be parsed; in a browser, in the Current mode, with the warning colour a light and a dark VS Code theme set).
- Method: test/core/frontmatter/schemaRefBoundary.test.ts (a reference that leaves the schema folder: climbing, absolute, sibling folder, symbolic links, subfolder, second analysis) and test/node-services/schemaFiles.test.ts (the real path of a file and of a link).
- Criteria: Only comment stripping is supported: trailing commas, unquoted keys and single-quote conversions are not. Only a node made of a single `$ref` key is inlined; a missing target file leaves a reference to the schema root, and a missing definition leaves a reference that nothing resolves. The summary is 0 errors, 1 warning, 0 infos for a JSON or JSON5 failure, and the fields are listed in source order without documentation.
- Detail: line and block comments outside strings are stripped from JSON and JSON5 files, and relative `$ref` references to other files of the schema folder, or to one definition of them, are inlined (scenarios S1 to S4).

### Known issues

- Known issue: JSON5 support is minimal: trailing commas and unquoted keys fail as a schema that cannot be parsed.
- Known issue: the set of files inlined whole is shared by the whole resolution and never emptied, so a second reference to the whole of a file that is already inlined (no cycle) becomes a reference to the schema root and the field is validated against the whole schema.
- Known issue: a definition that a reference selects and that refers to itself ends the analysis, but the inner reference stays a reference to the same pointer in the main schema: when the main schema does not have it, the red row "Schema validation failed to run: ..." shows.
- Known issue: an inlined definition is a copy, with the `$id` and `$anchor` it holds. When the resolved schema then declares one identifier twice (an `$anchor` counts with the `$id` around it), it does not compile and the same red row shows. This can follow two references to such a definition, one reference to it beside its file used whole, or one `#/...` reference to it written in a file used whole (not in the cases of scenario S3, where that reference stays as written).
- Known issue: a missing target file becomes a reference to the schema root, not an unresolved reference.
- Known issue: a reference with a sibling keyword next to `$ref` is not inlined.
- Known issue: a YAML syntax error is not reported: the parse errors of the YAML document are never checked, so the partly parsed schema is applied silently.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-002](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-002.md): A writer sees a document's schema found and its problems reported
<!-- okf:links:end -->
