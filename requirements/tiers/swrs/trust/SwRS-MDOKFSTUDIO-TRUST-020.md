---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-020
uuid: fd452215-26bc-407f-8cd5-782b8fb51502
title: A repository's settings cannot enable Java or widen link roots
description: When a workspace or folder settings file sets the Java engine, its
  program or the outside-workspace links, Markdown OKF Studio SHALL ignore the
  value, confine a repository root to the workspace, and warn in the status
  region of every preview until the value is fixed.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-003
scenarios:
- id: S1
  title: The three settings are read from the user settings only
- id: S2
  title: A repository value of the three settings is ignored and named
- id: S3
  title: A host that cannot tell the levels apart reads the settings as set
- id: S4
  title: A repository link root outside every workspace folder is ignored and
    named
- id: S5
  title: A repository link root inside the workspace and a user root are used
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/configuration/settingsRegistry.ts
- src/session/features/rendering.ts
- src/session/restrictedSettings.ts
tested_in_files:
- test/core/frontmatter/linkRootConfinement.test.ts
- test/integration/restrictedSettings.test.ts
- test/security/package-contract.test.ts
- test/session/restrictedSettings.test.ts
- test/session/restrictedSettingsSession.test.ts
default_owner_email: gaetan@xeberon.net
---

## A repository's settings cannot enable Java or widen link roots

### Normative behavior

When a workspace or folder settings file sets the Java engine, its program or the outside-workspace
links, Markdown OKF Studio SHALL ignore the value, confine a repository root to the workspace, and
warn in the status region of every preview until the value is fixed.

### Scenario S1 (nominal): The three settings are read from the user settings only
| Input | Outcome |
| --- | --- |
| the manifest of the extension | useJar, jarPath and allowOutsideWorkspaceLinks have the scope machine |
| the same manifest | bundleRoot and projectRoot do not have the scope machine |

### Scenario S2 (failure): A repository value of the three settings is ignored and named
| Input | Outcome |
| --- | --- |
| a workspace value, then a folder value, of useJar, jarPath or allowOutsideWorkspaceLinks, with the user value unset | the setting reads as its default and the status region holds one warning naming the setting and the user settings |
| the same value while the user settings hold their own | the user value is used and the warning stays |
| a user value alone | the user value is used and no warning is shown |
| the repository value is removed and the settings change event fires | the warning leaves, with the next render |
| a document with no PlantUML diagram | the warning shows the same |

### Scenario S3 (boundary): A host that cannot tell the levels apart reads the settings as set
| Input | Outcome |
| --- | --- |
| a host without the setting scopes port, with useJar, jarPath and allowOutsideWorkspaceLinks set | the three settings are read as set and no warning is shown |

### Scenario S4 (failure): A repository link root outside every workspace folder is ignored and named
| Input | Outcome |
| --- | --- |
| a workspace or folder bundleRoot or projectRoot, absolute or relative, that resolves outside every workspace folder, or through a link out of it | the root is not used, the status region holds one warning naming the setting, and a link that only that root could resolve is not resolved |
| a host without the setting scopes port, with a bundleRoot outside every workspace folder | the root is not used and the warning is shown |

### Scenario S5 (nominal): A repository link root inside the workspace and a user root are used
| Input | Outcome |
| --- | --- |
| a workspace or folder bundleRoot or projectRoot that resolves inside a workspace folder | the root is used and no warning is shown |
| a user bundleRoot or projectRoot that resolves outside every workspace folder | the root is used and no warning is shown |
| the root was outside and is now inside, or is removed | the warning leaves with the next render |

### Verification notes

- Method: a manifest test, unit tests of the root resolution on a temporary folder, session tests with a fake setting scopes port (the three settings at the workspace and folder level, the removal and the change event, no port), and a real-window test with a workspace folder whose settings file sets all of them.
- Criteria: each ignored value is named once in the status region and reads as unset; a root inside a workspace folder and a user root work as before.
- Boundaries: VS Code drops a machine value found in a workspace or folder file before the extension sees it and does not report the change, so the host reads those files itself (the settings file of the folder holding the document, and the settings of the workspace file); a settings file the host cannot read shows no warning, and the value is still ignored. A user setting is trusted: a repository that can write the user settings is out of scope.
- Criteria: useJar, jarPath and allowOutsideWorkspaceLinks are read from the user (or remote) settings only; a workspace or folder value is ignored and the setting is read as unset.
- Criteria: A workspace or folder bundleRoot or projectRoot counts only when it resolves inside a workspace folder; a value of the user settings is not confined.
- Criteria: The warning shows in the status region of every preview of a document of that workspace, with or without a diagram, names the setting and says where to set it. A host that cannot tell the levels of a setting apart reads the three settings as set, shows no warning and treats every root as a repository value.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-003](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-003.md): A reader or reviewer previews any document without running its code
<!-- okf:links:end -->
