---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-054
uuid: 59baf752-001e-4547-8a16-97a1c8ff273e
title: The review skill declares its two forms and stays self-contained
description: Where the review skill is shipped, Markdown OKF Studio SHALL keep
  it declaring the name review and an argument hint that offers the inline form
  and files, within 160 lines, linking to no file outside its folder, and with
  two scripts that declare inline script metadata with no dependency and import
  only the standard library.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-008
relates_to:
- SwRS-MDOKFSTUDIO-REVIEW-081
scenarios:
- id: S1
  title: The skill folder is shaped as declared
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- skills/review/SKILL.md
tested_in_files:
- test/build/test_review_skill.py
---

## The review skill declares its two forms and stays self-contained

### Normative behavior

Where the review skill is shipped, Markdown OKF Studio SHALL keep it declaring the name review and an argument hint that offers the inline form and files, within 160 lines, linking to no file outside its folder, and with two scripts that declare inline script metadata with no dependency and import only the standard library.

### Scenario S1 (nominal): The skill folder is shaped as declared

- GIVEN the folder `skills/review/` of the repository
- WHEN its `SKILL.md` and its two scripts are read
- THEN the front matter has `name: review`, a `description` under 1024 characters and an `argument-hint` that contains `inline`; the file has at most 160 lines, no link that leaves the folder and no path into the repository (`src/`, `test/`, `requirements/`, `.agents/`); each script carries a PEP 723 block that parses as TOML with `dependencies = []` and imports only standard library modules

### Verification notes

- Method: test. `test/build/test_review_skill.py` reads the shipped files.
- Criteria: the scenario above passes.
- Detail: The guidance on the waits is SwRS-MDOKFSTUDIO-REVIEW-081.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-008](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-008.md): A writer reviews a Markdown document with an agent via its comments
- Relates to:
  - [SwRS-MDOKFSTUDIO-REVIEW-081](SwRS-MDOKFSTUDIO-REVIEW-081.md): The review skill tells the agent which wait to use and when to stop it
<!-- okf:links:end -->
