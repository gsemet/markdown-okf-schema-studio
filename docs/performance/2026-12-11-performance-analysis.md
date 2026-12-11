# CR 592: performance on very complex documents

Campaign of 2026-12-11 on commit `c0d08b2fbf665b5f54eb7c2d3c3d2ddf57bacdfa`; AMD Ryzen 7 7800X3D,
31 GB, Windows 11 Home build 26200; VS Code 1.150.0, extension 1.16.0, PlantUML built-in engine;
load before each launch used: 0 to 32 %.

Measured commit: `c0d08b2fbf665b5f54eb7c2d3c3d2ddf57bacdfa` (head of `main` when the study's
worktree was made). CR 591 (pull request 678) was ready but not merged, so it is not measured.

## Question

Where does Studio become slow or heavy on very complex documents, by how much, and what in the code
causes it?

## Conclusion

- **At 500 kB** reading, scrolling, selecting and typing are fine. Over a threshold: saving a comment
  (1.6 s, limit 500 ms), committing a block edit (0.87 s, 500 ms), the source editor's keystroke to
  the preview (0.89 s, 100 ms), opening a block (230 ms, 100 ms) and the edit-mode toggle (176 ms).
- **At 2 MB** all of these are several times worse: comment save 5.7 s, commit 5.1 s (up to 35 s),
  live keystroke 3.0 s, block open 1.3 s, Comment box 420 ms, first readable content 2.0 s (on the
  2 s limit), complete with all diagrams 11.1 s.
- A defect shows only on large documents: after a block commit the page often needs more than the
  host's 2 s to acknowledge the in-place patch, and the host then **reloads the whole page**.
- Memory does not grow with use over 11 minutes (host heap and webview heap are flat). CPU at rest is
  small.
- **Diagrams** are the largest single factor in the time to complete a document and to open the
  Comment box. Saving, committing and live typing grow with **size**, whatever the content.

## Method

- Real VS Code 1.150.0 window (Electron 43.8.13, extension host Node 24.22.3), real mouse and
  keyboard through CDP. Extension 1.16.0, PlantUML built-in engine (`useJar` off); the JAR engine and
  Java are **not measured**.
- Machine: AMD Ryzen 7 7800X3D (8 cores, 16 logical), 31 GB, Windows 11 Home build 26200. System
  Node 24.22.2.
- Each timing runs from the input event to the first painted frame that shows the result (probe in
  the page). Opening runs from the side-preview command. Median and nearest-rank p95 of the samples
  of 3 launches, pooled.
- Documents: seeded generator (`test/probe/perfComplexDocument.ts`), same bytes on a second call.
- Replay: `just perf-campaign` (see "Performance campaign" in CONTRIBUTING.md). Aggregation:
  `test/integration/perfCampaignReport.ts`.

### Load and duration

The campaign ran from 07:11 to 10:19 UTC on 2026-12-11. Another batch's Driver used the same machine
at times. The first 2 MB editing launches ran under 53 % and 83 % load and were discarded; from then
on the runner waited for load under 20 % before each launch (waits of 24 s to 13 min).

Load before each launch used (percent, in launch order): 500 kB 27, 8, 9; 2 MB 2, 13, 3; 2 MB
editing 3, 15, 11; profiles 2, 32; diagrams 10, 0, 7; nesting 9, 7, 26; comments 11, 1, 3. Three
variant launches ended with 49 to 82 % load (`diagrams-1`, `nesting-3`, `comments-3`), so the upper
values of those variants carry some noise.

### CI KPIs (`just perf-kpi`, once, compared and not re-judged; load about 76 %)

| KPI | Median here | CI maximum | Samples |
|---|---|---|---|
| comment selection | 9.8 ms | 40 ms | 42 |
| comment creation | 482 ms | 1170 ms | 27 |

Thread index on 261 kB with 36 threads: `createDocumentIndex` 3.9 ms, `reanchorThreads` 6.1 ms.

## Documents

| | 500 kB mix | 2 MB mix | 2 MB diagrams | 2 MB nesting | 2 MB comments |
|---|---|---|---|---|---|
| bytes (with includes) | 507387 | 2026526 | 1992470 | 1992658 | 1992900 |
| lines | 3869 | 15415 | 15985 | 14427 | 15227 |
| diagrams (Mermaid, PlantUML, Vega-Lite, draw.io, each) | 6 | 24 | 24 | 0 | 0 |
| admonition stacks / grids / tab-sets / tables | 36/6/6/50 | 144/24/24/200 | 0 | 144/24/24/200 | 0 |
| includes / images | 8/4 | 32/16 | 0 | 32/0 | 0 |
| threads (in cells) / messages | 100 (50) / 199 | 400 (200) / 799 | 0 | 0 | 400 (0) / 799 |
| elements rendered | 15728 | 62449 | 49339 | 36169 | 24317 |

The rendered page of the 2 MB mix is 8.5 MB of HTML (2.15 MB at 500 kB).

SHA-256 of the generated files: 500 kB `86725b6a…`, 2 MB mix `36efa232…`, diagrams `f7ccadb1…`,
nesting `89a43d93…`, comments `4ba3bce9…`.

## Measures

Times in ms, `median / p95 (samples)`. Bold: over the threshold.

| Journey | Limit | 500 kB mix | 2 MB mix |
|---|---|---|---|
| open, first readable content | 2000 | 1149 / 1492 (9) | **2003 / 2318** (9) |
| open, complete with every diagram | none | 2603 / 3488 (9) | 11122 / 11353 (9) |
| scroll, wheel to frame | 100 | 20 / 24 (90) | 23 / 29 (90) |
| selection to Comment button | 100 | 10 / 16 (24) | 17 / 21 (24) |
| Comment button to compose box | 100 | **106 / 141** (15) | **420 / 453** (15) |
| Save to highlight | 500 | **1605 / 2175** (15) | **5707 / 6886** (15) |
| edit-mode toggle | 100 | **176 / 220** (6) | **695 / 32247** (6) |
| block open (click to editor) | 100 | **230 / 244** (9) | **1281 / 1770** (9) |
| keystroke in preview editor | 100 | 18 / 25 (135) | 65 / 93 (135) |
| block commit to re-rendered | 500 | **867 / 997** (9) | **5102 / 35493** (9) |
| keystroke in source editor to preview | 100 | **890 / 1044** (24) | **2983 / 3827** (24) |

On the 2 MB mix the editing rows come from three launches that wait until the page is at rest before
each edit. In the first three 2 MB launches the page was reloaded under the journey and the typing
and live journeys failed (finding 1).

### One-factor variants (2 MB; only the journeys over threshold: open, comment, edit, live)

| Journey | mix | diagrams | nesting | comments |
|---|---|---|---|---|
| first readable content | 2003 | 1631 | 1786 | 1460 |
| complete | 11122 | **9339** | 2634 | 2305 |
| compose box | 420 | **325** | 251 | 139 |
| Save to highlight | 5707 | 4180 | 5392 | 4312 |
| edit-mode toggle | 695 | 772 | 741 | 604 |
| block open | 1281 | 1118 | 1102 | 1114 |
| commit | 5102 | 3972 | 4802 | 5573 |
| live keystroke | 2983 | 2565 | 2693 | 2504 |

Medians over 3 launches each. Opening and the compose box follow the diagrams; the rest is close for
every content, so it follows the size.

## Resources

- **Memory after opening** (working set): extension host 514 MB (500 kB) and 505 MB (2 MB); webview
  renderer about 500 MB and 900 MB; webview JS heap 49 MB and 66 MB; DOM nodes 46160 and 182265. The
  nesting and comments variants keep a heap of 8 to 9 MB: the heap is mostly the diagram engines.
- **Child processes seen**: `copilot-runtime.exe` (VS Code's own), `conhost.exe`, and `git.exe` for a
  moment. No Java.
- **CPU while typing on 2 MB**: preview editor, webview renderer 74 % of one core; live keystrokes,
  extension host 50 % and renderer 17 %. Comment journey, extension host 61 %.

### 10-minute work session (500 kB documents, 8 cycles of 83 s, then rest)

Each cycle: open the side preview, 3 live edits, 1 comment, open a second document in the Studio
editor, 1 block edit, revert, close everything.

| | start | cycle 1 | cycle 4 | cycle 8 | rest, all closed |
|---|---|---|---|---|---|
| host heap (MB) | 96 | 121 | 114 | 116 | 116 |
| host RSS (MB) | 261 | 308 | 296 | 298 | 297 |
| webview JS heap, previews open (MB) | | 51.4 | 51.6 | 51.6 | |
| webview elements | | 15703 | 15703 | 15703 | |
| three renderer processes, closed (MB) | 644 (two) | 1178 | 1256 | 1194 | 1123 |

- Heaps and element counts are flat after the first cycle: no growth per cycle.
- The renderer processes gain about 480 MB in the first cycle and keep it with every editor closed.
  It does not grow after that. The study did not isolate whether Studio, its libraries or VS Code
  holds it.
- **CPU at rest** over 120 s, percent of one core: all closed, renderer 1.2, host 0.6, others 0.3;
  one preview open, renderer 2.3, host 0.7, others 0.3.

## Where the time goes (CPU profiles, 2 MB mix)

Self time of the hottest functions during one run of each journey (one comment, one commit, two
live keystrokes). `preview.js` is minified; the
source named in brackets is read from the code at that position. The profiles were taken with
`"profile": true` (one more launch each at 500 kB and 2 MB); the 500 kB profiles show the same
functions in smaller amounts. The raw traces are not kept: `just perf-campaign --profile` makes them
again.

**Open** (renderer, 9.1 s sampled):

```
getBoundingClientRect                 1136 ms
querySelectorAll                       647 ms
preview.js:81:8943 (parseMappings)     590 ms
mermaid chunk                          509 ms
querySelector 478, getClientRects 399, preview.js:80:6967 (normalizeSourcePath) 272
V8 script parsing in the background, longest 5.5 s (diagram engines)
```

**Compose box and Save** (host 5.3 s, renderer 2.5 s sampled; longest page message 771 ms):

```
host      garbage collector                         518 ms
host      extension.js:199:27943 (unist visit)      508 ms
host      extension.js:6685:3684 (comment anchoring) 201 ms
host      parse5 tokenizer and source locations     ~520 ms
renderer  preview.js:108:770 (contentMorph.replace) 107 ms
renderer  getBoundingClientRect 155, getAttribute 116, preview.js:90:4566 (comment text walk) 99
```

**Edit toggle, block open, typing and commit** (renderer 6.1 s sampled; longest page message
2009 ms):

```
getBoundingClientRect                  1681 ms
garbage collector                       656 ms
remove / removeChild                    664 ms
preview.js:59:1190 (textarea autosize)  167 ms
style recalculation (UpdateLayoutTree) 1688 ms, 304383 elements restyled; layout 1072 ms
```

**Live keystroke** (host 6.7 s sampled, renderer 2.7 s; longest page message 711 ms):

```
host      garbage collector                         722 ms
host      parse5 tokenizer (_callState, advance)   1109 ms
host      parse5 updateNodeSourceCodeLocation       269 ms
renderer  preview.js:108:770 (contentMorph.replace) 307 ms
renderer  preview.js:101:18849 (comment highlights) 203 ms
```

The code behind the host's parsing: to plan a patch, `core/preview/contentPatch.ts` parses a page
with source locations and serialises it again (`analyze`), on top of the sanitiser's own parse.

```ts
const document = parse(html, { sourceCodeLocationInfo: true });   // 8.5 MB at 2 MB of Markdown
...
const key = normalizeNonces(serialize(document));
```

## Findings (each a proposed change)

1. **A large page is reloaded in full after a block commit.** `CONTENT_PATCH_ACK_TIMEOUT_MS = 2_000`
   (`session/features/pageLoadState.ts`): when the patched page does not report ready in 2 s,
   `armContentPatchFallback` assigns the whole HTML again. Log added for the diagnosis:
   `CR592 show request 2: patch, html 8560411` then `CR592 fallback reload after 2000 ms`. Host
   timeline of one commit: patch posted at 1958 ms, reload at 4014 ms, ready at 5442 ms, shown at
   6135 ms; a commit whose patch took under 2 s showed at 3515 ms. It also destroys an editor the
   user opened meanwhile. Change: acknowledge the receipt of a patch apart from its completion, or
   scale the wait with the page size. Priority P1.
2. **Every keystroke in the source editor costs 0.9 s (500 kB) to 3 s (2 MB).** The host renders and
   parses the whole page twice or more (profile above). Change: keep the previous page's analysis,
   plan the patch from the content fragment and not from the full page, and avoid the second parse.
   Priority P1.
3. **Saving a comment takes 1.6 s (500 kB) to 5.7 s (2 MB).** A comment write renders the whole
   document again: unist visit, comment anchoring and parse5 on the host, a full morph and highlight
   pass in the page. Change: post only the thread data when only the comment block changed.
   Priority P1.
4. **The page measures every mapped block at once.** `parseMappings`
   (`page/features/scrollCore.ts`) calls `getBoundingClientRect` and `measureLineTops` for each
   element with a source line; it leads the open and edit profiles. Change: measure the blocks near
   the viewport, and the others when scrolled to. Priority P2.
5. **A patch work grows with the whole document, not with the change.** `contentMorph.replace` reads
   `outerHTML` of every incoming node, and the comment highlights are placed again over the whole
   page. Change: send and compare only the changed blocks. Priority P2.
6. **A 2 MB document with 96 diagrams is complete only after 11 s** (2.3 to 2.6 s without them), and
   its compose box takes 325 ms against 139 ms. All diagrams are drawn at load. Change: draw a
   diagram when it comes near the viewport (links already work this way). Priority P2.
7. **Opening a block and toggling edit mode are over 100 ms** (230 and 176 ms at 500 kB, 1.3 and
   0.7 s at 2 MB). Same causes as 4, plus the restyle of the backlog item
   `edit-mode-restyle-after-a-live-update` (see below): fold them together. Priority P2.
8. **Turning edit mode off after several commits can take 14 to 32 s** (2 of 3 launches on the 2 MB
   mix: 522, 13938 and 32247 ms; also one commit of 35 s). The cause was not profiled: the profile
   run has one commit and shows 754 ms. Change: a short debugging change that reproduces three
   commits and profiles the toggle. Priority P2.

Not a finding: typing in the preview's own editor stays under 100 ms at 2 MB (65 ms), though the
textarea autosize forces a layout on each key. Scrolling and selecting stay under 30 ms.

## Backlog re-check

| Item | Cause still in the code at the measured commit | Campaign figure | Verdict |
|---|---|---|---|
| `edit-mode-restyle-after-a-live-update` (P2) | yes: `[data-sphinx-source-file]:hover + .sphinx-preview-insert-point button` (`editModeStyles.ts`), `tableRowMove.refresh` removes and rebuilds every handle | restyle 1.7 s, 304383 elements in the editing profile | **raise**, with finding 7 |
| `toolbar-float-has-rule-slows-huge-pages` (P3) | no: the root `:has()` became an attribute set at render (`contentLayoutStyles.ts`) | no `:has` cost in the open profile | **close** |
| PERF-01 render on the host thread | no: `node-services/renderWorker.ts` renders in a worker; patch planning stays on the host thread | host profile of live typing | **close** (rest is finding 2) |
| PERF-02 repeated parses | yes: sanitiser parse and `contentPatch.analyze` | parse5 about 1.5 s of the 6.7 s sampled over two live keystrokes | **raise**, finding 2 |
| PERF-03 one JVM per diagram | no: `svgCache`, `PLANTUML_MAX_CONCURRENT_RENDERS = 2`, timeout; the default engine has no process | no Java seen | **close** |
| PERF-04 highlight and math recomputed | no: `highlightCache`, `typesetCache` | not in the hot list | **close** |
| PERF-05 document replaced per keystroke | mostly no: content patches; yes through the 2 s fallback | finding 1 | **close** (finding 1 covers the rest) |
| PERF-06 save renders again | no: `isUnchangedSave` in `hostEvents.ts` | none | **close** |
| PERF-07 Mermaid reloaded and redrawn | partly: kept across patches (`createMermaidCache`), still all drawn at load | open complete 11 s | **keep**, with finding 6 |
| PERF-08 layout forced while scrolling | no: heading positions cached, state throttled to 100 ms | scroll 23 ms | **close** |
| PERF-09 link discovery on every reload | no: links are discovered as they come into view | none (the documents have no wikilinks) | **close** |
| PERF-10 `retainContextWhenHidden` | no: not in the code | none | **close** |
| PERF-11 runtime inlined | no: `bundle/preview.js` and `preview.css` | none | **close** |
| PERF-12 validator cache never hits | no: `schemaRegistry` returns the same object, `removeSchema` releases it | host heap flat in the session | **close** |
| PERF-13 schema not cached | partly: resolved schema cached; discovery still calls `statSync`/`readdirSync` | not in the hot list | **close** |
| PERF-14 frontmatter analysed three times | yes: render, 300 ms refresh, link enrichment | not covered (little frontmatter) | **keep** at P4 |
| PERF-15 save invalidates the stem index | no: only create and delete invalidate | none | **close** |
| PERF-16 recursive watchers | partly: still `**/*` on the resource root, but the filter makes no file system call | CPU at rest 0.6 % host | **keep** at P4 |
| PERF-17 synchronous calls per keystroke | mostly no: active paths cached; `sourceAvailable` still checks the file | not in the hot list | **close** |

## Limits

- One machine, Windows only. Linux CI is a reference for the two KPIs only.
- The 500 kB editing launches did not record reloads; two diagnosis launches at 500 kB recorded none.
- The editing figures on 2 MB describe an edit on a page at rest. A user who types during the reload
  waits longer (keystrokes of about 300 ms were seen in one such round).
- The session ran on 500 kB documents only.
- The p95 of rows with 6 or 9 samples is the largest sample.
