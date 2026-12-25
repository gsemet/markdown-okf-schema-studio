---
title: Feature clip discussions-in-markdown
status: approved
date: 2026-12-25
---

# Feature clip: discussions-in-markdown

## Clip

| Field | Content |
| --- | --- |
| Length | 23.0 s |
| Size *(on screen)* | 1280x720 16:9 |
| Frame rate *(on screen)* | 15 fps |
| Outputs | silent, loops; WebM (docs site), GIF 960 px (docs page), MP4 |
| Cards | none |
| Logo | top right |
| Setting filmed | `markdownOkfSchemaStudio.comments.authorName`: `Reviewer` (the kit's profile) |
| Filmed on | Windows, VS Code 1.147.0, extension VSIX built from the branch |
| Stage | `stage/release-plan.md`, and `stage/release-timeline.svg` that the scripted agent adds; both drawn for the clip |

## 1. Comment a passage

| Field | Content |
| --- | --- |
| Time | 0 to 4.6 s |
| Shot *(filmed)* | The raw Markdown on the left, Studio on the right. The reader selects a sentence, types a comment and saves it. |
| Text 1 *(on screen)* | **Comment** on a passage: it is saved in the file |
| Badge save | Ctrl+Enter / ⌘Enter |

![The comment typed for the selected sentence](frames/typed.png)

## 2. The agent answers

| Field | Content |
| --- | --- |
| Time | 4.6 to 8.2 s |
| Shot *(filmed)* | The second comment, named `Agent`, appears in the raw Markdown; the reader opens the thread and sees it. |
| Text 2 *(on screen)* | An **agent** replies in the same Markdown file |

![The thread open with the agent's reply](frames/agent-replied.png)

## 3. Ask for a change

| Field | Content |
| --- | --- |
| Time | 8.2 to 12.9 s |
| Shot *(filmed)* | The reader answers in the thread: change the text, add a picture below. |
| Text 3 *(on screen)* | **Answer**: ask for a change and a picture |
| Badge reply | Ctrl+Enter / ⌘Enter |

![The request written in the thread and in the file](frames/requested.png)

## 4. The change

| Field | Content |
| --- | --- |
| Time | 12.9 to 17.4 s |
| Shot *(filmed)* | The popover is closed. The sentence changes and the picture appears below it, in Studio and in the raw Markdown; the thread block is as it was. |
| Text 4 *(on screen)* | The agent **changes the file**, and Studio shows it |

![The new sentence and the picture below it](frames/changed.png)

## 5. Resolve

| Field | Content |
| --- | --- |
| Time | 17.4 to 23.0 s |
| Shot *(filmed)* | The reader opens the thread again and clicks Resolve. The thread shows as resolved, and its header in the file says `resolved`. The clip ends here. |
| Text 5 *(on screen)* | **Resolve** the thread: the file says so |

![The thread resolved in Studio and in the file](frames/resolved.png)

## Review notes

- Over 12 s: the clip shows a whole discussion, from the first comment to its resolution.
- The agent is scripted: the scenario writes the Markdown file on disk, as an external program would. No model
  runs. Its comment is labelled `Agent`.
- The reader writes the first comment in the clip: the five beats fit in 23 s.
- The stage picture the agent adds is an SVG drawn for the clip (four weeks of a made-up release), native
  size 640x200, no personal or third-party content.
- Filmed in reading mode.
- With three comments the popover cuts the Reply field at its bottom, and the reopened popover covers part of
  the timeline at the end; the whole picture is in view before that.
- The popover shows the take's date.
