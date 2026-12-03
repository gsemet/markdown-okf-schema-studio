---
title: Feature clip diagram-files-mermaid-plantuml-vega
status: approved
date: 2026-12-03
---

# Feature clip: diagram-files-mermaid-plantuml-vega

**This is the live storyboard.** The clip is built from this file: edit any row marked
*(on screen)*, save, and run `just clip diagram-files-mermaid-plantuml-vega render`, then `check`.
Rows marked *(filmed)* describe the footage of the take: changing them means a new take.
`**bold**` in a text takes the orange accent (put the closing `**` at the very end of a word, after
no punctuation, else the accent runs on). The times and the pictures follow the last take and
render; the owner approved the texts and the shots on 2026-12-03 and still reviews the cut in the
pull request.

One continuous shot: Studio on the left, the same document in the text editor on the right, each
half the width of the window. Three directives name three files. A zoom of 1.75 goes onto the
Mermaid Sankey in Studio, the page scrolls under the held zoom to the PlantUML and Vega-Lite
drawings, then the camera pans, at the same zoom, to the three directive lines in the text editor
and the clip ends on them. One caption and one mark per beat.

## Clip

| Field | Content |
| --- | --- |
| Length | 9.0 s |
| Size *(on screen)* | 1280x720 16:9 |
| Frame rate *(on screen)* | 24 fps |
| Outputs | silent, loops; MP4 (X, release), WebM (docs site), GIF 960 px (release notes, docs pages) |
| Cards | none |
| Logo | top right |
| Setting filmed | none of Studio's settings (Cream is the default theme); one VS Code window setting, "workbench.editor.editorActionsLocation": "hidden", so the logo sits clear of the tab bar's icons |
| Filmed on | Windows, VS Code 1.147.0, extension 1.14.1 from the Marketplace (no VSIX) |
| Stage | `stage/energy-note.md` open twice, side by side: Studio on the left (reading mode, Cream), the built-in text editor on the right (the whole text, no scroll), with `stage/diagrams/energy.mmd`, `stage/diagrams/supply.puml` and `stage/charts/output.vl.json` |

Off camera (`setup`): the document opened in the text editor, Split Editor Right, the left group
reopened with Studio ("Reopen Editor With..."), the two groups evened ("View: Reset Editor Group
Sizes"), Studio in reading mode and in Cream, the preview set to scroll on its own (the toolbar's
anchor button), the three drawings drawn, both panes at the top, the pointer parked off the window.

## 1. Three directives, three files

![Frame 0: the Sankey and the PlantUML sequence drawn on the Cream page in Studio on the left, the three directive blocks in the text editor on the right](frames/start.png)

![Mark 1: an orange outline around the three directive blocks in the text editor, at 1x](frames/04-mark-1.png)

| Field | Content |
| --- | --- |
| Time | 0 to 2.3 s (mark 1 from 0.3 to 1.7 s at 1x; the zoom starts at 1.7 s and takes 0.6 s) |
| Shot *(filmed)* | The whole window at 1x. On the right the text editor shows the `{mermaid}`, `{uml}` and `{vega-lite}` directives, each with its file, caption and alt text. On the left Studio shows the Sankey and the sequence diagram drawn from the first two files; the chart is just below the fold. |
| Text 1 *(on screen)* | Three directives, three diagram **files** |
| Zoom | drawings, hold to 9.0 s |
| Mark 1 *(on screen)* | Orange outline around the three directive blocks in the text editor, 0.3 to 1.7 s |

## 2. The Mermaid Sankey

![Mark 2: an orange outline around the Sankey and its caption, in the zoomed view](frames/05-mark-2.png)

| Field | Content |
| --- | --- |
| Time | 2.3 to 4.7 s (mark 2 from 2.4 to 3.9 s; the page scrolls from 4.0 s) |
| Shot *(filmed)* | The zoomed view holds on the Sankey: Solar, Wind and Hydro feed the Grid, which feeds Homes, Industry and Transport, in the theme's chart colours, with its caption. |
| Text 2 *(on screen)* | A **Mermaid** Sankey from its .mmd file |
| Mark 2 *(on screen)* | Orange outline around the Sankey and its caption, 2.4 to 3.9 s |

## 3. PlantUML and Vega-Lite

![Mark 3: an orange outline around the PlantUML sequence and the Vega-Lite chart with their captions](frames/06-mark-3.png)

![The zoomed view after the scroll](frames/others.png)

| Field | Content |
| --- | --- |
| Time | 4.7 to 6.5 s (the page has scrolled by 4.7 s; mark 3 from 4.9 to 6.4 s; the pan of beat 4 starts at 6.5 s) |
| Shot *(filmed)* | Under the same zoom Studio has scrolled: the PlantUML sequence from its `.puml` file and the Vega-Lite bar chart from its `.vl.json` file, each with its caption. |
| Text 3 *(on screen)* | **PlantUML** and **Vega-Lite** files, too |
| Mark 3 *(on screen)* | Orange outline around the two drawings and their captions, 4.9 to 6.4 s |

## 4. The files are included

![Half way through the pan: the camera between the drawings in Studio and the text editor](frames/panning.png)

![Mark 4: an orange outline around the three directive blocks in the text editor, in the panned view](frames/07-mark-4.png)

| Field | Content |
| --- | --- |
| Time | 6.5 to 9.0 s (the pan from 6.5 to 7.4 s; mark 4 from 7.4 to 9.0 s; the camera rests 1.6 s, the last 0.25 s of which cross-fade back to frame 0) |
| Shot *(filmed)* | At the same zoom the camera pans from Studio to the text editor and stops on the three directive blocks: `{mermaid}`, `{uml}` and `{vega-lite}`, each opening line naming its file, with its `:caption:` and `:alt:` lines and its closing fence. The clip ends there and the loop starts again. |
| Text 4 *(on screen)* | **Include** and see external diagrams directly in Markdown |
| Pan *(on screen)* | raw, 6.5 to 7.4 s |
| Mark 4 *(on screen)* | Orange outline around the three directive blocks in the text editor, 7.4 to 9.0 s |

Expected result, the scenario's check (read from the preview and from disk):

- the Mermaid block is rendered, its picture is a Sankey (`aria-roledescription="sankey"`) with none
  of the ten Tableau10 colours;
- the PlantUML block is rendered with a picture and the page shows no error;
- the Vega-Lite block is rendered with a live SVG;
- each block shows its caption;
- one text editor beside Studio, showing the three directive lines;
- the workspace holds the four stage files and nothing else, each byte for byte its `stage/` copy.

## Review notes

**The pan is a small CLIP KIT CHANGE**, made with this clip (the kit had one still zoom rectangle and
no pan).

- What it adds: a `Pan` row in `clip.md` (`<id>, <from> to <to> s`) and a scenario helper
  `t.pan(id, rect)`: the held zoom moves, eased, to a second rectangle at the same scale. With a
  `Pan` row the zoom may hold to `Length`. A pan with no zoom, a pan the take did not log, a logged
  pan with no row and a pan outside the zoom hold are refused.
- Files, under `docs/demo-video/`: `clip-kit/remotion/src/camera.mjs` (new),
  `clip-kit/remotion/src/Clip.tsx`, `clip-kit/lib/storyboard.mjs`, `clip-kit/lib/take.mjs`,
  `clip-kit/lib/prepare.mjs`, the tests `clip-kit/lib/camera.test.mjs` (new) and
  `clip-kit/lib/storyboard.test.mjs`, and `guidelines/feature-clip-process.guidelines.md`.
- Existing clips render unchanged, shown two ways: for every shipped clip with a zoom, a test finds
  the camera equal, frame by frame, to the formula it replaces; and a trial take of this clip without
  the pan, rendered with the kit before and after the change, gave the same pictures, every frame of
  the MP4 (187), the WebM (187) and the GIF (94).

The end and the loop:

- The clip ends zoomed on the directive lines. There is no return to the whole window and no scroll
  back: the last 6 frames (0.25 s at 24 fps) cross-fade to frame 0, the kit's own loop seam (nothing
  added for this).
- Beat 3 has its own caption, and the end caption has its own beat (4). The end caption comes up as
  the pan starts, while the drawings are still on screen.
- The camera rests 1.6 s on the lines, only so that they read. Shorter or longer is a new take.
- Mark 4 follows the clip's one mark per beat.
- During the 0.25 s cross-fade the end view and frame 0 show over each other, both captions too.

Choices approved with the storyboard:

1. **The preview scrolls on its own.** At the defaults, scrolling Studio also scrolls the text
   editor. `setup` presses the toolbar's anchor button off camera, so the directive lines stay still
   on the right. No setting changes. A reader at the defaults sees the editor follow.
2. **PlantUML keeps its own light colours** (lavender boxes), not Cream's: its diagrams follow light
   or dark only (`docs/user/plantuml.md`). No caption claims theme colours for it. The Sankey and the
   chart do take the theme's colours.
3. **Frame 0 shows two of the three drawings**: the chart is below the fold and shows in beat 3.
4. **Each zoomed half shows a strip of the other.** In beats 2 and 3 a strip of about 84 px of the
   text editor shows at the right edge (line numbers and a character or two). At the end, a strip of
   about the same width of Studio shows at the left edge, with a small olive sliver of the
   Sankey at the top.
5. **The chart is flat** (360 by 66) and the Sankey is 430 by 240 (set in the `.mmd` file's own
   front matter), so each zoomed view holds its drawings.

Framing: one zoom, scale 1.75; the page scrolls under it for beat 3 and the camera pans for beat 4.
This clip writes no file, so nothing is drawn again on screen.

Known limits, and what is not filmed:

- **The scroll steps unevenly.** The kit puts the screencast frames on ffmpeg's 25 fps grid before
  it makes its 30 fps source, so at 24 fps two frames of this take's scroll stand still (about 4.3 s
  and 4.5 s) and two large steps follow one another (about 4.4 s: 121 and 112 px of the 1280 px wide
  frame). How uneven it is changes from take to take. `check` does not measure this.
- No `!include` in the PlantUML file: its source is never on screen, so it would show nothing.
- At 1x the caption pill covers the bottom of the sequence diagram and its caption in Studio.
- Not filmed: the layout, the anchor button, the files themselves.
- Cream only: no theme switch, no Dark.
- Not checked by the author: motion, rhythm, the loop as watched (frames only).

Measured by the take (2026-12-03, on Windows, `check.json` and the take's data):

- Extension 1.14.1 from the Marketplace (`extensionSource` marketplace), VS Code 1.147.0, device
  scale 1.75, window 1169 by 660.
- Groups 579 and 581 px in an editor area of 1161 px, before and after "View: Reset Editor Group
  Sizes".
- Zoom rect 668 by 324 px at x 0, y 192; scale 1.75; Studio scrolls 288 px. Pan rect: the same size
  at x 501, y 119, the same scale. At rest the view shows x 501 to 1169 and y 120 to 443 above the
  caption band; the directive lines span x 652 to 1021 and y 139 to 405, clear of the logo.
- Filmed 9.06 s, 37 screencast frames (36 during the scroll), playback rate 1.006.
- `check` passes every line: MP4 0.86 MB, WebM 0.53 MB, GIF 2.48 MB of 3 MB (960 px, 12 fps), loop
  seam SSIM 0.988 (0.98 or more, below 1.0).
- In the 960 px GIF the directive lines read and the end caption fits on one line.
- Taken five times with the same scenario; the third take is kept. All five passed `check`. The first
  was dropped because four of its screencast frames arrived out of order, which the kit does not
  sort, so the scroll stepped back and the clip held a page a few pixels short of the end of the
  scroll. The other four have no frame out of order and scroll the whole way; the third has the most
  even scroll of them (frames standing still mid-scroll and largest step, in px: second take 2 and
  154, third 2 and 121, fourth 3 and 183, fifth 2 and 180).
