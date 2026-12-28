# Embed the Studio in a web application

**Status: experimental.** The package `markdown-okf-schema-studio-embed` shows and edits one Markdown
file in a web page with the same Studio as the VS Code extension. It is published with every release,
with the same version number as the extension. The API may change between releases; a break is noted
in the release notes, in a section titled "Embedding API". The public types are committed in
[`api.d.ts`](api.d.ts), and a pull request that changes them updates that file.

You give the Studio a container, the text of a file and a way to read the files it links to. It gives
the whole text back after every change it makes. You save it, as you would with any text editor.

## Install

The package is a file attached to the GitHub release; it is not on the npm registry:

```text
npm install https://github.com/gsemet/markdown-okf-schema-studio/releases/download/vX.Y.Z/markdown-okf-schema-studio-embed-X.Y.Z.tgz
```

It is an ES module (`"type": "module"`) with one entry, `index.js`, and its types, `index.d.ts`. A
standard Vite build of your application, with no plugin and no configuration, is enough: each engine
becomes a chunk of its own, requested only when a document needs it.

## Use

```ts
import { createStudio } from "markdown-okf-schema-studio-embed";

const studio = await createStudio(document.getElementById("editor")!, {
  path: "docs/guide.md",            // POSIX, relative to the project root
  text: "# Guide\n",
  theme: "light",                   // "light" or "dark": the theme of your application
  mode: "readwrite",                // optional, see "Modes"
  userName: "Ada",                  // optional: the author of a new comment, else "Anonymous"
  hiddenComments: ["markspec:"],    // optional: comments to hide, see "Preferences and comments"
  files: {
    read: async (path) => (await fetchText(path)) ?? null,
    list: async (dir) => listFolder(dir),
    url: async (path) => signedUrl(path),
  },
  onChange: (text) => save(text),
  onOpen: (target) => ("file" in target ? openFile(target.file, target.line) : window.open(target.url)),
});

studio.setText(newTextFromElsewhere);
studio.setTheme("dark");
studio.setHiddenComments([]);       // replaces the list; an empty list shows every comment
await studio.setMode("limited");
studio.refresh();
await studio.dispose();
```

`createStudio` resolves once the page shows the document. It rejects, and reads nothing from your
files, when its options are not valid (a `TypeError`). Several Studios can live in one page: they share
one render worker and one copy of each engine.

Importing the package creates no frame, no worker and no listener, and downloads only a thin entry
(about 0.3 kB). The first call of `createStudio` loads the Studio itself (host, session and core, one
chunk) and the render worker.

## Modes

The mode is chosen at creation and can change at run time with `setMode`.

| Mode | What the reader can do |
| --- | --- |
| `readwrite` | Everything: edit blocks (the Edit button is shown), tick boxes, choose radio buttons, comment. This is the default: a Studio created without `mode` is `readwrite`. |
| `limited` | Reading mode with its write gestures: task list boxes, radio buttons and comments stored in the Markdown. No Edit button, no edit mode. |
| `readonly` | Pure reading. No Edit button, no write gesture, nothing is ever reported through `onChange`. |

The session enforces the mode, the page is not trusted for it. `setMode` away from `readwrite` while a
block is being edited first writes the typed text through `onChange`, then changes the mode; it rejects
and keeps the mode when that text cannot be written in time.

## The `files` contract

Every path the Studio gives you is POSIX and relative to the project root: no leading `/`, no `.` or
`..` segment, no backslash. The root is the empty string. The Studio never asks for a path outside the
root; a link that leaves the root is shown unavailable.

- `read(path)` resolves the text of the file, `null` when the file does not exist, and rejects when it
  exists and cannot be read as text (a binary file, no permission). The Studio tells the two apart.
  Answers are kept until `refresh()`.
- `list(dir)` resolves the entries of a folder, `{ name, type: "file" | "directory" }`.
- `url(path)` resolves a short-lived `http(s)` or `data:` address for an image or a media file, or
  `null`. The Studio only gives it to `img`, `video` and `audio` elements and never fetches it itself.
  When an address fails (it expired), the Studio asks `url` again, once, and shows the fresh one. The
  assets origin needs no CORS header: an image element does not need one.
- `find(pattern, limit)` is optional: it searches the project for files matching a glob. Without it,
  an include pattern searches only the folder of the document, and the file picker has no search field.

The Studio never writes a file: there is no `write` in `files`. The application saves from `onChange`.

## Changes, keys, undo

- **`onChange(text)`** receives the whole text after every change the Studio makes: an edit, a checkbox,
  a comment, an undo, a redo. It is never called after `setText`.
- **Save key.** The Studio hands back every key it does not handle, as a new `keydown` event dispatched
  on your container (`isTrusted` is `false`, because the real event happened in the frame). Ctrl/Cmd+S
  first writes the block being edited through `onChange`, then the key event reaches your page, so your
  own save shortcut sees the text already.
- **Undo.** Ctrl/Cmd+Z and Ctrl+Y (or Cmd+Shift+Z) undo and redo outside a text box, one step per
  autosave, as in VS Code. The text is reported again through `onChange`.
- **`setText(text)`** is for a text that changed elsewhere. The same text does nothing. A different text
  replaces the document and clears the undo history: your text is the reference. If it touches the block
  the reader is typing in, the typed text is kept, and a notice with a Reload button offers the new one.
- **`dispose()`** writes the text being typed (the last `onChange`), then removes the frame, the
  listeners and the session. When the page does not answer in time, it rejects and the instance stays
  usable: call it again. You can then call `createStudio` again in the same container.
- **Links.** A link to a file below the root calls `onOpen({ file, line? })`, a link to an address calls
  `onOpen({ url })`. The Studio never navigates the frame or the window.

## Content security policy and sandbox

The page of the Studio runs in an `iframe` sandboxed with `allow-scripts` only, filled through
`srcdoc`. Its own content security policy lists the origins of the image addresses your `url` gave and
never `'self'`; the frame makes no request other than image and media requests. Nothing is loaded by
URL: styles, fonts and engine code are strings inside the package's JavaScript.

The sample application is proved under the policy of the desktop application:

```text
script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; font-src 'self' data:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'
```

Your page needs `blob:` in `worker-src` (the render worker starts from text); the sample's `script-src`
also lists `'wasm-unsafe-eval'` and `'unsafe-inline'`, as the desktop application's does. A policy of your own on images (`img-src`) applies to the frame as well as to
any `srcdoc` frame, so it must allow the origins of your `url` answers. No engine needs `'unsafe-eval'`, and neither does the validation of the front matter against an OKF schema.

## Browsers and the desktop application

Chromium (Electron, Chrome, Edge) is proved. Firefox and Safari are neither blocked nor claimed.

A desktop application (Electron) that loads its pages over http(s), or a scheme that behaves like it,
works like the web version: the sample application is proved over http in Chromium under the policy
above. A page loaded from `file://` is not proved.

## Preferences and comments

- The reader's preferences (palette mode, and so on) are kept in the page's `localStorage` under the
  Studio's prefix and survive a reload; the application asks for nothing. When the storage refuses, they
  stay in memory.
- A `.comments.json` file next to a document is **not shown and never read**: the Studio never asks for
  it, and it has no write path anyway. The comments the Studio shows are those stored in the Markdown.
- An ordinary HTML comment has a gray chip. `hiddenComments` names the prefixes of the comments that
  stay hidden, like the tool comments (`markdownlint-`, `toc` and so on): no chip and no empty row
  for a comment whose text starts with one of them. A prefix is compared with the start of the comment
  text, is case-sensitive and takes no wildcard. TODO chips and review threads are not affected, and
  the text is never changed. `setHiddenComments` replaces the list of a running Studio; the chips
  follow at once, or when the block editor closes. A value that is not a list of strings is a
  `TypeError` in `createStudio` and is ignored by `setHiddenComments`.

## What version 1 leaves out

Pasting an image, Git (the change bar and diffs), PlantUML with Java (the built-in PlantUML is there),
side-by-side source and preview, HTML export, and showing or writing `.comments.json` threads.

## Sizes

Measured on the build of version 1.16.0 by the sample application's Vite build (`just ci-embed`,
`out/reports/embed/size.json`). They are reported, never limited.

| Part | Raw | gzip |
| --- | ---: | ---: |
| Package, `.tgz` | 9.6 MB | 9.6 MB |
| Package, unpacked | 29.8 MB | |
| Thin entry (loaded at import) | 0.3 kB | 0.2 kB |
| Host, session and core (loaded at the first `createStudio`) | 3.9 MB | 758 kB |
| Render worker (holds KaTeX and the code highlighter; loaded at the first `createStudio`) | 4.0 MB | 741 kB |
| KaTeX styles and fonts (a document with a formula) | 360 kB | 258 kB |
| Mermaid | 5.3 MB | 1.5 MB |
| PlantUML (built-in) | 3.2 MB | 1.0 MB |
| draw.io | 8.8 MB | 4.0 MB |
| Excalidraw | 1.6 MB | 727 kB |
| Vega | 877 kB | 300 kB |

The page runtime and its styles are two more chunks (576 kB and 238 kB raw), loaded with the first
document. A text-only document loads no engine chunk.

## Try it

`examples/embed-vite/` in the repository is a React and Vite application that drives every item above
with in-memory files, three modes, a second instance and a log of what the Studio reports. `just
ci-embed` builds the package, installs it in a copy of that application, builds it with Vite and walks
15 scenarios in Chromium under the policy above, with no CORS header; reports and screenshots go under
`out/reports/embed/`.
