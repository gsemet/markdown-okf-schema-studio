---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-044
uuid: 0c4ce9d8-5e04-42cc-ad56-aeb6d6b5b743
title: "The PlantUML process gets only an allowlist of the host's environment"
description: "When a PlantUML process starts, Markdown OKF Studio SHALL give it only
  the variables of an allowlist of the host's environment together with the PlantUML
  variables it sets, and none of the Java option variables or the host's own PlantUML
  variables."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-003
scenarios:
- id: S1
  title: Only allowlisted variables reach the process
- id: S2
  title: The Java option variables are never passed
- id: S3
  title: The variables the extension sets are the only PLANTUML ones
- id: S4
  title: A real process sees no secret of the host
- id: S5
  title: An inherited PLANTUML_ALLOWLIST_URL or PLANTUML_SECURITY_PROFILE does
    not reach PlantUML
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/plantUmlEnvironment.ts
tested_in_files:
- test/core/render/plantUmlEnvironment.test.ts
- test/core/render/plantUmlRenderer.test.ts
- test/node-services/processRunner.test.ts
default_owner_email: gaetan@xeberon.net
---

## The PlantUML process gets only an allowlist of the host's environment

### Normative behavior

When a PlantUML process starts, Markdown OKF Studio SHALL give it only the variables of an allowlist of the host's environment together with the PlantUML variables it sets, and none of the Java option variables or the host's own PlantUML variables.

### Scenario S1 (nominal): Only allowlisted variables reach the process
| Input | Outcome |
| --- | --- |
| a host environment holding PATH, JAVA_HOME, HOME, LANG, an LC_ variable and, on Windows, SystemRoot, with also STUDIO_CANARY_TOKEN and GITHUB_TOKEN | the process environment holds PATH, JAVA_HOME, HOME, LANG, the LC_ variable and SystemRoot, and neither STUDIO_CANARY_TOKEN nor GITHUB_TOKEN |
| the runner receives the options of the process | the runner is asked not to add the host's own environment (inheritEnvironment is false) |

### Scenario S2 (refusal): The Java option variables are never passed
| Input | Outcome |
| --- | --- |
| a host environment holding JAVA_TOOL_OPTIONS, _JAVA_OPTIONS and JDK_JAVA_OPTIONS | none of the three is in the process environment, for the JAR and for the plantuml command |

### Scenario S3 (boundary): The variables the extension sets are the only PLANTUML ones
| Input | Outcome |
| --- | --- |
| a host environment holding PLANTUML_SECURITY_PROFILE set to UNSECURE and PLANTUML_LIMIT_SIZE set to a large value | the process environment holds PLANTUML_SECURITY_PROFILE set to ALLOWLIST, PLANTUML_LIMIT_SIZE set by the extension and PLANTUML_ALLOWLIST_PATH set to the workspace folder |

### Scenario S4 (nominal): A real process sees no secret of the host
| Input | Outcome |
| --- | --- |
| a real child process started by the Node process runner with inheritEnvironment false and an environment of its own, while the host holds STUDIO_CANARY_TOKEN | the child prints only the variables it was given and not STUDIO_CANARY_TOKEN |
| the same program started without the option | the child sees the host's variables, as every other program the extension starts |

### Scenario S5 (refusal): An inherited PLANTUML_ALLOWLIST_URL or PLANTUML_SECURITY_PROFILE does not reach PlantUML
| Input | Outcome |
| --- | --- |
| a host environment holding PLANTUML_ALLOWLIST_URL and PLANTUML_SECURITY_PROFILE set to UNSECURE, for the configured JAR and for the plantuml command | the runner is given inheritEnvironment false, PLANTUML_SECURITY_PROFILE set to ALLOWLIST, the allowlist path and the size limit, and no PLANTUML_ALLOWLIST_URL; the JAR arguments hold only the Java properties for the allowlist path, the size limit and headless mode, the command arguments are -pipe -tsvg |
| a real child process started with the options the renderer hands over, while the host process holds both variables | the child sees no PLANTUML_ALLOWLIST_URL and PLANTUML_SECURITY_PROFILE set to ALLOWLIST |

### Verification notes

- Method: unit tests of the allowlist and of the renderer with a recording process runner, and a test that starts a real Node child process through the Node process runner.
- Criteria: the recorded environment holds exactly the allowlisted variables and the three PLANTUML ones set by the extension; the real child does not see a canary variable of the host.
- Boundaries: the allowlist is a fixed list of the names a JVM and a launcher script need (path, home, temporary folder, locale, Windows system variables); a launcher script that needs another variable does not get it.
- Detail: the variables never passed are JAVA_TOOL_OPTIONS, _JAVA_OPTIONS and JDK_JAVA_OPTIONS, and every PLANTUML variable of the host.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-003](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-003.md): A writer renders PlantUML with an own JAR or command, safely bounded
<!-- okf:links:end -->
