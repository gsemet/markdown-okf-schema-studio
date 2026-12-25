---
title: Feature clip comment-edge-grips
status: approved
date: 2026-12-25
---

# Feature clip: comment-edge-grips

## Clip

| Field | Content |
| --- | --- |
| Length | 15.5 s |
| Size *(on screen)* | 1280x720 16:9 |
| Frame rate *(on screen)* | 15 fps |
| Outputs | silent, loops; WebM (docs site), GIF 960 px (docs page), MP4 |
| Cards | none |
| Logo | top right |
| Setting filmed | `markdownOkfSchemaStudio.comments.authorName`: `Reviewer` (the kit's profile) |
| Filmed on | Windows, VS Code 1.147.0, extension VSIX built from the branch |
| Stage | `stage/release-notes.md`, one plain sentence, no comment |

## 1. Comment a passage

| Field | Content |
| --- | --- |
| Time | 0 to 5.9 s |
| Shot *(filmed)* | The raw Markdown on the left, Studio on the right, plain text. Part of the sentence is selected, commented and saved: a highlight appears, and two markers in the raw text. |
| Text 1 *(on screen)* | **Select** a passage and comment it |
| Badge save | Ctrl+Enter / ⌘Enter |

![The plain text, before any comment](frames/plain.png)

![The message typed for the selected passage](frames/typed.png)

![The passage highlighted, its markers in the raw text](frames/commented.png)

## 2. Move the end

| Field | Content |
| --- | --- |
| Time | 5.9 to 11.3 s |
| Shot *(filmed)* | The highlight is clicked: the thread opens with a grip at each end. The grip of the end is dragged further in the paragraph. |
| Text 2 *(on screen)* | Open it and **drag a grip** to move where it ends |

![The thread open, with a grip at each end of its highlight](frames/open.png)

![The end moved: the highlight and the end marker are further on](frames/end-moved.png)

## 3. Move the start

| Field | Content |
| --- | --- |
| Time | 11.3 to 15.5 s |
| Shot *(filmed)* | The grip of the start is dragged. |
| Text 3 *(on screen)* | …and where it starts: the **markers** move in the file |

![The start moved: the highlight and both markers in their new places](frames/start-moved.png)

## Review notes

- Over 12 s: the clip now starts on a plain text and shows the comment being made before its ends are moved.
- No zoom: both panes stay in view, so the markers are seen to move while the highlight does.
- Filmed in reading mode.
- The popover covers the second line of the paragraph while open; Studio hides it during a drag.
- The popover shows the take's date.
