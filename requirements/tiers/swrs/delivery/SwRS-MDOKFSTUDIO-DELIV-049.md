---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-049
uuid: 65a18064-cfef-426e-b548-1fc5201a3af7
title: A release is built by a job that cannot publish
description: When a version is released, Markdown OKF Studio SHALL build the
  release files in a job that cannot publish them, and publish them only after
  they match the checksums of that build.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-002
annotation_exemption: true
exemption_reason: "Declarative: the release workflow. No implementation marker is
  possible."
derived_by: []
implemented_in_files: []
tested_in_files:
- test/build/test_release_split.py
default_owner_email: gaetan@xeberon.net
---

## A release is built by a job that cannot publish

### Normative behavior

When a version is released, Markdown OKF Studio SHALL build the release files in a job that cannot publish them, and publish them only after they match the checksums of that build.

### Scenario S1 (nominal): Built without rights, checked, then published

- GIVEN a tag vX.Y.Z that passes the tag checks
- WHEN the **Release VSIX** workflow runs
- THEN the job `package` builds the VSIX, the embeddable package, the release notes and their images with `contents: read` as its only permission and no environment, and gives their sha256 list to the next job as an output
- AND the job `publish`, the only one with `id-token: write` and the environment `release`, installs only the publish tools from their own lock, runs no project script, checks the downloaded files against the list, then publishes to the VS Code Marketplace, writes the GitHub release and publishes to Open VSX

### Scenario S2 (failure): A file that does not match publishes nothing

| Input | Outcome |
| --- | --- |
| a downloaded file with another content | the file check fails before the first publication |
| a file of the list that is missing | the file check fails before the first publication |
| a file that is not in the list | the file check fails before the first publication |
| an empty list | the file check fails before the first publication |

### Scenario S3 (nominal): A dry run builds everything and publishes nothing

- GIVEN a dispatch of **Release VSIX** with `dry_run` on
- WHEN the workflow runs
- THEN the job `package` runs, and the jobs `publish` and `comment-issues` are skipped
- AND a tag push and the dispatch from CI, which do not set `dry_run`, publish

### Verification notes

- Method: `test/build/test_release_split.py` parses `.github/workflows/release.yml`, `.github/workflows/ci.yml`, the `justfile`, `.github/dependabot.yml` and the lock of `.github/release-tools/`, and runs in bash the checksum script of `package` then the check script of `publish`. It runs in `just release-tests`.
- Criteria: the permissions, the steps, their order, the condition of `publish` and the outcomes of the file check are those of each case above; the publish tools have exact versions and every package of their lock comes from registry.npmjs.org with an integrity.
- The notes upload of `package` replaces the artifact of a failed attempt, so `gh run rerun <run-id> --failed` can run that job again.
- A compromised build dependency can still alter the VSIX it builds: the checksums protect the hand-over between the jobs, not the content of the build.
- The first run of `publish` on a GitHub runner, the OIDC exchanges and the writing of the GitHub release are proven only by a release.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-002](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-002.md): A maintainer ships a version after green checks and reviewed notes
<!-- okf:links:end -->
