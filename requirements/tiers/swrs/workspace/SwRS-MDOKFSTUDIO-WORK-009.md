---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-009
uuid: 814e0d2d-613b-48b7-9872-605651f27cd7
title: "Each preview has its own session and state"
description: "When several previews are open, Markdown OKF Studio SHALL give each
  its own session with its own document, render queue, file watchers and reading state."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-001
- StRS-MDOKFSTUDIO-WORK-006
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-WORK-058
scenarios:
- id: S1
  title: Two previews
- id: S2
  title: Same document twice
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/sessionFactory.ts
tested_in_files:
- test/host/lifeReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## Each preview has its own session and state

### Normative behavior

When several previews are open, Markdown OKF Studio SHALL give each its own session with its own
document, render queue, file watchers and reading state.

### Scenario S1 (nominal): Two previews

- GIVEN a side preview of a.md and an Open With tab of b.md
- WHEN a.md changes
- THEN only the side preview renders again and only its queue shows a state

### Scenario S2 (nominal): Same document twice

- GIVEN the side preview and an Open With tab both show a.md
- WHEN a.md changes
- THEN both render the new text, each on its own schedule

### Verification notes

- Method: test/integration/serializer.test.ts asserts two live sessions (getLivePreviewRolesForTests length 2) and, for two restored panels, the roles [false, true] (followsActiveEditor) and the older title (two restored panels coexist); the independence of the queues and watchers (two previews, same document twice) is by reading createSession; the single restored panel is checked in test/host/lifeReq.scenarios.requirements.test.ts; the render of only the previews that show a changed file is checked in test/host/lifeReq.requirements.test.ts.
- Criteria: manager.sessions() holds one session per panel and each owns a BuildQueue and a watcher; getLivePreviewRolesForTests returns followsActiveEditor [false, true].

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-058: only the newest restored panel follows the active editor

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-001](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-001.md): A writer opens previews beside the editor or as tabs
  - [StRS-MDOKFSTUDIO-WORK-006](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-006.md): A reader finds previews and view choices again after a reload
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-058](SwRS-MDOKFSTUDIO-WORK-058.md): Markdown OKF Studio lets the newest restored panel follow the editor
<!-- okf:links:end -->
