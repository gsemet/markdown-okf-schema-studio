---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-234
uuid: 59baf752-001e-4547-8a16-97a1c8ff273e
title: The review skill declares its two forms and stays self-contained
description: The review skill SHALL declare the name review and an argument hint
  that offers the inline form and files, hold at most 160 lines, and link to no
  file outside its folder, and its two scripts SHALL declare inline script
  metadata with no dependency and import only the standard library; the skill
  SHALL name the stream wait and the one-shot wait, choose the stream wait when
  a tool wakes the agent on each output line and the one-shot wait as a blocking
  shell call otherwise, start an ended stream again without `--fresh`, and stop
  the stream on leaving.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-019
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

The review skill SHALL declare the name review and an argument hint that offers the inline form and files, hold at most 160 lines, and link to no file outside its folder, and its two scripts SHALL declare inline script metadata with no dependency and import only the standard library.

The skill SHALL name the stream wait and the one-shot wait, choose the stream wait when a tool wakes the agent on each output line and the one-shot wait as a blocking shell call otherwise, start an ended stream again without `--fresh`, and stop the stream on leaving.

### Scenario S1 (nominal): The skill folder is shaped as declared

- GIVEN the folder `skills/review/` of the repository
- WHEN its `SKILL.md` and its two scripts are read
- THEN the front matter has `name: review`, a `description` under 1024 characters and an `argument-hint` that contains `inline`; the file has at most 160 lines, no link that leaves the folder and no path into the repository (`src/`, `test/`, `requirements/`, `.agents/`); each script carries a PEP 723 block that parses as TOML with `dependencies = []` and imports only standard library modules; the skill names the stream wait and the one-shot wait, chooses the stream wait when a tool wakes the agent on each output line and the one-shot wait as a blocking shell call otherwise, starts an ended stream again without `--fresh`, and stops the stream on leaving

### Verification notes

- Method: test. `test/build/test_review_skill.py` reads the shipped files.
- Criteria: the scenario above passes.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-019](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-019.md): A writer reviews a Markdown document with an agent through its comments
<!-- okf:links:end -->
