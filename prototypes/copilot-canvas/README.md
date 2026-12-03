# Studio in Copilot App: developer prototype

This experiment runs Studio's actual editor, not an HTML export. It is not part
of the VS Code package and does not auto-load. It opens one synthetic Markdown
document and its two external diagram files. Do not copy real or sensitive
documents into the demo.

## Run on Windows

Use a local Copilot App session opened on this checkout, an app build that
supports SDK extension canvases, and the project's Node.js 24 and `just dev`
setup. In PowerShell from the checkout:

```powershell
fnm exec -- npm.cmd run bundle
fnm exec -- node .\prototypes\copilot-canvas\install.mjs '<current Copilot session-state directory>'
```

Pass the existing `session-state\<session-id>` directory for the current
session. The installer refuses an existing provider directory and does not
replace a locally edited demo. Reload extensions in that session, then ask
Copilot to open the `studio-canvas-prototype` canvas with input `{}`. Open
`prototypes\copilot-canvas\local-demo` in VS Code to edit the same saved files.
The installed provider and generated assets live outside the checkout.

To try the review bridge, explicitly open a new instance with
`{"notifyComments": true}` (close the previous instance first). Select text,
create a review comment, and mention `@copilot` to invite a reply. New comments
saved from the canvas trigger session events; the event includes IDs and
whether the comment mentions Copilot, not the comment body. Copilot reads the
thread through a separate action and replies as `Copilot` without resolving it.
External edits to the review sidecar do not trigger this bridge.

Close the panel to stop the server. To uninstall, remove only the installed
`studio-canvas-prototype` provider from the session's `extensions` directory and
reload extensions. The ignored `local-demo` directory remains available for
inspection or reuse.

## Boundaries

- The normal Studio page, floating toolbar, themes, block editing and diagram
  renderers are reused. Schema discovery, arbitrary linked files, native file
  pickers, clipboard, external processes and editor pairing are not supported.
- Only saved bytes are shared with other editors. The Windows save path checks
  for competing changes while holding an exclusive file handle; the in-place
  write is not crash-atomic. This is not a security sandbox for hostile
  workspaces or local processes.
- Review threads still use Studio's `.comments.json` sidecar. Notifications
  are best-effort, and reply deduplication is scoped to an open panel, not a
  durable exactly-once protocol. The Copilot canvas SDK is experimental.

Run the Chromium smoke test after bundling:

```powershell
fnm exec -- node --test .\prototypes\copilot-canvas\smoke.test.mjs
```

This drives the real Studio page, tests external saves and the guarded write,
and verifies an on-disk review reply. It stubs the SDK send call; use the live
app walkthrough above to check session delivery.
