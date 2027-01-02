---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-011
uuid: 344ade2d-9c5f-4605-9645-38a431e8bf4a
title: "A change to a file or setting the render depends on renders again"
description: "When a file that the shown render depends on changes below the preview's
  root, or a Studio preview, PlantUML or frontmatter setting changes, Markdown OKF
  Studio SHALL render the shown document again or bring the page up to date, ignoring
  events below build and tool folders of that root."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-003
depends_on: []
scenarios:
- id: S1
  title: Changed include
- id: S2
  title: Which file events render again
- id: S3
  title: Folders the preview ignores
- id: S4
  title: Preview setting
- id: S5
  title: Other setting section
- id: S6
  title: Created or deleted dependency
- id: S7
  title: Deleted and recreated shown file
- id: S8
  title: Event of the shown file before the first page
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/dependencyWatch.ts
- src/session/features/rendering.ts
- src/session/hostEvents.ts
tested_in_files:
- test/core/configuration/previewConfiguration.test.ts
- test/host/firstRender.test.ts
- test/host/lifeReq.requirements.test.ts
- test/integration/dirtySnapshots.test.ts
- test/node-services/build/buildQueue.test.ts
- test/session/dependencyWatch.test.ts
- test/session/eventFanOut.test.ts
default_owner_email: gaetan@xeberon.net
---

## A change to a file or setting the render depends on renders again

### Normative behavior

When a file that the shown render depends on changes below the preview's root, or a Studio preview,
PlantUML or frontmatter setting changes, Markdown OKF Studio SHALL render the shown document again
or bring the page up to date, ignoring events below build and tool folders of that root.

### Scenario S1 (nominal): Changed include

- GIVEN a preview whose render includes preview-refresh.md
- WHEN preview-refresh.md changes on disk
- THEN the preview renders again and shows the updated include text

### Scenario S2 (boundary): Which file events render again

| Input | Outcome |
| --- | --- |
| a file below the root that the render does not use changes | no render starts, and the event is dropped before any file system call (see SwRS-MDOKFSTUDIO-WORK-055) |
| the reader renames parts/intro.md to parts/start.md, and the render includes parts/intro.md | the preview renders again and shows the include as unresolved or as the new file |
| a rename of a file that is not a dependency | no render starts |

### Scenario S3 (refusal): Folders the preview ignores

| Input | Outcome |
| --- | --- |
| a path whose part below the preview's root has one of the segments .git, .venv, .vscode-test, _build, dist, htmlcov, node_modules, out, output, public or tmp, from a file event or from a change of a document other than the shown one | ignored for the preview, no render starts |
| an include under project/node_modules/x.md that the render depends on changes | no render starts |
| a workspace at /home/me/tmp/book, an included file changes on disk | the preview renders again: only the segments below the root are checked |
| a workspace at /home/me/tmp/book, the included file ..drafts/include.md changes on disk | the preview renders again: a name that starts with two dots is below the root |
| a file at /home/me/tmp/book/out/x.md changes | ignored: the out segment is below the root |

### Scenario S4 (nominal): Preview setting

- GIVEN an open preview and a change of markdownOkfSchemaStudio.preview.incrementalUpdates
- WHEN the settings event arrives
- THEN the session's configuration holds the new value and the next update uses it

### Scenario S5 (refusal): Other setting section

- GIVEN a change of a setting outside the three sections, such as markdownOkfSchemaStudio.comments.authorName
- WHEN the settings event arrives
- THEN the event is ignored by the preview lifecycle

### Scenario S6 (nominal): Created or deleted dependency

- GIVEN a preview whose last render includes parts/inc.md
- WHEN parts/inc.md is deleted, or created again
- THEN the shared renders are dropped and the preview renders the document again each time

### Scenario S7 (refusal): Deleted and recreated shown file

- GIVEN a preview of notes/source.md
- WHEN notes/source.md is deleted, and later created again
- THEN the preview shows "The active Markdown source was deleted." at the deletion, and recovers the shown document at the creation

### Scenario S8 (boundary): Event of the shown file before the first page

- GIVEN a preview that has no rendered page yet, whose first render of the buffer is waiting, running, or being turned into a page
- WHEN the file watcher reports the shown file as created or changed, and the buffer has not changed
- THEN no second render is queued while that one is on its way, and one full page is assigned to the webview
- AND when no page comes of it, because the page cannot be built or shown, and no newer render is on its way, the document is rendered again for the event, once
- AND no render follows for the event when the preview has since switched document, lost its source or been closed

### Verification notes

- Method: test/host/firstRender.test.ts "a watcher event of the shown file during the first render assigns one page", "events between the first render and its page assign one page", "a first page that cannot be shown is rendered again for the events that came meanwhile", "a document switch before the first page leaves the new document shown", "a watcher event during the first render still renders a buffer that holds new text", "a watcher event while the queue holds a render of another document still renders the shown one", "events while the first render is debouncing render again once when its build fails" (also when building, and when its show fails), "events held for a first render that a newer one supersedes render once more, not in a loop" and the four other "events held for ..." tests, of a switch, a deleted source, a closed preview and a newer render.
- Method: test/integration/dirtySnapshots.test.ts (changed include: the initial referenced include, the changed referenced include).
- Method: test/node-services/build/buildQueue.test.ts "tracks referenced dependencies for refresh decisions".
- Method: test/host/lifeReq.requirements.test.ts "renaming a file the render depends on renders the document again, an unrelated rename does not" (rename rows; checked by reading onFilesRenamed in src/session/hostEvents.ts) and "file events below build and tool folders do not trigger a render (only the segments below the root count)" (folders the preview ignores; checked by reading IGNORED_WATCH_SEGMENTS and isIgnoredWatchPath in src/session/hostEvents.ts) and "a file event below a folder whose name starts with two dots is read from the root, not as a whole path" (the row of ..drafts).
- Method: test/core/configuration/previewConfiguration.test.ts "incremental updates can be turned off and default to on" covers the reading of the preview setting; the settings scenarios are checked in test/host/lifeReq.requirements.test.ts (a change of a preview setting reads the settings again, another section is ignored); no integration-level test, and checked by reading onSettingsChanged.
- Method: test/session/dependencyWatch.test.ts (a changed include renders the document again and drops the shared renders; an included file that is deleted or created renders again; a deleted shown file shows the missing source and a recreated one recovers it; the events of a file nothing depends on do nothing). The preview watches the folders of the files it depends on, not the whole root (SwRS-MDOKFSTUDIO-WORK-055): a plain local image and a missing include are not dependencies of the render, so their change renders nothing, as before.
- Method: test/session/eventFanOut.test.ts (a change of a document no preview depends on costs no `realpathSync` per preview; a dependency still refreshes only its preview).
- Criteria: a change of a path that is neither the shown file, a linked target, a PlantUML include nor in the canonical dependency set of the last render returns before any other work (the canonical forms are computed once per render and per path, not per event and preview); requestId grows and the HTML holds the updated marker; refreshPreviewDocument runs only when queue.dependsOn names the old or new path; refreshReferencedPath returns before any dependency, enrichment or include handling when any segment of the path below the session's root is in the list; session.configuration equals readPreviewConfiguration after the event.
- Statement details (scenarios S2, S4, S6): a file counts as changed when it is changed, created, deleted or renamed; the settings are those of the markdownOkfSchemaStudio preview, plantuml and frontmatter sections.

### Known issues

- Known issue: the canonical form of the shown file is cached per raw path for the session, so a symlink retargeted under the shown file is not noticed until the path string changes.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-032: the render is deferred while an inline editor is open.
- SwRS-MDOKFSTUDIO-MYST-028: conf.py events.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-003](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-003.md): A writer sees the preview update in place as the text changes
<!-- okf:links:end -->
