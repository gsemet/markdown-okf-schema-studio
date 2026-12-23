---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-019
uuid: cdffbd20-09f3-46bb-a7ec-6d566df261ec
title: The release adds the commit and pull request of each changelog line
description: "When the release script runs, Markdown OKF Studio SHALL add to each
  Unreleased line of CHANGELOG.md its commit's short SHA-1 and its pull request
  number, print each title and the lines with no number, and write nothing when
  GitHub does not answer, a commit is not on the base or the file is uncommitted."
project: MDOKFSTUDIO
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-002
scenarios:
- id: S1
  title: A line with a reference group and a line without
- id: S2
  title: Lines the script leaves alone or refuses
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/changelog_refs.py
tested_in_files:
- test/build/test_changelog_refs.py
default_owner_email: gaetan@xeberon.net
---

## The release adds the commit and pull request of each changelog line

### Normative behavior

When the release script runs, Markdown OKF Studio SHALL add to each Unreleased line of CHANGELOG.md
its commit's short SHA-1 and its pull request number, print each title and the lines with no number,
and write nothing when GitHub does not answer, a commit is not on the base or the file is
uncommitted.

### Scenario S1 (nominal): A line with a reference group and a line without

- GIVEN `## Unreleased` holds one line ending with `(CR-463 change-bar-tooltip, issue #413)` and one line with no group, each added by a commit that is on the base and that GitHub links to the merged pull request #476, whatever its base branch
- WHEN `just changelog-refs` runs
- THEN the first line's group reads `(commit <short SHA-1>, CR-463 change-bar-tooltip, PR #476, issue #413)` and the second line ends with ` (commit <short SHA-1>, PR #476)`, written with LF line endings, the sections of released versions are unchanged, and the output gives for each line the number and title of its pull request

### Scenario S2 (boundary): Lines the script leaves alone or refuses

| Input | Outcome |
| --- | --- |
| a line that already names its commit and pull request | left as it is; its title is printed; a second run changes nothing |
| a line that names its pull request, also in a group followed by a full stop | no second number; the printed title is that pull request's |
| a line that names a merge request (`MR !`) | gets its commit only |
| a line of three physical lines, its last line edited by a later commit | the SHA-1 is the commit of its first line, written at the end of its last line |
| GitHub links no merged pull request to the commit | the line gets its commit only and is listed apart, exit 0; a later run adds the number GitHub then gives for the commit the line names |
| a line a later pull request reworded | gets that pull request's number and title; a number corrected by hand is kept by the next run |
| a line whose commit is not on the base | exit 1 naming the line and the commit, and nothing is written |
| a line whose commit is not on the base, with `--skip-missing` | the line is left unchanged, listed as skipped and among the lines with no number, the other lines get their references, exit 0 |
| `gh` is missing, not signed in or GitHub does not answer | exit 1 with the reason, and nothing is written |
| `CHANGELOG.md` has uncommitted changes | exit 1 and the file is unchanged |
| `## Unreleased` is empty | "No line to update", exit 0, the file is unchanged |

### Verification notes

- Method: test/build/test_changelog_refs.py runs scripts/changelog_refs.py with `git` in temporary repositories whose commits the test makes, and a fake `gh` first on PATH; no test reaches GitHub.
- Criteria: the written file, the exit code and the output match the tables above.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-002](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-002.md): A maintainer ships a version after green checks and reviewed notes
<!-- okf:links:end -->
