<h1 align="center">Markdown OKF-Schema Studio 1.17.0</h1>

<p align="center">
  <b>A feature release: comments on image frames and code passages, faster large documents.</b><br>
  <sub>62 changes since 1.16.0 · VS Code 1.95 or later · MIT</sub>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=GaetanSemet.markdown-okf-schema-studio">Install from VS Code Marketplace</a> ·
  <a href="https://open-vsx.org/extension/GaetanSemet/markdown-okf-schema-studio">Install from Open VSX</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio#readme">Read the guide</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/blob/v1.17.0/CHANGELOG.md">Full changelog</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/releases/tag/v1.0.0">1.0 showcase</a>
</p>

---

## 🖼 Comment on frames drawn on an image

Draw one or several frames on a picture in the preview and comment on them. You can move, resize and remove the frames of a saved comment.

<img src="comment-on-image-frames.png" alt="Two frames drawn on a settings screenshot, with a comment box open">

## 💬 Comment on an exact passage inside a code block

Select words in a code block and comment on them; the code stays unchanged. Two grips move the ends of the passage.

<img src="comment-on-code-passage.png" alt="A highlighted passage inside a code block">

## ⚡ Large documents wait less

Saving a comment on a 2 MB document takes about 1.5 s instead of 5.4 s. With edit mode on, a block commit restyles 359 elements instead of 1,840.

## 🛠 Smoother editing

Changed: the settings `markdownOkfSchemaStudio.plantuml.useJar`, `markdownOkfSchemaStudio.plantuml.jarPath` and `markdownOkfSchemaStudio.frontmatter.allowOutsideWorkspaceLinks` are read from your user settings only; a repository value is ignored.

Changed: a block edit over 1 MiB is not sent, and a schema pattern that could take minutes to check is not run.

- **Exact highlights**: a comment highlights exactly the words you selected in more shapes of Markdown.
- **Fixed:** a code block keeps a small right margin, and a long line no longer runs into its border.
- **Fixed:** a large page is no longer reloaded in full while you edit.

## Embedding API

You can now show and edit a Markdown file in a web application with the experimental `markdown-okf-schema-studio-embed` package, installed from the GitHub release. It has three modes, `readwrite`, `limited` and `readonly`, and may break between releases; its types are in `docs/embed/api.d.ts`.

<details><summary><b>🐞 All fixes</b></summary>

- Fixed: a comment on a `[https://…]` reference link marks that link, not its whole paragraph.
- Fixed: a comment ending on an image in a note, tab or alert no longer adds space under the image.

</details>

<details><summary><b>🔎 Details</b></summary>

- A reviewer can add a frame to a comment on a whole image, and set a new frame when the picture is no longer found.
- Frames are kept in the Markdown file and shown over the unchanged picture, SVG pictures included.
- A comment on a code passage reports "Target not found" when the passage is gone; "Set target" sets it again from a selection.
- A linked file is read for its first 64 KiB for the tooltip, and the tooltip shows its path relative to the workspace.
- A pattern that was not checked shows a warning on its field; a value over 2048 characters is not matched.
- The preview watches only the folders its render reads, and an edit of the body reads no linked file.
- The speed figures come from generated review documents measured on one machine.

</details>

<details><summary><b>🛠 For contributors</b></summary>

- The `review` skill's watcher streams each change to an agent with a monitor tool, and a saved comment reaches it after 3 s instead of 10 s.
- `just perf-campaign` measures a checkout on very complex generated documents.
- The package step refuses a VSIX that holds a file outside the list of what the extension ships.
- `SECURITY.md` says only what the code does and a test proves.
- `release-notes.md`, `.python-version` and `tsconfig.vscode-min.json` are no longer shipped in the VSIX.
- The `allowExternalScripts` option is removed: a script's source is the page nonce alone.

</details>
