<h1 align="center">Markdown OKF-Schema Studio 1.15.1</h1>

<p align="center">
  <b>A bug-fix release: a comment on an image or URL stays around it.</b><br>
  <sub>3 changes since 1.15.0 · VS Code 1.95 or later · MIT</sub>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=GaetanSemet.markdown-okf-schema-studio">Install from VS Code Marketplace</a> ·
  <a href="https://open-vsx.org/extension/GaetanSemet/markdown-okf-schema-studio">Install from Open VSX</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio#readme">Read the guide</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/blob/v1.15.1/CHANGELOG.md">Full changelog</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/releases/tag/v1.0.0">1.0 showcase</a>
</p>

---

## 🖼 Fixed: a comment on an image or URL stays around it

It highlights the whole image or URL, `<img>` tags alone on their line included, not the block; see Details for limits.

![Left, a comment highlights the whole table; right, only the words, the framed image and the address](comment-image-before-after.png)

## 🎬 Review threads in the file, filmed

Threads from 1.15.0: you comment, and a scripted agent replies and applies the change.

![Clip: a comment on a table cell, the agent's reply in the Markdown file, an accepting reply, then the changed cell](comment-thread-in-file.gif)

Changed: Copy as Markdown from or to a linked image copies the selection only, maybe half a link.

Known issue: a comment on a last `<img>` line of a directive or alert can add space; delete the thread.

<details><summary><b>🐞 All fixes</b></summary>

- Fixed: Copy as Markdown copies whole `<img>` tags, and images with brackets or parentheses.

</details>

<details><summary><b>🔎 Details</b></summary>

- To comment on an image, select some text with it; an image alone shows no Comment button.
- Some places still highlight the whole block, such as an image inside a backtick-fenced directive.
- Comments already written in your files stay valid.

</details>
