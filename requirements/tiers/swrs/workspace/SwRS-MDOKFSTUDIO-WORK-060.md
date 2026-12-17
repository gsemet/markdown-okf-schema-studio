---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-060
uuid: 2921532d-78ad-4bd4-a416-6947df62ba23
title: Markdown OKF Studio restores the reading state of recent documents
description: When the reader switches back to a document, Markdown OKF Studio
  SHALL restore its reading state, keeping the state of the 200 most recently
  used documents.
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-005
annotation_exemption: false
exemption_reason:
relates_to:
- SwRS-MDOKFSTUDIO-WORK-021
scenarios:
- id: S1
  title: Switching back to a document restores its state
- id: S2
  title: The 200 most recent documents
derived_by: []
implemented_in_files:
- src/core/state/boundedState.ts
tested_in_files:
- test/core/state/boundedState.test.ts
- test/host/lifeReq.requirements.test.ts
- test/page/pageTimers.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio restores the reading state of recent documents

### Normative behavior

When the reader switches back to a document, Markdown OKF Studio SHALL restore its reading state, keeping the state of the 200 most recently used documents.

### Scenario S1 (nominal): Switching back to a document restores its state
| Input | Outcome |
| --- | --- |
| a preview scrolled to line 80 of A, with a focused block and open sections, then switched to B (which reported no scroll anchor) and back to A | A renders again with its scroll line 80 through the stored anchor and with the focused block, the selection, the open sections and the Description state it had |
| a document never shown in this preview | it starts fresh, with no remembered state |
| the same sequence, but B's page reported its own scroll anchor | the scroll line of A is not kept; with a following preview the render starts at the editor's first visible line |

### Scenario S2 (boundary): The 200 most recent documents
| Input | Outcome |
| --- | --- |
| 200 remembered documents and a state stored for a 201st | the least recently used entry is gone |
| the oldest entry is read before the 201st is stored | the entry that was read is kept and the next oldest is evicted; a peek does not protect an entry |
| a state stored again for a remembered document | the entry becomes the most recent and the map does not grow |
| a capacity that is not valid | rejected; the default capacity is 200 |

### Verification notes

- Method: test/host/lifeReq.requirements.test.ts (scenario 5: "switching back to a document brings back its remembered state", the session path A to line 80 with a focused block and an open section, B, back to A)
- Method: test/core/state/boundedState.test.ts (scenario 6: "evicts the least recently set entry once the cap is exceeded", "reading an entry protects it from eviction, peek does not", "default capacity is 200 and rejects invalid capacities", "overwriting a key refreshes it and never grows the map")

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-021: the reading state saved at most once per 100 ms

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-005](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-005.md): A writer sees both panes scroll together and keep the reading place
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-021](SwRS-MDOKFSTUDIO-WORK-021.md): A burst of reading-state reports reaches the host as few states
<!-- okf:links:end -->
