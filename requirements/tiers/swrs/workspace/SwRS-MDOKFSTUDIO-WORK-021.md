---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-021
uuid: e2040907-b4c5-42c4-a6b1-18da714165dc
title: "A burst of reading-state reports reaches the host as few states"
description: "When the page reports its reading state while the reader scrolls, Markdown
  OKF Studio SHALL write the state and post it at a bounded rate, the last state always
  reaching the host, and record each valid report for the preview's document."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-005
- StRS-MDOKFSTUDIO-WORK-006
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-011
- SwRS-MDOKFSTUDIO-TRUST-013
relates_to:
- SwRS-MDOKFSTUDIO-WORK-060
scenarios:
- id: S1
  title: Scroll burst
- id: S2
  title: Hidden page
- id: S3
  title: The host records the state of a report
- id: S4
  title: Invalid state report
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/pageHost.ts
- src/session/features/viewState.ts
- src/session/previewManager.ts
tested_in_files:
- test/core/protocol/pageToHost.test.ts
- test/host/lifeReq.requirements.test.ts
- test/integration/lifecycle.test.ts
- test/page/pageTimers.test.ts
default_owner_email: gaetan@xeberon.net
---

## A burst of reading-state reports reaches the host as few states

### Normative behavior

When the page reports its reading state while the reader scrolls, Markdown OKF Studio SHALL write
the state and post it at a bounded rate, the last state always reaching the host, and record each
valid report for the preview's document.

### Scenario S1 (nominal): Scroll burst
- GIVEN forty scroll frames in 100 ms
- WHEN the state is written
- THEN the first write goes through at once, one more follows with the last state, and previewScroll messages are never delayed

### Scenario S2 (boundary): Hidden page
- GIVEN a held-back state and the page becoming hidden
- WHEN the visibility changes
- THEN the held-back state is written and posted at once

### Scenario S3 (nominal): The host records the state of a report
- GIVEN a previewState with line 4 and scroll 88 for the current render
- WHEN the host receives it
- THEN the preview's state holds sourceLine 4 and scrollTop 88; a previewScroll, a previewReveal and a previewRefresh also carry the state and record it the same way; the Description and frontmatter states it reports go to the panel's carried state (SwRS-MDOKFSTUDIO-FM-021), and the workspace Description choice is written only for a report that says the reader pressed that toggle (viewToggle descriptions)

### Scenario S4 (refusal): Invalid state report
| Input | Outcome |
| --- | --- |
| a report whose state does not parse, or names another document | the recorded state is unchanged |
| a report with a line below 1 or not a safe integer, or a negative or non-finite scrollTop | the envelope check drops the message without a visible change (see SwRS-MDOKFSTUDIO-TRUST-011) |
| a sourceLine or scrollTop that fails the host's own parse | that field is left out of the recorded state |
| focusedBlockId longer than 200 characters, or selectedText longer than 4096 characters | that field is left out of the recorded state |
| openDisclosures | only safe integers from 0 to 9999 are kept, at most the first 100 |
| descriptionsCollapsed not a boolean | the previous Description state is kept |
| frontmatterCollapsed not a boolean | the carried frontmatter state is kept |
| viewToggle other than descriptions or frontmatter | ignored: nothing is written to the workspace |

### Verification notes

- Method: test/integration/lifecycle.test.ts (scenario 3: sourceLine and scrollTop after previewState)
- Method: scenario 4 is checked by reading parsePreviewPanelState in src/core/state/previewState.ts and hasValidStateFields in src/core/protocol/pageToHost.ts ; the field bounds, the other-document case and the dropped fields are checked in test/host/lifeReq.requirements.test.ts ("a state report records its fields within bounds ...", "a state report that names another document ...")
- Criteria: STATE_THROTTLE_MS is 100 and the last state always reaches the host; preview.state equals the parsed state of the message; session.state is the remembered state of the returned-to document when its render builds its context, and initialAnchor is the stored anchor when it names that document; size never exceeds 200 and the order is least to most recent.
- Statement details (scenario S1): the state is written and previewState is posted at most once per 100 ms.
- Statement detail moved out: the restore of a document's state and its bound of 200 documents are the behaviour of their own SwRS (see SwRS-MDOKFSTUDIO-WORK-060).

### Known issues

- Known issue: a previewReady whose descriptionsCollapsed is not a boolean leaves the workspace choice unchanged, but the recorded state of the session loses that field (undefined) instead of keeping the previous Description state.

### Related requirements
- SwRS-MDOKFSTUDIO-WORK-019: previewScroll and previewReveal, which also report the state
- SwRS-MDOKFSTUDIO-WORK-020: the anchor that a new render starts at
- SwRS-MDOKFSTUDIO-WORK-060: the restore of the state of a document the reader switches back to, within 200 documents

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-005](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-005.md): A writer sees both panes scroll together and keep the reading place
  - [StRS-MDOKFSTUDIO-WORK-006](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-006.md): A reader finds previews and view choices again after a reload
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-011](../trust/SwRS-MDOKFSTUDIO-TRUST-011.md): A page message needs a registered type and a valid envelope
  - [SwRS-MDOKFSTUDIO-TRUST-013](../trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message reaches its handler only if the gate of its type passes
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-060](SwRS-MDOKFSTUDIO-WORK-060.md): Markdown OKF Studio restores the reading state of recent documents
<!-- okf:links:end -->
