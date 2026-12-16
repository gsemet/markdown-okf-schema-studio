---
type: SwRS
id: SwRS-MDOKFSTUDIO-FMSCHEMA-093
uuid: 67035266-7572-4390-ba66-77ba187dd439
title: A schema pattern that could stall the host is not run
description: When a schema pattern has a shape that can backtrack exponentially,
  or a value is longer than 2048 characters, the extension SHALL not match it,
  and SHALL show the field as not checked with a warning that names the pattern.
project: markdown-okf-schema-studio
scope: frontmatter-schema
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FMSCHEMA-010
scenarios:
- id: S1
  title: A catastrophic pattern is not run
- id: S2
  title: A value over 2048 characters is not matched
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/frontmatter/jsonSchema/kwValue.ts
- src/core/frontmatter/patternGuard.ts
tested_in_files:
- test/core/frontmatter/patternGuard.test.ts
- test/core/frontmatter/schemaValidatorParity.test.ts
default_owner_email: gaetan@xeberon.net
---

## A schema pattern that could stall the host is not run

### Normative behavior

When a schema pattern has a shape that can backtrack exponentially, or a value is longer than 2048 characters, the extension SHALL not match it, and SHALL show the field as not checked with a warning that names the pattern.

### Scenario: S1 A catastrophic pattern is not run

- GIVEN a schema pattern `^(a+)+$` and a field value of thirty `a` followed by `!`
- WHEN the frontmatter is validated
- THEN the field shows a warning that names the pattern and says it was not checked, the validation ends at once, and the other fields are still checked

### Scenario: S2 A value over 2048 characters is not matched

- GIVEN a schema pattern that is safe and a field value of 2049 characters
- WHEN the frontmatter is validated
- THEN the field shows the not-checked warning and the pattern is not run on the value

### Verification notes

- Method: unit test of the pattern guard and of the validation of a frontmatter (`test/core/frontmatter/patternGuard.test.ts`).
- Criteria: the unsafe shapes of the table are refused and the plain ones are run; the catastrophic value is answered at once with the warning.
- Boundary: the refusal is a static rule (a repeated group that holds a quantifier or alternatives that overlap, a backreference, a pattern over 1024 characters) plus the 2048-character cap on the value. It is not a proof: a polynomial pattern such as `.*.*.*x` still runs on a value of up to 2048 characters. A pattern refused by mistake only gives a warning.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FMSCHEMA-010](../../strs/frontmatter-schema/StRS-MDOKFSTUDIO-FMSCHEMA-010.md): Fields follow the schema and problems show on the field concerned
<!-- okf:links:end -->
