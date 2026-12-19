<h1 align="center">Markdown OKF-Schema Studio 1.18.0</h1>

<p align="center">
  <b>A feature release: a Markdown specification, movable comment edges, less work per edit.</b><br>
  <sub>85 changes since 1.17.0 · VS Code 1.95 or later · MIT</sub>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=GaetanSemet.markdown-okf-schema-studio">Install from VS Code Marketplace</a> ·
  <a href="https://open-vsx.org/extension/GaetanSemet/markdown-okf-schema-studio">Install from Open VSX</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio#readme">Read the guide</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/blob/v1.18.0/CHANGELOG.md">Full changelog</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/releases/tag/v1.0.0">1.0 showcase</a>
</p>

---

## 📐 The Markdown that Studio renders has a specification

Collaborative Flavored Markdown 0.1 shows each example beside what Studio displays, with a Markdown copy to download: [read it on the project site](https://gsemet.github.io/markdown-okf-schema-studio/cfm/).

<img src="cfm-specification.png" alt="The first page of the Collaborative Flavored Markdown 0.1 specification, with its Copy raw text and Download buttons">

## ✋ Move the edges of a comment on text

Drag the grip at either end of the highlight to move that edge to another character of the block, in one undo step.

<img src="comment-edge-grips.png" alt="A comment on a sentence, with a grip at each end of its highlight and its popover open">

## 🟨 Fixed: a comment on a whole code block shows on the block

<img src="comment-on-whole-code-block.png" alt="A code block listed as an orphaned comment before, outlined as the target of its comment after">

## ⚡ Comments and edits do less work

In the CI performance job, creating a comment takes 191 ms instead of 310.3 ms and restyles 36 elements instead of 58. In its tests, a keystroke parses the page 0 times instead of once. These are CI job and test figures; the next section gives a different measure, taken in a real window on large documents.

## 🚀 Editing a very large document is faster

On a 500 kB document, a block commit went from 867 to 114 ms, saving a comment from 1605 to 369 ms, a source keystroke from 890 to 90 ms; on 2 MB, block commit from 5102 to 305 ms.

These figures come from one campaign on one Windows machine, pooling the samples of 3 launches per document, on extension 1.17.0 plus the stack (commit 77a1f1ea, not the release commit). The machine was not idle: the load read 12 to 37 % before the launches.

Not all of it is fixed: the Reply, Resolve, Reopen and Delete journey of a thread could not be measured; saving a comment on a 2 MB document with threads still reloads the page 2 or 3 times per launch; the 2 MB compose box got worse (420 to 487 ms). Every figure is in the [performance report](../../performance/2026-12-19-performance-analysis.md).

## 🛠 Smoother editing

Changed: `www.example.com` now opens as `http://www.example.com`.

Changed: a `<style>` or `<script>` written in a document now shows as text, where it used to vanish.

Changed: in `git@github.com:org/repo.git`, the part `git@github.com` is now an e-mail link, as on GitHub.

- **Closer to GitHub Markdown**: bare e-mail, `mailto:` and `xmpp:` addresses are links, and one or two tildes strike.
- **More palette buttons**: Heading 6, Inline code (<kbd>Ctrl/Cmd+E</kbd>), Bulleted list and Numbered list.
- **Canvas in GitHub Copilot App**: the Copilot plugin opens workspace Markdown files in the Studio editor, and can ship with the canvas already built.

Known issue: installing the canvas from the Copilot marketplace does not work yet, because its catalog follow-up and its first publication are not done.

<details><summary><b>🐞 All fixes</b></summary>

- Fixed: after an edit, a tab set, comment chip or radio group above it keeps its state.
- Fixed: an edit right after a comment no longer leaves a stale line number on a block.
- Fixed: a radio group in a list of checkboxes and radio options still names its options to assistive technology.
- Fixed: <kbd>Ctrl/Cmd+Z</kbd> and <kbd>Ctrl/Cmd+Shift+Z</kbd> undo the text of the YAML box, properties fields and comment boxes.
- Fixed: saving a comment on an image frame in the embedded Studio and the Copilot canvas no longer reports that the document changed meanwhile.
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
- The grips show when the popover opens and while the pointer or keyboard focus is on the highlight.
- A single tilde between two letters or digits does not strike, so `5~10 and 20~30` stays as written.
- An address ending in a letter, with no digit right after `@`, is a link; `lodash@4.17.21` stays text.
- A written `<title>`, `<textarea>`, `<xmp>`, `<iframe>`, `<noembed>`, `<noframes>` or `<plaintext>` tag shows as text, as on GitHub.
- `xmpp` joins `http`, `https` and `mailto` as an address the preview opens.
- The five alert entries of the slash menu show the icons of their admonitions.
- The canvas has the block editor, comments, guarded saves and opt-in same-thread Copilot replies, on macOS, Windows and Linux.
- The canvas refreshes when the file changes outside the Studio.
- The `copilot-plugin` publishing job has never run on GitHub, and it is not known whether the repository's token can create its branch and tag.
- The canvas install was proved locally on Windows only; macOS, Linux, installing from github.com and the Copilot App are not checked.
- The first publication of the canvas branch is the owner's; publishing later releases stays a manual dispatch, and the script's refusal of a symlink in the package folder is not covered by a test.
- After the canvas is published, reinstall the plugin or run `copilot plugin update markdown-okf-schema-studio` to replace a canvas built from source.
- The speed figures of "Comments and edits do less work" come from the CI performance job and from counters in tests; those of "Editing a very large document is faster" come from one campaign on one Windows machine, at commit 77a1f1ea and not the release commit, and are not a promise for other machines.

</details>

<details><summary><b>🛠 For contributors</b></summary>

- The project's own JSON Schema interpreter validates the front matter, compiling nothing with `new Function`, so no `unsafe-eval` is needed.
- The package build fails on an unlisted `eval` or `new Function` in the host bundle or the render worker.
- The requirements site is built from the pages okf-schema 0.20 writes; addresses and look stay, and a reader's History choice resets once.
- Six scenarios of the delivery requirements differ on the new site, accepted for 1.18.0, and a fix change request is filed for the next batch:
  - DELIV-001 S1: code excerpts are plain, without colour or line numbers.
  - DELIV-001 S3 and DELIV-011 S2: a missing or invalid report stops a hand-run `npm run site` instead of building a home page that says so.
  - DELIV-014 S3: a diagram that cannot be drawn now fails in the chunks step, with okfreq's own message.
  - DELIV-036 S2: no "waived" badge in the project's coverage mode; no StRS uses an exemption today.
  - DELIV-008 S4: the map is 84.97 percent of its natural width at 800 px, where the requirement asks for at least 85 percent.
- The Windows test of the `review` watcher waits for every watched file's state entry, which ended its rare failures.

</details>
