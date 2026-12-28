---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-027
uuid: d988f095-ed02-414a-897d-50e5094ccc16
title: A writer sees an invalid value refused and nothing changed
description: "When the host receives a frontmatter save whose YAML value does not
  parse or is empty, or whose value does not fit the field type or the schema, Markdown
  OKF Studio SHALL refuse it with the matching message and change nothing."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FM-005
- StRS-MDOKFSTUDIO-FM-007
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-013
- SwRS-MDOKFSTUDIO-TRUST-013
- SwRS-MDOKFSTUDIO-TRUST-011
- SwRS-MDOKFSTUDIO-TRUST-003
- SwRS-MDOKFSTUDIO-TRUST-016
relates_to:
- SwRS-MDOKFSTUDIO-FM-036
scenarios:
- id: S1
  title: A YAML value that does not parse is refused
- id: S2
  title: An empty or non-text YAML value
- id: S3
  title: A value that does not fit the field type
- id: S4
  title: Values that are accepted
- id: S5
  title: A schema error on the edited field
- id: S6
  title: Only errors of the edited field block a save
- id: S7
  title: A save for a missing field or revision is stale
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/edits/frontmatterEdit.ts
tested_in_files:
- test/core/edits/frontmatterEdit.test.ts
- test/integration/previewEditing.test.ts
- test/session/frontmatterOnce.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A writer sees an invalid value refused and nothing changed

### Normative behavior

When the host receives a frontmatter save whose YAML value does not parse or is empty, or whose value does not fit the field type or the schema, Markdown OKF Studio SHALL refuse it with the matching message and change nothing.

### Scenario S1 (nominal): A YAML value that does not parse is refused

- GIVEN a save with fieldValueFormat yaml and the text [
- WHEN the host plans the save
- THEN the answer is the error "Invalid YAML value: " followed by the parser message and the document is unchanged

### Scenario S2 (refusal): An empty or non-text YAML value

| Save with fieldValueFormat yaml | Answer |
| --- | --- |
| an empty or blank text | "Invalid YAML value: Enter a YAML value." |
| a non-text payload | "The YAML field value must be text." |

A save with the flush flag skips the parse refusal and keeps the typed text (see SwRS-MDOKFSTUDIO-FM-034).

### Scenario S3 (refusal): A value that does not fit the field type

| Save received for a schema field | Answer (the document is unchanged) |
| --- | --- |
| null for a field that is not nullable | "The frontmatter field is stale or its value does not match the schema." |
| paused for an enum field with the values draft and active | the same stale-field message |
| a text, date or time that is not a string; a boolean field that is not a boolean; a number that is not finite; a list that is not an array | the same stale-field message |

### Scenario S4 (boundary): Values that are accepted

| Save | Outcome |
| --- | --- |
| null for a nullable schema field | accepted |
| any value for a document without a schema | no type check applies and the value is written |

### Scenario S5 (refusal): A schema error on the edited field

| Save received | Answer (the document is unchanged) |
| --- | --- |
| a value that violates a constraint of the schema field | "Schema validation failed: " followed by the schema message |
| null for a nullable field that a conditional (if/then) rule requires to be set | "Schema validation failed: " followed by the schema message |
| a rename after which the field cannot be found in the re-analysis | "The renamed frontmatter field could not be validated." |
| null for a field whose conditional (if/then) rule does not apply because the condition is not met | not refused: the same null save is accepted and written |

### Scenario S6 (boundary): Only errors of the edited field block a save

| Situation | Outcome |
| --- | --- |
| the only error of the edited field is a broken link | the save is accepted |
| another field of the frontmatter has a schema error and a different field is edited with a valid value | the save is accepted |

### Scenario S7 (refusal): A save for a missing field or revision is stale

| Save received | Answer (the document is unchanged) |
| --- | --- |
| a field name absent from the current analysis | "The frontmatter field is stale or its value does not match the schema." |
| a document revision that differs from the revision of the document | the same stale-field message |
| an add of a name that already exists | the same stale-field message |

### Verification notes

- Method: test/core/edits/frontmatterEdit.test.ts (scenarios: YAML that does not parse, empty or non-text value, value that does not fit the field type, accepted values, schema error on the edited field, only errors of the edited field block a save, stale field; texts, dates and times must be strings, booleans booleans, numbers finite, lists arrays; conditional (if/then) rules apply through the analysis of the candidate text; only the edited field's issues with origin other than link are considered).
- Method: test/integration/previewEditing.test.ts (scenarios: schema error on the edited field, a conditional rule forbids null and the save is refused; the candidate document is analysed again with its conditional rules).
- Method: inspection of currentPreviewDocument (scenario: a stale document revision gets the stale-field message).
- Criteria: the host re-checks every save whatever the page sent; a refusal changes nothing and is shown in the field editor.
- Detail: a YAML value is refused with `Invalid YAML value: {parser message}`, and the other refusals use the message of the check that failed.

### Known issues

- Known issue: the stale-field message is shared by a stale render, a missing field, an add of an existing name and a type mismatch; the user cannot tell them apart.

### Related requirements

- SwRS-MDOKFSTUDIO-FM-034: a flush save skips the YAML, type and schema checks.
- SwRS-MDOKFSTUDIO-FM-029: the refusal of a rename to a used or invalid name.
- SwRS-MDOKFSTUDIO-FM-031: the refusal to remove a required field.
- SwRS-MDOKFSTUDIO-FM-036: a malformed save message is ignored without a reply.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-005](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-005.md): A writer edits metadata values in place with fitting controls
  - [StRS-MDOKFSTUDIO-FM-007](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-007.md): A writer keeps the source intact when editing a metadata field
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-013](../editing/SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
  - [SwRS-MDOKFSTUDIO-TRUST-013](../trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message reaches its handler only if the gate of its type passes
  - [SwRS-MDOKFSTUDIO-TRUST-011](../trust/SwRS-MDOKFSTUDIO-TRUST-011.md): A page message needs a registered type and a valid envelope
  - [SwRS-MDOKFSTUDIO-TRUST-003](../trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles page messages the same whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-016](../trust/SwRS-MDOKFSTUDIO-TRUST-016.md): Every page request is answered once or ends with a readable error
- Relates to:
  - [SwRS-MDOKFSTUDIO-FM-036](SwRS-MDOKFSTUDIO-FM-036.md): The host ignores a malformed frontmatter save message
<!-- okf:links:end -->
