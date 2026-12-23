---
title: Feature clip comment-edge-grips
status: approved
date: 2026-12-23
---

# Feature clip: comment-edge-grips

## Clip

| Field | Content |
| --- | --- |
| Length | 9.0 s |
| Size *(on screen)* | 1280x720 16:9 |
| Frame rate *(on screen)* | 15 fps |
| Outputs | silent, loops; WebM (docs site), GIF 960 px (docs page), MP4 |
| Cards | none |
| Logo | top right |
| Setting filmed | `markdownOkfSchemaStudio.comments.authorName`: `Reviewer` (the kit's profile) |
| Filmed on | Windows, VS Code 1.147.0, extension VSIX built from the branch |
| Stage | `stage/release-notes.md`, a sentence with one comment thread |

## 1. Move the end

| Field | Content |
| --- | --- |
| Time | 0 to 4.3 s |
| Shot *(filmed)* | Raw Markdown left, Studio right, the thread open. The grip of the end is dragged. |
| Text 1 *(on screen)* | **Drag a grip** to move where a comment ends |

![The thread open, with a grip at each end of its highlight](frames/open.png)

![The end moved: the highlight and the end marker are further on](frames/end-moved.png)

## 2. Move the start

| Field | Content |
| --- | --- |
| Time | 4.3 to 9.0 s |
| Shot *(filmed)* | The grip of the start is dragged. |
| Text 2 *(on screen)* | …and where it starts: the **markers** move in the file |

![The start moved: the highlight and both markers in their new places](frames/start-moved.png)

## Review notes

- Final take on the extension 1.18.0 (VSIX built from commit `99fb2d83`), VS Code 1.147.0, Windows. All kit
  checks pass (`check.json`). Sheet: `contact-sheet.png`.
- 9.0 s. No zoom: both panes stay in view, so the markers are seen to move while the highlight does.
- The raw text is shown on the left although the specification asks for no window layout here.
- The comment of the stage has a fixed date, shown in the popover.
- The popover covers the second line of the paragraph while open; Studio hides it during a drag.
