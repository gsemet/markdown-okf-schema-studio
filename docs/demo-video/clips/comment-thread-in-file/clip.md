---
title: Feature clip comment-thread-in-file
status: approved
date: 2026-12-04
---

# Feature clip: comment-thread-in-file

**This is the live storyboard.** The Chief of Staff approved it, with its second trial take, on
2026-12-04 (order O-115), and accepted two points: the two panes are equal (50 / 50), and the
popover's Reply button is partly under the caption while the view is zoomed (see the review notes).
The clip is built from this file: edit any row marked *(on screen)*, save, and run
`just clip comment-thread-in-file render`, then `check`. Rows marked *(filmed)* describe the take,
and changing one means a new take. The text of an *(on screen)* row is the exact text of the clip
(`**bold**` takes the orange accent).

The clip is one continuous shot in a real VS Code window: the raw text of the file on the left,
Studio on the right. It shows the user and an agent talking in a review thread that lives in the
Markdown file, until the agent applies the answer and the thread is gone. The times and the pictures
follow the last take and render; the maintainer reviews the cut in the pull request.

**The agent is scripted.** No real AI agent runs in the take: the scenario writes the Markdown file
on disk, the way an external agent (for example a coding agent in a terminal) would. It adds its
reply to the thread block, and later it changes the cell and removes the two markers and the thread
block. Studio and the text editor only react to the file.

## Clip

| Field | Content |
| --- | --- |
| Length | 17.5 s |
| Size *(on screen)* | 1280x720 16:9 |
| Frame rate *(on screen)* | 15 fps |
| Outputs | silent, loops; MP4 (X, release), WebM (docs site), GIF 960 px (release notes, docs page) |
| Cards | none |
| Logo | top right |
| Setting filmed | `markdownOkfSchemaStudio.comments.authorName`: `Reviewer` (the kit's profile) |
| Clip-only settings | `window.zoomLevel` 1; `editor.lineHeight` 17 (the whole thread block stays above the caption); no scrollbar and no overview ruler in the text editor; a style added at the take that hides the scrollbars of the Studio page and of the thread popover (no product change) |
| Filmed on | Windows, VS Code 1.147.0 (the kit's pinned version), extension 1.15.0 VSIX built from the branch |
| Stage | `stage/checkout-timing.md`: a short spec with a table of time budgets (step, backend or frontend, budget); the text editor on the left, Studio on the right in equal panes, reading mode; no comment at frame 0 |

## 1. Comment on a cell

![The comment is typed in the box under the selected cell text](frames/typed.png)

![Just after Save: the cell text is highlighted in Studio, and the raw text shows the two markers around it and the thread block under the table](frames/commented.png)

| Field | Content |
| --- | --- |
| Time | 0 to 6.0 s (drag 0.3 to 1.8 s, click Comment at 2.4 s, typing 2.7 to 4.5 s, save at 4.9 s) |
| Shot *(filmed)* | The mouse drags over "300 ms" in the cell "Compute prices and tax / Backend" of the Studio table: the text of the cell only. The small Comment button shows; the pointer clicks it. The text "300 ms is slow. Can the backend do better?" is typed. Save chord. In Studio the cell text is highlighted; on the left, the raw text now holds `<!-- COMMENT:t_…:start -->300 ms<!-- COMMENT:t_…:end -->` in the row, and the thread block with the comment under the table. |
| Text 1 *(on screen)* | Select a cell's text and **comment** for the agent |
| Badge save *(on screen)* | Ctrl+Enter / ⌘Enter |

## 2. The agent answers in the file

![The agent's reply, on one line, has arrived in the thread block of the raw text](frames/agent-replied.png)

![The thread is open in Studio, the view zoomed on the Studio pane, the agent's proposal marked](frames/proposal.png)

| Field | Content |
| --- | --- |
| Time | 6.0 to 10.0 s (the agent writes its reply at 6.0 s, click on the highlight at 7.4 s, zoom from 7.9 s) |
| Shot *(filmed)* | The scripted agent adds its comment to the thread block on disk: on the left, a new `comment` element by "Agent" appears with "Tax rates cached: 150 ms holds. Set 150 ms?". The pointer clicks the highlight in Studio: the thread opens with the two comments (Reviewer, then Agent) and the Reply box. Zoom (2x) on the Studio pane. |
| Zoom | thread, hold to 13.7 s |
| Mark 1 *(on screen)* | Orange outline around the agent's comment in the thread, 8.4 to 10.0 s |
| Text 2 *(on screen)* | The agent **replies** inside the Markdown file |

## 3. Accept in the thread

![The zoom is out again: both panes show, and the accepting reply is the third comment of the thread block in the raw text](frames/accepted.png)

| Field | Content |
| --- | --- |
| Time | 10.0 to 15.0 s (click in the Reply box at 11.9 s, typing 12.3 to 13.0 s, reply at 13.7 s, the zoom goes out from 13.7 to 14.3 s) |
| Shot *(filmed)* | The pointer clicks the Reply box; "Yes, go ahead." is typed; reply chord. The view goes back to the two panes as the reply is sent: on the left, the reply is a third `comment` in the thread block. The pointer parks beside the budget cell. |
| Text 3 *(on screen)* | **Accept** with a reply |
| Badge reply *(on screen)* | Ctrl+Enter / ⌘Enter |

## 4. The agent applies it

![After the agent's change: the cell reads 150 ms in both panes, and no marker or thread block is left in the raw text](frames/applied.png)

| Field | Content |
| --- | --- |
| Time | 15.0 to 17.5 s (the agent writes the file at 14.9 s, then the loop goes back to the start) |
| Shot *(filmed)* | The scripted agent writes the file: the cell becomes "150 ms", the two markers and the thread block are removed. On the left, the raw text is the plain table again with "150 ms"; in Studio the thread closes, the highlight is gone and the cell reads "150 ms". The pointer stays beside the cell. |
| Text 4 *(on screen)* | The cell is **changed** and the thread is gone from the file |

Expected result, the scenario's check: `checkout-timing.md` on disk (read after the take) is the
staged file with the one cell changed, character for character:

```markdown
# Checkout page: timing budget

Each step has its budget.

| Step | Side | Budget |
| --- | --- | --- |
| Load the cart | Backend | 120 ms |
| Compute prices and tax | Backend | 150 ms |
| Render the summary | Frontend | 80 ms |
| Show the payment form | Frontend | 200 ms |
```

During the take, the scenario also checks each step on screen: the highlight covers "300 ms" only,
the raw text shows the markers right around "300 ms" and the comment, the agent's reply shows in the
raw text and in the thread, the accepting reply shows in the raw text, the raw text stays above the
caption, and at the end the page has no highlight and no open thread and its cell reads "150 ms".

## Review notes

- The agent is scripted (see the top). Its comment is written as the format wants (`c_` and 8 hex,
  `name="Agent"`, UTC `date`); its texts are fixed in `scenario.mjs`.
- The user's name is the profile's `Reviewer`; no personal name or path shows: the window title
  shows the workspace folder `workspace` and the file name only.
- The popover shows the take's date: harmless, but it ages the clip.
- The selection starts and ends on the characters of "300 ms" (the kit's `selectText`), so the
  markers go right around the cell's text, not around the row or the table.
- Showing the comment typed in the left editor is not filmed: the user works in Studio only.
- The panes are equal (50 / 50), not 58 / 42: the kit zooms at most 2x, so a zoomed view is never
  narrower than half the window; with a narrower Studio pane the zoom would show a cut sliver of the
  raw text.
- While the view is zoomed, the popover's Reply button is partly under the caption
  (`frames/proposal.png`). The Reply box and the typed text show, and the reply is sent by the
  keyboard, with its badge. The camera already stops at the bottom of the window, so moving the
  button out would take a style in the page or a change of the kit.
- The clip runs 17.5 s, longer than most feature clips: its story needs the comment, the agent's
  reply, the acceptance and the applied change.
- Take figures (`check.json`, all kit checks passed): MP4 17.53 s, 1280x720, 15 fps, 0.93 MB; WebM
  0.60 MB; GIF 960 px, 2.46 MB; loop seam SSIM 0.995; reading mode at the start.
- Filmed with a VSIX built from the pull request's own tree (extension 1.15.0).
- The raw screencast ran at 7 frames per second (`rawFps`): the pointer is drawn smooth by the kit,
  but the selection and the typing grow by steps.
- The storyboard is reviewed in the pull request, after the take.
