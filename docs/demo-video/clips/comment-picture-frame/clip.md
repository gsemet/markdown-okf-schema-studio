---
title: Feature clip comment-picture-frame
status: approved
date: 2026-12-25
---

# Feature clip: comment-picture-frame

## Clip

| Field | Content |
| --- | --- |
| Length | 13.0 s |
| Size *(on screen)* | 1280x720 16:9 |
| Frame rate *(on screen)* | 15 fps |
| Outputs | silent, loops; WebM (docs site), GIF 960 px (docs page), MP4 |
| Cards | none |
| Logo | top right |
| Setting filmed | `markdownOkfSchemaStudio.comments.authorName`: `Reviewer` (the kit's profile) |
| Filmed on | Windows, VS Code 1.147.0, extension VSIX built from the branch |
| Stage | `stage/dashboard.md` and `stage/dashboard.svg`, drawn for the clip |

## 1. Draw the frame

| Field | Content |
| --- | --- |
| Time | 0 to 5.3 s |
| Shot *(filmed)* | The raw Markdown on the left, Studio on the right. A frame is dragged around the chart of the picture, a message typed. |
| Text 1 *(on screen)* | **Drag a frame** on a picture to comment on that part |

![The frame drawn around the chart and its message typed](frames/framed.png)

## 2. Save

| Field | Content |
| --- | --- |
| Time | 5.3 to 7.6 s |
| Shot *(filmed)* | Save: the frame stays on the picture, and the markers and the thread block appear in the raw Markdown. |
| Text 2 *(on screen)* | **Save**: the frame stays, and the file holds the thread |

![The frame stays on the picture and the raw text holds the thread](frames/saved.png)

## 3. The frame is in the pixels of the picture

| Field | Content |
| --- | --- |
| Time | 7.6 to 13.0 s |
| Shot *(filmed)* | Zoom on the thread block: the markers, the `<target>` line with the picture's file name, and the `<frame>` line, pointed out. The clip ends here. |
| Text 3 *(on screen)* | These numbers are **pixels of the picture itself**, from its top-left corner |
| Zoom | raw, hold to 12.9 s |
| Mark frame | the `<frame>` line with its four numbers, 8.9 to 12.8 s |

![The thread block with the frame line pointed out](frames/pixels.png)

## Review notes

- Over 12 s: the clip ends on the raw text, which must stay long enough to be read.
- The picture is an SVG drawn for the clip (a made-up shop dashboard), native size 960x600, opaque white to
  its four edges, no personal or third-party content.
- Filmed in reading mode: drawing a frame works there as in edit mode, with no block controls in view.
- The numbers of the `<frame>` line are what Studio stores, with at most two decimals: a pointer drag does
  not land on whole pixels, and the scenario does not rewrite them.
