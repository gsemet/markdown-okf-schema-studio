# Security policy

## Supported versions

Security fixes go into the latest release only, as published on the
[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=GaetanSemet.markdown-okf-schema-studio)
and on [Open VSX](https://open-vsx.org/extension/GaetanSemet/markdown-okf-schema-studio). Update to it
before you report.

## Reporting a vulnerability

Report it privately through GitHub private vulnerability reporting: open the repository's
**Security** tab and choose
[**Report a vulnerability**](https://github.com/gsemet/markdown-okf-schema-studio/security/advisories/new).
Never open a public issue, pull request or discussion for a vulnerability.

Give the version of the extension, the version of VS Code and the operating system, the steps to
reproduce, the smallest document or file that shows the problem, and what an attacker gains.

## What to expect

- The report stays private between you and the maintainer while it is open.
- The maintainer confirms the problem or asks for more details, in the same report.
- A confirmed vulnerability is fixed in a new release and described in a GitHub security advisory,
  which credits you unless you ask otherwise.
- This project has one maintainer and promises no fixed response time.

## Scope

In scope:

- the VS Code extension, in particular a document that makes the preview run code, read a file
  outside the folders it may read, or load a remote resource;
- the writing skill, `skills/writing-for-markdown-okf-schema-studio/`;
- the review skill, `skills/review/`, and its two scripts, which read and write the Markdown files you point it at. A report is welcome when the skill's instructions let the content of a watched file make the agent do more than the skill's rule allows ("What a watched file may ask" in its `SKILL.md`) without your yes in the chat;
- the plugin manifests that ship the skill to agent hosts.

A vulnerability in VS Code, in another extension, in PlantUML installed on your machine or in an
agent host goes to its own project.

## Privacy

The extension and the skills (the writing skill and the review skill, with their scripts) collect no
data and send none: no telemetry, no account and no network call of their own. A build check reads the
host code of the package and the Python files it ships, the review scripts and the Sphinx files among
them, and fails on a network module or call; the preview page is bounded by its Content Security Policy.

- The preview loads no remote resource that a document names: no remote image, media file, font,
  style sheet, chart data or PlantUML `!include`. An HTML export embeds the local images and leaves
  the others out.
- A web or mail link opens in your browser or mail program only when you click it.
- External PlantUML is off by default. When you turn it on in a trusted workspace, the extension
  runs the PlantUML installed on your machine and asks it, through its environment
  (`PLANTUML_SECURITY_PROFILE`), for PlantUML's `ALLOWLIST` security profile with no allowed
  address. This holds for the configured JAR and for a `plantuml` command found on `PATH`: the
  program starts with a short list of your environment variables and the `PLANTUML_*` variables the
  extension sets, so a `PLANTUML_*` variable of your own environment does not reach it. For the JAR,
  Java properties also set the folder PlantUML may read (`plantuml.allowlist.path`) and the size
  limit (`PLANTUML_LIMIT_SIZE`), not the profile. A PlantUML too old to read
  `PLANTUML_SECURITY_PROFILE`, or a `plantuml` launcher that does not pass its environment on, does
  not apply the profile. What that program reads is then decided by PlantUML.
- VS Code, your other extensions and the agent that reads the writing skill have their own privacy
  terms.
