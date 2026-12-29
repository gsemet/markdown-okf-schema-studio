---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-016
uuid: c0557b2b-47de-454e-ae85-e004c967822c
title: A comment carries the configured, Git or system author name
description: When the host stores a comment or a reply, Markdown OKF Studio
  SHALL use as author the configured name, else the Git user name of the
  document repository or else of the global Git configuration,
  else the operating system user name, else Anonymous, with control characters
  replaced by spaces and the name trimmed and cut at 100 characters.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-002
depends_on: []
scenarios:
- id: S1
  title: Setting wins
- id: S2
  title: Order of the sources
- id: S3
  title: The name is cleaned and cut
- id: S4
  title: The Git user name is read through the built-in Git extension
- id: S5
  title: No Git user name
- id: S6
  title: The comments.authorName setting
- id: S7
  title: When the Git user name is read again
- id: S8
  title: The global Git user name
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/author.ts
- src/core/configuration/commentsConfiguration.ts
- src/host-vscode/activation.ts
- src/host-vscode/headBaseline.ts
tested_in_files:
- test/core/comments/commentEditing.test.ts
- test/core/configuration/commentsConfiguration.test.ts
- test/host-vscode/headBaselineUserName.test.ts
- test/host/gitUserName.test.ts
- test/integration/commentWrite.test.ts
- test/node-services/paths.test.ts
- test/security/package-contract.test.ts
- test/session/commentAuthorResource.test.ts
default_owner_email: gaetan@xeberon.net
---

## A comment carries the configured, Git or system author name

### Normative behavior

When the host stores a comment or a reply, Markdown OKF Studio SHALL use as author the configured
name, else the Git user name of the document repository or, when it sets none, of the global Git
configuration, else the operating system user name, else Anonymous, with control characters replaced
by spaces and the name trimmed and cut at 100 characters.

### Scenario S1 (nominal): Setting wins

- GIVEN the setting authorName set to Ada Reviewer and a Git user.name of Bob
- WHEN a comment is saved
- THEN the author is Ada Reviewer

### Scenario S2 (boundary): Order of the sources

| Input | Outcome |
| --- | --- |
| The setting is set | The author is the setting |
| The setting is empty and the Git user.name is Bob | The author is Bob |
| The setting and the Git name are empty and the operating system user name is known | The author is the operating system user name |
| An empty setting, no Git name and no system user name | The author is Anonymous |

### Scenario S3 (boundary): The name is cleaned and cut

| Input | Outcome |
| --- | --- |
| An author name holding a tab or a line break | Each control character becomes a space and the ends are trimmed |
| A name of 150 characters | The name is cut at 100 characters |

### Scenario S4 (nominal): The Git user name is read through the built-in Git extension

- GIVEN a repository whose user.name is "  Ada  "
- WHEN the host needs the Git user name of the document
- THEN the name is Ada

### Scenario S5 (refusal): No Git user name

- GIVEN no Git extension, no repository, no getConfig or an empty value in both Git configurations
- WHEN the host reads the Git user name
- THEN no name is returned and the next source is used

### Scenario S6 (boundary): The comments.authorName setting

| Input | Outcome |
| --- | --- |
| The setting is set to Ada Reviewer | The author name is Ada Reviewer |
| The setting is set to a number | The author name is the empty default |
| The setting as declared by the extension | It is in the Comments category with type string, default empty and resource scope |
| The setting is set in a workspace folder | The folder value is read for the documents of that folder, over the user value |

### Scenario S7 (boundary): When the Git user name is read again

| Input | Outcome |
| --- | --- |
| Several renders of the documents of one repository, the setting authorName empty | Each Git configuration is read once at most |
| The state of the Git extension changes, a setting changes, or a preview opens | Git is read once more at the next need |
| A read fails | Nothing is kept: the next need reads again |

### Scenario S8 (boundary): The global Git user name

| Input | Outcome |
| --- | --- |
| The repository and the global configuration both set user.name | The name of the repository; the global one is not read |
| The repository sets none and the global configuration sets Bob | The name is Bob |
| Neither sets one, or the Git extension has no getGlobalConfig and the repository sets none | No Git name: the next source is used |
| The document is in no repository | No Git name: the next source is used |

### Verification notes

- Method: test/core/comments/commentEditing.test.ts, unit test `T43: resolveAuthor uses the setting, then Git, then the OS user, then Anonymous` (Setting wins, Order of the sources, The name is cleaned and cut).
- Method: test/integration/commentWrite.test.ts (author Ada Reviewer from the setting; the Git or system name is never empty), covering Setting wins and Order of the sources.
- Method: test/host-vscode/headBaselineUserName.test.ts, unit tests `T43: userName reads user.name through the Git API and trims it` (The Git user name is read through the built-in Git extension), `T43: userName is undefined without Git, a repository, getConfig or a value` (No Git user name).
- Method: test/core/configuration/commentsConfiguration.test.ts, unit tests `T43: reads the author name of the comments section` and `T43: a non-string author name falls back to the empty default` (The comments.authorName setting), and test/security/package-contract.test.ts (the setting is listed).
- Method: test/host-vscode/headBaselineUserName.test.ts, a unit test counts the calls of getConfig over several reads and after each of the three events (When the Git user name is read again).
- Method: test/host-vscode/headBaselineUserName.test.ts, unit test `userName takes the repository's name first, then the global one` (The global Git user name).
- Criteria: The author follows the four-step order. The stored name has no control character and at most 100 characters. userName returns the trimmed value or undefined. The setting exists in the Comments category with type string, default empty and resource scope; the host reads it for the resource of the document.
- Detail: The configured name is the setting comments.authorName; the Git name is user.name. The Git extension gives the global configuration through a repository only.

### Known issues

- Known issue: a change made with `git config` alone is seen at the next of the three events of S7, not at once.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-015: the host stores the new thread with this author.
- SwRS-MDOKFSTUDIO-REVIEW-017: the host stores the reply with this author.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
