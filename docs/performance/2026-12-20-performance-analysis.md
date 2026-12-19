# Performance on very complex documents, campaign of 2026-12-20

Measured commit: `fd0a341a061e8c9736ff076c5319597393bdf3df` (`main` at the start of the study; it
contains CR-648, commits `bbda91b1` and `33e18307`, and CR-649, commits `6cec3d7a` and `576df6b0`,
both found in `git log` of this head). AMD Ryzen 7 7800X3D (8 cores, 16 logical), 31 GB, Windows 11
Home build 26200 (the machine of the [2026-12-11 study](2026-12-11-performance-analysis.md) and of the
[2026-12-19 campaign](2026-12-19-performance-analysis.md)); VS Code 1.151.1 (1.151.0 on 2026-12-19,
1.150.0 on 2026-12-11), Electron 43.8.13, extension host Node 24.22.3, system Node 24.22.2;
extension 1.17.0; PlantUML built-in engine (`useJar` off; the JAR engine and Java are not measured).

The campaign ran on 2026-12-19 (13:10 to 17:37 UTC; 14:10 to 18:36 local time). The file carries the
date 2026-12-20, on the owner's request. Times are UTC. Every figure of this report is in
`out/reports/perf-campaign/` of the study's worktree (`summary.md`, `report.json`) or in the output
of `just perf-kpi`; a copy of both is kept with the change request.

## Question

The question of 2026-12-11 and 2026-12-19, asked again on the code release 1.18.0 will ship, after the
two performance fixes of batch-15: where Studio is slow or heavy on very complex documents, by how
much, and for each figure whether it got better, worse or stayed, against both earlier reports. It
also says whether the effects CR-648 (a comment action no longer scrolls the preview; the `thread`
journey can be measured) and CR-649 (no page reload after a comment Save on a large threaded
document, a cheaper page plan and compose box) announced show. Rule used for "same": a median within
10 % of the earlier median (the Chief of Staff's rule); beyond it, better or worse. The p95 and the
load are given, so the noise can be read. No code was changed: this study fixes nothing.

## Conclusion

- **The effects of CR-648 and CR-649 show.** 0 full page document assignments in every launch of the
  `comment` journey, on all five documents (2 or 3 per launch on the 2 MB mix and the `comments`
  variant on 2026-12-19), and `threadChangeFallbacks` is 0 in every launch. On 2 MB: Save to
  highlight 2950 to 1739.5 ms (p95 3682 to 2400), compose box 487 to 227.2 ms (p95 618 to 284.5). On
  the `comments` variant Save 2670 to 1850.4 ms. On 500 kB the compose box 113 to 59 ms (now under
  its limit) and Save 369 to 333 ms (same). The `thread` journey now works: 15 of 15 launches gave
  all its rows (failed in 6 of 6 on 2026-12-19).
- **Still over a limit by median on 2 MB**: compose box (227.2 ms), Save (1739.5 ms, 3.5 times the
  limit), edit-mode toggle and leave (310 and 319 ms), block open (219.9 ms), source-editor
  keystroke (242.2 ms), and three `thread` rows (first action 2174.7, Reply 546.9, Delete 941.4 ms;
  Resolve and Reopen are under). Save follows the threads, not the size: 688.7 and 851.4 ms on the two
  documents without thread, 1739.5 and 1850.4 ms on the two with 400 threads.
- **Better than 2026-12-19** (more than 10 %): 2 MB compose box -53 %, Save -41 %, first readable
  content 978 to 862.5 ms (-12 %), edit-mode toggle 345 to 310 ms (-10.1 %); 500 kB compose box
  -48 %; compose box on the diagrams, nesting and comments variants -47, -35 and -24 %; Save on
  the `comments` variant -31 %; CPU of the renderer in the `comment` journey on 2 MB 75.1 to 33 %.
  Against 2026-12-11 every editing figure is better (compose box -19 to -46 %, Save -57 to -84 %,
  edit-mode toggle -47 to -80 %, block open -67 to -83 %, block commit -82 to -95 %, source-editor
  keystroke -88 to -95 %, preview-editor keystroke at 2 MB -45 %), except the 500 kB keystroke in the
  preview editor (same).
- **Same as 2026-12-19** (within 10 %): 500 kB Save (369 to 333 ms), edit-mode toggle and leave, first
  readable content and complete; 2 MB block open (219.9 ms), block commit (318.8 ms), source-editor
  keystroke (242.2 ms), edit-mode leave, complete (8388 ms) and wheel scroll; the variants' Save on
  `diagrams` and `nesting`, block open, live keystroke; the CI KPIs; the memory after opening; the
  heap and RSS of the extension host and the webview during the work session.
- **Worse than 2026-12-19** (more than 10 %, one run, see "Limits"): on 500 kB the block commit 114 to
  155.9 ms (+37 %, under its 500 ms limit), the source-editor keystroke 90 to 108.5 ms (+21 %; **now
  over its 100 ms limit by median**), block open 63 to 75.9 ms (+21 %, p95 259 ms over the limit),
  wheel scroll to frame 10 to 19.7 ms (+97 %; 20 ms on 2026-12-11, so a return to that figure,
  far under the limit). On 2 MB the keystroke in the preview editor 31.8 to 35.5 ms (+12 %), on the
  diagrams variant the block commit 271 to 304.7 ms (+12 %), on the `comments` variant the
  edit-mode toggle and leave 159 to 179 ms and 136 to 152 ms (+13 and +12 %). The 2 MB renderer CPU
  of the `type` journey 36.5 to 48.5 % and of the extension host in the `comment` journey 24.0 to
  29.6 %. The extension host CPU at rest and the renderer memory after the work session (see
  below) also rose by 10 % or more. Against 2026-12-11 the latency figures that are worse are the
  selection to Comment button (10 to 13.3 ms and 17 to 21.3 ms, far under its limit); also worse: the
  CPU at rest, the thread index (4.35 ms against 3.9 ms) and the renderer memory in the work session
  (c8 1194 to 1334.3 MB, +11.8 %; at rest 1123 to 1282.4 MB, +14.2 %).
- **Newly over a limit** (by median, compared with 2026-12-19): the 500 kB source-editor keystroke
  (108.5 ms) and the rows of the `thread` journey, which were not measured: first action 515.7 ms
  (500 kB), 2174.7 ms (2 MB mix), 2009.2 ms (`comments`) and 522.9 ms (`nesting`) against 500 ms;
  Reply 546.9 ms (2 MB) and 529.4 ms (`comments`); Delete 941.4 ms (2 MB). The 2 MB first readable
  content p95 is 2441.6 ms (over 2000 ms; 2008 ms on 2026-12-19; its median 862.5 ms; 9 samples).
  **Nothing is over a CI maximum.**
- **CI KPIs** (`just perf-kpi`, once): comment selection 9.55 ms against a 40 ms maximum (9.5 and
  9.8 ms: same); comment creation 112.9 ms against 1170 ms (108.4 and 482 ms: same, better). Both
  under their maximum.
- **Memory** is unchanged after opening (extension host RSS 383.4 MB at 500 kB and 344.3 MB at 2 MB,
  383 and 346 MB on 2026-12-19; webview heap, elements and DOM nodes identical). The work session shows
  the same shape (host heap flat after the first cycle, no growth of the webview heap and elements);
  the renderer processes keep about 1.2 to 1.3 GB with every editor closed and rose 10 % at rest
  (1163.3 to 1282.4 MB).
- **No CPU profile was taken**, the pass was stopped on the owner's word (see "CPU profile").

## Method

Same as 2026-12-11 and 2026-12-19: real VS Code window, real mouse and keyboard through CDP, each
timing from the input event to the first painted frame that shows the result; median and
nearest-rank p95 of the samples of 3 launches pooled. Replay: `just perf-campaign` with no argument,
as it is at the measured commit (the worktree was not changed): three launches of each mixed
document with every journey, `thread` included, the 2 MB one-factor variants for the journeys over
their threshold on a mixed document, then the 10-minute work session and 2 minutes of rest,
aggregated by `test/integration/perfCampaignReport.ts`. Thresholds are those of the tool: open
2000 ms to the first readable content, gestures 100 ms, comment Save, block commit and `thread`
rows 500 ms, the CI KPIs their own maximum. Rows the tool gives and neither earlier report has a
figure for are marked "new". The tool at this commit also gives the `thread first action` row, the
`threadChangeFallbacks` count (CR-649), and the CPU of the `open` journey (new).

### Load and duration

- The Foreman confirmed the machine hold from 2026-12-19 14:10 local (13:10 UTC): no other CR of
  batch-15 worked (no slot held by another CR, no other Driver, no VS Code or worktree process
  running), and the Foreman started nothing else until this study's hand-back, which ends the hold.
  The owner's own programs (Task Manager, iCUE, T3 Code, a Python process) kept running, as the load
  readings show. The screen stayed unlocked.
- `just perf-kpi` ran from 13:10:25 to 13:14:40. The tool does not print the load before it; my
  readings in the two minutes before were 51, 79, 31, 77, 42, then (the last 30 s) 20, 54, 18, 20,
  16, 17, 23, 29, 20, 20 %. During the run 16
  readings, one every 16 s (they cost some load themselves), gave a median of 44 %, from 23 to 88 %
  (the first two, 88 and 70 %, are the compilation that the recipe starts with). It was 38 % just
  before on 2026-12-19, and not recorded during the run.
- `just perf-campaign` ran from 13:14:46 to 17:36:51 (4 h 22 min; 1 h 37 min on 2026-12-19), exit 0,
  no failure, every launch with exit 0. The runner waited for a quiet machine before each launch, 30
  minutes at most, and 6 launches waited more than 800 s, two of them up to the 30-minute limit
  (1803 s: `nesting-2`, `comments-3`), then launched. A launch reading is an integer percent.
- Load before each launch, in launch order (percent, wait in seconds): 500k-1 19 (151), 500k-2 19
  (201), **500k-3 20 (492)**, **2m-1 20 (51)**, 2m-2 18 (742), **2m-3 32 (91)**, **diagrams-1 20
  (843)**, diagrams-2 19 (81), **diagrams-3 22 (993)**, **nesting-1 20 (352)**, **nesting-2 20
  (1803)**, **nesting-3 21 (41)**, **comments-1 36 (482)**, **comments-2 20 (1273)**, **comments-3
  26 (1803)**, session 18 (1413). The 11 launches in bold began at or above the 20 % target (a reading
  of 20 may stand for 19.5 to 20.4). The loads after each launch, same order: 20, 20, 18, 19, 22,
  24, 18, 20, 17, 22, 60, 24, 28, 33, 22, 21; `nesting-2` ended at 60 %, `comments-2` at 33 %. No
  launch was discarded.

### CI KPIs

| KPI | 2026-12-11 | 2026-12-19 | Now | CI maximum (`test/shared/perfKpi.ts`) | Samples now | Word (vs 12-19, vs 12-11) |
|---|---|---|---|---|---|---|
| comment selection | 9.8 ms | 9.5 ms | 9.55 ms | 40 ms | 42 | same, same |
| comment creation | 482 ms | 108.4 ms | 112.9 ms | 1170 ms | 27 | same (+4.1 %), better |

Thread index on 261 kB with 36 threads, median of 9: `createDocumentIndex` 4.35 ms (4.21 and 3.9 ms:
same, worse by 11.5 %), `reanchorThreads` 6.39 ms (6.34 and 6.1 ms: same, same). The load during the
run (median 44 %) was higher than at the start of the run of 2026-12-19 (38 %).

## Documents

Generated by `test/probe/perfComplexDocument.ts`; the tool's sizes, lines, thread counts and SHA-256
prefixes are the same as on 2026-12-19 and 2026-12-11 (the unit test pins the bytes): 500 kB mix 507387
bytes, 3869 lines, 100 threads, 15728 elements, `86725b6a8ce9d87d`; 2 MB mix 2026526 bytes, 15415
lines, 400 threads, 62449 elements, `36efa232286750ea`; diagrams 1992470 bytes, 15985 lines, 0
threads, 49339 elements, `f7ccadb1dd08aac8`; nesting 1992658 bytes, 14427 lines, 0 threads, 36169
elements, `89a43d93bb55eb0e`; comments 1992900 bytes, 15227 lines, 400 threads, 24317 elements,
`4ba3bce9b2ffc413`. All match.

## Measures

Times in ms, `median / p95 (samples)`. **Bold**: over the threshold. 12-11 = 2026-12-11, 12-19 =
2026-12-19. Words: first against 2026-12-19, second against 2026-12-11; same = median within 10 %.
The p95 of rows with 3, 6 or 9 samples is the largest sample.

### 500 kB mix

| Journey | Limit | 12-11 | 12-19 | Now | Words |
|---|---|---|---|---|---|
| open, first readable content | 2000 | 1149 / 1492 (9) | 802 / 1062 (9) | 746.8 / 1237.7 (9) | same (-7 %); better |
| open, complete with every diagram | none | 2603 / 3488 (9) | 2009 / 2682 (9) | 2183 / 2742.8 (9) | same (+9 %); better |
| scroll, wheel to frame | 100 | 20 / 24 (90) | 10 / 26 (90) | 19.7 / 24.6 (90) | worse (+97 %, under the limit); same |
| selection to Comment button | 100 | 10 / 16 (24) | 13.6 / 18.9 (24) | 13.3 / 18.6 (24) | same; worse (+33 %, under the limit) |
| Comment button to compose box | 100 | **106 / 141** (15) | **113 / 160** (15) | 59 / 91 (15) | better, now under; better |
| Save to highlight | 500 | **1605 / 2175** (15) | 369 / **854** (15) | 333 / **787.7** (15) | same (-10 %); better |
| edit-mode toggle | 100 | **176 / 220** (6) | 91 / **111** (6) | 93 / **187** (6) | same; better |
| edit-mode leave (last toggle after three commits) | 100 | no figure | 82 / 85 (3) | 82 / 86 (3) | same; no 12-11 figure |
| block open (click to editor) | 100 | **230 / 244** (9) | 63 / 91 (9) | 75.9 / **259** (9) | **worse (+21 %)**; better |
| keystroke in preview editor | 100 | 18 / 25 (135) | 17.9 / 18.5 (135) | 17.9 / 18.3 (135) | same; same |
| block commit to re-rendered | 500 | **867 / 997** (9) | 114 / 159 (9) | 155.9 / 317.2 (9) | **worse (+37 %)**, under the limit; better |
| keystroke in source editor to preview | 100 | **890 / 1044** (24) | 90 / **107** (24) | **108.5 / 144.4** (24) | **worse (+21 %), now over**; better |
| thread first action (move into the document) to the reply shown | 500 | no figure | not measured | **515.7 / 698** (9) | new |
| thread Reply to the reply shown | 500 | no figure | not measured | 174.9 / 220 (9) | new |
| thread Resolve to the resolved state | 500 | no figure | not measured | 93.7 / 131.1 (9) | new |
| thread Reopen to the open state | 500 | no figure | not measured | 28.4 / 34.6 (9) | new |
| thread Delete to the thread gone | 500 | no figure | not measured | 256.3 / 409.2 (9) | new |

### 2 MB mix

| Journey | Limit | 12-11 | 12-19 | Now | Words |
|---|---|---|---|---|---|
| open, first readable content | 2000 | **2003 / 2318** (9) | 978 / **2008** (9) | 862.5 / **2441.6** (9) | better (-12 %); better |
| open, complete with every diagram | none | 11122 / 11353 (9) | 8619 / 9664 (9) | 8388 / 10025.4 (9) | same (-3 %); better |
| scroll, wheel to frame | 100 | 23 / 29 (90) | 22.7 / 28 (90) | 22.6 / 30.2 (90) | same; same |
| selection to Comment button | 100 | 17 / 21 (24) | 20 / 25 (24) | 21.3 / 24.6 (24) | same; worse (+25 %, under the limit) |
| Comment button to compose box | 100 | **420 / 453** (15) | **487 / 618** (15) | **227.2 / 284.5** (15) | better (-53 %), still over; better |
| Save to highlight | 500 | **5707 / 6886** (15) | **2950 / 3682** (15) | **1739.5 / 2400** (15) | better (-41 %), still over; better |
| edit-mode toggle | 100 | **695 / 32247** (6) | **345 / 548** (6) | **310 / 337** (6) | better (-10.1 %), still over; better |
| edit-mode leave | 100 | no figure | **299 / 416** (3) | **319 / 332** (3) | same (+7 %); no 12-11 figure |
| block open | 100 | **1281 / 1770** (9) | **213 / 347** (9) | **219.9 / 334.7** (9) | same; better |
| keystroke in preview editor | 100 | 65 / 93 (135) | 31.8 / 45.5 (135) | 35.5 / 53.4 (135) | **worse (+12 %)**, under the limit; better |
| block commit to re-rendered | 500 | **5102 / 35493** (9) | 305 / 431 (9) | 318.8 / 470.8 (9) | same; better |
| keystroke in source editor to preview | 100 | **2983 / 3827** (24) | **234 / 264** (24) | **242.2 / 268.8** (24) | same; better |
| thread first action | 500 | no figure | not measured | **2174.7 / 2581** (9) | new |
| thread Reply | 500 | no figure | not measured | **546.9 / 592.5** (9) | new |
| thread Resolve | 500 | no figure | not measured | 296.5 / 443.9 (9) | new |
| thread Reopen | 500 | no figure | not measured | 95.8 / 114.2 (9) | new |
| thread Delete | 500 | no figure | not measured | **941.4 / 1140.4** (9) | new |

### One-factor variants (2 MB, medians over 3 launches)

The tool runs a variant only for the journeys over their threshold on a mixed document. As on
2026-12-19, `open` is not over on 2 MB by median (862.5 ms), so the variants did not run it: their
first readable content and complete figures are "not measured" now, as they were on 2026-12-19. Each
cell is `12-11 / 12-19 / now`. **Bold**: over the threshold now.

| Journey | mix | diagrams | nesting | comments | Words (vs 12-19; vs 12-11) |
|---|---|---|---|---|---|
| first readable content | 2003 / 978 / 862.5 | 1631 / not measured | 1786 / not measured | 1460 / not measured | mix better (-12 %), better; the variants are not measured now |
| complete with every diagram | 11122 / 8619 / 8388 | 9339 / not measured | 2634 / not measured | 2305 / not measured | mix same (-3 %), better; the variants are not measured now |
| compose box | 420 / 487 / **227.2** | 325 / 340 / **179.9** | 251 / 223 / **145.9** | 139 / 149 / **113.1** | better in all four; better in all four |
| Save to highlight | 5707 / 2950 / **1739.5** | 4180 / 675 / **688.7** | 5392 / 792 / **851.4** | 4312 / 2670 / **1850.4** | mix and comments better (-41, -31 %), diagrams and nesting same; better in all four |
| edit-mode toggle | 695 / 345 / **310** | 772 / 148 / **153** | 741 / 298 / **309.5** | 604 / 159 / **179** | mix better (-10.1 %), diagrams and nesting same, **comments worse (+12.6 %)**; better in all four |
| edit-mode leave | none / 299 / **319** | none / 135 / **136** | none / 294 / **312** | none / 136 / **152** | mix, diagrams, nesting same, **comments worse (+11.8 %)**; no 12-11 figure |
| block open | 1281 / 213 / **219.9** | 1118 / 187 / **188.9** | 1102 / 271 / **248** | 1114 / 213 / **227.8** | same in all four; better in all four |
| block commit | 5102 / 305 / 318.8 | 3972 / 271 / 304.7 | 4802 / 372 / 386.3 | 5573 / 254 / 277.5 | mix, nesting, comments same, **diagrams worse (+12.4 %)**, all under the limit; better in all four |
| live keystroke (source editor) | 2983 / 234 / **242.2** | 2565 / 130 / **135.3** | 2693 / 222 / **239.7** | 2504 / 133 / **137.6** | same in all four; better in all four |

Save still follows the **threads**, not the size: 688.7 and 851.4 ms on the two documents with no
thread, 1739.5 and 1850.4 ms on the two with 400 threads (675 and 792, 2950 and 2670 ms on 2026-12-19;
4.2 to 5.7 s on all four on 2026-12-11). The `thread` rows on the variants (new):

| `thread` row (limit 500 ms) | 500 kB | 2 MB mix | diagrams | nesting | comments |
|---|---|---|---|---|---|
| first action to the reply shown | **515.7 / 698** | **2174.7 / 2581** | 453.8 / **570.5** | **522.9 / 583** | **2009.2 / 2543.3** |
| Reply | 174.9 / 220 | **546.9 / 592.5** | 337.7 / 363.1 | 377.8 / **506** | **529.4 / 663.9** |
| Resolve | 93.7 / 131.1 | 296.5 / 443.9 | 228.3 / 240.6 | 277.7 / 286.3 | 263 / 315.3 |
| Reopen | 28.4 / 34.6 | 95.8 / 114.2 | 64.3 / 83.9 | 67.9 / 113.6 | 85.8 / 97.3 |
| Delete | 256.3 / 409.2 | **941.4 / 1140.4** | 283.9 / 363.1 | 327.1 / 366.1 | 315.7 / **1440.6**, p95 over by one sample |

The first action costs 2.0 to 2.2 s on the two documents with 400 threads and 0.45 to 0.52 s on the
three others. The `thread` journey deletes the threads it uses and runs last (CONTRIBUTING.md), so
the other journeys of a launch are not changed by it.

## Resources and the work session

### Memory after opening (medians of the launches)

| | 12-11, 500 kB | 12-19, 500 kB | Now, 500 kB | 12-11, 2 MB | 12-19, 2 MB | Now, 2 MB | Words (vs 12-19; vs 12-11) |
|---|---|---|---|---|---|---|---|
| extension host working set / RSS (MB) | 514 | 383 | 383.4 | 505 | 346 | 344.3 | same; better (-25 %, -32 %) |
| webview JS heap (MB) | 49 | 49 | 48.9 | 66 | 66.6 | 66.6 | same; same |
| webview elements | 15728 | 15728 | 15728 | 62449 | 62449 | 62449 | same; same |
| DOM nodes | 46160 | 46160 | 46160 | 182265 | 182265 | 182265 | same; same |
| renderer processes (MB) | about 500 | 1009 | 1010.2 | about 900 | 1195 | 1258.2 | same (+5 % at 2 MB); not compared |
| extension host heap (MB) | no figure | 111 | 111.4 | no figure | 144 | 144.3 | same; no 12-11 figure |

The variants' webview heap is 65.9 (diagrams), 7.7 (nesting) and 8.5 MB (comments), the last two
equal to 2026-12-19. The renderer row is not compared with 2026-12-11 for the reason given on
2026-12-19.

- **Child processes seen**: `conhost.exe` and `copilot-runtime.exe` on every document, plus
  `onedrive.sync.service.exe` on `nesting` (and no `git.exe` in the session this time); no Java.
- **Patch delivery** (host, `type` and `live` journeys): 0 patches with a delivery over 2000 ms, every
  receipt before its ready report, no missing receipt, on all five documents. The largest delivery
  gap is 118.8 ms (`nesting`), 103.2 ms (2 MB mix); 5.4 ms was the maximum on 2026-12-19 (no 2026-12-11
  figure).
- **CPU while it runs on 2 MB** (percent of one core):

| | 12-11 | 12-19 | Now | Words (vs 12-19; vs 12-11) |
|---|---|---|---|---|
| preview editor (`type`), renderer | 74 | 36.5 | 48.5 | **worse (+33 %)**; better |
| live keystrokes, extension host | 50 | 17.5 | 17.7 | same; better |
| live keystrokes, renderer | 17 | 14.4 | 11.7 | better (-19 %); better |
| comment journey, extension host | 61 | 24.0 | 29.6 | **worse (+23 %)**; better |
| comment journey, renderer | no figure | 75.1 | 33 | better (-56 %); no 12-11 figure |
| open journey, renderer / extension host | no figure | no figure | 109.1 / 20.6 | new |

### 10-minute work session (500 kB documents, 8 cycles)

| | 12-11 start | 12-19 start | Now start | 12-11 c1 | 12-19 c1 | Now c1 | 12-11 c4 | 12-19 c4 | Now c4 | 12-11 c8 | 12-19 c8 | Now c8 | 12-11 rest | 12-19 rest | Now rest | Word |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| host heap (MB) | 96 | 96.6 | 96.7 | 121 | 127.7 | 127.8 | 114 | 121.1 | 121.2 | 116 | 122.7 | 122.8 | 116 | 122.8 | 122.9 | same; same |
| host RSS (MB) | 261 | 263.3 | 260.7 | 308 | 318.8 | 315.8 | 296 | 321.7 | 306 | 298 | 315.9 | 309.2 | 297 | 314.8 | 308.3 | same; same |
| webview JS heap (MB) | | | | 51.4 | 51.4 | 51.4 | 51.6 | 51.7 | 51.7 | 51.6 | 51.7 | 51.7 | | | | same; same |
| webview elements | | | | 15703 | 15699 | 15699 | 15703 | 15699 | 15699 | 15703 | 15699 | 15699 | | | | same; same |
| renderer processes, closed (MB) | 644 | 687.5 | 689.9 | 1178 | 1145.4 | 1149.4 | 1256 | 1208.3 | 1205.8 | 1194 | 1225.8 | 1334.3 | 1123 | 1163.3 | 1282.4 | vs 12-19: same, except c8 +8.9 % (same) and **rest +10.2 % (worse)**; vs 12-11: same up to c4, **c8 +11.8 % and rest +14.2 % (worse)** |

The 12-11 and 12-19 columns are the figures of the 2026-12-19 report. The host heap and RSS slopes
per cycle are -0.4 and -3.1 MB (-0.4 and 0.6 MB on 2026-12-19), the webview heap and element slopes
0. The renderer processes gain about 460 MB in the first cycle and keep it with every editor closed;
their slope over the eight cycles is 17.6 MB per cycle (10.2 MB on 2026-12-19): the c8 sample (1334.3
MB) is the highest of the eight (1149 to 1334). Not isolated whether Studio, its libraries or VS Code
holds it (unchanged since 2026-12-11).

**CPU at rest** over 120 s, percent of one core, with the 2026-12-19 and 2026-12-11 figures: all
closed, renderer 1.5 (1.8; 1.2: better, worse), extension host 1.2 (1.0; 0.6: worse, worse), the other
processes together 0.4 (0.3; 0.3: worse by 0.1 point); one preview open, renderer 2.4 (1.8; 2.3: worse,
same), extension host 1.3 (1.0; 0.7: worse, worse), others 0.3 (0.3; 0.3: same). All under 3 % of one
core: small, as then; the worse words are differences of 0.2 to 0.6 point of a core.

## CPU profile

None was taken, on the owner's word. The profile rule (a profile for a scenario worse than
2026-12-19 beyond the rule) named these scenarios, by `(document, journey)`: 500 kB `scroll`, `type`
(block open, block commit) and `live` (source-editor keystroke); 2 MB `type` (keystroke in the
preview editor); diagrams `type` (block commit); comments `type` (edit-mode toggle and leave); 2 MB `comment` (the
extension host CPU, 24.0 to 29.6 %, which is not a latency figure).
The tool takes a profile only for the journeys over a threshold in the launch it profiles. What was
run after the main campaign, in the machine hold and outside the tables:

- 17:41 to 18:21: `just perf-campaign --document 500k --journey scroll,type,live --launches 1
  --profile`. Its measuring launch `500k-1` began at **25 % load** (after the 30-minute wait; 147 s
  run), then the runner waited for a quiet machine, 30 minutes at
  most, before the profile launch. I stopped it (my own processes, by process id), because the waits
  alone would have taken hours.
- 18:21 to 18:26: the same command with `--max-wait-minutes 2`: one 500 kB launch (load 19 % before, 22 %
  after) with no figure over a threshold, so the tool took no profile. In that launch the median of the
  source-editor keystroke was 98.3 ms (8 samples), block open 50.6 ms (3), block commit 124.9 ms (3),
  scroll 20 ms (30 samples): the wheel-scroll rise reproduced (19.7 ms in the campaign, 10 ms on
  2026-12-19, 20 ms on 2026-12-11); block open (50.6 ms) is under the 12-19 figure (63 ms) and the other two are near theirs, but of 3 to 8
  samples, so not enough to tell noise from a regression.
- 18:26 to 18:33: `--document 2m,diagrams,comments --journey type --launches 1 --profile
  --max-wait-minutes 2`: the 2 MB launch ended (**load 28 %** before, after a wait of 120 s; 21 % after) and the
  `diagrams` launch had begun (**load 28 %** before) when the Foreman relayed the owner's word to stop and take no more measure; I stopped it at 18:32:53
  (the process tree I started, by process id). No profile, no figure of these launches is in the tables.
Three of the launches of this pass began at or above 20 % (25, 28 and 28 %); the one at 19 % is the
check launch of 500 kB.

So the report has no top self times. The findings below say which profile is missing.

## Findings of 2026-12-19, re-checked

- **A. The `thread` journey fails on the mixed documents**: no longer true (CR-648). All five documents
  gave all five rows in the 15 launches; first action, Reply, Resolve, Reopen and Delete are measured
  (see Measures).
- **B. A comment save on a threaded 2 MB document reloads the page**: no longer true (CR-649). 0 full
  page assignments in the 3 launches of the `comment` journey on the 2 MB mix and on `comments`
  (3, 2, 3 and 2, 3, 3 on 2026-12-19), `threadChangeFallbacks` 0. Save 2950 to 1739.5 ms and 2670 to
  1850.4 ms: better, but still 3.5 and 3.7 times the limit.
- **C. The compose box on 2 MB is worse and over its limit**: partly. 487 to 227.2 ms (p95 618 to
  284.5), now better than 2026-12-11 (420), still over 100 ms on 2 MB and on the three variants
  (179.9, 145.9, 113.1 ms); under on 500 kB (59 ms). No profile of the compose box alone was taken.
- **D. Over a limit on 2 MB** (Save, edit-mode toggle and leave, block open, source-editor keystroke):
  still true, with the figures of the 2 MB table above, within 10 % of 2026-12-19 except Save
  (-41 %) and the toggle (-10.1 %).
- **Release notes**: this report is the evidence for the speeds of batch-15 (the figures of the
  conclusion), including the memory unchanged since 2026-12-19. The notes of 1.18.0 quote its medians.

## Findings of 2026-12-11, re-checked

1. **Reload after a block commit**: no longer true. 0 full page assignments in `type` and `live`, on
   all five documents, and in `comment` and `thread` too; no patch delivered over 2000 ms.
2. **Source-editor keystroke**: partly. 890 to 108.5 ms at 500 kB (now 8.5 % over the limit, 90 ms on
   2026-12-19), 2983 to 242.2 ms at 2 MB (2.4 times the limit).
3. **Saving a comment**: partly. 1605 to 333 ms at 500 kB (p95 787.7), 5707 to 1739.5 ms at 2 MB (3.5
   times the limit); the documents without thread take 688.7 and 851.4 ms.
4. **The page measures every mapped block at once** (`parseMappings`): not re-checked, no profile of the
   open was taken. First readable content 1149 to 746.8 ms (500 kB) and 2003 to 862.5 ms (2 MB).
5. **Patch work grows with the whole document**: partly. Block commit 5102 to 318.8 ms and live
   keystroke 2983 to 242.2 ms at 2 MB; no profile taken this time.
6. **A 2 MB document with 96 diagrams is complete only after 11 s**: partly. 11122 to 8388 ms
   (the variants' complete times are not measured, see the variants). The compose box on the diagrams
   variant: 325 to 179.9 ms against 145.9 and 113.1 ms on nesting and comments: the gap is smaller but
   remains.
7. **Block open and edit-mode toggle over 100 ms**: partly. 500 kB: 230 to 75.9 ms and 176 to 93 ms by
   median (p95 259 and 187 ms over the limit). 2 MB: 1281 to 219.9 ms and 695 to 310 ms, still over.
8. **Edit-mode toggle of 14 to 32 s**: not seen. The `edit-mode toggle` p95 is 337 ms at 2 MB (6
   samples; 32247 ms then) and the `edit-mode leave` row, after three commits, is 319 ms (p95 332 ms).

## Findings (each a proposed change)

- **E. The first comment action on a document with 400 threads takes 2.0 to 2.2 s, and Reply and Delete
  are over their limit too.** `thread first action`: 2174.7 ms (2 MB mix), 2009.2 ms (`comments`), against
  453.8 to 522.9 ms on the three documents with 100 threads or none; `thread Reply` 546.9 and 529.4 ms
  against 175 to 378 ms; `thread Delete` 941.4 ms on the 2 MB mix (p95 1140.4) and 1440.6 ms p95 on
  `comments`. 15 of 15 launches had 0 full page assignments, so this is not a reload. Why: not diagnosed,
  no profile was taken; it follows the thread count as Save does. Change: a CPU profile of the `thread`
  journey on the 2 MB mix, then a fix of what it shows (the first move into the document, then Reply and
  Delete). Priority P2 for Reply and Delete, P1 if the owner counts 2 s on the first comment action
  of a large document.
- **F. Re-measure the 500 kB `type` and `live` rows that moved up** before any change: block
  commit 114 to 155.9 ms, block open 63 to 75.9 ms (p95 259 ms), source-editor keystroke 90 to 108.5 ms
  (over its limit). The three 500 kB launches began at 19, 19 and 20 % and ended at 20, 20 and 18 %, so the load
  does not explain the rise by itself; a short check launch
  made afterwards (outside the tables, 3 to 8 samples) gave 124.9, 50.6 and 98.3 ms. Change: a second
  run of `just perf-campaign --document 500k --journey type,live --launches 3 --profile` on a quiet
  machine, to say whether it is noise or a regression; a fix only if it holds.
  Priority P3.
- **G. The compose box and Save on 2 MB are still over their limit** (227.2 and 1739.5 ms): their
  profile (the one planned here) is missing. Change: a profile of the `comment` journey alone on the 2 MB
  mix, as finding C of 2026-12-19 asked, then a fix. Priority P2.
- **H. The 2 MB first readable content p95 is over 2000 ms** (2441.6 ms, the largest of 9 samples; its
  median is 862.5 ms and 2008 ms was the p95 on 2026-12-19). Change: none now; watch it on the next run.
  A figure over its limit by p95 only.
- **I. A campaign takes 4 h 22 min on this machine**, because the runner waits up to 30 minutes before
  most launches for a load under 20 % that the owner's own programs rarely allow (iCUE, T3 Code, Task
  Manager). Change: a quiet-machine mode (the waits add up to 3 h 00 min of the 4 h 22 min; the 16
  launches took 1 h 21 min), or reading the load of Studio's processes only. Priority P3.

## Limits

- One machine, Windows only. Linux CI is a reference for the two KPIs only. One run, not verified by a
  second run: a difference of 10 to 20 % between two campaigns can be noise (the 2026-12-19 report
  says the same). The p95 of rows with 3, 6 or 9 samples is the largest sample.
- The campaign was not alone on the machine: other programs of the owner's session ran (11 of 16
  launches began at 20 to 36 % load; the load after a launch went up to 60 %). The Foreman's hold
  keeps other CRs off the machine, not the owner's programs. VS Code is 1.151.1 against 1.151.0 and
  1.150.0.
- The tool at this commit is not the probe of 2026-12-11: its rows can differ in definition. The
  figures common to both are compared; a doubt is said in the table (renderer memory).
- The `references` document, the JAR engine and the profile of other journeys were not run. No CPU
  profile was taken (see "CPU profile"), so the cause of a figure that got worse is not named.
- The session runs on 500 kB documents only.
