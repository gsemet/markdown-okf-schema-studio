---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-031
uuid: b8fd024d-acb2-4960-9736-b7c5ac40849a
title: The package keeps the built-in engine bundle in the VSIX
description: "Markdown OKF Studio SHALL keep the folder out/bundle, which holds the
  built-in engine bundle and its licence, in the VSIX and exclude only build leftovers."
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-006
scenarios:
- id: S1
  title: Bundle folder kept
- id: S2
  title: Engine bundle and licence
- id: S3
  title: Leftovers excluded
- id: S4
  title: Contract broken
- id: S5
  title: Environment files left out of the package
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/plantumlBundle.markers.ts
tested_in_files:
- test/security/builtPackage.test.ts
- test/security/package-contract.test.ts
default_owner_email: gaetan@xeberon.net
---

## The package keeps the built-in engine bundle in the VSIX

### Normative behavior

Markdown OKF Studio SHALL keep the folder out/bundle, which holds the built-in engine bundle and its
licence, in the VSIX and exclude only build leftovers.

### Scenario S1 (nominal): Bundle folder kept

- GIVEN the .vscodeignore file
- WHEN its lines are read
- THEN no line excludes out/bundle or out/**

### Scenario S2 (nominal): Engine bundle and licence

- GIVEN the build script esbuild.mjs
- WHEN it is read
- THEN an esbuild entry point builds out/bundle/plantumlPreview.js from src/page/modules/plantumlPreview.ts, and the engine LICENSE is copied to out/bundle/plantuml/LICENSE

### Scenario S3 (nominal): Leftovers excluded

- GIVEN the .vscodeignore file
- WHEN its lines are read
- THEN it lists **/*.map, .claude/**, pyproject.toml, .python-version, tsconfig.vscode-min.json, release-notes.md, docs/*.md, docs/performance/**, out/site-cards/**, out/requirements-chunks/**, **/.env and **/.env.*, and no line excludes the whole docs folder

### Scenario S4 (refusal): Contract broken

| Input | Outcome |
| --- | --- |
| a .vscodeignore with the line out/** | the package contract test fails |
| a .vscodeignore without the line **/*.map | the package contract test fails |
| a .vscodeignore without the line docs/performance/** | the package contract test fails |
| a .vscodeignore without the line out/site-cards/** | the package contract test fails |
| a .vscodeignore without the line out/requirements-chunks/** | the package contract test fails |
| a .vscodeignore without the line release-notes.md, .python-version or tsconfig.vscode-min.json | the package contract test fails |
| a .vscodeignore without the line **/.env or **/.env.* | the package contract test fails |

### Scenario S5 (nominal): Environment files left out of the package

- GIVEN a .env and a .env.local file, at the root and in a folder that ships
- WHEN the packaging tool lists the files of the package with this .vscodeignore
- THEN it lists none of the four

### Verification notes

- Method: Unit test test/security/package-contract.test.ts (the VSIX leaves out source maps, internal docs, agent files, the Python project file and the three development files release-notes.md, .python-version and tsconfig.vscode-min.json; the .vscodeignore contract fails when out is excluded or source maps are kept) covers the .vscodeignore lines and expects their check to fail on a file with the line out/** or without the line **/*.map, docs/performance/**, out/site-cards/**, out/requirements-chunks/**, release-notes.md, .python-version, tsconfig.vscode-min.json, **/.env or **/.env.*. Test test/security/builtPackage.test.ts runs the bundle step of esbuild.mjs and the file listing of the packaging tool: it checks the files the preview loads (preview.js, preview.css, KaTeX, Mermaid and the engine bundle among them), the content of the engine licence copy, and that the package keeps all of out/bundle but its source maps and nothing else of out/, with files a build or a test run leaves under out/ in place, those of out/site-cards/ and out/requirements-chunks/ among them. It also lists a copy of the .vscodeignore beside .env and .env.local files, which the packaging tool leaves out.
- A .env file that reaches the VSIX anyway is already refused by SwRS-MDOKFSTUDIO-DELIV-034, since it is on no pattern of the package content allowlist.
- Criteria: .vscodeignore does not exclude out/bundle or out/**, the build script holds the entry point of out/bundle/plantumlPreview.js and writes that file and the licence copy, and the leftovers and the development files no extension code reads are excluded.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-006](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-006.md): A maintainer builds the extension from pinned dependencies
<!-- okf:links:end -->
