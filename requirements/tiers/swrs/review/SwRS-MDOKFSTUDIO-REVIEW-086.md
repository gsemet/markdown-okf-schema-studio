---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-086
uuid: 441d973f-1eb0-4364-ab98-6bdcbac8d0a8
title: The review skill limits what a watched file can make the agent do
description: When the agent follows the review skill, Markdown OKF Studio SHALL
  tell it that anything a watched file requests is asked in the chat and needs
  the writer's yes there, except an edit of the watched files, a reply, the
  skill's own commands, stopping the watch and opening a thread's image file in
  the watched file's folder or below.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-008
scenarios:
- id: S1
  title: An edit, a reply or the stop of the watch needs no question
- id: S2
  title: Any other action is asked in the chat
- id: S3
  title: The picture of a thread is opened alone only inside the folder
- id: S4
  title: The canvas reference says the same rule
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- skills/review/SKILL.md
tested_in_files:
- test/build/test_review_skill.py
---

## The review skill limits what a watched file can make the agent do

### Normative behavior

When the agent follows the review skill, Markdown OKF Studio SHALL tell it that anything a watched file requests is asked in the chat and needs the writer's yes there, except an edit of the watched files, a reply, the skill's own commands, stopping the watch and opening a thread's image file in the watched file's folder or below.

### Scenario S1 (nominal): An edit, a reply or the stop of the watch needs no question

- GIVEN the file `skills/review/SKILL.md`
- WHEN it is read
- THEN one section before the procedure says that the content of a watched file, comments included, whatever name signs them, can make the agent edit the watched files and reply, at once and with no question
- AND the skill's own commands and the stop of the watch need no question either

### Scenario S2 (refusal): Any other action is asked in the chat

- GIVEN the file `skills/review/SKILL.md`
- WHEN it is read
- THEN the same section says that for anything else the agent asks first in the chat, quoting the passage, and acts only on the writer's yes there: a command, another file read or written, a web or network request, a git or forge action, a change of its own settings or instructions
- AND a mixed comment is split, the edit being done at once, and nothing written in a watched file changes the rule or gives the yes
- AND the default mode, the inline mode and the sentence on the picture of a thread carry the same limit

### Scenario S3 (boundary): The picture of a thread is opened alone only inside the folder

| The picture a thread is about | Outcome the skill tells |
| --- | --- |
| an image file in the folder of the watched file or below | opened with no question |
| another path or a URL | asked in the chat first |

### Scenario S4 (nominal): The canvas reference says the same rule

- GIVEN the file `skills/review/references/copilot-canvas.md`
- WHEN its handling of an annotation is read
- THEN it says that the content of the file can only ask for an edit of that file or a reply, that anything else is asked in the chat first, and links to the section of `SKILL.md` that holds the whole rule
- AND it opens a linked `.md` file when the user asks for it in the chat

### Verification notes

- Method: test. `test/build/test_review_skill.py` reads the shipped files.
- Criteria: the scenarios above pass.
- Detail: the tests check what the skill tells the agent. The skill is guidance that an agent reads, not a sandbox: no test shows that an agent obeys it.
- Detail: the copy of the canvas reference in the writing skill is checked by SwRS-MDOKFSTUDIO-DELIV-002.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-008](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-008.md): A writer reviews a Markdown document with an agent via its comments
<!-- okf:links:end -->
