# Security Evidence

What the extension does to keep a hostile document and an untrusted workspace contained, and where
each statement is checked: a test file of this repository, or a requirement id of
[the requirements bundle](../requirements/tiers/index.md), whose "Verification notes" name its
method. [SECURITY.md](../SECURITY.md) states the scope, the privacy promise and how to report a
vulnerability.

## Where a document is rendered

The preview renders the text of the editor buffer to HTML inside the extension process, from the
buffer and with no temporary file (SwRS-MDOKFSTUDIO-PREVIEW-001). A long render runs on a background
thread of that process, and a superseded one stops (SwRS-MDOKFSTUDIO-WORK-004,
`test/node-services/renderWorker.test.ts`).

## Webview content security policy

Every page carries one policy, the extension's, as the first meta of its head, in place of any policy
of the document (SwRS-MDOKFSTUDIO-TRUST-006, `test/security/cspInjection.test.ts`). Its directives
(SwRS-MDOKFSTUDIO-TRUST-006, `test/security/trustReq.requirements.test.ts`):

- the default source is `'none'`;
- scripts and styles come from the webview source or carry the nonce of the page, drawn afresh for
  each page (SwRS-MDOKFSTUDIO-TRUST-007);
- images come from the webview source or a `data:` URI, fonts and media from the webview source;
- connections, frames, objects, workers, the base address and form actions are `'none'`;
- no bare wildcard, `unsafe-inline` or `unsafe-eval`.

Chart expressions run through the Vega interpreter, so charts need neither `unsafe-eval` nor the
network (SwRS-MDOKFSTUDIO-DIAG-023, `test/page/chartCsp.test.ts`).

## What a document can put in the page

- No script of a document reaches the preview (SwRS-MDOKFSTUDIO-TRUST-005), and the insertions of
  the host keep their place in the page (SwRS-MDOKFSTUDIO-TRUST-023).
- The sanitizer is an allow-list: it removes every element and every attribute that is not on its
  list of supported ones, active content among them (frames, forms, embedded objects, `style`
  elements, refresh metadata, event attributes), and cuts content nested deeper than 256 levels
  with a visible marker (SwRS-MDOKFSTUDIO-TRUST-009, `test/security/trustReq.requirements.test.ts`,
  `test/security/trustReq.pageBuild.requirements.test.ts`, `test/security/html-policy.test.ts`).
  A written `<script>`, `<style>`, `<title>`, `<textarea>`, `<xmp>`, `<iframe>`, `<noembed>`,
  `<noframes>` or `<plaintext>` tag is shown as text, as GFM does, and never reaches the page as an
  element (SwRS-MDOKFSTUDIO-GFM-017, SwRS-MDOKFSTUDIO-PREVIEW-012).
- A link keeps its address only as an anchor, `http`, `https`, `mailto` or `xmpp`; a relative or wiki link is
  routed by the extension host, and every removal is recorded (SwRS-MDOKFSTUDIO-TRUST-010,
  SwRS-MDOKFSTUDIO-TRUST-024, SwRS-MDOKFSTUDIO-PREVIEW-056). Only `http`, `https`, `mailto` and `xmpp`
  addresses are handed to the system (`test/host-vscode/openExternal.test.ts`).

## Which files a page reads

- A resource reference is given to the page only when it is a relative path that decodes safely and
  names a regular file whose real path stays inside the folder of the document or the resource root.
  Other schemes, traversal, encoded traversal and symlink escapes are refused
  (SwRS-MDOKFSTUDIO-TRUST-008, `test/security/resource-policy.test.ts`).
- The webview may load local files only from the resource roots of the preview and the extension's
  bundle folder (SwRS-MDOKFSTUDIO-TRUST-004).
- A chart's relative data file is read under the rules of an include, with a size limit
  (SwRS-MDOKFSTUDIO-DIAG-021, `test/core/render/chartData.test.ts`).
- An exported HTML file embeds the local images and keeps no script, external style sheet or
  reference to the extension (SwRS-MDOKFSTUDIO-PREVIEW-067, `test/core/export/htmlExport.test.ts`).
  It carries a Content Security Policy that allows only what the file holds, beside a last guard that
  removes remote references, so that opening it makes no remote request
  (`test/page/htmlExportRemote.test.ts`).

## Restricted Mode

`package.json` declares `capabilities.untrustedWorkspaces` with `supported: "limited"`. Its
description says that the reader can still edit, and does not call the preview read-only
(SwRS-MDOKFSTUDIO-TRUST-001, `test/security/trustReq.requirements.test.ts`). In Restricted Mode the
reader edits the open document, pastes images next to it and adds comments
(SwRS-MDOKFSTUDIO-TRUST-001, `test/integration/untrusted-suite.ts`).

Its `restrictedConfigurations` are these five settings, whose workspace value is ignored in
Restricted Mode (SwRS-MDOKFSTUDIO-TRUST-001, `test/security/trustReq.requirements.test.ts`):

- `markdownOkfSchemaStudio.plantuml.useJar`;
- `markdownOkfSchemaStudio.plantuml.jarPath`;
- `markdownOkfSchemaStudio.frontmatter.bundleRoot`;
- `markdownOkfSchemaStudio.frontmatter.projectRoot`;
- `markdownOkfSchemaStudio.frontmatter.allowOutsideWorkspaceLinks`.

In a trusted window, three of these (`plantuml.useJar`, `plantuml.jarPath` and
`frontmatter.allowOutsideWorkspaceLinks`) are also `machine` settings, and the two link roots are
confined, as the section "Settings a repository cannot set" below says.

What the preview reads and runs is narrowed:

- includes and resources other than images come from the folder of the document only, never
  through a dot-segment below it (such as `.ssh/` or `.env`), and none when that folder is broad:
  the home folder, a folder that holds it or a file-system root (SwRS-MDOKFSTUDIO-TRUST-002,
  `test/security/readOnlyRoot.requirements.test.ts`);
- images (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` and `.svg` files) come from the folder of the
  document, even a broad one, and from the workspace folder unless that is broad, never through a
  dot-segment below the folder they come from (SwRS-MDOKFSTUDIO-TRUST-017,
  `test/session/readOnlyImages.test.ts`);
- no schema is looked up for the properties table, which says that schema validation needs a
  trusted workspace (SwRS-MDOKFSTUDIO-FM-006, `test/core/frontmatter/okfFrontmatter.test.ts`);
- PlantUML with Java starts no process and says so on the diagram
  (SwRS-MDOKFSTUDIO-DIAG-017, `test/core/render/plantUmlEngine.test.ts`), while the built-in engine
  still draws when it is the one selected (SwRS-MDOKFSTUDIO-DIAG-007,
  `test/core/render/plantUmlEngine.test.ts`).

## PlantUML

- By default the built-in engine draws diagrams in the page and no process starts. Only
  `plantuml.useJar` set to `true` selects an external program (SwRS-MDOKFSTUDIO-DIAG-007,
  `test/core/configuration/plantUmlConfiguration.test.ts`, `test/core/render/plantUmlEngine.test.ts`).
- That program is started only in a trusted workspace (SwRS-MDOKFSTUDIO-DIAG-017,
  `test/core/render/plantUmlEngine.test.ts`).
- It is Java with the configured JAR, or `plantuml` when no JAR is configured, run for a document of a
  workspace folder in that folder, with the source on standard input (SwRS-MDOKFSTUDIO-DIAG-016,
  `test/core/render/plantUmlRenderer.test.ts`), without a shell
  (`test/node-services/nodeServices.test.ts`).
- Its environment sets `PLANTUML_SECURITY_PROFILE` to `ALLOWLIST`, `PLANTUML_LIMIT_SIZE` to 4096 and,
  for a document of a workspace folder, `PLANTUML_ALLOWLIST_PATH` to that folder, and no address is
  allowed. That is the same for the configured JAR and for the `plantuml` command: the profile
  reaches PlantUML through the environment only. The Java properties of the JAR path carry the
  allowlist path (`plantuml.allowlist.path`), the size limit (`PLANTUML_LIMIT_SIZE`) and headless mode
  (`java.awt.headless`), not the profile, and the `plantuml` command gets no property. A PlantUML too old to read
  `PLANTUML_SECURITY_PROFILE`, or a `plantuml` launcher that does not pass its environment on, does
  not apply the profile (SwRS-MDOKFSTUDIO-DIAG-016, `test/core/render/plantUmlRenderer.test.ts`).
- No `PLANTUML_*` variable of the host's environment reaches the program: it starts with an
  explicit environment of a short list of host variables and the `PLANTUML_*` variables the renderer
  sets, not with the host's own environment plus the renderer's. An inherited `PLANTUML_ALLOWLIST_URL` or
  `PLANTUML_SECURITY_PROFILE` is dropped: the renderer test checks the options it hands the runner
  (`test/core/render/plantUmlRenderer.test.ts`) and a real child process started with those options
  sees no `PLANTUML_ALLOWLIST_URL` and `ALLOWLIST` as the profile
  (SwRS-MDOKFSTUDIO-DIAG-044, `test/node-services/processRunner.test.ts`).
- Java is `bin/java` of `JAVA_HOME` when that is an absolute path that holds it, and `java` from
  `PATH` otherwise; `plantuml` comes from `PATH` (SwRS-MDOKFSTUDIO-DIAG-016,
  `test/core/render/plantUmlRenderer.test.ts`).
- For every document, trusted or with restricted reads, on every platform, a bare `java` or
  `plantuml` is resolved to an absolute path found in an absolute entry of `PATH` (on Windows a
  `.com` or `.exe`), never in the folder of the document or the workspace folder, and that path is
  what starts; when none is found there, no process starts and the diagram says the executable was
  not found. The working folder of the process stays the workspace folder
  (SwRS-MDOKFSTUDIO-DIAG-016, `test/core/render/plantUmlRenderer.test.ts`).
- A relative `plantuml.jarPath` is refused for every document: no process starts, the diagrams say
  the path must be absolute, and while `useJar` is on the status region of every preview names
  `jarPath`, with or without a diagram (SwRS-MDOKFSTUDIO-DIAG-016,
  `test/core/render/plantUmlRenderer.test.ts`, `test/session/restrictedSettingsSession.test.ts`).
- `plantuml.useJar` and `plantuml.jarPath` are `machine` settings, read from the user (or remote)
  settings only: a value in a workspace or folder settings file is ignored and the status region
  names the setting and says to set it in the user settings (SwRS-MDOKFSTUDIO-TRUST-020,
  `test/security/package-contract.test.ts`, `test/session/restrictedSettings.test.ts`,
  `test/integration/restrictedSettings.test.ts`). A repository therefore cannot turn the Java engine
  on or point it at a JAR it ships.
- The process gets only an allowlist of the host's environment (path, home, temporary folder, locale,
  Windows system variables) and the `PLANTUML_*` variables above, never the host's secrets and never
  `JAVA_TOOL_OPTIONS`, `_JAVA_OPTIONS`, `JDK_JAVA_OPTIONS` or a `PLANTUML_*` variable of the host
  (SwRS-MDOKFSTUDIO-DIAG-044, `test/core/render/plantUmlEnvironment.test.ts`,
  `test/node-services/processRunner.test.ts`). A document with restricted reads follows the include
  rules of the built-in engine (SwRS-MDOKFSTUDIO-DIAG-048, `test/core/render/plantUmlRenderer.test.ts`).
- An include, an image tag or a `sprite` path that leaves the workspace folder is refused before the
  process starts, and an `http(s)` URL in an include or an image is passed to PlantUML. A file read
  that the check finds and cannot follow is refused too, even when it would stay inside
  (SwRS-MDOKFSTUDIO-DIAG-048, `test/core/render/plantUmlJarIncludes.test.ts`,
  `test/core/render/plantUmlFileReads.test.ts`). This is a check of the diagram's text, not a sandbox
  and not a guarantee: PlantUML runs with the rights of the user. A read that the diagram assembles
  from text while it runs is a known limit, and other forms that the check does not know may exist.
- Input, output, running time and process lifetime are bounded (SwRS-MDOKFSTUDIO-DIAG-018,
  `test/node-services/processRunner.test.ts`).

## Settings a repository cannot set

A workspace or folder settings file belongs to the repository, so three settings are read from the
user (or remote) settings only (scope `machine`): `plantuml.useJar`, `plantuml.jarPath` and
`frontmatter.allowOutsideWorkspaceLinks`. A repository value is ignored, and the status region of
every preview of the workspace names the setting, with or without a diagram, until the value is
removed. The extension reads the settings files itself because VS Code drops those values before it
sees them. A host without the setting scopes port (the memory host) reads the three settings as set,
with no warning (SwRS-MDOKFSTUDIO-TRUST-020, `test/security/package-contract.test.ts`,
`test/session/restrictedSettings.test.ts`, `test/session/restrictedSettingsSession.test.ts`,
`test/integration/restrictedSettings.test.ts`).

`frontmatter.bundleRoot` and `frontmatter.projectRoot` keep their scope: a value of the workspace or
of a folder counts only when it resolves inside a workspace folder, through links included, and is
otherwise ignored with a status line; a root in the user settings is free
(SwRS-MDOKFSTUDIO-TRUST-020, `test/core/frontmatter/linkRootConfinement.test.ts`).

## The package

- Every package of the lock file resolves over `https` from `registry.npmjs.org` with no credential,
  Node.js is pinned in `.nvmrc` and `@plantuml/core` at one exact version
  (SwRS-MDOKFSTUDIO-DELIV-030, `test/security/package-contract.test.ts`).
- The package step scans every entry of the VSIX for secrets (SwRS-MDOKFSTUDIO-DELIV-032,
  `test/build/test_package_secret_scan.py`) and refuses an entry that is not on
  `scripts/package-content-allowlist.txt` (SwRS-MDOKFSTUDIO-DELIV-034,
  `test/build/test_package_content_check.py`).
- Of `out/`, the package holds `out/bundle`, the bundles the preview loads, without build leftovers
  (SwRS-MDOKFSTUDIO-DELIV-031, `test/security/builtPackage.test.ts`,
  `test/security/package-contract.test.ts`). `release-notes.md`, `.python-version` and
  `tsconfig.vscode-min.json` are excluded by `.vscodeignore` and are not on the allowlist, so the
  package content check refuses them should one come back; the release workflow still writes
  `release-notes.md` at the root of the checkout for the release body.
- The code the extension runs outside the preview page makes no network call of its own: a test
  rebuilds the head with the project's bundle step, reads the host bundles (`extension.js`,
  `renderWorker.js`, `lazy/highlight.js`, `lazy/katex.js`) and every `.py` file of the packaging
  tool's list (the review scripts and the Sphinx files today), and fails on a Node.js network module
  (`http`, `https`, `net`, `tls`, `dgram`, `dns`, `undici` and the like), a call of `fetch`,
  `WebSocket` or `XMLHttpRequest`, or a Python network import. `node:child_process` is allowed for the
  opt-in external PlantUML only. The test reads a rebuild of the head, not the VSIX file the package
  step writes, and not the preview page bundles, which the Content Security Policy bounds
  (SwRS-MDOKFSTUDIO-TRUST-021, `test/security/builtPackage.test.ts`,
  `test/security/networkScan.test.ts`).
- The security scan runs the pinned gitleaks on the committed files and on the unpacked VSIX
  (SwRS-MDOKFSTUDIO-DELIV-033, `test/build/test_security_scan_summary.py`,
  `test/build/test_gitleaks_pin.py`).
