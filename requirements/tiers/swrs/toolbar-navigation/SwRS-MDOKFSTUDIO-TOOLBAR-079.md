---
type: SwRS
id: SwRS-MDOKFSTUDIO-TOOLBAR-079
uuid: c5136286-bbe8-4b58-b647-2355a863c436
title: "Links in view are looked up in bounded batches"
description: "When a link with a navigation request scrolls into view, the extension
  SHALL ask the host once for the target of its request, in previewLinkDiscover messages
  of at most 64 requests, and the host answers with previewLinkTargets that lists,
  for each request in order, its kind and its path (relative to the root that holds
  the target, never an absolute path) or reason; the host accepts a previewLinkDiscover
  message only when its requests are an array of at most 64 strings of at most 4096
  characters each."
project: markdown-okf-schema-studio
scope: toolbar-navigation
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TOOLBAR-011
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-005
- SwRS-MDOKFSTUDIO-TRUST-065
- SwRS-MDOKFSTUDIO-TRUST-052
scenarios:
- id: S1
  title: Link scrolls in
- id: S2
  title: Same request twice
- id: S3
  title: Batches of at most 64
- id: S4
  title: Requests that are not looked up
- id: S5
  title: Search by name
- id: S6
  title: Content replaced
- id: S7
  title: The host answers each request
- id: S8
  title: No answer for another render
- id: S9
  title: A failed discovery
- id: S10
  title: Links are asked again when the reader returns
- id: S11
  title: Requests within the bounds
- id: S12
  title: Requests over the bounds or of the wrong kind
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/protocol/pageToHost.ts
- src/page/modules/linkNavigation.ts
- src/session/features/links.ts
tested_in_files:
- test/core/protocol/pageStateMessages.test.ts
- test/page/modules/linkNavigation.test.ts
- test/page/modules/toolbarReq.requirements.test.ts
- test/session/eventFanOut.test.ts
- test/session/toolbarReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-TOOLBAR-083
---

## Links in view are looked up in bounded batches

### Normative behavior

When a link with a navigation request scrolls into view, the extension SHALL ask the host once for the target of its request, in previewLinkDiscover messages of at most 64 requests, and the host answers with previewLinkTargets that lists, for each request in order, its kind and its path or reason; the host accepts a previewLinkDiscover message only when its requests are an array of at most 64 strings of at most 4096 characters each. When the host looks for a file by name to answer a request, it SHALL skip the folders node_modules, .git, _build, .venv and venv, SHALL NOT apply the VS Code files.exclude setting (an explicit exclude replaces it, so files hidden by files.exclude can be found), and SHALL stop at 50 matching files per root, so a name matching more files may be truncated before it is resolved or reported as ambiguous.

### Scenario S1 (nominal): Link scrolls in

- GIVEN a long document with a link below the fold
- WHEN the link intersects the viewport
- THEN its request is sent once in a previewLinkDiscover message and the link is no longer observed

### Scenario S2 (boundary): Same request twice

- GIVEN two links with the same request
- WHEN both come into view
- THEN the request is sent once

### Scenario S3 (boundary): Batches of at most 64

| Requests waiting | Outcome |
| --- | --- |
| 130 distinct requests in view | three messages carry 64, 64 and 2 requests |
| three requests | one message carries three requests |

### Scenario S4 (refusal): Requests that are not looked up

| Link request or page | Outcome |
| --- | --- |
| #section | no previewLinkDiscover is sent for it |
| okf-link:... | no previewLinkDiscover is sent for it |
| https://x and http://x | no previewLinkDiscover is sent for them |
| mailto:a@b | no previewLinkDiscover is sent for it |
| other.md (relative link) | its request is sent when it comes into view |
| a page whose window has no IntersectionObserver | no discovery message is sent and clicks still reach the host (see SwRS-MDOKFSTUDIO-TOOLBAR-077) |
| a page with the observer, a link that intersects | its request is sent |

### Scenario S5 (boundary): Search by name

| Given | Outcome |
| --- | --- |
| a target named in a request that exists only below node_modules, .git, _build, .venv or venv | not found |
| a target hidden by the files.exclude setting | found |
| a name matching more than 50 files under one root | the search stops at 50 files; the answer may differ from the full set |

### Scenario S6 (boundary): Content replaced

| Input | Outcome |
| --- | --- |
| The page content is replaced and the rescan finds new links | The new links are observed; a link still in the content is not observed twice |
| Links of the old content are gone from the page | The observer releases them, so they are not kept alive |

### Scenario S7 (nominal): The host answers each request

- GIVEN requests for an existing file, a missing file and a javascript: link
- WHEN the host answers
- THEN previewLinkTargets lists a local target with its relative path and two blocked targets with their reasons, in the order of the requests

### Scenario S8 (refusal): No answer for another render

| Given | Outcome |
| --- | --- |
| a discovery of an older request id, or of another document or revision than the host's render | no previewLinkTargets is sent |
| a discovery in flight when a new render is shown | no answer is sent when the resolution ends |

### Scenario S9 (refusal): A failed discovery

| Given | Outcome |
| --- | --- |
| a request whose resolution raises an error | the warning "Preview link discovery failed: {error}" is shown and nothing is answered for the batch |
| a preview closed meanwhile, when the error is raised | no warning is shown |

### Scenario S10 (nominal): Links are asked again when the reader returns

| Given | When | Then |
| --- | --- | --- |
| a link already looked up and a file created or deleted since | the preview window regains focus or the preview becomes visible again | the requests of the links in view are sent again and the tooltip and the warning icon follow the answer |

### Known issues

- Known issue: a link name matching more than 50 files under one root is resolved from the first 50 found, not from all of them.
- Known issue: while the preview stays focused and visible, a file created or deleted meanwhile is not noticed; the links are asked again only when the focus or the visibility comes back, or when the page is replaced.

### Scenario S11 (nominal): Requests within the bounds

| Input | Outcome |
| --- | --- |
| 64 requests of 4096 characters | the message is accepted (the limit) |
| an empty array | accepted |

### Scenario S12 (refusal): Requests over the bounds or of the wrong kind

| Input | Outcome |
| --- | --- |
| 65 requests | refused |
| a request of 4097 characters | refused |
| a number among the requests | refused |
| a value that is not an array | refused |

### Related requirements

- SwRS-MDOKFSTUDIO-TOOLBAR-085: how the page marks the links with the answer.

### Verification notes

- Method: test/page/modules/linkNavigation.test.ts (link discovery waits for the viewport and deduplicates bounded batches; anchor and external requests are not asked; same request twice; 130 links in batches of 64).
- Method: test/page/modules/linkNavigation.test.ts ("T22: rescan unobserves the links that the replaced content detached" and "T22: rescan keeps observing the links that are still in the content": content replaced).
- Method: test/page/modules/toolbarReq.requirements.test.ts (without an intersection observer no link is looked up and clicks still reach the host).
- Method: test/session/toolbarReq.requirements.test.ts (the host answers a discovery with one target per request, in order; a discovery of another render gets no answer; a failed discovery shows a warning and sends no answer).
- Method: test/session/eventFanOut.test.ts (the search for a link target skips node_modules, .git, _build, .venv and venv and returns at most 50 files).
- Criteria: each request string is sent at most once per page until the window regains focus or the preview becomes visible, which forgets what was asked; each message holds at most 64 requests; the search passes DISCOVERY_EXCLUDE and MAX_DISCOVERED_FILES (src/session/features/links.ts) to findFiles; the skip pattern is the start of the request; one target per request in the order of the request; no previewLinkTargets after the render changed; showWarning is called once per failed batch.
- Method: test/core/protocol/pageStateMessages.test.ts (both scenarios: the page-state validators accept exactly what the frozen validator accepted; the empty array row is by code only)
- Criteria: requests.length <= 64 and every request is a string of at most 4096 characters.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TOOLBAR-011](../../strs/toolbar-navigation/StRS-MDOKFSTUDIO-TOOLBAR-011.md): Links open the right target, show where they lead, or are refused with a reason
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-005](../trust-security/SwRS-MDOKFSTUDIO-TRUST-005.md): The host handles the page messages of every preview, whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-065](../trust-security/SwRS-MDOKFSTUDIO-TRUST-065.md): A page message is matched to the shown render or document by the gate of its type
  - [SwRS-MDOKFSTUDIO-TRUST-052](../trust-security/SwRS-MDOKFSTUDIO-TRUST-052.md): Every page message has a registered type and a valid envelope before any handler runs
- Supersedes:
  - [SwRS-MDOKFSTUDIO-TOOLBAR-083](SwRS-MDOKFSTUDIO-TOOLBAR-083.md): The host accepts discovery messages of bounded size
<!-- okf:links:end -->
