---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-004
uuid: 3d7d7c0f-a2a8-4082-b017-dc68c89fb1b0
title: "A long render or comment work never blocks the text editor"
description: "When a preview renders a document or does the comment work of one in the
  VS Code host, Markdown OKF Studio SHALL keep the text editor responsive during that
  work, keep its background thread while a preview is visible, and still do it when
  no background thread can start."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-003
relates_to:
- SwRS-MDOKFSTUDIO-WORK-057
scenarios:
- id: S1
  title: A long render leaves the host free
- id: S3
  title: No background thread can run
- id: S4
  title: Comment work leaves the host free
- id: S5
  title: The background thread stays while a preview is visible
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFileSource.ts
- src/host-memory/endpointRenderer.ts
- src/host-vscode/activation.ts
- src/host-vscode/vscodeHost.ts
- src/node-services/renderWorker.ts
- src/session/features/commentAnswers.ts
- src/session/features/commentWork.ts
- src/session/previewManager.ts
- src/session/sessionFactory.ts
tested_in_files:
- test/core/render/renderPipeline.test.ts
- test/host-memory/endpointRenderer.test.ts
- test/host-web/webWorker.test.ts
- test/host/workerStart.test.ts
- test/node-services/renderWorker.test.ts
- test/session/commentHostThread.test.ts
- test/session/commentWorkerHosts.test.ts
- test/session/previewVisibility.test.ts
default_owner_email: gaetan@xeberon.net
---

## A long render or comment work never blocks the text editor

### Normative behavior

When a preview renders a document or does the comment work of one in the VS Code host, Markdown OKF
Studio SHALL keep the text editor responsive during that work, keep its background thread while a
preview is visible, and still do it when no background thread can start.

### Scenario S1 (nominal): A long render leaves the host free

- GIVEN a preview of an 11,000-line document in the VS Code host
- WHEN an edit triggers a render
- THEN the text editor stays responsive while the render runs, and the preview shows the same HTML, diagnostics and dependencies as any other render

### Scenario S3 (refusal): No background thread can run

| Input | Outcome |
| --- | --- |
| the worker script is missing or the thread fails before it is ready | the render, and every later one, still completes with the same output |
| a thread that was ready dies during a render | that render fails with the reason; after three such deaths in a row renders still complete |

### Scenario S4 (nominal): Comment work leaves the host free

The comment work is what reads or plans on the whole document: listing its threads, creating,
replying to, resolving, reopening, deleting and retargeting one, moving one from a comments file,
and placing a new-comment box.

| Input | Outcome |
| --- | --- |
| a comment work on a long document that holds many threads | the text editor stays responsive; the page is told, and the document is written, what the host would have computed |
| a person's comment action, a render and a listing of the threads wait for the thread | the action runs first, then the render, then the listing |
| a listing that waits is of a text that is no longer the current one | it is dropped |
| a render is aborted while comment work waits | the comment work runs on the next thread |
| the document changes while a comment action is planned | it is planned again on the new text, three attempts in all, then refused with its message |
| the thread dies during a comment work | it fails with the message of that action and nothing is written; after a failed listing the page keeps its threads |
| no background thread can run | the host does the work, with the same result |
| the preview is closed | waiting comment work ends with no message and writes nothing |

### Scenario S5 (boundary): The background thread stays while a preview is visible

| Input | Outcome |
| --- | --- |
| a preview stays visible longer than 5 minutes without a render, then the document is edited | the same thread renders the edit |
| the last visible preview is hidden or closed, and 5 minutes pass without a render | the idle thread stops; the next render starts a new one |
| a preview is visible again before the 5 minutes pass | the thread stays |
| the extension is closed | the thread stops at once |

### Verification notes

- Design (moved from the scenarios): the MyST render runs in a worker thread; an abort terminates the thread at once and the next render starts a fresh one; one warm thread starts with the first Studio preview (not at activation, which a Markdown file alone triggers) and loads the MyST engine before the first render, and it is the first thing that preview starts: a render asked before the thread is ready waits for it, none runs in the host; two renders at the same time wait for the thread, no second cold thread starts; an aborted render's thread is replaced by a new one at once; after 5 minutes without render and without a visible preview the idle thread stops, the 5 minutes starting when the last visible preview is hidden or closed; a render aborted while its thread still starts keeps that thread for the next render; when no worker can start, or after three deaths in a row, renders run in-process.
- Method: test/node-services/renderWorker.test.ts: "renders in a worker thread, with the output of the in-process render" (deep-equal output, another thread id), "the host thread stays free while a worker renders" (longest gap of a 5 ms interval below half the render time with the worker, above half without), "an abort stops the render at once, and the next render gets a fresh worker", "a render given up before it starts never reaches a worker", "a worker that cannot start falls back to the in-process render", "disposing the renderer cancels the render in flight", "warming starts one thread that the first render then uses", "a render asked before the worker is ready waits for it, and an abort then rejects it at once" and "after an idle stop, a render waits for the new worker and an abort rejects it at once".
- Method: test/host/workerStart.test.ts "each way into a preview starts the worker first, once" and "a Markdown file alone never starts the worker".
- Method: test/core/render/renderPipeline.test.ts "a render whose request was already given up never starts" and "the host's source renderer gets plain data and the signal, and its cancellation stays a cancellation".
- Method: test/node-services/renderWorker.test.ts with a stub worker script: "a ready worker that dies during a render fails that render; three deaths in a row fall back", "a render waits for the busy worker instead of starting a second thread", "a waiting render that is given up never reaches the worker", "a render aborted while its thread still starts keeps that thread for the next render".
- Method: the idle stop is checked in test/node-services/renderWorker.test.ts (a worker with a 40 ms idle restarts after 500 ms, one with a long idle does not); the VS Code wiring (vscodeHost.ts) runs in the integration suites through the bundle `out/bundle/renderWorker.js`.
- Method: test/node-services/renderWorker.test.ts "the idle thread stays while a preview is visible; its idle time starts when none is" (a short idle time, the same and another thread id), and test/session/previewVisibility.test.ts "the renderer is told whether at least one preview is visible" (open, hide, show again and close) (S5).
- Criteria: the renderer's counters (workers started, aborted, worker and in-process renders) and the thread id of the last worker render; the abort does not wait for the render.
- Design (S4): the comment work is a job of plain data beside the render, run by the same worker, one job at a time (`runCommentJob`, src/core/comments/commentJobs.ts); a plan is one job, with the check of where its markers go; the host keeps the thread reads of its last four texts, reads nothing of a text without a thread comment, applies the edits itself after checking that the document did not change, and still repairs markers on save itself. An aborted comment job never stops the worker. In a web host the shared worker does the same, and a web host without a worker does the work in place.
- Method (S4): test/session/commentHostThread.test.ts (longest block of the host during a listing and a creation on a long document with 113 threads, with the worker below half of the work, in the host all of it); test/session/commentWorkerHosts.test.ts (each comment action in the worker and in the host: same messages and same document, for every kind of target, both line endings, front matter, an included file, conf.py extensions, an untrusted workspace and invalid or overlapping threads; no whole-document parse on the host; a change during a plan; a stale listing; a closed preview); test/node-services/renderWorker.test.ts (turns, aborts, a dying thread, a thread that cannot start, disposal); test/host-memory/endpointRenderer.test.ts and test/host-web/webWorker.test.ts (the web worker: turns, aborts, failures, host file reads, two instances).

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-057: the render that a newer edit, a cancel or a closed preview supersedes stops

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-003](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-003.md): A writer sees the preview update in place as the text changes
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-057](SwRS-MDOKFSTUDIO-WORK-057.md): Markdown OKF Studio stops a render that a newer edit supersedes
<!-- okf:links:end -->
