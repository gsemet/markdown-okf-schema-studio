<h1 align="center">Markdown OKF-Schema Studio 1.14.1</h1>

<p align="center">
  <b>A bug-fix release: the extension reaches Open VSX again, with everything 1.14.0 brought.</b><br>
  <sub>3 changes since 1.14.0 · VS Code 1.95 or later · MIT</sub>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=GaetanSemet.markdown-okf-schema-studio">Install from VS Code Marketplace</a> ·
  <a href="https://open-vsx.org/extension/GaetanSemet/markdown-okf-schema-studio">Install from Open VSX</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio#readme">Read the guide</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/blob/v1.14.1/CHANGELOG.md">Full changelog</a> ·
  <a href="https://github.com/gsemet/markdown-okf-schema-studio/releases/tag/v1.0.0">1.0 showcase</a>
</p>

---

## 🧩 Fixed: the extension installs from Open VSX again

1.14.0 never reached Open VSX: the registry's scan refused a key inside a library bundled with the Excalidraw drawer. 1.14.1 is there, with everything [1.14.0](https://github.com/gsemet/markdown-okf-schema-studio/releases/tag/v1.14.0) brought.

<details>
<summary><b>🔎 Details</b></summary>

- Open VSX users, such as VSCodium and Cursor, update from 1.13.0 straight to 1.14.1.
- Excalidraw drawings are drawn as in 1.14.0.

</details>

<details>
<summary><b>🛠 For contributors</b></summary>

- The package step refuses to build a VSIX that holds a secret, so a registry's scan no longer decides it first.

</details>
