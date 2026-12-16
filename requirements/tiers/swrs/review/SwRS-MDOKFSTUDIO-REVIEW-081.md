---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-081
uuid: 8aa460f2-b9be-472c-9008-c2a1b8a8eaf4
title: The review skill tells the agent which wait to use and when to stop it
description: When the agent follows the review skill, Markdown OKF Studio SHALL
  tell it to choose the stream wait when a tool wakes it on each output line and
  the one-shot wait as a blocking shell call otherwise, to start an ended stream
  again without the fresh option, and to stop the stream on leaving.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-008
relates_to:
- SwRS-MDOKFSTUDIO-REVIEW-054
scenarios:
- id: S1
  title: The skill chooses the wait by the agent's tools
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- skills/review/SKILL.md
tested_in_files:
- test/build/test_review_skill.py
default_owner_email: gaetan@xeberon.net
---

## The review skill tells the agent which wait to use and when to stop it

### Normative behavior

When the agent follows the review skill, Markdown OKF Studio SHALL tell it to choose the stream wait
when a tool wakes it on each output line and the one-shot wait as a blocking shell call otherwise,
to start an ended stream again without the fresh option, and to stop the stream on leaving.

### Scenario S1 (nominal): The skill chooses the wait by the agent's tools

- GIVEN the file `skills/review/SKILL.md`
- WHEN its procedure is read
- THEN it names the stream wait and the one-shot wait, and chooses the stream wait when a tool wakes the agent on each output line and the one-shot wait as a blocking shell call otherwise
- AND it starts an ended stream again without `--fresh`, and stops a running stream on leaving

### Verification notes

- Method: test. `test/build/test_review_skill.py` reads the shipped `skills/review/SKILL.md` (`test_skill_chooses_a_wait_by_the_agents_tools`).
- Criteria: the scenario above passes.
- Detail: The fresh option is --fresh; the stream wait is --stream.
- Detail: The declaration of the skill is SwRS-MDOKFSTUDIO-REVIEW-054.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-008](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-008.md): A writer reviews a Markdown document with an agent via its comments
- Relates to:
  - [SwRS-MDOKFSTUDIO-REVIEW-054](SwRS-MDOKFSTUDIO-REVIEW-054.md): The review skill declares its two forms and stays self-contained
<!-- okf:links:end -->
