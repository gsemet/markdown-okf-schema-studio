---
type: StRS
id: StRS-MDOKFSTUDIO-REVIEW-019
uuid: 50c02ca2-4871-4e59-b23b-a3facdb06549
title: A writer reviews a Markdown document with an agent through its comments
description: When a writer starts the review skill on Markdown files and saves a
  comment or a remark in one of them, the agent SHALL wake with the change,
  answer in the agent chat or, for the inline form, as a reply in the comment
  thread, and wait again for the next change.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: The agent answers a comment and waits again
user_need: 'As a writer, I talk with a coding agent through the comments of my Markdown
  document: I save a comment, the agent answers within seconds, and I resolve the
  thread when I am satisfied.'
default_owner_email: gaetan@xeberon.net
derived_by:
- SwRS-MDOKFSTUDIO-REVIEW-232
- SwRS-MDOKFSTUDIO-REVIEW-233
- SwRS-MDOKFSTUDIO-REVIEW-234
---

## A writer reviews a Markdown document with an agent through its comments

### Normative behavior

When a writer starts the review skill on Markdown files and saves a comment or a remark in one of them, the agent SHALL wake with the change, answer in the agent chat or, for the inline form, as a reply in the comment thread, and wait again for the next change.

### Preserved stakeholder intent

As a writer, I talk with a coding agent through the comments of my Markdown document: I save a comment, the agent answers within seconds, and I resolve the thread when I am satisfied.

### Rationale and constraints

- The loop needs only `uv` (or Python 3.11 or later): the watcher and the comment CLI use the standard library alone.
- The agent never opens, resolves or deletes a thread: the writer resolves it.
- The Studio extension is not needed to run the loop; it shows the replies in the preview.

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
   - SwRS-MDOKFSTUDIO-REVIEW-234: the skill declares its two forms and names the files to watch
2. The agent waits for a change
   - SwRS-MDOKFSTUDIO-REVIEW-232: the watcher reports the saved comment with its diff once the file is quiet
   - Option SwRS-MDOKFSTUDIO-REVIEW-232 (refusal): a file that cannot be read stops the review before any wait
3. The agent holds the change
   - SwRS-MDOKFSTUDIO-REVIEW-233: the comment CLI writes the reply in the thread and leaves it open
   - Option SwRS-MDOKFSTUDIO-REVIEW-233 (refusal): a reply it cannot write leaves the file unchanged
4. The thread holds the agent's reply, and the agent waits again

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-REVIEW-232](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-232.md): The watcher reports a quiet change with its diff against what it last reported
  - [SwRS-MDOKFSTUDIO-REVIEW-233](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-233.md): The comment CLI lists a thread with its code or picture target and replies in the format Studio reads, leaving it open
  - [SwRS-MDOKFSTUDIO-REVIEW-234](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-234.md): The review skill declares its two forms and stays self-contained
<!-- okf:links:end -->
