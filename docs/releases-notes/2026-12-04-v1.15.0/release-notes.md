<h1 align="center">Markdown OKF-Schema Studio 1.15.0</h1>

<p align="center">
  <b>A feature release: review comments kept in your Markdown file, on the selected words.</b><br>
  <sub>13 changes since 1.14.1 · VS Code 1.95 or later · MIT</sub>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=GaetanSemet.markdown-okf-schema-studio">Install from VS Code Marketplace</a> ·
  <a href="https://open-vsx.org/extension/GaetanSemet/markdown-okf-schema-studio">Install from Open VSX</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio#readme">Read the guide</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/blob/v1.15.0/CHANGELOG.md">Full changelog</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/releases/tag/v1.0.0">1.0 showcase</a>
</p>

---

## 💬 Discuss a passage with your agent, inside the file

Review threads are written in the Markdown file: your agent reads and answers them, Git diffs show them, and they follow rewrites that keep their markers.

![A highlighted passage and its open thread, with a comment, a reply and the Resolve, Delete and Reply controls](comment-thread-in-file.png)

## 🖍 Highlight just the words you select

Select words in a table cell, a list item or a note, and the thread highlights those words.

![Highlighted words in a sentence and in one table cell, and the underline of a resolved passage](comment-highlight-words.png)

## 🛠 Smoother editing

Changed: new comments are written into the Markdown file, not into `.comments.json`; save the file to keep them.

Changed: the **Thread** button and `/thread` start a highlighted thread; older `<!-- THREAD` comments keep their chip.

- **Old comment files** still work: their threads show, and move into the document on first reply, resolve or reopen.
- **Turning comments off** takes one setting: `markdownOkfSchemaStudio.preview.showComments`, on by default in the VS Code settings.
- **A security update** moves the bundled DOMPurify library to 3.5.0, clearing two published advisories.

<details><summary><b>🔎 Details</b></summary>

- <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>M</kbd> comments on the selection, and each comment action is one undo step.
- Studio does not save the file: save it yourself, or let autosave do it.
- A selection that ends inside inline code, a role or inline math takes that whole construct.
- On a code block, a diagram or math, a badge marks the block instead of a highlight.
- A thread that lost a marker is listed under **Orphaned comments**, and is never dropped.
- A viewer that drops HTML comments, such as GitHub, shows none of the threads.
- When a large document changes, the preview keeps the blocks that only moved.

</details>

<details><summary><b>🛠 For contributors</b></summary>

- The documentation site has two new feature clips about diagram files, and a clip can pan.
- The build takes in new versions of `@types/node` and two GitHub Actions.

</details>
