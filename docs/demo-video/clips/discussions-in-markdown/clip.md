---
title: Feature clip discussions-in-markdown
status: approved
date: 2026-12-23
---

# Feature clip: discussions-in-markdown

## Clip

| Field | Content |
| --- | --- |
| Length | 19.5 s |
| Size *(on screen)* | 1280x720 16:9 |
| Frame rate *(on screen)* | 15 fps |
| Outputs | silent, loops; WebM (docs site), GIF 960 px (docs page), MP4 |
| Cards | none |
| Logo | top right |
| Setting filmed | `markdownOkfSchemaStudio.comments.authorName`: `Reviewer` (the kit's profile) |
| Filmed on | Windows, VS Code 1.147.0, extension VSIX built from the branch |
| Stage | `stage/release-plan.md` and a copy of `docs/cfm/0.1/index.md` taken at setup, opened by the link of the stage |

## 1. Comment on a sentence

| Field | Content |
| --- | --- |
| Time | 0 to 5.3 s |
| Shot *(filmed)* | Raw Markdown left, Studio right. |
| Text 1 *(on screen)* | **Comment** on a sentence: the thread is saved in the Markdown file |
| Badge save *(on screen)* | Ctrl+Enter / ⌘Enter |

![The comment typed on the selected sentence](frames/typed.png)

![Saved: markers and thread block in the raw text, highlight in Studio](frames/commented.png)

## 2. Reply

| Field | Content |
| --- | --- |
| Time | 5.3 to 10.4 s |
| Shot *(filmed)* | The thread is opened and answered. |
| Text 2 *(on screen)* | **Reply** in the thread: the file changes with it |
| Badge reply *(on screen)* | Ctrl+Enter / ⌘Enter |

![The reply in the thread and in the raw text](frames/replied.png)

## 3. Resolve

| Field | Content |
| --- | --- |
| Time | 10.4 to 15.0 s |
| Shot *(filmed)* | Resolve, then zoom on the raw text. |
| Zoom | raw, hold to 14.1 s |
| Mark 1 *(on screen)* | Orange outline around the word resolved, 12.8 to 14.1 s |
| Text 3 *(on screen)* | **Resolve**: the thread header says resolved |

![Zoom on the thread header, marked: resolved](frames/resolved.png)

## 4. The specification

| Field | Content |
| --- | --- |
| Time | 15.0 to 19.5 s |
| Shot *(filmed)* | A link of the file opens the CFM specification in Studio, at its comment thread rules. |
| Text 4 *(on screen)* | The syntax is public: the **CFM specification** |

![The CFM specification at its thread rules, reached by the link](frames/specification.png)

## Review notes

- Final take on the extension 1.18.0 (VSIX built from commit `99fb2d83`), VS Code 1.147.0, Windows. All kit
  checks pass (`check.json`). Sheet: `contact-sheet.png`.
- 19.5 s, over 12 s: four beats of the specification (comment, reply, resolve, the CFM page), each with text to read.
- Last beat reached by a link of the filmed file (`cfm-specification.md#L216`), not by a second tab opened off
  camera: a hidden Studio tab is loaded again at its top (observed with a wheel scroll of 930 px: back at 0), and
  the top of the CFM page holds example names at the usual zoom. Studio opens the link's target in the left group.
- `window.zoomLevel` 1.4 keeps the example names below the fold of the page's top. In the render the pane goes
  from "Preview pending" to the thread rules; no frame shows a name other than `Reviewer`.
- At this zoom the popover's Reply button is cut at the bottom once two messages show.
- The popover shows the take's date.
