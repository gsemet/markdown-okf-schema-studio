---
title: Feature clip edit-mermaid-text
status: approved
date: 2026-12-31
---

# Feature clip: edit-mermaid-text

**This is the live storyboard.** The maintainer approved it before the take. The clip is built from
this file: edit any row marked *(on screen)*, save, and run `just clip edit-mermaid-text render`, then
`check`. Rows marked *(filmed)* describe the take, and changing one means a new take. The text of an
*(on screen)* row is the exact text of the clip (`**bold**` takes the orange accent).

The clip is one continuous shot in one VS Code window: Studio alone, in reading mode, at full width, so
that the diagram reads at 960 px. It shows the two ways of changing a diagram without leaving it: a
comment that an agent carries out, and a direct edit of a text.

**The agent is scripted.** No real AI agent runs in the take: the scenario writes the Markdown file on
disk, the way an external agent (for example a coding agent in a terminal) would. It splits the box in
two, and removes the two markers and the thread block. Studio only reacts to the file.

## Clip

| Field | Content |
| --- | --- |
| Length | 18 s |
| Size *(on screen)* | 1280x720 16:9 |
| Frame rate *(on screen)* | 15 fps |
| Outputs | silent, loops; MP4 (X, release), WebM (docs site), GIF 960 px (release notes, docs page) |
| Cards | none |
| Logo | top right |
| Setting filmed | `markdownOkfSchemaStudio.comments.authorName`: `Reviewer` (the kit's profile) |
| Clip-only settings | a style added at the take that hides the scrollbar of the Studio page (no product change) |
| Filmed on | Windows, VS Code 1.147.0 (the kit's pinned version), VSIX built from the branch, before its version changes (it reads 1.18.0) |
| Stage | `stage/order.md`: a heading and one Mermaid flowchart, left to right, of an order: 8 boxes ("Cart", "Check order", "Check and pay", "Payment OK?", "Prepare parcel", "Ship", "Notify buyer", "Cancel order") and 8 arrows, 4 of them labelled ("valid", "not valid", "paid", "refused"); Studio alone, reading mode, width Full width; no comment at frame 0 |

## 1. A loaded diagram

![The whole order diagram, from Cart to Ship and Notify buyer, in Studio alone](frames/loaded.png)

| Field | Content |
| --- | --- |
| Time | 0.0 to 3.0 s |
| Shot *(filmed)* | The diagram, whole and readable, no pointer action yet. |
| Text 1 *(on screen)* | A diagram in your **Markdown** file |

## 2. A structural change, by comment

![The comment is typed in the box under the picked Check and pay box](frames/comment-typed.png)

![Just after the save: the box is highlighted in the diagram](frames/commented.png)

![After the agent's change: Check stock, then Pay, in place of the box, and no highlight](frames/split.png)

| Field | Content |
| --- | --- |
| Time | 3.0 to 11.0 s (click on the box at 4.1 s, click Comment at 5.3 s, typing from 5.6 s, save at 8.0 s, the agent writes the file at 9.1 s) |
| Shot *(filmed)* | The pointer clicks the box "Check and pay", then **Comment**, types "Split this into two steps: check stock, then pay." and saves: the box is highlighted. The scripted agent writes the file: the box becomes "Check stock" then "Pay", the thread is gone, and the diagram is redrawn. |
| Text 2 *(on screen)* | **Comment** a box: the agent restructures it |
| Badge save *(on screen)* | Ctrl+Enter / ⌘Enter |

## 3. A text change, directly

![The field is open over the Notify buyer box, its text selected](frames/field.png)

![The new text is typed in the field](frames/reworded.png)

![The diagram is redrawn: the box reads Email the tracking link](frames/redrawn.png)

| Field | Content |
| --- | --- |
| Time | 11.0 to 18.0 s (double-click at 12.5 s, typing from 13.3 s, Enter at 15.1 s) |
| Shot *(filmed)* | The pointer double-clicks the box "Notify buyer"; the field opens over it; "Email the tracking link" replaces the text; **Enter**. The diagram is redrawn with the new text. |
| Text 3 *(on screen)* | **Double-click** to reword it yourself |
| Badge enter *(on screen)* | Enter / Enter |

Expected result, the scenario's check: `order.md` on disk (read after the take) is the staged file with
the box split in two and the other box reworded, character for character: no comment marker or thread
block, and no other change to the diagram.

````markdown
# From the cart to the parcel

```mermaid
flowchart LR
  cart[Cart] --> order[Check order]
  order -->|valid| stock[Check stock] --> pay[Pay]
  order -->|not valid| cancel[Cancel order]
  pay --> ok{Payment OK?}
  ok -->|paid| parcel[Prepare parcel]
  ok -->|refused| cancel
  parcel --> ship[Ship]
  parcel --> notify[Email the tracking link]
```
````

During the take, the scenario also checks each step on screen: the comment box and the field hold the
typed text, the field opens on "Notify buyer", the picture itself shows the two new boxes and then the
new text, no highlight is left after the agent's change, and the whole diagram stays in the window
above the caption.

## Review notes

- The agent is scripted (see the top). Its change is fixed in `scenario.mjs`.
- The user's name is the profile's `Reviewer`, and it does not show. No personal name or path shows: the
  window title holds the workspace folder `workspace` and the file name only.
- Not filmed: editing an arrow label (the same gesture), Escape, a refusal.
- The clip runs 18 s, longer than most feature clips: it shows two ways of changing a diagram, one
  through a comment that an agent carries out and one by direct edit.
- No zoom: at 960 px the whole diagram and its labels read without one.
- The double-click is a real one (`page.mouse.dblclick`); the clip draws one ring for it, and the field
  that opens over the box covers most of that ring.
- While the comment is typed, its box hides the label "not valid" and the foot of the diamond
  (`frames/comment-typed.png`). They show again after the save.
- The tab shows the unsaved dot for a moment after the comment is saved, before Studio writes the file.
- "Email the tracking link" is on one line in the field and on two in the redrawn box: Mermaid wraps it.
- The enter badge has the same key on both sides, as in the approved storyboard; `keyboard-navigation`
  writes `Enter / ↩`.
- The site's Videos page takes its title from Text 1: "A diagram in your Markdown file".
- Take figures (`check.json`, all kit checks passed): MP4 18.00 s, 1280x720, 15 fps, 0.28 MB; WebM
  0.22 MB; GIF 960 px, 0.85 MB; loop seam SSIM 0.997; reading mode at the start.
- The raw screencast ran at 7 frames per second (`rawFps`): the pointer is drawn smooth by the kit, but
  the typing grows by steps.
- Filmed on Windows only. Motion, rhythm and the loop as watched are the maintainer's to judge.
