---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-037
uuid: ba1782a0-8e29-4067-9e9e-3efc640d6fa1
title: The requirements lint refuses a statement of the wrong form
description: "When the requirements lint runs, Markdown OKF Studio SHALL fail it on
  an in-force requirement whose description does not hold exactly one obligation keyword
  or holds more than 60 words, unless the exception list names that requirement for
  that rule."
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-002
scenarios:
- id: S1
  title: A bundle with no blocking warning passes
- id: S2
  title: Two SHALLs fail
- id: S3
  title: No SHALL fails
- id: S4
  title: 61 words fail
- id: S5
  title: 60 words pass
- id: S6
  title: An exception entry removes the warning
- id: S7
  title: A bad exception line fails the script
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/check_requirement_wording.py
tested_in_files:
- test/build/test_check_requirement_wording.py
default_owner_email: gaetan@xeberon.net
---

## The requirements lint refuses a statement of the wrong form

### Normative behavior

When the requirements lint runs, Markdown OKF Studio SHALL fail it on an in-force requirement whose
description does not hold exactly one obligation keyword or holds more than 60 words, unless the
exception list names that requirement for that rule.

### Scenario S1 (nominal): A bundle with no blocking warning passes

- GIVEN a requirements bundle whose in-force requirements each hold one SHALL in at most 60 words, and a title or description that breaks the three other rules
- WHEN the requirements lint runs with --strict
- THEN it exits 0 and prints the warnings of implementation-detail, title-length and title-imperative

### Scenario S2 (refusal): Two SHALLs fail

- GIVEN a requirement whose description holds two SHALL
- WHEN the requirements lint runs with --strict
- THEN it exits 1 and prints a one-shall warning naming the requirement

### Scenario S3 (refusal): No SHALL fails

- GIVEN a requirement whose description holds no SHALL
- WHEN the requirements lint runs with --strict
- THEN it exits 1 and prints a one-shall warning naming the requirement

### Scenario S4 (refusal): 61 words fail

- GIVEN a requirement whose description holds 61 words
- WHEN the requirements lint runs with --strict
- THEN it exits 1 and prints a description-length warning naming the requirement

### Scenario S5 (boundary): 60 words pass

- GIVEN a requirement whose description holds exactly 60 words and one SHALL
- WHEN the requirements lint runs with --strict
- THEN it exits 0 and prints no warning for it

### Scenario S6 (nominal): An exception entry removes the warning

- GIVEN a requirement with two SHALL and an exception line naming it for one-shall with a reason
- WHEN the script runs, with or without --strict
- THEN it prints no warning for the requirement, counts one exception in its summary and exits 0

### Scenario S7 (refusal): A bad exception line fails the script

- GIVEN an exception line with no reason, with another rule than the two, or naming an unknown or no longer breaking requirement
- WHEN the script runs
- THEN it prints the file, the line number and the detail, and exits 1, with or without --strict

### Verification notes

- Method: test/build/test_check_requirement_wording.py: the prepared texts for two SHALLs, no SHALL, 61 words and 60 words, a prepared exception list and a prepared malformed one, the shipped bundle run with --strict, and a case that reads the justfile for the requirements-lint recipe.
- Criteria: the recipe requirements-lint passes --strict to scripts/check_requirement_wording.py; the script reads scripts/requirement-wording-exceptions.txt (or the file of the option --exceptions); the summary line names which rules block, which warn, and the number of exceptions applied.
- Statement details: the obligation keyword is SHALL; the three other rules (implementation-detail, title-length, title-imperative) stay warnings and are never exempted; each exception entry is named in its pull request for the owner's review.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-002](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-002.md): A maintainer ships a version after green checks and reviewed notes
<!-- okf:links:end -->
