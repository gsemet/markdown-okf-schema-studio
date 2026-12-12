---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-103
uuid: 2130a00a-0e02-4a5f-a117-b3e72d18817f
title: The code the extension ships outside the preview page loads no network
  module and calls no network API
description: The code the extension ships outside the preview page SHALL load no
  network module and call no network API.
project: markdown-okf-schema-studio
scope: trust-security
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-015
scenarios:
- id: S1
  title: The shipped code names no network module or call
- id: S2
  title: A network use fails the check
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/node-services/hostBundle.markers.ts
tested_in_files:
- test/security/builtPackage.test.ts
- test/security/networkScan.test.ts
default_owner_email: gaetan@xeberon.net
---

## The code the extension ships outside the preview page loads no network module and calls no network API

### Normative behavior

The code the extension ships outside the preview page SHALL load no network module and call no network API.

### Scenario S1 (nominal): The shipped code names no network module or call

- GIVEN a rebuild of the head: the project's bundle step and the packaging tool's file list
- WHEN the host bundles (extension.js, renderWorker.js, lazy/highlight.js, lazy/katex.js) and every Python file of the list are read
- THEN no host bundle requires a Node.js module outside the allowlist of the test or calls fetch, WebSocket or XMLHttpRequest, and no Python file imports a network module

### Scenario S2 (refusal): A network use fails the check

| Input | Outcome |
| --- | --- |
| a bundle text with require("node:https") | the check fails and names the file and the module |
| a bundle text with a bare fetch( call | the check fails and names the file and the call |
| a Python text with import urllib.request | the check fails and names the file and the module |

### Verification notes

- Method: test test/security/builtPackage.test.ts rebuilds the bundles of the head in a temporary directory and reads the host bundles and the Python files of the packaging tool's list with the scan of test/security/networkScan.ts; test/security/networkScan.test.ts holds the counter-cases. It reads a rebuild of the head, not the VSIX file the package step writes, and not the preview page bundles, which the Content Security Policy bounds.
- Criteria: no host bundle requires a module outside the allowlist (node:child_process stays on it for the opt-in external PlantUML only) or calls a network global, and no shipped Python file imports a network module.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-015](../../strs/trust-security/StRS-MDOKFSTUDIO-TRUST-015.md): The extension collects no data and makes no network call of its own
<!-- okf:links:end -->
