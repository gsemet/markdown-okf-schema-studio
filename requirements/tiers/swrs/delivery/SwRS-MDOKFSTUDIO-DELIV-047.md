---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-047
uuid: 8ecb3cbc-f413-4dd5-a193-63d2bc9ee280
title: The release comments on the issues it closes
description: When a release is published, Markdown OKF Studio SHALL post one
  fixed Released in comment, with a hidden marker, on each issue closed by a
  pull request merged in the release range, once per issue and only for the
  current version.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-002
scenarios:
- id: S1
  title: The release comments on each issue it closes
- id: S2
  title: An issue that needs no comment is skipped, and a second run posts nothing
- id: S3
  title: A failed post does not stop the others
- id: S4
  title: A list that cannot be read posts nothing
- id: S5
  title: A release that closes no issue says so
- id: S6
  title: A tag that is not the current version posts nothing
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/release_comments.py
tested_in_files:
- test/build/test_release_comment_job.py
- test/build/test_release_comments.py
default_owner_email: gaetan@xeberon.net
---

## The release comments on the issues it closes

### Normative behavior

When a release is published, Markdown OKF Studio SHALL post one fixed Released in comment, with a hidden marker, on each issue closed by a pull request merged in the release range, once per issue and only for the current version.

### Scenario S1 (nominal): The release comments on each issue it closes

- GIVEN the stable tag `vX.Y.Z` is the version of `package.json` on `origin/main`, and the pull requests merged between the previous stable tag and `vX.Y.Z` close issues of this repository that are closed and have no "Released in" comment for this version
- WHEN the `comment-issues` job of **Release VSIX** runs `scripts/release_comments.py vX.Y.Z`, once the `package` job succeeded
- THEN it posts on each issue, once, the text `Released in X.Y.Z: https://github.com/gsemet/markdown-okf-schema-studio/releases/tag/vX.Y.Z`, an empty line and the marker `<!-- release-comment:X.Y.Z -->`, the version written without the `v`
- AND an issue closed by two pull requests is read and commented once, and the report lists each commented issue with its link

### Scenario S2 (boundary): An issue that needs no comment is skipped, and a second run posts nothing

| Input | Outcome |
| --- | --- |
| an issue of another repository | skipped, with that reason |
| an issue that is open again | skipped, with that reason |
| an issue with the marker of this version, or a comment with the words "Released in" and this release's URL | skipped, with that reason |
| an issue whose only "Released in" comment is one of an earlier release | commented |
| the script run again for the same tag | no write request: every issue already has the marker |

### Scenario S3 (failure): A failed post does not stop the others

- GIVEN a post that fails on one issue
- WHEN the script posts the comments
- THEN it writes a `::warning::` that names the issue and the error, comments the other issues and exits with 0
- AND the report lists the failed comment with the exact text to post by hand

### Scenario S4 (failure): A list that cannot be read posts nothing

- GIVEN a `gh api` error or malformed data while the pull requests, the issues or their comments are read
- WHEN the script runs
- THEN it writes a `::warning::`, posts nothing and exits with 0
- AND the report says that the list could not be read and gives `uv run --no-sync python scripts/release_comments.py vX.Y.Z --dry-run` with the real tag

### Scenario S5 (boundary): A release that closes no issue says so

- GIVEN no pull request of the range closes an issue
- WHEN the script runs
- THEN it posts nothing and the report holds the line "No issue was closed by this release."

### Scenario S6 (boundary): A tag that is not the current version posts nothing

| Input | Outcome |
| --- | --- |
| a tag other than `v` + the version of `package.json` on `origin/main` | runs as a dry run: it lists the issues, sends no write request and says that the tag is not the current version |
| `--dry-run` | prints the report with the text each issue would get and sends no write request |
| a tag that is not a stable `vX.Y.Z` | refused with exit code 1 |

### Verification notes

- Method: `test/build/test_release_comments.py` runs `scripts/release_comments.py` with recorded `gh` and `git` answers, so nothing is posted and no network is used (S1 to S6, the report in `$GITHUB_STEP_SUMMARY` included); `test/build/test_release_comment_job.py` parses `.github/workflows/release.yml`: the job `comment-issues` needs `package`, has no `environment:`, is the only job with `issues: write`, keeps `persist-credentials: false` and runs the script with the release tag and no `--dry-run`. Both run in `just release-tests`.
- Criteria: the comment text, the skip reasons, the exit codes, the warnings and the report lines are those of each scenario; a dry run and a non-current tag send no write request.
- The first real post, with the real token and permissions, is at the next release.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-002](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-002.md): A maintainer ships a version after green checks and reviewed notes
<!-- okf:links:end -->
