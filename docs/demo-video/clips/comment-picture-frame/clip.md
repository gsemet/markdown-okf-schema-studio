---
title: Feature clip comment-picture-frame
status: approved
date: 2026-12-23
---

# Feature clip: comment-picture-frame

## Clip

| Field | Content |
| --- | --- |
| Length | 8.0 s |
| Size *(on screen)* | 1280x720 16:9 |
| Frame rate *(on screen)* | 15 fps |
| Outputs | silent, loops; WebM (docs site), GIF 960 px (docs page), MP4 |
| Cards | none |
| Logo | top right |
| Setting filmed | `markdownOkfSchemaStudio.comments.authorName`: `Reviewer` (the kit's profile) |
| Filmed on | Windows, VS Code 1.147.0, extension VSIX built from the branch |
| Stage | `stage/settings.md` and `stage/settings-panel.svg`, drawn for the clip |

## 1. Draw the frame

| Field | Content |
| --- | --- |
| Time | 0 to 4.8 s |
| Shot *(filmed)* | Studio. A frame dragged on a part of the picture, a message typed. |
| Text 1 *(on screen)* | **Drag a frame** on a picture to comment on that part |

![The frame drawn and its message typed](frames/framed.png)

## 2. Save

| Field | Content |
| --- | --- |
| Time | 4.8 to 8.0 s |
| Shot *(filmed)* | Save: the frame stays on the picture. |
| Text 2 *(on screen)* | **Save**: the frame stays on the picture |

![The frame stays on the picture](frames/saved.png)

## Review notes

- Final take on the extension 1.18.0 (VSIX built from commit `99fb2d83`), VS Code 1.147.0, Windows. All kit
  checks pass (`check.json`). Sheet: `contact-sheet.png`.
- One clip per subject: filmed together with the whole code block, the two took 15.0 s, over 12 s.
- The picture is an SVG drawn for the clip: a made-up settings panel, no personal or third-party content.
- Filmed in reading mode: drawing a frame works there as in edit mode, with no block controls in view.
