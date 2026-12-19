# Performance on very complex documents, campaign of 2026-12-19

Measured commit: `77a1f1ea0d14bc0e7ecadc218ce6d40e2a46de63` (head of the branch of CR-645, which
contains CR-642 and `main` at `531ed6eb`). AMD Ryzen 7 7800X3D (8 cores, 16 logical), 31 GB,
Windows 11 Home build 26200 (the machine of the [2026-12-11 study](2026-12-11-performance-analysis.md));
VS Code 1.151.0 (1.150.0 on 2026-12-11), Electron 43.8.13, extension host Node 24.22.3, system Node
24.22.2; extension 1.17.0; PlantUML built-in engine (`useJar` off; the JAR engine and Java are not
measured). CR 636 is not in the stack: it is not measured.

Dates are UTC. Every figure of this report is in `out/reports/perf-campaign/` of the study's
worktree (`summary.md`, `report.json`); a copy of the two summaries is kept with the change request.

## Question

The question of 2026-12-11, asked again on the code release 1.18.0 will ship: where Studio is slow
or heavy on very complex documents, by how much, and for each figure of the 2026-12-11 report,
whether it got better, worse or stayed. Rule used for "same": a median within 10 % of the
2026-12-11 median (the Chief of Staff's rule); beyond it, better or worse. The p95 and the load are
given, so the noise can be read. No code was changed: this study fixes nothing.

## Conclusion

- **Much better.** Every editing journey that was far over its limit on 2026-12-11 dropped by a
  factor of 2 to 17 (the compose box did not), and on the 500 kB document all of them have a median
  at or under their limit except the compose box: Save 1605 to 369 ms, block commit 867 to 114 ms, source-editor keystroke 890 to
  90 ms, block open 230 to 63 ms, edit-mode toggle 176 to 91 ms. On 2 MB: block commit 5102 to
  305 ms (p95 35493 to 431 ms, under its limit), live keystroke 2983 to 234 ms, block open 1281 to
  213 ms, Save 5707 to 2950 ms, edit-mode toggle 695 to 345 ms (p95 32247 to 548 ms), first readable
  content 2003 to 978 ms, complete with every diagram 11122 to 8619 ms.
- **The page is no longer reloaded after a block commit** (0 full page assignments in the `type` and
  `live` journeys of every document; no patch took over 2000 ms to be delivered).
- **Memory** of the extension host after opening fell by 26 to 32 % (RSS 514 to 383 MB at 500 kB,
  505 to 346 MB at 2 MB). The webview's elements, DOM nodes and JS heap are unchanged. The work
  session shows the same shape as before: no growth per cycle of the heaps and element counts.
- **CI KPIs** (`just perf-kpi`, once): comment selection 9.5 ms against a 40 ms maximum (9.8 ms on
  2026-12-11); comment creation 108.4 ms against 1170 ms (482 ms). Both under their maximum.
- **Still over a limit** on 2 MB: the compose box (487 ms), Save (2950 ms), edit-mode toggle and
  leave (345 and 299 ms), block open (213 ms), the source-editor keystroke (234 ms). On 500 kB: by median only
  the compose box (113 ms, p95 160; 106 ms on 2026-12-11); the p95 of Save (854 ms), edit-mode toggle
  (111 ms) and source-editor keystroke (107 ms) are still over their limit.
- **Worse than 2026-12-11** (more than 10 %): the 2 MB compose box, 420 to 487 ms (p95 453 to 618 ms),
  over its limit then and now; selection to Comment button, 10 to 13.6 ms (500 kB) and 17 to 20 ms
  (2 MB), far under the 100 ms limit; CPU at rest by under one point of a core. No figure is newly
  over a threshold, and none is over a CI maximum. The 2 MB `first readable content` p95 (2008 ms)
  touches its 2000 ms limit; its median is 978 ms.
- **The `thread` journey (Reply, Resolve, Reopen, Delete) could not be measured**: it failed in all
  six launches of the two mixed documents (finding A). That figure is "not measured".
- **A new defect shows on threaded 2 MB documents**: saving a comment still reloads the whole page,
  2 or 3 times per launch (8 in 3 launches on the mix and on the `comments` variant, none without
  threads) (finding B).

## Method

Same as 2026-12-11: real VS Code window, real mouse and keyboard through CDP, each timing from the
input event to the first painted frame that shows the result; median and nearest-rank p95 of the
samples of 3 launches pooled. Replay: `just perf-campaign` with no argument, as it is at the
measured commit (three launches of each mixed document with every journey, the one-factor variants
for the journeys over their threshold on a mixed document, then the 10-minute work session and
2 minutes of rest), aggregated by `test/integration/perfCampaignReport.ts`. No profile by default
(Chief of Staff's answer); see "CPU profile of the one figure that got worse". Thresholds are those
of the tool: open 2000 ms to the first readable content, gestures 100 ms, comment Save and block
commit 500 ms, the CI KPIs their own maximum. The tool was added after the 2026-12-11 study's own
probe and it also prints rows that study has no figure for: they are marked "new".

### Load and duration

- `just perf-kpi` ran from 23:22 to 23:27 on 2026-12-18; the load read just before it was 38 %.
  The load during the run was not recorded (about 76 % on 2026-12-11).
- `just perf-campaign` ran from 23:28 on 2026-12-18 to 01:04 on 2026-12-19 (1 h 37 min). A second
  run of `just perf-campaign --document 2m --journey comment --launches 1 --profile` ran from 01:05
  to 01:09 (profile only, not in the tables).
- The study held the machine from 23:22 to 01:09. The Foreman's confirmation that no other CR of the
  batch worked is **not cited**: it had not been received when the campaign started. The batch
  status then showed CR-646 as the only working CR (CR-645 ready, CR-640 blocked). Other programs
  of the owner's session (Task Manager, iCUE, T3 Code, Dropbox) were running, as the first load
  readings show.
- Load before each launch used, in launch order (percent, after a wait of 21 to 91 s): 500 kB 35, 13,
  24; 2 MB 14, 14, 17; diagrams 12, 16, 15; nesting 13, 15, 25; comments 37, 12, 14; session 14;
  profile launch 16. Four launches began above the 20 % target (`500k-1` 35, `500k-3` 24,
  `nesting-3` 25, `comments-1` 37, each after the runner's wait), and ended with a
  load of 13 to 41 % (`2m-2` ended at 41 %, `nesting-3` at 40 %, `500k-2` at 26 %): the upper
  values of these launches carry some noise. No launch was discarded.

### CI KPIs

| KPI | 2026-12-11 | Now | CI maximum (`test/shared/perfKpi.ts`) | Samples now | Word |
|---|---|---|---|---|---|
| comment selection | 9.8 ms | 9.5 ms | 40 ms | 42 | same |
| comment creation | 482 ms | 108.4 ms | 1170 ms | 27 | better |

Thread index on 261 kB with 36 threads, median of 9: `createDocumentIndex` 4.21 ms (3.9 ms: same),
`reanchorThreads` 6.34 ms (6.1 ms: same). The load differs (38 % at the start now, 76 % then), so
the creation gain includes some of the load difference.

## Documents

Generated by `test/probe/perfComplexDocument.ts`; sizes, lines, counts, rendered elements and
SHA-256 prefixes are those of 2026-12-11 (the unit test pins the bytes): 500 kB mix 507387 bytes,
3869 lines, 15728 elements, `86725b6a8ce9d87d`; 2 MB mix 2026526 bytes, 15415 lines, 62449 elements,
`36efa232286750ea`; diagrams 1992470 bytes, 15985 lines, 49339 elements, `f7ccadb1dd08aac8`;
nesting 1992658 bytes, 14427 lines, 36169 elements, `89a43d93bb55eb0e`; comments 1992900 bytes,
15227 lines, 24317 elements, `4ba3bce9b2ffc413`. The thread counts are 100 (500 kB), 400 (2 MB mix
and comments), 0 (diagrams, nesting). All match 2026-12-11.

## Measures

Times in ms, `median / p95 (samples)`. **Bold**: over the threshold. Old = 2026-12-11. Same = median
within 10 %.

### 500 kB mix

| Journey | Limit | Old | Now | Word |
|---|---|---|---|---|
| open, first readable content | 2000 | 1149 / 1492 (9) | 802 / 1062 (9) | better |
| open, complete with every diagram | none | 2603 / 3488 (9) | 2009 / 2682 (9) | better |
| scroll, wheel to frame | 100 | 20 / 24 (90) | 10 / 26 (90) | better |
| selection to Comment button | 100 | 10 / 16 (24) | 13.6 / 18.9 (24) | worse (under the limit) |
| Comment button to compose box | 100 | **106 / 141** (15) | **113 / 160** (15) | same |
| Save to highlight | 500 | **1605 / 2175** (15) | 369 / **854** (15) | better, median now under |
| edit-mode toggle | 100 | **176 / 220** (6) | 91 / **111** (6) | better, median now under |
| edit-mode leave (last toggle after three commits) | 100 | no figure | 82 / 85 (3) | new |
| block open (click to editor) | 100 | **230 / 244** (9) | 63 / 91 (9) | better, now under |
| keystroke in preview editor | 100 | 18 / 25 (135) | 17.9 / 18.5 (135) | same |
| block commit to re-rendered | 500 | **867 / 997** (9) | 114 / 159 (9) | better, now under |
| keystroke in source editor to preview | 100 | **890 / 1044** (24) | 90 / **107** (24) | better, median now under |
| thread: Reply, Resolve, Reopen, Delete | 500 | no figure | not measured | new, failed (finding A) |

### 2 MB mix

| Journey | Limit | Old | Now | Word |
|---|---|---|---|---|
| open, first readable content | 2000 | **2003 / 2318** (9) | 978 / **2008** (9) | better |
| open, complete with every diagram | none | 11122 / 11353 (9) | 8619 / 9664 (9) | better |
| scroll, wheel to frame | 100 | 23 / 29 (90) | 22.7 / 28 (90) | same |
| selection to Comment button | 100 | 17 / 21 (24) | 20 / 25 (24) | worse (under the limit) |
| Comment button to compose box | 100 | **420 / 453** (15) | **487 / 618** (15) | worse |
| Save to highlight | 500 | **5707 / 6886** (15) | **2950 / 3682** (15) | better |
| edit-mode toggle | 100 | **695 / 32247** (6) | **345 / 548** (6) | better |
| edit-mode leave | 100 | no figure | **299 / 416** (3) | new |
| block open | 100 | **1281 / 1770** (9) | **213 / 347** (9) | better |
| keystroke in preview editor | 100 | 65 / 93 (135) | 31.8 / 45.5 (135) | better, now under |
| block commit to re-rendered | 500 | **5102 / 35493** (9) | 305 / 431 (9) | better, now under |
| keystroke in source editor to preview | 100 | **2983 / 3827** (24) | **234 / 264** (24) | better |
| thread (four rows) | 500 | no figure | not measured | new, failed (finding A) |

The 2026-12-11 editing rows on 2 MB came from launches that wait for the page at rest before each
edit; so do these (the tool's default). The 500 kB and 2 MB p95 of rows with 3, 6 or 9 samples is the
largest sample.

### One-factor variants (2 MB, medians over 3 launches)

The tool runs a variant only for the journeys over their threshold on the mixed document. On this
commit the `open` journey is no longer over on 2 MB (median 978 ms), so the variants did not run it:
their old figures for first readable content and complete are "not measured" now.

| Journey | mix old / now | diagrams old / now | nesting old / now | comments old / now | Word |
|---|---|---|---|---|---|
| first readable content | 2003 / 978 | 1631 / not measured | 1786 / not measured | 1460 / not measured | |
| complete | 11122 / 8619 | 9339 / not measured | 2634 / not measured | 2305 / not measured | |
| compose box | 420 / **487** | 325 / **340** | 251 / **223** | 139 / **149** | mix worse; diagrams and comments same; nesting better |
| Save to highlight | 5707 / **2950** | 4180 / **675** | 5392 / **792** | 4312 / **2670** | better (all four) |
| edit-mode toggle | 695 / **345** | 772 / **148** | 741 / **298** | 604 / **159** | better (all four) |
| edit-mode leave | no figure / **299** | / **135** | / **294** | / **136** | new |
| block open | 1281 / **213** | 1118 / **187** | 1102 / **271** | 1114 / **213** | better (all four) |
| commit | 5102 / 305 | 3972 / 271 | 4802 / 372 | 5573 / 254 | better (all four), all under |
| live keystroke | 2983 / **234** | 2565 / **130** | 2693 / **222** | 2504 / **133** | better (all four) |

Save now follows the **threads**, not the size: 675 and 792 ms on the two documents with no thread,
2670 and 2950 ms on the two with 400 threads. On 2026-12-11 all four sat between 4.2 and 5.7 s.

## Resources and the work session

### Memory after opening (medians of the launches)

| | Old, 500 kB | Now, 500 kB | Old, 2 MB | Now, 2 MB | Word |
|---|---|---|---|---|---|
| extension host working set / RSS (MB) | 514 | 383 | 505 | 346 | better |
| webview JS heap (MB) | 49 | 49 | 66 | 66.6 | same |
| webview elements | 15728 | 15728 | 62449 | 62449 | same |
| DOM nodes | 46160 | 46160 | 182265 | 182265 | same |
| renderer processes (MB) | about 500 | 1009 | about 900 | 1195 | not compared |
| extension host heap (MB) | no figure | 111 | no figure | 144 | new |

The renderer row is not compared: the tool's "renderer processes" figure is the working set of all
renderer processes, and the 2026-12-11 report does not say whether its "webview renderer" figure
covers one process or all. The nesting and comments variants keep a webview heap of 7.7 and 8.5 MB
(8 to 9 MB then: same).

- **Child processes seen**: `conhost.exe` and `copilot-runtime.exe` on every document, plus `git.exe`
  in the session: the same as before. No Java.
- **CPU while it runs on 2 MB** (percent of one core):

| | Old | Now | Word |
|---|---|---|---|
| preview editor (`type`), renderer | 74 | 36.5 | better |
| live keystrokes, extension host | 50 | 17.5 | better |
| live keystrokes, renderer | 17 | 14.4 | better |
| comment journey, extension host | 61 | 24.0 | better |
| comment journey, renderer | no figure | 75.1 | new |

### 10-minute work session (500 kB documents, 8 cycles)

| | Old start | Now start | Old c1 | Now c1 | Old c4 | Now c4 | Old c8 | Now c8 | Old rest | Now rest | Word |
|---|---|---|---|---|---|---|---|---|---|---|---|
| host heap (MB) | 96 | 96.6 | 121 | 127.7 | 114 | 121.1 | 116 | 122.7 | 116 | 122.8 | same |
| host RSS (MB) | 261 | 263.3 | 308 | 318.8 | 296 | 321.7 | 298 | 315.9 | 297 | 314.8 | same (c4 +8.7 %) |
| webview JS heap (MB) | | | 51.4 | 51.4 | 51.6 | 51.7 | 51.6 | 51.7 | | | same |
| webview elements | | | 15703 | 15699 | 15703 | 15699 | 15703 | 15699 | | | same |
| renderer processes, closed (MB) | 644 | 687.5 | 1178 | 1145.4 | 1256 | 1208.3 | 1194 | 1225.8 | 1123 | 1163.3 | same |

Heaps and element counts are flat after the first cycle; the host RSS and heap slopes per cycle are
0.6 and -0.4 MB. The renderer processes gain about 460 MB in the first cycle and keep it with every
editor closed (slope 10.2 MB per cycle over the eight, as flat as before within the noise). Not
isolated whether Studio, its libraries or VS Code holds it (unchanged from 2026-12-11).

**CPU at rest** over 120 s, percent of one core: all closed, renderer 1.8 (1.2: worse), host 1.0
(0.6: worse), others 0.3 (0.3: same); one preview open, renderer 1.8 (2.3: better), host 1.0 (0.7:
worse), others 0.3 (0.3: same). All under 2 % of one core: small, as then.

## CPU profile of the one figure that got worse

The Chief of Staff's rule: no profile by default, one for a figure worse by more than the rule. Of the
figures worse than 2026-12-11, only the 2 MB compose box (420 to 487 ms) is over its limit; the
selection figures are under 21 ms. One launch with `--profile` of the 2 MB `comment` journey
(compose box and Save together; the compose box 503 ms, Save 3007 ms in that run, both reproduced)
gives, self time in the renderer (4.7 s profiled): `querySelectorAll` 784 ms,
an anonymous function at `index.html:64:16` 756 ms (one timer or interrupt of 756 ms), `getAttribute`
360 ms, `getBoundingClientRect` 203 ms, `compareDocumentPosition` 193 ms; the longest page message
took 1903 ms. In the host (2.8 s profiled): the function at `extension.js:192:27942` 229 ms,
`node:inspector post` 202 ms, `extension.js:7053:3684` 191 ms, garbage collector 173 ms. The run had
2 full page assignments. One launch, not enough to name the cause of the 16 % rise.

## Findings of 2026-12-11, re-checked

1. **Reload after a block commit**: no longer true. 0 full page assignments in `type` and `live` on
   all five documents, no patch delivery over 2000 ms (maximum 5.4 ms), receipts always before the
   ready report. Still true after a comment save on threaded 2 MB documents (finding B).
2. **Source-editor keystroke**: partly. 890 to 90 ms at 500 kB (under the limit), 2983 to 234 ms at
   2 MB (limit 100 ms: 2.3 times over).
3. **Saving a comment**: partly. 1605 to 369 ms at 500 kB (p95 854); 5707 to 2950 ms at 2 MB, still
   5.9 times over the limit; the documents without threads take 675 to 792 ms.
4. **The page measures every mapped block at once** (`parseMappings`): not re-checked, no profile of
   the open was taken. First readable content fell from 1149 to 802 ms (500 kB) and 2003 to 978 ms
   (2 MB).
5. **Patch work grows with the whole document**: partly. Block commit 5102 to 305 ms and the live
   keystroke 2983 to 234 ms at 2 MB; the profile above still shows `querySelectorAll` as the top
   renderer cost of a comment on 2 MB.
6. **A 2 MB document with 96 diagrams is complete only after 11 s**: partly. 11122 to 8619 ms. The
   variants' complete times (2634 and 2305 ms without diagrams then) are not measured now (see the
   variants table). The compose box on the diagrams variant: 325 to 340 ms against 223 and 149 ms
   without diagrams: the gap remains.
7. **Block open and edit-mode toggle over 100 ms**: partly. 500 kB: 230 to 63 ms and 176 to 91 ms,
   now under. 2 MB: 1281 to 213 ms and 695 to 345 ms, still over.
8. **Edit-mode toggle of 14 to 32 s**: not seen. The `edit-mode toggle` p95 is 548 ms at 2 MB (6
   samples; 32247 ms then) and the `edit-mode leave` row, after three commits, is 299 ms (p95
   416 ms). CR 636, which targeted it, is not in the stack: the gain comes from the other changes.

## Findings (each a proposed change)

- **A. The `thread` journey fails at this commit on the mixed documents.** In all six launches
  (`500k-1..3`, `2m-1..3`) the click on `[data-okf-comment-popover] [data-okf-comment-resolve]`
  timed out after 180 s: "element is outside of the viewport", 331 to 336 retries. So no Reply,
  Resolve, Reopen or Delete figure exists. Why: the evidence points to the thread popover opening
  with its Resolve button outside the visible window (a product defect) or to the journey not
  scrolling it in (a tool defect); it was not diagnosed. Change: a debugging CR that opens the
  popover at this commit, tells which, and fixes it so the four rows are measured. Priority P2.
- **B. A comment save on a threaded 2 MB document reloads the page.** `comment`, 2 MB mix: 3, 2, 3
  full page document assignments per launch; `comments` variant: 2, 3, 3; none at 500 kB, none on the
  variants without threads. Save follows (2950 and 2670 ms against 675 and 792 ms). Change: patch
  the new thread into the page as the block commit now does. Priority P1 for the 2 MB figure.
- **C. The compose box on 2 MB is worse and over its limit** (420 to 487 ms, p95 453 to 618 ms), and
  over 100 ms on every document but the 500 kB. The profile above shows `querySelectorAll` and a
  756 ms timer in the page. Change: a profile of the compose box alone (one journey) before any
  fix. Priority P2.
- **D. Over a limit on 2 MB**: Save, edit-mode toggle and leave, block open, source-editor keystroke
  (see the table). They are three to ten times better; whether the remaining distance is worth a
  change is the Chief of Staff's and the owner's call.
- **Release notes**: this report is the evidence for naming speeds of batch-15 (the figures of the
  conclusion), including the extension host memory (-26 to -32 %).

## Limits

- One machine, Windows only. Linux CI is a reference for the two KPIs only.
- The campaign was not alone on the machine: other programs of the owner's session ran (load 12 to
  37 % before launches); the Foreman's hold is not cited (see "Load and duration"). VS Code is
  1.151.0 against 1.150.0 on 2026-12-11.
- The tool at this commit is not the probe of 2026-12-11: its rows can differ in definition. The
  figures common to both are compared; a doubt is said in the table (renderer memory).
- The `references` document, the JAR engine and the profile of other journeys were not run.
- The session runs on 500 kB documents only. The p95 of rows with 3, 6 or 9 samples is the largest
  sample.
- The load during `just perf-kpi` was not recorded.
