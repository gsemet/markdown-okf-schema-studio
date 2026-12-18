<h1 align="center">Markdown OKF-Schema Studio 1.18.0</h1>

<p align="center">
  <b>A feature release: a Markdown specification, movable comment edges, less work per edit.</b><br>
  <sub>92 changes since 1.17.0 · VS Code 1.95 or later · MIT</sub>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=GaetanSemet.markdown-okf-schema-studio">Install from VS Code Marketplace</a> ·
  <a href="https://open-vsx.org/extension/GaetanSemet/markdown-okf-schema-studio">Install from Open VSX</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio#readme">Read the guide</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/blob/v1.18.0/CHANGELOG.md">Full changelog</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/releases/tag/v1.0.0">1.0 showcase</a>
</p>

---

## 📐 Studio's Markdown is now specified: Collaborative Flavored Markdown (CFM)

Collaborative Flavored Markdown (CFM) is the specification of the CommonMark adaptation that Markdown OKF-Schema Studio supports for its collaborative features. It lets you declare comment threads and annotations inside the Markdown document itself, so the comments travel with the file. You can annotate a word, a paragraph, part of a picture or specific lines of source code. Before, this behaviour was only described by the code; the specification now shows each example beside what Studio displays, with a Markdown copy you can copy or download. [Read it on the project site](https://gsemet.github.io/markdown-okf-schema-studio/cfm/).

<img src="cfm-specification.png" alt="The first page of the Collaborative Flavored Markdown 0.1 specification, with its Copy raw text and Download buttons">

A thread is stored in the Markdown file itself, between HTML comments, so it travels with the file.

<img src="thread-source-in-markdown.png" alt="The same comment thread as stored in the Markdown file, between start and end HTML comment markers, with a thread block holding the question and Copilot's answer.">

## ✋ Move the edges of a comment on text

A comment thread on text is attached to a span of text, which Studio highlights. Previously, that span was fixed when you created the comment, so a comment that covered one word too few had to be deleted and written again. You can now adjust it finely: open the comment, then grab the grip at either end of the highlight and move that edge to the exact word you want to emphasise. The grips appear when the comment popover opens and while the pointer or the keyboard focus is on the highlight. An edge moves within the same block of text, and one undo step restores the previous span.

<img src="comment-edge-grips.png" alt="A comment on a sentence, with a grip at each end of its highlight and its popover open">

## 🟨 Fixed: a comment on a whole code block shows on the block

Previously, a comment thread that surrounded a whole code block was listed as an orphaned comment, as if its target was lost. It is now shown on the block: the block is outlined, you click the outline to open the thread, and the comment badge sits below it.

<img src="comment-on-whole-code-block.png" alt="A code block listed as an orphaned comment before, and outlined as the target of its comment after">

## ⚡ Editing and commenting on large documents is faster

Previously, working on a very large document made Studio pause for seconds: saving a comment, committing an edit or typing in the source editor redid work on the whole document. Studio now redoes only the part that changed, and saving a comment no longer reloads the preview page. You do not need to change a setting. Times below are medians in milliseconds, on a 2 MB document with 400 comment threads, before (measured on 2026-12-11) and after (measured on 2026-12-20):

| What you do | Before | After |
|---|---|---|
| Save a comment and see its highlight | 5707 | 1739.5 |
| Commit an edit of a block | 5102 | 318.8 |
| Type in the source editor and see the preview change | 2983 | 242.2 |
| Open a block to edit it | 1281 | 219.9 |
| Click Comment and see the compose box | 420 | 227.2 |

<img src="performance-before-after.png" alt="Grouped bars of the median time in milliseconds before and after for five actions on a 2 MB document, on a log scale: saving a comment goes from 5707 to 1739.5 and committing a block edit from 5102 to 318.8">

These figures come from one measurement run, which was not repeated, so treat them as an order of magnitude. It ran on the project's own machine (AMD Ryzen 7 7800X3D, 31 GB, Windows 11 Home) with documents of 500 kB and 2 MB, the 2 MB one holding 400 comment threads, at a commit shortly before the release. The machine was not idle: 11 of the 16 launches began at or above the 20 percent load target. The [performance report](../../performance/2026-12-20-performance-analysis.md) has every figure, also for the 500 kB document.

Known issue: on the 2 MB document, the compose box (227.2 ms), saving a comment (1739.5 ms), the source-editor keystroke (242.2 ms), opening a block (219.9 ms), the edit-mode toggle (310 ms) and leaving edit mode (319 ms) are still over their limits (500 ms for saving a comment, 100 ms for the others), and on the 500 kB document a keystroke in the source editor takes 108.5 ms, over its 100 ms limit.

Known issue: on the 2 MB document with 400 threads, the first action on a thread takes 2174.7 ms, Reply 546.9 ms and Delete 941.4 ms, over the 500 ms limit; Resolve and Reopen are under it.

## 🤖 GitHub Copilot Canvas

GitHub Copilot App can show a panel next to the conversation, called a canvas. The Copilot plugin of this project now carries a `markdown-studio` canvas: the real Studio editor opens beside the conversation, with the block editor, comments, saves that refuse to overwrite a file changed elsewhere, and a refresh when the file changes outside Studio. You can also let Copilot answer in the same comment thread, which is off until you turn it on. You work on a Markdown file with the agent in the conversation and with Studio next to it, without switching to VS Code.

<img src="canvas-studio-beside-editor.png" alt="Studio open in the Copilot App canvas on the left, with the built-in Copilot editor showing the same Markdown file on the right.">

With the option on, a question asked in a comment thread is answered by Copilot in the same thread (the chat on the left shows the canvas action Reply).

<img src="canvas-copilot-reply-in-thread.png" alt="A comment thread on a warning box in the canvas where a question received an answer from Copilot, with the chat on the left showing the Reply canvas action.">

To install it, run these commands in Copilot CLI, then enable the plugin in Copilot App:

```sh
copilot plugin marketplace add gsemet/markdown-okf-schema-studio
copilot plugin install markdown-okf-schema-studio@markdown-okf-schema-studio
```

This does not give you the canvas yet. Today a marketplace install gives only the skills, and the canvas answers `studio_not_built` until the published build is served. To get the canvas now, build it from source in a checkout of the repository, as the section "Build from source" of [docs/copilot-canvas.md](https://github.com/gsemet/markdown-okf-schema-studio/blob/v1.18.0/docs/copilot-canvas.md) explains.

This is experimental. You cannot open a file in the canvas from the interface: ask the agent to open a Markdown file in the Markdown Studio canvas. The canvas RPC, native rendering and Studio browser paths have been verified on macOS; Windows and Linux need platform runs before claiming equivalent app-level validation.

Known issue: installing the canvas from the Copilot marketplace does not work yet; build it from source for now.

## 🛠 Smoother editing

Changed: `www.example.com` now opens as `http://www.example.com`.

Changed: a `<style>` or `<script>` written in a document now shows as text, where it used to vanish.

Changed: in `git@github.com:org/repo.git`, the part `git@github.com` is now an e-mail link, as on GitHub.

- **Closer to GitHub Markdown**: a bare e-mail address, a `mailto:` or an `xmpp:` address is now a link, and one or two tildes around text now strike it through, as on GitHub.
- **More palette buttons**: the palette that appears when you edit a block now has Heading 6, Inline code (<kbd>Ctrl/Cmd+E</kbd>), Bulleted list and Numbered list buttons, which were only in the slash menu before.

Known issue: on the project's new requirements site, six scenarios of the delivery requirements differ from what they ask; a fix is filed for the next release.

<details><summary><b>🐞 All fixes</b></summary>

- Fixed: after an edit, a tab set, comment chip or radio group above it keeps its state.
- Fixed: an edit right after a comment no longer leaves a stale line number on a block.
- Fixed: a radio group in a list of checkboxes and radio options still names its options to assistive technology.
- Fixed: <kbd>Ctrl/Cmd+Z</kbd> and <kbd>Ctrl/Cmd+Shift+Z</kbd> undo the text of the YAML box, properties fields and comment boxes.
- Fixed: saving a comment on an image frame in the embedded Studio and the Copilot canvas no longer reports that the document changed meanwhile.
- Fixed: after a comment action (reply, resolve, reopen or delete) with the source editor beside the preview, the preview no longer jumps and the highlight and its popover stay in view.
- Fixed: the `review` skill's watcher reports a save made while it starts.

</details>

<details><summary><b>🔎 Details</b></summary>

- In a Chromium test of a one-word edit, the page walks 113 nodes, not 1,698 (250 blocks) or 4,473 (1,000).
- After an edit, the page runs its features and plans its threads on the changed blocks only.
- An edit, also right after a comment, no longer parses the whole page again for a large document.
- Edit mode builds the handles that take no room near the viewport; the first <kbd>Tab</kbd> builds the rest.
- A comment action under a `conf.py` that enables MyST extensions updates the page in place.
- Large documents render, sanitize and patch faster: unchanged sections are cached and patches carry only changed ranges.
- Diagrams draw near the viewport first, and layout reads and writes are batched when the page starts.
- Editing a paragraph of a long document with labels, references or link definitions renders only that section.
- A radio group, radio list or tab set that a patch carries again gets its line identifiers.
- The comment-edge grips show when the popover opens and while the pointer or keyboard focus is on the highlight.
- A single tilde between two letters or digits does not strike, so `5~10 and 20~30` stays as written.
- An address ending in a letter, with no digit right after `@`, is a link; `lodash@4.17.21` stays text.
- A written `<title>`, `<textarea>`, `<xmp>`, `<iframe>`, `<noembed>`, `<noframes>` or `<plaintext>` tag shows as text, as on GitHub.
- `xmpp` joins `http`, `https` and `mailto` as an address the preview opens.
- The five alert entries of the slash menu show the icons of their admonitions.
- The Copilot canvas has the block editor, comments, guarded saves and opt-in same-thread Copilot replies; macOS, Windows and Linux are the target platforms.
- The canvas refreshes when the file changes outside the Studio.
- The `copilot-plugin` publishing job has never run on GitHub, and it is not known whether the repository's token can create its branch and tag.
- The canvas is verified on macOS; Windows and Linux need platform runs, and installing from github.com is not checked.
- The first publication of the canvas branch is the owner's; publishing later releases stays a manual dispatch, and the script's refusal of a symlink in the package folder is not covered by a test.
- After the canvas is published, reinstall the plugin or run `copilot plugin update markdown-okf-schema-studio` to replace a canvas built from source.
- The speed figures come from one run on one Windows machine, not from the release commit itself, and are not a promise for other machines.
- The measurement run took no CPU profile, so the causes of the figures still over a limit are not named.

</details>

<details><summary><b>🛠 For contributors</b></summary>

- The requirement texts of the project were rewritten in this release.
- The writing skill `skills/writing-for-markdown-okf-schema-studio/` is in sync with the syntax changes of this release.
- Six scenarios of the delivery requirements differ on the new requirements site, accepted for 1.18.0, with a fix filed for the next batch: DELIV-001 S1 (code excerpts are plain, without colour or line numbers); DELIV-001 S3 and DELIV-011 S2 (a missing or invalid report stops a hand-run `npm run site` instead of building a home page that says so); DELIV-014 S3 (a diagram that cannot be drawn fails in the chunks step, with okfreq's own message); DELIV-036 S2 (no "waived" badge in the project's coverage mode); DELIV-008 S4 (the map is 84.97 percent of its natural width at 800 px, where the requirement asks for at least 85 percent).
- The project's own JSON Schema interpreter validates the front matter, compiling nothing with `new Function`, so no `unsafe-eval` is needed.
- The package build fails on an unlisted `eval` or `new Function` in the host bundle or the render worker.
- The requirements site is built from the pages okf-schema 0.20 writes; addresses and look stay, and a reader's History choice resets once.
- The Windows test of the `review` watcher waits for every watched file's state entry, which ended its rare failures.

</details>
