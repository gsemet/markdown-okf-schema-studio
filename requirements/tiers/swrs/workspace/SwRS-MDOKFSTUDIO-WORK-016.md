---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-016
uuid: 25bcd945-29ca-4d8d-a4ee-75c224d88179
title: "A render that cannot patch loads a new page document"
description: "When a render changes the page shell or cannot otherwise be applied
  to the loaded page as a content patch, Markdown OKF Studio SHALL load a new page
  document instead."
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
  title: Shell change
- id: S2
  title: Content bounds
- id: S3
  title: Status line bounds
- id: S4
  title: Another document, folders or startup setting
- id: S5
  title: Page not ready for the previous render
- id: S6
  title: The wait of 2 seconds for a patch to reach the page
- id: S7
  title: Page created again by VS Code
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/contentPatch.ts
- src/core/preview/pageDescription.ts
- src/session/features/pageDocument.ts
- src/session/pageMessages.ts
tested_in_files:
- test/core/preview/contentPatch.test.ts
- test/core/security/incrementalSanitize.test.ts
- test/host-web/webStudio.test.ts
- test/host/contentPatchDelta.test.ts
- test/host/lifeReq.scenarios.requirements.test.ts
- test/host/previewTiming.test.ts
- test/session/threadChangeRecord.test.ts
default_owner_email: gaetan@xeberon.net
---

## A render that cannot patch loads a new page document

### Normative behavior

When a render changes the page shell or cannot otherwise be applied to the loaded page as a content
patch, Markdown OKF Studio SHALL load a new page document instead.

### Scenario S1 (nominal): Shell change

| Input | Outcome |
| --- | --- |
| A ready page without math and a render that adds a formula | The shell keys differ and the whole page is assigned |
| A page where Mermaid appears or disappears | The shell keys differ and the whole page is assigned |
| A render that only changes text | The shell keys are equal, so the patch is used |

### Scenario S2 (boundary): Content bounds

| Input | Outcome |
| --- | --- |
| New content that holds a script element or a nonce attribute, in a changed part or in a chunk the edit keeps, in the properties table or in the blank runs | No patch and no delta is planned and the whole page loads |
| A content container of 20 MiB plus one character, whether it is sent whole or as a delta | The patch is refused, because MAX_PATCH_CONTENT_LENGTH is 20 MiB, and the whole page loads |
| A content container of exactly 20 MiB | The delta is planned |

### Scenario S3 (boundary): Status line bounds

| Input | Outcome |
| --- | --- |
| A render with 501 diagnostics | diagnosticsFitPatch is false and the whole page loads |
| A render with exactly 500 short diagnostics | The patch is used |
| A status line longer than 20000 characters | diagnosticsFitPatch is false and the whole page loads |
| A severity longer than 50 characters | diagnosticsFitPatch is false and the whole page loads |

### Scenario S4 (refusal): Another document, folders or startup setting

| Input | Outcome |
| --- | --- |
| A change of scrollPreviewWithEditor, scrollEditorWithPreview, markEditorSelection or stickyHeadingDepth, then the next render is shown | The runtime context key differs, so the page document is assigned again and the new value reaches the page in its boot context |
| The new render shows another document or source file | A new document is loaded the same way |
| The new render uses other resource folders | A new document is loaded the same way |
| A change of showComments, which the page follows through a message | The context key is not affected and a patch stays possible |

### Scenario S5 (refusal): Page not ready for the previous render

| Input | Outcome |
| --- | --- |
| A render shown while the page of the previous render has not reported ready, then a newer render finishes | The whole page is assigned |
| A patch posted and not yet acknowledged, then a newer render finishes | A further patch is addressed to the identifiers the page will have, because pageHasStage accepts the patched request id |

### Scenario S6 (boundary): The wait of 2 seconds for a patch to reach the page

| Input | Outcome |
| --- | --- |
| A posted patch the page never acknowledges, 2000 ms pass | The page document is assigned for the stage |
| A page that acknowledges the patch in time and reports ready later, within 30 seconds of the receipt | The page keeps its document |
| A page that acknowledges the patch and reports neither ready nor failure within 30000 ms of the receipt | The page document is assigned, with a fresh nonce, once |
| A chain of patches | While the page is inside an acknowledged patch no 2 second wait runs; the 2 second wait for the newest patch starts from the ready report of the patch before it; a later receipt restarts the 30 second guard |
| A failure report for a patch of the chain | The page document is assigned at once |
| A receipt or a failure report that names a patch outside the current chain | Nothing changes |
| A ready report that names the newest stage | The wait is cleared and the document is kept |

### Scenario S7 (nominal): Page created again by VS Code

- GIVEN a page patched several times whose webview is created again when the editor moves to another window
- WHEN the new page reports ready with the identifiers of the last assignment, not those of the current render
- THEN the host recognizes it and assigns the current document again; a report with the identifiers of the current render triggers no reload
- AND when a comment action was applied in place since that assignment and the record of the host follows it, the document assigned is that record with a fresh nonce and the comment is in it, with no render (SwRS-MDOKFSTUDIO-REVIEW-076, S11)

### Verification notes

- Method: test/core/preview/contentPatch.test.ts (Shell change, Content bounds, Status line bounds, Another document, folders or startup setting, Page created again by VS Code): "T34: shell keys differ when Mermaid appears or disappears, and when math appears", "T34: canPatch refuses next content that carries a script or a nonce", "T34: status lines that the runtime would reject keep the patch from being sent", "T34: the runtime context key covers the startup settings and nothing the page follows itself", "T34: a ready report with the identifiers of the last assignment is a webview that was created again". test/core/security/incrementalSanitize.test.ts (Content bounds, the delta): "CR632: a nonce or a script in a chunk the edit keeps refuses the delta, and the chunk's answer is read once" and "CR632: a content longer than a page text may be gets no delta; one of exactly that length gets one". The resource folders check (sameResourceRoots) is by reading updatePreview.
- Method: test/host/previewTiming.test.ts (Page not ready for the previous render, The wait of 2 seconds for a patched page, Page created again by VS Code): "a patched page that does not report ready within 2000 ms gets the full document", "a patched page that reports ready in time keeps its document", "a ready report for an earlier patch of a chain restarts the 2000 ms wait for the newest", "a page reloaded by the webview after patches gets the current document again". The refusal row of Page not ready for the previous render is untested; the chain acknowledgement is covered by "a patched page that reports ready in time keeps its document" and checked by reading pageHasStage and updatePreview.
- Method: test/host/previewTiming.test.ts and test/host-web/webStudio.test.ts (The wait of 2 seconds for a patch to reach the page, `@tests_req SwRS-MDOKFSTUDIO-WORK-016#S6`): "CR-600: a page that acknowledges a patch at 1999 ms and reports ready at 10000 ms keeps its document", "CR-600: an acknowledged patch with no ready or failure report gets the full document 30000 ms after its receipt, once", "CR-600: an acknowledged patch that reports ready at receipt + 29999 ms keeps its document", "CR-600: in a chain no 2000 ms wait runs inside an acknowledged patch; it starts from the ready report of that patch", "CR-600: in a chain, the second patch acknowledged 1999 ms after the first ready report and ready 10000 ms later keeps the document", "CR-600: a later receipt of the chain restarts the 30000 ms guard from the new receipt", "CR-600: a failure report for the newest patch of the chain loads the full document at once" and its earlier-patch twin, "CR-600: a receipt or a failure for a stage outside the current chain changes nothing", "CR-600: an editor opened after a late ready report is not destroyed, and a render waits for it"; in the web host "CR-600: a page that acknowledges a patch and reports ready after more than 2 s keeps its document".
- Method: test/session/threadChangeRecord.test.ts (Page created again by VS Code, after a comment): "CR-632: a webview created again after a comment loads the record under a fresh nonce, and nothing renders".
- Criteria: the size bound is tested at exactly 20 MiB and at one character more; shellKey differs when an engine appears and is equal otherwise; planContentPatch returns undefined for those contents; diagnosticsFitPatch is false past each of the three bounds; runtimeContextKey and the resource folders are compared before a patch; the patch condition requires readyRequestId or patchedRequestId to equal the previous stage's request; htmlAssignments grows after 2000 ms for a page that never acknowledges the patch and stays for one that does, until 30000 ms after its receipt with no ready or failure report; a failure report assigns at once; the 2 second wait is armed for the stage only while the page is not inside an acknowledged patch, and again after the ready report of an earlier patch; reportsReloadedDocument is true only when the request id equals the assigned one and differs from the stage's.
- Statement detail (scenario S1): a shell change is, for example, a diagram engine or math that appears or disappears.

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-015: the content patch that is used when no condition here is met

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-003](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-003.md): A writer sees the preview update in place as the text changes
<!-- okf:links:end -->
