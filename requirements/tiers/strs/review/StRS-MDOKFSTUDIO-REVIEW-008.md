---
type: StRS
id: StRS-MDOKFSTUDIO-REVIEW-008
uuid: 50c02ca2-4871-4e59-b23b-a3facdb06549
title: A writer reviews a Markdown document with an agent via its comments
description: When a writer starts the review skill on Markdown files and saves a
  comment or a remark in one of them, Markdown OKF Studio SHALL wake the agent
  with the change, let it answer in the agent chat or, for the inline form, as a
  reply in the comment thread, and wait again for the next change.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: The agent answers a comment and waits again
user_need: A writer needs to talk with a coding agent through the comments of a
  Markdown document, by saving a comment, getting the agent's answer within
  seconds and resolving the thread when satisfied, so that a review with an
  agent is a conversation in the document.
default_owner_email: gaetan@xeberon.net
derived_by:
- SwRS-MDOKFSTUDIO-REVIEW-052
- SwRS-MDOKFSTUDIO-REVIEW-053
- SwRS-MDOKFSTUDIO-REVIEW-054
- SwRS-MDOKFSTUDIO-REVIEW-080
- SwRS-MDOKFSTUDIO-REVIEW-081
- SwRS-MDOKFSTUDIO-REVIEW-086
tested_in_files:
- test/core/comments/reviewSkillReply.test.ts
accepted_in_files:
- test/integration/acceptance/review-annotations.acceptance.ts
---

## A writer reviews a Markdown document with an agent via its comments

### Normative behavior

When a writer starts the review skill on Markdown files and saves a comment or a remark in one of
them, Markdown OKF Studio SHALL wake the agent with the change, let it answer in the agent chat or,
for the inline form, as a reply in the comment thread, and wait again for the next change.

### Preserved stakeholder intent

A writer needs to talk with a coding agent through the comments of a Markdown document, by saving a
comment, getting the agent's answer within seconds and resolving the thread when satisfied, so that
a review with an agent is a conversation in the document.

### Rationale and constraints

- The loop needs only `uv` (or Python 3.11 or later): the watcher and the comment CLI use the standard library alone.
- The agent never opens, resolves or deletes a thread: the writer resolves it.
- The Studio extension is not needed to run the loop; it shows the replies in the preview.
- The agent is woken by the watcher of the review skill and answers through the comment command of the skill.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Agent
    participant Watcher as Watcher script
    participant File as Markdown file
    Writer->>Agent: start the review skill on the file
    Agent->>Watcher: wait for a change
    Writer->>File: save a comment
    Watcher-->>Agent: the change as a diff, after the delay
    Agent->>File: reply in the thread
    Agent->>Watcher: wait again
    Writer->>File: resolve the thread
```

### Main paths

#### Path S1: The agent answers a comment and waits again

1. The writer starts the review skill on a Markdown file
   - SwRS-MDOKFSTUDIO-REVIEW-054: the skill declares its two forms and names the files to watch
2. The agent waits for a change
   - SwRS-MDOKFSTUDIO-REVIEW-081: the skill tells the agent which wait to use and when to stop it
   - SwRS-MDOKFSTUDIO-REVIEW-052: the watcher reports the saved comment with its diff once the file is quiet
   - Option SwRS-MDOKFSTUDIO-REVIEW-052 (refusal): a file that cannot be read stops the review before any wait
3. The agent holds the change
   - SwRS-MDOKFSTUDIO-REVIEW-080: the comment CLI lists the threads with their target
   - SwRS-MDOKFSTUDIO-REVIEW-053: the comment CLI writes the reply in the thread and leaves it open
   - SwRS-MDOKFSTUDIO-REVIEW-086: the skill limits what the watched file can make the agent do
   - Option SwRS-MDOKFSTUDIO-REVIEW-053 (refusal): a reply it cannot write leaves the file unchanged
4. The thread holds the agent's reply, and the agent waits again

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-REVIEW-052](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-052.md): The watcher reports a quiet change with its diff
  - [SwRS-MDOKFSTUDIO-REVIEW-053](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-053.md): The comment CLI replies in the format Studio reads
  - [SwRS-MDOKFSTUDIO-REVIEW-054](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-054.md): The review skill declares its two forms and stays self-contained
  - [SwRS-MDOKFSTUDIO-REVIEW-080](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-080.md): The comment CLI lists threads with their target
  - [SwRS-MDOKFSTUDIO-REVIEW-081](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-081.md): The review skill tells the agent which wait to use and when to stop it
  - [SwRS-MDOKFSTUDIO-REVIEW-086](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-086.md): The review skill limits what a watched file can make the agent do
<!-- okf:links:end -->
