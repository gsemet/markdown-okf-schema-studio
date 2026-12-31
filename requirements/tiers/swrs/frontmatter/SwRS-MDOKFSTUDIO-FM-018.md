---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-018
uuid: 2ffda814-d16a-4a67-ac30-5c20aa41ffbb
title: A reviewer sees every schema violation on its field or in a row
description: "When the frontmatter is validated against its schema, Markdown OKF Studio
  SHALL apply the keywords of JSON Schema 2020-12 with formats and report every violation,
  on the row of the field concerned when it names one and in a row of its own otherwise."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FM-003
relates_to:
- StRS-MDOKFSTUDIO-FM-006
scenarios:
- id: S1
  title: Violations mark their field rows
- id: S2
  title: 2020-12 keywords and formats
- id: S3
  title: Missing required field
- id: S4
  title: Whole-document error
- id: S5
  title: Closed schema
- id: S6
  title: Strict setting
- id: S7
  title: Cases without an issue
- id: S8
  title: No underline during an edit
- id: S9
  title: Marked name cell in edit mode
- id: S10
  title: Marked rows in a forced preview mode
- id: S11
  title: Built-in member names and dynamic references
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/frontmatter/frontmatterValidate.ts
- src/core/frontmatter/jsonSchema/build.ts
- src/core/frontmatter/jsonSchema/evaluated.ts
- src/core/frontmatter/jsonSchema/formats.ts
- src/core/frontmatter/jsonSchema/helpers.ts
- src/core/frontmatter/jsonSchema/index.ts
- src/core/frontmatter/jsonSchema/keywords.ts
- src/core/frontmatter/jsonSchema/kwApplicator.ts
- src/core/frontmatter/jsonSchema/kwItems.ts
- src/core/frontmatter/jsonSchema/kwProps.ts
- src/core/frontmatter/jsonSchema/kwRefs.ts
- src/core/frontmatter/jsonSchema/kwValue.ts
- src/core/frontmatter/jsonSchema/resolve.ts
- src/core/frontmatter/okfFrontmatter.ts
- src/core/frontmatter/propertiesTable.ts
- src/core/frontmatter/schemaValidator.ts
- src/core/preview/styles/pageChromeStyles.markers.ts
- src/core/preview/styles/propertiesStyles.markers.ts
tested_in_files:
- test/core/frontmatter/okfFrontmatter.test.ts
- test/core/frontmatter/propertiesTable.test.ts
- test/core/frontmatter/schemaInterpreterEvalFree.test.ts
- test/core/frontmatter/schemaValidator.holes.test.ts
- test/core/frontmatter/schemaValidatorBuiltinNames.test.ts
- test/core/frontmatter/schemaValidatorParity.test.ts
- test/core/preview/fieldIssueStyles.test.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A reviewer sees every schema violation on its field or in a row

### Normative behavior

When the frontmatter is validated against its schema, Markdown OKF Studio SHALL apply the keywords of JSON Schema 2020-12 with formats and report every violation, on the row of the field concerned when it names one and in a row of its own otherwise.

### Scenario S1 (nominal): Violations mark their field rows

- GIVEN a schema with a number maximum 5 and a date-time format, and a document with values 9 and x for those fields
- WHEN the preview is rendered
- THEN each of the two rows shows its name in the error colour on a red-tinted background and a wavy underline in the error colour under its value, every violation is reported (not only the first) and their tooltips read must be <= 5 and must match format "date-time"

### Scenario S2 (nominal): 2020-12 keywords and formats

| Input | Outcome |
| --- | --- |
| a schema using prefixItems with items false and a list value whose second item has the wrong type | the list row carries the error must be number |
| a schema property with a format and a value that does not match it | the row carries the format error |

### Scenario S3 (nominal): Missing required field

- GIVEN a schema requiring title and a document without title
- WHEN the preview is rendered
- THEN a row named title with an empty value is listed last and carries the error Required field "title" is missing.

### Scenario S4 (nominal): Whole-document error

- GIVEN a schema with minProperties 3 and a document with the single key type
- WHEN the preview is rendered
- THEN a red row reads must NOT have fewer than 3 properties and the badge reads 1 error

### Scenario S5 (nominal): Closed schema

- GIVEN a schema with additionalProperties false declaring type and a, and a document that also sets zz
- WHEN the preview is rendered
- THEN one error row reads must NOT have additional properties, whatever the strict setting
- AND the properties section carries data-okf-additional-properties="false"

### Scenario S6 (nominal): Strict setting

- GIVEN `markdownOkfSchemaStudio.frontmatter.strictAdditionalProperties` true, a schema declaring type and title, and a document that also sets titel
- WHEN the preview is rendered
- THEN the row titel carries the warning "Unknown field; it is not declared in the "{type}" schema." and is shown with its name in the warning colour on a tinted background of that colour and a wavy underline in the warning colour under its value, and the badge counts one warning

### Scenario S7 (boundary): Cases without an issue

| Input | Outcome |
| --- | --- |
| a schema with a number maximum 5 and a date-time format, and values 3 and 2026-01-01T00:00:00Z | no row is underlined and no badge is shown |
| a document violating one constraint | exactly one row carries an error |
| a schema requiring title and a document with a title | no row carries a required-field error |
| a schema with minProperties 3 and a document with three keys | no whole-document row is shown |
| a schema without additionalProperties false | no "must NOT have additional properties" row appears |
| a schema root that allows additional properties, or one that does not state it | the properties section has no data-okf-additional-properties attribute |
| strictAdditionalProperties unset (default false, boolean) | titel is listed without any warning |

### Scenario S8 (boundary): No underline during an edit

- GIVEN a field row whose value carries an error or a warning
- WHEN that value is being edited
- THEN its cell has no underline, so neither the editor nor its field menu is underlined

### Scenario S9 (nominal): Marked name cell in edit mode

- GIVEN edit mode on and a field row with an error or a warning whose name can be edited
- WHEN the pointer is over its name cell
- THEN the cell takes the hover background of the other editable cells and the name keeps the colour of its severity

### Scenario S10 (boundary): Marked rows in a forced preview mode

- GIVEN a field row with an error or a warning and the preview in the Dark, White or Cream mode, on a dark or on a light VS Code theme
- WHEN the preview is rendered
- THEN the name, its background and the underline of the value take their colours from the palette of the mode, whatever the VS Code theme: the background is as light or as dark as the page, the name has a contrast of at least 3:1 against what is painted behind it, and the row looks the same on both VS Code themes

### Scenario S11 (boundary): Built-in member names and dynamic references

| Input | Outcome |
| --- | --- |
| a schema with unevaluatedProperties and a document with an undeclared field named constructor, toString, valueOf, hasOwnProperty or __proto__ | the field is judged like any other undeclared field |
| a const or an enum, and a value holding a field named toString or valueOf | the value is compared field by field: a different value is reported, an equal one is not, and the check does not stop |
| uniqueItems on a list of strings that holds __proto__ twice | the duplicate is reported |
| a not holding a $dynamicRef that passes and a const | the const is applied too |
| a required, or a dependency, naming constructor, toString, valueOf, hasOwnProperty or __proto__, and a document without that field | the field is missing: required and a dependency on it report it, and its own dependencies are not triggered |
| a property declared with one of these names, and a document without that field | no value is checked and no violation is reported |
| a const, an enum or uniqueItems comparing two values that hold the same object in a field named constructor | the two values are equal |
| a $ref naming a definition the schema does not hold, such as #/$defs/constructor | the reference cannot be resolved, like any missing one |
| an $anchor, a $dynamicAnchor or a format named after a built-in member, or an anchor written under dependentSchemas of a property of such a name | the anchor is found like any other and the format is ignored like any unknown one |
| a schema file declaring __proto__ under properties, patternProperties, dependencies, dependentRequired or dependentSchemas, and a document writing that field | the schema loads and the rule applies to the field, like to any other name |

### Verification notes

- Method: test/core/frontmatter/schemaValidatorBuiltinNames.test.ts, and the comparison with the reference validator in test/core/frontmatter/schemaValidatorParity.test.ts (built-in member names and dynamic references).
- Method: test/core/frontmatter/okfFrontmatter.test.ts (violations mark their field rows; 2020-12 keywords and formats, probed against the analysis; missing required field; closed schema; strict setting; cases without an issue).
- Method: test/core/frontmatter/propertiesTable.test.ts, test T25 `the section flags a schema that forbids additional properties` (closed schema, section flag; cases without an issue, flag absent).
- Method: test/integration/previewEditing.test.ts (closed schema).
- Method: test/visual/scenarioDefinitions2.ts, visual scenario (strict setting).
- Method: test/core/preview/fieldIssueStyles.test.ts, tests `a field row with an error has a red name cell and a red wavy underline under its value` and `a field row with a warning has the same marks in the warning colour` (how the rows are marked: violations mark their field rows; strict setting).
- Method: test/core/preview/fieldIssueStyles.test.ts, test `a value cell that is being edited drops the issue underline` (no underline during an edit).
- Method: test/core/preview/fieldIssueStyles.test.ts, test `in edit mode the name cell of an error or warning row highlights under the pointer` (marked name cell in edit mode).
- Method: test/core/preview/fieldIssueStyles.test.ts, test `in a forced preview mode the marked field rows take every colour from the mode's palette` (marked rows in a forced preview mode; the colours are computed from the shipped stylesheet with the tokens of a dark and of a light VS Code theme, not in a browser).
- Method: test/core/preview/fieldIssueStyles.test.ts, test `the mode that follows the VS Code theme keeps the theme tokens, and the palette colours stay on these rows` (violations mark their field rows; strict setting: in the Current mode the colours are the theme tokens; also that only the Dark, White and Cream palettes set other row colours and that the whole-document error row keeps its look; computed from the shipped stylesheet, not in a browser).
- Method: test/visual/scenarioDefinitions2.ts, visual scenarios `v32-field-issue-rows-light-900` and `v33-field-issue-rows-dark-900` (how the rows are marked: violations mark their field rows; strict setting; in a browser, in the Current mode, with the status colours a light and a dark VS Code theme set).
- Criteria: Messages are the English texts of the validator; unknown schema keywords are ignored silently. The validator collects all errors, so each violation gets its own row or underline. An error or warning field row is marked like the whole-document error row: its name cell takes the severity colour on a tinted background of that colour and its value a wavy underline in that colour; the value text keeps its colour, and an info-severity field row keeps the plain look. In the Current mode those colours are the VS Code theme's, with a fallback where the page sets none; in the Dark, White and Cream modes they come from the palette of the mode, and the whole-document error row keeps the VS Code theme's error background. While a value is being edited its cell has no underline, so the editor and its field menu are not underlined. In edit mode, while the pointer is over the name cell of an error or warning row whose name can be edited, the hover background of the other editable cells replaces the severity background and the name keeps its severity colour. The empty required row has value null and is flagged required. The whole-document row is an info-style row with the error severity and spans every visible column. The strict setting has no effect on the closed-schema error; one row is reported per undeclared key, including type when the schema does not declare it. The strict warning applies only when a schema matched, is independent of the schema's own additionalProperties, and a generic table never warns. The whole-document scenario (minProperties) has no test (probed against the analysis).

### Known issues

- Known issue: messages are not translated and unknown schema keywords are ignored without notice.
- Known issue: the "must NOT have additional properties" error is not attached to the field row (the validator reports it at the document root), so the undeclared row itself carries no underline.
- Known issue: in the Dark, White or Cream mode the whole-document error row takes its text colour from the palette of the mode but its background from the VS Code theme, so on a VS Code theme of the opposite lightness its text is hard to read.

### Related requirements

- SwRS-MDOKFSTUDIO-FM-030: the field action menu reads the data-okf-additional-properties flag and then lists no "Custom key..." entry.
- SwRS-MDOKFSTUDIO-PREVIEW-028: a forced mode looks the same on a dark and on a light VS Code theme.
- SwRS-MDOKFSTUDIO-FM-022: a field whose schema pattern is not run shows a warning that the pattern was not checked.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-003](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-003.md): A writer sees fields follow the schema and problems on their field
- Relates to:
  - [StRS-MDOKFSTUDIO-FM-006](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-006.md): A writer adds, renames and removes metadata fields
<!-- okf:links:end -->
