# Studio in GitHub Copilot App

**Experimental.** The existing Markdown OKF-Schema Studio agent plugin includes a `markdown-studio`
canvas. Ask the agent to open a workspace Markdown file: the real Studio editor opens beside the
conversation. No file-browser "Open with" menu is required.

The target platforms are macOS, Windows and Linux, using the same Node.js implementation without
PowerShell or a native add-on. The development host is **Copilot App 1.7.0 with Copilot CLI
1.0.124 and that app's bundled SDK**. The canvas uses the bundled Node SDK's
`@microsoft/copilot-sdk/extension` API, not an independently installed SDK. Older hosts are not
supported.
The canvas RPC, native rendering and Studio browser paths have been verified on macOS; Windows and
Linux need platform runs before claiming equivalent app-level validation.

## Install and enable

Until the marketplace catalog serves the published build, a marketplace install gives the skills
only and the canvas answers `studio_not_built`: to get the canvas before then, build it from source
(see "Build from source" below). Once the catalog serves the published build, the plugin carries a
prebuilt canvas, so installing it from the marketplace needs no build, no Node.js toolchain and no
clone. In Copilot CLI:

```sh
copilot plugin marketplace add gsemet/markdown-okf-schema-studio
copilot plugin install markdown-okf-schema-studio@markdown-okf-schema-studio
```

Enable the plugin in Copilot App, then reload extensions or start a new local project session.
The installed folder holds the shared skills, the plugin manifest and the canvas bundle with all
its browser assets (about 32 MB); it does not depend on a source checkout or `node_modules`. The
bundle carries the MIT licence and notices for its bundled dependencies. The canvas never
installs dependencies or builds itself when opened.

The built plugin lives on the append-only `copilot-plugin` branch of this repository, never on
`main`: each release's build is one commit on it, tagged `copilot-plugin-vX.Y.Z`. The owner
publishes a release's build after the release, by hand:
`gh workflow run release.yml --ref main -f tag=vX.Y.Z -f publish=copilot-plugin`
(`just copilot-plugin-publish vX.Y.Z` builds the same tree locally and changes nothing).

The marketplace catalog `.github/plugin/marketplace.json` switches to that branch (a `github`
source with `ref: "copilot-plugin"`) in a change that follows the first publication. Until then
it still names the repository root, which has no build: an install from it gives the skills, and
the canvas answers `studio_not_built`. The direct install `copilot plugin install
gsemet/markdown-okf-schema-studio` takes the repository's default branch the same way, and
`copilot plugin install` has no option to choose a ref. To get the canvas before the catalog
switch, build it from source as below.

If you installed an older build of the canvas (from source or from a previous release), reinstall
the plugin or run `copilot plugin update markdown-okf-schema-studio` to get the published build,
once the catalog serves it (see above: until the catalog switch, a reinstall still gives the
repository root without a build).

### Build from source

For a branch you are working on, or a release that is not published yet, build the plugin
folder in a checkout of this repository, with the project tools from
[CONTRIBUTING.md](../CONTRIBUTING.md):

```sh
just dev
fnm exec -- npm run package:copilot
copilot plugin install ./out/reports/package/copilot-plugin
```

Rebuild and reinstall after updating the source. Direct/local installs are deprecated by the CLI
in favour of marketplace installs; `copilot --plugin-dir ./out/reports/package/copilot-plugin` is
its development alternative. There are no private prototype files or machine-specific paths.

For development in this repository, use `fnm exec -- npm run dev:canvas` instead of installing
the plugin. It builds the same component and writes an ignored project-extension wrapper under
`.github/extensions/markdown-studio/`. Reload extensions. Inspection should show `dormant` until
the first open. Do not enable both the development wrapper and the installed plugin in the same
session; otherwise specify the intended provider's `extensionId`.

The runtime discovers the plugin entry at
`com.github.copilot/extensions/markdown-studio/extension.mjs`; other plugin clients keep using the
existing skills and ignore this Copilot-specific directory. The VS Code VSIX excludes it.

## Open, edit and annotate

Ask, for example: "Open `docs/guide.md` in the Markdown Studio canvas."

The agent discovers `markdown-studio` with `list_canvas_capabilities`, then opens it with
`open_canvas({ canvasId: "markdown-studio", instanceId: "guide-studio", input: { path: "docs/guide.md" } })`.
The path is POSIX and relative to the project session's working directory, including on Windows.
Only existing `.md` files are opened. A standalone chat without a workspace cannot open a document.

The canvas opens **ready for editing**, with workspace resource reads (local images, includes,
schemas and diagrams) confined to the session's working directory. Runtime repository trust and
extension activation policies still apply before the extension runs.

The **Notify Copilot on annotations** control stays disabled until the actual preview confirms its
rendered-content signal.
If the page is created but that signal never arrives within 15 seconds, the canvas displays a
startup error instead of claiming readiness. **Reload** can retry a failed startup.
The agent's `status` action includes in-memory `renderer` diagnostics: startup phase, browser user
agent, frame dimensions, HTML length, bounded message names and a fixed failure code. They contain
no document text, selections, comment bodies or raw errors; treat browser reports as untrusted data.
Copilot supplies the outer web container; the canvas isolates rendered Markdown inside a sandboxed
`<iframe sandbox="allow-scripts">` loaded from its own loopback `frame?id=<uuid>` URL (rather than
`about:srcdoc`, which macOS Copilot App's WKWebView cancels) so untrusted document HTML cannot
access the host DOM or save endpoints directly.

Use Studio's Edit button or `E`, block editors, floating palette and selection comments. Edits,
checkboxes and comments are saved to the selected file. Comments use the existing Markdown-native
thread format; this canvas does not read or modify legacy `.comments.json` files.

Saved changes in another editor refresh within approximately one second, including resources
already read for diagrams, schemas and includes. A change to an open block is flushed against its
old revision before either a text or resource refresh replaces the page; the saved state is read
again after that flush. A conflict pauses saving and keeps the draft.
**Download kept draft** retrieves it; **Reload** explicitly takes the saved document
without deleting the kept draft. Unsaved buffers in other editors are not visible.

## Conversation and review threads

Check **Notify Copilot on annotations** to opt into notifications to the owning conversation.
A newly saved comment queues an application event containing identifiers, not its body or author
label. The agent reads that specific thread with the canvas `comments` action and writes with
`reply`:

```json
{
  "threadId": "t_example",
  "commentId": "c_example",
  "body": "The reply to save in this thread."
}
```

Replies are signed `Copilot`, stay in the same Markdown thread, and never resolve it automatically.
Author labels are display text, not authenticated identities. A reply targets an existing saved
comment in an open thread; retrying the same target returns its deterministic reply ID instead of
appending another message. Agent replies never notify the conversation again.

Notifications use durable **at-most-once admission**, not exactly-once delivery: their identifiers
are recorded before the SDK send. A rejected send is displayed, without automatic retry. A crash
between that record and send may lose a notification. Existing comments on open and externally
saved comments do not generate notifications. The agent can still read their saved threads.

## Files, recovery and network boundaries

- Paths must remain inside the working directory. Hidden paths, dot segments, Windows absolute
  paths, symbolic links, hard links and special files are refused. This is a boundary against
  document-supplied paths, not a security sandbox against a hostile local process racing directories.
- The provider serves only generated browser JavaScript and the selected workspace resources on
  an unpredictable loopback URL. It never serves its Node bundle, source tree, arbitrary plugin
  files or directory listings outside the workspace. Writes require JSON and either same-origin
  requests or the app's opaque-origin sandbox, with narrow CORS preflights; other origins are
  refused. The random route is the sandbox capability. Canvas input and HTTP messages are validated.
- A save first checks its revision, moves the previous inode into `.studio-recovery/` at the
  workspace root, checks that version again, then creates the destination exclusively. A competing
  destination is never replaced. An editor retaining the old file handle writes into recovery;
  the canvas reports changes to retained versions. Previous files are deliberately kept, not pruned.
  Add `.studio-recovery/` to your ignore rules and inspect it before manually removing old versions.
- The original path is briefly absent during that swap. The operation is **not crash-atomic**.
  If interrupted, restore the appropriate retained file from `.studio-recovery/`. A recovery
  failure is surfaced; the provider never silently replaces a competing file.
- Drafts and the notification journal are attached to the document path under the session's
  `files/markdown-studio/` storage, not to the panel ID. Two panels of the same file share one host.
  Closing the last panel stops its server; extension reloads reopen from saved state with
  annotation notifications off.
- The selected Markdown is limited to 4 MiB; each dependent file to 16 MiB and the read-resource
  set to 128 entries. The provider polls that set, never walks the workspace recursively.
- Rendering, scripts, fonts and diagram engines are local. The canvas CSP blocks external images,
  media and network calls. External navigation is disabled; ask the agent to open a linked Markdown
  file in another canvas. Enabling notifications sends identifiers to Copilot; an agent explicitly
  reading a thread receives its body through the normal conversation/model service. Do not enable
  that workflow for content you do not want sent there.

## First-version limits and checks

This is the embeddable Studio surface: no Git changes/diff bar, VS Code pairing, native file picker,
image paste, Java PlantUML, HTML export or legacy sidecar comments. Built-in diagrams and Markdown
comments are available. Remote/cloud sessions and unsaved editor buffers are not supported, and the
build is published by the owner, not by CI on every push.

Run the focused checks after setup:

```sh
just compile
fnm exec -- node scripts/node-test.mjs canvas out/test/node-services/copilotCanvas.test.js
fnm exec -- npm run build:canvas
STUDIO_REQUIRE_CHROMIUM=1 fnm exec -- node scripts/node-test.mjs canvas-browser out/test/embed/copilotCanvas.test.js
```

On PowerShell, set `$env:STUDIO_REQUIRE_CHROMIUM = "1"` before the last command instead of its
POSIX environment prefix. `just ci-embed` also builds the canvas and runs these browser paths as
part of its embed suite. Unit cases exercise scoped reads, stale revisions, a save-window race,
retained old handles, durable drafts, notification failures and idempotent replies.
The browser suite also verifies a failed preview startup. Its WebKit opaque-origin case runs when
that Playwright browser is installed; otherwise it is explicitly skipped.
